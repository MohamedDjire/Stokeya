"""Helpers abonnement : reconduction cumulative, alertes d'échéance, tarifs."""

from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from django.utils import timezone

from .models import BillingCycle, SubscriptionStatus

# Seuils de rappel (jours restants)
EXPIRY_THRESHOLDS = (15, 7, 3)
EXPIRY_WARNING_DAYS = 15  # bandeau / expiring_soon

# Grâce post-expiration (libellé access_level uniquement).
# Toute mutation métier est bloquée dès que is_valid() est faux.
GRACE_READONLY_DAYS = 7
GRACE_SALES_BLOCK_DAYS = 7
GRACE_SUSPEND_DAYS = 15

SUBSCRIPTION_EXPIRED_MESSAGE = (
    "Votre abonnement a expiré. Vous pouvez consulter vos données, "
    "mais vous ne pouvez plus encaisser, vendre, ajouter, retirer ni transférer. "
    "Renouvelez votre abonnement pour continuer — vos données sont conservées."
)


def company_writes_allowed(company) -> bool:
    sub = getattr(company, 'subscription', None) if company is not None else None
    return bool(sub and sub.is_valid())


def period_days(billing_cycle: str) -> int:
    if billing_cycle in (BillingCycle.ANNUAL, 'annual'):
        return 365
    return 30


def months_to_days(months: int) -> int:
    months = int(months or 1)
    if months >= 12:
        return 365
    return months * 30


def normalize_months(months: Optional[int] = None, billing_cycle: str = 'monthly') -> int:
    """Uniquement 1 mois ou 1 an."""
    try:
        value = int(months) if months is not None else (12 if billing_cycle in (BillingCycle.ANNUAL, 'annual') else 1)
    except (TypeError, ValueError):
        value = 1
    return 12 if value >= 12 else 1


def price_for_months(plan, months: int) -> Decimal:
    """Montant TTC pack : mensuel plein tarif, annuel avec remise (−2 mois)."""
    months = normalize_months(months)
    monthly = Decimal(str(plan.price or 0))
    annual = Decimal(str(plan.price_annual or 0))

    if months >= 12:
        if annual > 0:
            return annual.quantize(Decimal('1'), rounding=ROUND_HALF_UP)
        return (monthly * 10).quantize(Decimal('1'), rounding=ROUND_HALF_UP)  # −2 mois

    return monthly.quantize(Decimal('1'), rounding=ROUND_HALF_UP)


def discount_label(months: int) -> str:
    months = normalize_months(months)
    if months >= 12:
        return 'Économisez 2 mois'
    return ''


def days_remaining(subscription) -> Optional[int]:
    if not subscription.end_date:
        return None
    today = timezone.now().date()
    return (subscription.end_date - today).days


def grace_day(subscription) -> int:
    """Jours depuis expiration (0 si encore actif ou pas de date)."""
    remaining = days_remaining(subscription)
    if remaining is None or remaining >= 0:
        return 0
    return abs(remaining)


def access_level(subscription) -> str:
    """full | readonly | sales_blocked | suspended (calculé)."""
    if subscription.status == SubscriptionStatus.SUSPENDED:
        return 'suspended'
    if subscription.status == SubscriptionStatus.CANCELLED:
        return 'suspended'

    remaining = days_remaining(subscription)
    if remaining is None:
        return 'full'
    if remaining >= 0:
        return 'full'

    days_expired = abs(remaining)
    if days_expired >= GRACE_SUSPEND_DAYS:
        return 'suspended'
    if days_expired >= GRACE_SALES_BLOCK_DAYS:
        return 'sales_blocked'
    return 'readonly'


def is_expiring_soon(subscription, within_days=EXPIRY_WARNING_DAYS) -> bool:
    remaining = days_remaining(subscription)
    if remaining is None:
        return False
    return 0 <= remaining <= within_days


def display_status(subscription) -> str:
    """Statut métier pour l'UI."""
    if subscription.status == SubscriptionStatus.SUSPENDED:
        return 'suspended'
    if subscription.status == SubscriptionStatus.CANCELLED:
        return 'cancelled'
    if subscription.status == SubscriptionStatus.TRIAL and subscription.is_valid():
        return 'trial'

    remaining = days_remaining(subscription)
    if remaining is not None and remaining < 0:
        level = access_level(subscription)
        if level == 'suspended':
            return 'suspended'
        return 'expired'
    if is_expiring_soon(subscription, within_days=7):
        return 'expiring_soon'
    if subscription.is_valid():
        return 'active'
    return 'expired'


def apply_plan_period(subscription, plan, billing_cycle: str = 'monthly', months: int = None):
    """Applique un pack et prolonge la période (additionne au reste éventuel).

    months: 1 ou 12. Si None, dérivé du billing_cycle.
    """
    today = timezone.now().date()
    months = normalize_months(months, billing_cycle)

    duration = months_to_days(months)

    if subscription.end_date and subscription.end_date > today:
        base = subscription.end_date
    else:
        base = today
        subscription.start_date = today

    subscription.plan = plan
    subscription.billing_cycle = (
        BillingCycle.ANNUAL if months >= 12 else BillingCycle.MONTHLY
    )
    subscription.status = SubscriptionStatus.ACTIVE
    subscription.end_date = base + timedelta(days=duration)
    subscription.save()
    _sync_online_shop_for_plan(subscription.company, plan)
    try:
        from notifications.services import notify_subscription_renewed
        notify_subscription_renewed(subscription, months)
    except Exception:
        pass
    return subscription


def _sync_online_shop_for_plan(company, plan):
    """Ferme la boutique en ligne si le pack ne l'inclut pas (ex. Starter 3 000 F)."""
    from companies.plans import FEATURE_ONLINE_SHOP
    if plan.has_feature(FEATURE_ONLINE_SHOP):
        return
    try:
        from shops.models import OnlineShop
        OnlineShop.objects.filter(company=company, enabled=True).update(enabled=False)
    except Exception:
        pass


def _expiry_message(subscription, remaining: int):
    plan_name = subscription.plan.name
    end = subscription.end_date
    if remaining < 0:
        return (
            'Abonnement expiré',
            f'Votre pack {plan_name} a expiré le {end}. '
            'Renouvelez maintenant pour continuer sans perdre vos données.',
            'expired',
        )
    if remaining <= 3:
        return (
            'Attention — expiration imminente',
            f'Votre abonnement {plan_name} expire dans {remaining} jour(s) (le {end}).',
            'day_3',
        )
    if remaining <= 7:
        return (
            'Plus que 7 jours',
            f'Plus que {remaining} jour(s) avant expiration de {plan_name} (le {end}).',
            'day_7',
        )
    # 8–15
    return (
        'Abonnement bientôt terminé',
        f'Votre abonnement expire dans {remaining} jour(s) (le {end}).',
        'day_15',
    )


def ensure_expiry_notifications(subscription):
    """Notifs 15 / 7 / 3 jours et expiré (1× / jour / seuil)."""
    remaining = days_remaining(subscription)
    if remaining is None:
        return
    if remaining > EXPIRY_WARNING_DAYS:
        return

    from accounts.models import User
    from notifications.models import Notification, NotificationType
    from notifications.services import create_notification

    today = timezone.now().date()
    title, message, threshold_key = _expiry_message(subscription, remaining)

    recipients = User.objects.filter(company=subscription.company, is_active=True)
    for user in recipients:
        already = Notification.objects.filter(
            user=user,
            notification_type=NotificationType.SYSTEM,
            data__kind='subscription_expiry',
            data__threshold=threshold_key,
            created_at__date=today,
        ).exists()
        if already:
            continue
        create_notification(
            user=user,
            notification_type=NotificationType.SYSTEM,
            title=title,
            message=message,
            data={
                'kind': 'subscription_expiry',
                'threshold': threshold_key,
                'link': '/subscription',
                'days_remaining': remaining,
                'end_date': str(subscription.end_date),
            },
        )


def ensure_stock_alert_notifications(company, summary):
    """Notif résumé stock (1× / jour) s'il y a des alertes."""
    count = summary.get('count') or 0
    if count <= 0:
        return

    from notifications.models import Notification, NotificationType
    from notifications.services import company_notification_recipients, create_notification

    today = timezone.now().date()
    low = summary.get('low_stock') or 0
    out = summary.get('out_of_stock') or 0
    title = 'Alertes stock'
    message = (
        f'{count} produit(s) à surveiller : {out} rupture(s), {low} stock(s) faible(s).'
    )

    for user in company_notification_recipients(company, permission='GS'):
        already = Notification.objects.filter(
            user=user,
            notification_type=NotificationType.LOW_STOCK,
            data__kind='stock_alerts_summary',
            created_at__date=today,
        ).exists()
        if already:
            continue
        create_notification(
            user=user,
            notification_type=NotificationType.LOW_STOCK,
            title=title,
            message=message,
            data={
                'kind': 'stock_alerts_summary',
                'link': '/stock',
                'count': count,
                'low_stock': low,
                'out_of_stock': out,
            },
        )


def renewal_options(plan):
    """Options mensuel / annuel pour l'UI (remise uniquement sur 1 an)."""
    options = []
    for months, label in ((1, '1 mois'), (12, '1 an')):
        options.append({
            'months': months,
            'label': label,
            'amount': str(price_for_months(plan, months)),
            'discount_label': discount_label(months),
        })
    return options
