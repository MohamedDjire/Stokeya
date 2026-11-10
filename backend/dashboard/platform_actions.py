"""Platform ops console — superuser-only management actions."""
from __future__ import annotations

from datetime import timedelta

from django.contrib.auth import authenticate, get_user_model
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from common.throttles import LoginRateThrottle
from companies.models import Company, Subscription, SubscriptionPlan, SubscriptionStatus
from companies.subscription_service import apply_plan_period

from .platform import IsSuperUser, record_event
from .models import PlatformEvent

User = get_user_model()


def _user_row(u: User, sub=None) -> dict:
    if sub is None and u.company_id:
        sub = Subscription.objects.filter(company_id=u.company_id).select_related('plan').first()
    return {
        'id': u.id,
        'email': u.email,
        'username': u.username,
        'full_name': u.get_full_name() or u.email,
        'phone': u.phone or '',
        'is_active': u.is_active,
        'is_company_admin': u.is_company_admin,
        'is_superuser': u.is_superuser,
        'company_id': u.company_id,
        'company_name': u.company.name if u.company_id else None,
        'last_login': u.last_login.isoformat() if u.last_login else None,
        'date_joined': u.date_joined.isoformat() if u.date_joined else None,
        'subscription_status': sub.status if sub else None,
        'plan': sub.plan.name if sub else None,
    }


def _company_row(c: Company, sub=None, users_count=None) -> dict:
    if sub is None:
        sub = Subscription.objects.filter(company_id=c.id).select_related('plan').first()
    if users_count is None:
        users_count = User.objects.filter(company_id=c.id).count()
    return {
        'id': c.id,
        'name': c.name,
        'slug': c.slug,
        'email': c.email,
        'phone': c.phone or '',
        'is_active': c.is_active,
        'users_count': users_count,
        'created_at': c.created_at.isoformat() if c.created_at else None,
        'subscription_status': sub.status if sub else None,
        'plan': sub.plan.name if sub else None,
        'plan_code': sub.plan.code if sub else None,
        'end_date': sub.end_date.isoformat() if sub and sub.end_date else None,
        'billing_cycle': sub.billing_cycle if sub else None,
    }


class PlatformBootstrapView(APIView):
    """Disabled: ops accounts are created via ensure_ops_admin + env password."""

    permission_classes = [AllowAny]

    def post(self, request):
        return Response({'detail': 'Indisponible.'}, status=404)


class PlatformLoginView(APIView):
    """Dedicated ops login — only is_superuser accounts."""

    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        email = (request.data.get('email') or request.data.get('username') or '').strip().lower()
        password = request.data.get('password') or ''
        if not email or not password:
            return Response({'detail': 'Email et mot de passe requis.'}, status=400)

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            user = authenticate(request, username=email, password=password)
        else:
            if not user.check_password(password):
                user = None

        if not user or not user.is_active:
            return Response({'detail': 'Identifiants invalides.'}, status=401)
        if not user.is_superuser:
            return Response({'detail': 'Accès réservé à la console ops.'}, status=403)

        refresh = RefreshToken.for_user(user)
        try:
            record_event(
                kind=PlatformEvent.Kind.LOGIN,
                path='/ops/login',
                user=user,
                meta={'source': 'ops_console'},
            )
        except Exception:
            pass

        return Response({
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': {
                'id': user.id,
                'email': user.email,
                'full_name': user.get_full_name() or user.email,
                'is_superuser': True,
            },
        })


class PlatformUsersView(APIView):
    permission_classes = [IsAuthenticated, IsSuperUser]

    def get(self, request):
        q = (request.query_params.get('q') or '').strip()
        qs = User.objects.select_related('company').order_by('-date_joined')
        if q:
            qs = qs.filter(
                Q(email__icontains=q)
                | Q(username__icontains=q)
                | Q(first_name__icontains=q)
                | Q(last_name__icontains=q)
                | Q(company__name__icontains=q)
            )
        limit = min(int(request.query_params.get('limit') or 100), 300)
        rows = list(qs[:limit])
        company_ids = [u.company_id for u in rows if u.company_id]
        subs = {
            s.company_id: s
            for s in Subscription.objects.filter(company_id__in=company_ids).select_related('plan')
        }
        return Response([_user_row(u, subs.get(u.company_id)) for u in rows])


class PlatformUserActionView(APIView):
    permission_classes = [IsAuthenticated, IsSuperUser]

    def post(self, request, user_id: int):
        action = (request.data.get('action') or '').strip()
        target = User.objects.select_related('company').filter(pk=user_id).first()
        if not target:
            return Response({'detail': 'Utilisateur introuvable.'}, status=404)

        # Never lock yourself out / never demote other ops blindly without care
        if target.id == request.user.id and action in ('deactivate', 'delete'):
            return Response({'detail': 'Impossible sur votre propre compte ops.'}, status=400)
        if target.is_superuser and target.id != request.user.id and action in ('deactivate', 'delete'):
            return Response({'detail': 'Impossible de modifier un autre compte ops.'}, status=400)

        if action == 'activate':
            target.is_active = True
            target.save(update_fields=['is_active'])
        elif action == 'deactivate':
            target.is_active = False
            target.save(update_fields=['is_active'])
        elif action == 'reset_password':
            new_password = (request.data.get('password') or '').strip()
            if len(new_password) < 8:
                return Response({'detail': 'Mot de passe: 8 caractères minimum.'}, status=400)
            target.set_password(new_password)
            target.save()
        else:
            return Response(
                {'detail': 'Actions: activate, deactivate, reset_password'},
                status=400,
            )

        return Response(_user_row(target))


class PlatformCompaniesView(APIView):
    permission_classes = [IsAuthenticated, IsSuperUser]

    def get(self, request):
        q = (request.query_params.get('q') or '').strip()
        qs = Company.objects.annotate(users_count=Count('users')).order_by('-created_at')
        if q:
            qs = qs.filter(
                Q(name__icontains=q) | Q(email__icontains=q) | Q(slug__icontains=q)
            )
        limit = min(int(request.query_params.get('limit') or 100), 300)
        rows = list(qs[:limit])
        subs = {
            s.company_id: s
            for s in Subscription.objects.filter(company_id__in=[c.id for c in rows]).select_related('plan')
        }
        return Response([
            _company_row(c, subs.get(c.id), getattr(c, 'users_count', None))
            for c in rows
        ])


class PlatformCompanyActionView(APIView):
    permission_classes = [IsAuthenticated, IsSuperUser]

    def post(self, request, company_id: int):
        action = (request.data.get('action') or '').strip()
        company = Company.objects.filter(pk=company_id).first()
        if not company:
            return Response({'detail': 'Entreprise introuvable.'}, status=404)

        sub = Subscription.objects.filter(company=company).select_related('plan').first()

        if action == 'activate':
            company.is_active = True
            company.save(update_fields=['is_active'])
        elif action == 'deactivate':
            company.is_active = False
            company.save(update_fields=['is_active'])
            User.objects.filter(company=company, is_superuser=False).update(is_active=False)
        elif action == 'suspend_subscription':
            if not sub:
                return Response({'detail': 'Pas d’abonnement.'}, status=400)
            sub.status = SubscriptionStatus.SUSPENDED
            sub.save(update_fields=['status', 'updated_at'])
        elif action == 'activate_subscription':
            if not sub:
                return Response({'detail': 'Pas d’abonnement.'}, status=400)
            sub.status = SubscriptionStatus.ACTIVE
            if not sub.end_date or sub.end_date < timezone.now().date():
                sub.end_date = timezone.now().date() + timedelta(days=30)
            sub.save(update_fields=['status', 'end_date', 'updated_at'])
        elif action == 'extend_days':
            if not sub:
                return Response({'detail': 'Pas d’abonnement.'}, status=400)
            days = int(request.data.get('days') or 30)
            days = max(1, min(days, 365))
            base = sub.end_date or timezone.now().date()
            if base < timezone.now().date():
                base = timezone.now().date()
            sub.end_date = base + timedelta(days=days)
            if sub.status in (SubscriptionStatus.SUSPENDED, SubscriptionStatus.CANCELLED):
                sub.status = SubscriptionStatus.ACTIVE
            sub.save(update_fields=['end_date', 'status', 'updated_at'])
        elif action == 'set_plan':
            if not sub:
                return Response({'detail': 'Pas d’abonnement.'}, status=400)
            code = (request.data.get('plan_code') or '').strip()
            plan = SubscriptionPlan.objects.filter(code=code, is_active=True).first()
            if not plan:
                return Response({'detail': 'Pack introuvable.'}, status=400)
            months = int(request.data.get('months') or 1)
            months = 12 if months >= 12 else 1
            apply_plan_period(sub, plan, months=months)
            sub.status = SubscriptionStatus.ACTIVE
            sub.save()
        else:
            return Response({
                'detail': (
                    'Actions: activate, deactivate, suspend_subscription, '
                    'activate_subscription, extend_days, set_plan'
                ),
            }, status=400)

        return Response(_company_row(company))
