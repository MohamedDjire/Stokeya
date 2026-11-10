"""Platform-wide analytics for Stokeya superusers."""
from __future__ import annotations

from datetime import datetime, time as dt_time, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.throttles import PublicTrackRateThrottle
from companies.models import Company, Subscription, SubscriptionStatus
from payments.models import CheckoutStatus, SubscriptionWaveCheckout

from .models import PlatformEvent

User = get_user_model()


class IsSuperUser(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_superuser)


def record_event(*, kind, path='', user=None, company=None, session_key='', meta=None):
    company = company or (getattr(user, 'company', None) if user else None)
    return PlatformEvent.objects.create(
        kind=kind,
        path=(path or '')[:255],
        user=user if getattr(user, 'is_authenticated', False) else None,
        company=company,
        session_key=(session_key or '')[:64],
        meta=meta or {},
    )


def _day_series(by_day, days=30):
    today = timezone.localdate()
    return [
        {
            'date': (today - timedelta(days=i)).isoformat(),
            'count': by_day.get((today - timedelta(days=i)).isoformat(), 0),
        }
        for i in range(days - 1, -1, -1)
    ]


def _series_by_kind(days=30):
    since = timezone.now() - timedelta(days=days)
    rows = (
        PlatformEvent.objects.filter(created_at__gte=since)
        .annotate(day=TruncDate('created_at'))
        .values('kind', 'day')
        .annotate(count=Count('id'))
    )
    buckets: dict[str, dict[str, int]] = {}
    for row in rows:
        if not row['day']:
            continue
        buckets.setdefault(row['kind'], {})[row['day'].isoformat()] = row['count']
    return {
        'page_views': _day_series(buckets.get(PlatformEvent.Kind.PAGE_VIEW, {}), days),
        'logins': _day_series(buckets.get(PlatformEvent.Kind.LOGIN, {}), days),
        'registrations': _day_series(buckets.get(PlatformEvent.Kind.REGISTER, {}), days),
        'shop_views': _day_series(buckets.get(PlatformEvent.Kind.SHOP_VIEW, {}), days),
    }


class PlatformTrackView(APIView):
    """Public beacon to record page / shop visits."""

    permission_classes = [AllowAny]
    throttle_classes = [PublicTrackRateThrottle]

    def post(self, request):
        user = request.user if getattr(request.user, 'is_authenticated', False) else None

        kind = (request.data.get('kind') or PlatformEvent.Kind.PAGE_VIEW).strip()
        allowed = {c.value for c in PlatformEvent.Kind}
        if kind not in allowed:
            kind = PlatformEvent.Kind.PAGE_VIEW
        # Clients must not spoof login/register via beacon — those are server-side only
        if kind in (PlatformEvent.Kind.LOGIN, PlatformEvent.Kind.REGISTER, PlatformEvent.Kind.LOGOUT):
            kind = PlatformEvent.Kind.PAGE_VIEW

        path = str(request.data.get('path') or '')[:255]
        session_key = str(request.data.get('session_key') or '')[:64]
        meta = request.data.get('meta') if isinstance(request.data.get('meta'), dict) else {}

        record_event(
            kind=kind,
            path=path,
            user=user,
            session_key=session_key,
            meta=meta,
        )
        return Response({'ok': True})


class PlatformOverviewView(APIView):
    permission_classes = [IsAuthenticated, IsSuperUser]

    def get(self, request):
        now = timezone.now()
        today = timezone.localdate()
        today_start = timezone.make_aware(datetime.combine(today, dt_time.min))
        week_ago = now - timedelta(days=7)
        month_ago = now - timedelta(days=30)
        month_start = timezone.make_aware(datetime(today.year, today.month, 1))

        companies_total = Company.objects.count()
        companies_active = Company.objects.filter(is_active=True).count()
        companies_week = Company.objects.filter(created_at__gte=week_ago).count()
        companies_month = Company.objects.filter(created_at__gte=month_ago).count()

        users_total = User.objects.count()
        users_active = User.objects.filter(is_active=True).count()
        users_week = User.objects.filter(date_joined__gte=week_ago).count()
        last_login_today = User.objects.filter(last_login__gte=today_start).count()
        last_login_week = User.objects.filter(last_login__gte=week_ago).count()

        event_agg = {
            row['kind']: row
            for row in PlatformEvent.objects.filter(created_at__gte=month_ago)
            .values('kind')
            .annotate(
                today=Count('id', filter=Q(created_at__gte=today_start)),
                week=Count('id', filter=Q(created_at__gte=week_ago)),
                month=Count('id'),
            )
        }
        page = event_agg.get(PlatformEvent.Kind.PAGE_VIEW, {})
        shop = event_agg.get(PlatformEvent.Kind.SHOP_VIEW, {})
        login_ev = event_agg.get(PlatformEvent.Kind.LOGIN, {})

        unique_sessions_week = (
            PlatformEvent.objects.filter(created_at__gte=week_ago)
            .exclude(session_key='')
            .values('session_key')
            .distinct()
            .count()
        )

        by_status = {
            row['status']: row['c']
            for row in Subscription.objects.values('status').annotate(c=Count('id'))
        }
        by_plan = [
            {'plan': row['plan__name'] or row['plan__code'] or '—', 'count': row['c']}
            for row in Subscription.objects.values('plan__name', 'plan__code')
            .annotate(c=Count('id'))
            .order_by('-c')
        ]
        expiring_soon = Subscription.objects.filter(
            status__in=[SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL],
            end_date__isnull=False,
            end_date__lte=today + timedelta(days=7),
            end_date__gte=today,
        ).count()
        expired = Subscription.objects.filter(end_date__lt=today).exclude(
            status=SubscriptionStatus.CANCELLED,
        ).count()

        paid = SubscriptionWaveCheckout.objects.filter(status=CheckoutStatus.COMPLETED)
        revenue_month = paid.filter(created_at__gte=month_start).aggregate(t=Sum('amount'))['t'] or Decimal('0')
        revenue_total = paid.aggregate(t=Sum('amount'))['t'] or Decimal('0')
        payments_week = paid.filter(created_at__gte=week_ago).count()
        payments_pending = SubscriptionWaveCheckout.objects.filter(
            status=CheckoutStatus.PENDING,
            created_at__gte=month_ago,
        ).count()

        recent_companies = list(
            Company.objects.order_by('-created_at')[:12].values(
                'id', 'name', 'email', 'slug', 'is_active', 'created_at',
            )
        )
        subs_map = {
            s.company_id: s
            for s in Subscription.objects.filter(
                company_id__in=[c['id'] for c in recent_companies],
            ).select_related('plan')
        }
        for c in recent_companies:
            c['created_at'] = c['created_at'].isoformat() if c['created_at'] else None
            sub = subs_map.get(c['id'])
            c['subscription_status'] = sub.status if sub else None
            c['plan'] = sub.plan.name if sub else None
            c['end_date'] = sub.end_date.isoformat() if sub and sub.end_date else None

        recent_logins = list(
            PlatformEvent.objects.filter(kind=PlatformEvent.Kind.LOGIN)
            .select_related('user', 'company')
            .order_by('-created_at')[:15]
        )
        recent_logins_data = [
            {
                'at': e.created_at.isoformat(),
                'email': e.user.email if e.user_id else None,
                'company': e.company.name if e.company_id else None,
            }
            for e in recent_logins
        ]

        top_paths = list(
            PlatformEvent.objects.filter(
                kind=PlatformEvent.Kind.PAGE_VIEW,
                created_at__gte=week_ago,
            )
            .exclude(path='')
            .values('path')
            .annotate(count=Count('id'))
            .order_by('-count')[:12]
        )
        series = _series_by_kind()

        return Response({
            'generated_at': now.isoformat(),
            'companies': {
                'total': companies_total,
                'active': companies_active,
                'new_week': companies_week,
                'new_month': companies_month,
            },
            'users': {
                'total': users_total,
                'active': users_active,
                'new_week': users_week,
                'logins_today': max(login_ev.get('today') or 0, last_login_today),
                'logins_week': max(login_ev.get('week') or 0, last_login_week),
            },
            'traffic': {
                'page_views_today': page.get('today') or 0,
                'page_views_week': page.get('week') or 0,
                'page_views_month': page.get('month') or 0,
                'shop_views_today': shop.get('today') or 0,
                'shop_views_week': shop.get('week') or 0,
                'unique_sessions_week': unique_sessions_week,
            },
            'subscriptions': {
                'by_status': {
                    'active': by_status.get(SubscriptionStatus.ACTIVE, 0),
                    'trial': by_status.get(SubscriptionStatus.TRIAL, 0),
                    'suspended': by_status.get(SubscriptionStatus.SUSPENDED, 0),
                    'cancelled': by_status.get(SubscriptionStatus.CANCELLED, 0),
                },
                'by_plan': by_plan,
                'expiring_soon': expiring_soon,
                'expired': expired,
            },
            'payments': {
                'revenue_month': str(revenue_month),
                'revenue_total': str(revenue_total),
                'completed_week': payments_week,
                'pending_month': payments_pending,
            },
            'series': series,
            'recent_companies': recent_companies,
            'recent_logins': recent_logins_data,
            'top_paths': top_paths,
        })
