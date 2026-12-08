"""Création et diffusion des notifications in-app."""

from accounts.models import User
from accounts.utils import user_has_permission

from .models import Notification, NotificationType

# Permission ventes (Commandes boutique / POS).
SALES_PERMISSION = 'GV'


def company_notification_recipients(company, *, permission=SALES_PERMISSION):
    """Utilisateurs actifs de l'entreprise qui doivent être alertés."""
    users = User.objects.filter(company=company, is_active=True)
    return [u for u in users if user_has_permission(u, permission)]


def create_notification(
    *,
    user,
    notification_type,
    title,
    message,
    data=None,
):
    return Notification.objects.create(
        user=user,
        notification_type=notification_type,
        title=title,
        message=message,
        data=data or {},
    )


def notify_users(users, *, notification_type, title, message, data=None):
    created = []
    payload = data or {}
    for user in users:
        created.append(
            create_notification(
                user=user,
                notification_type=notification_type,
                title=title,
                message=message,
                data=payload,
            )
        )
    return created


def notify_company(
    company,
    *,
    notification_type,
    title,
    message,
    data=None,
    permission=SALES_PERMISSION,
):
    recipients = company_notification_recipients(company, permission=permission)
    return notify_users(
        recipients,
        notification_type=notification_type,
        title=title,
        message=message,
        data=data,
    )


def notify_new_shop_order(order):
    """Alerte l'équipe quand une commande boutique arrive."""
    customer = f'{order.first_name} {order.last_name}'.strip() or order.phone or 'Client'
    title = 'Nouvelle commande boutique'
    message = (
        f'{order.reference} — {customer} · {order.total} F '
        f'({order.items.count()} article(s))'
    )
    data = {
        'order_id': order.id,
        'reference': order.reference,
        'link': f'/orders/{order.id}',
        'total': str(order.total),
        'status': order.status,
    }
    recipients = company_notification_recipients(order.company)
    created = notify_users(
        recipients,
        notification_type=NotificationType.SHOP_ORDER,
        title=title,
        message=message,
        data=data,
    )
    try:
        from .push import send_push_to_users
        from shops.models import ShopOrder
        # Pastille sur l'icône de l'app : nombre de commandes en attente de validation.
        pending = ShopOrder.objects.filter(company=order.company, status='pending').count()
        send_push_to_users(
            recipients,
            title=f'🛍️ {title}',
            body=message,
            data={**data, 'type': 'shop_order', 'pending': pending},
            badge=pending,
        )
    except Exception:
        pass
    return created


def notify_subscription_renewed(subscription, months: int):
    """Alerte l'équipe commerçant après un réabonnement payé ou appliqué."""
    from accounts.models import User

    plan_name = subscription.plan.name if getattr(subscription, 'plan_id', None) else 'Stokeya'
    end = subscription.end_date
    period = '1 an' if months >= 12 else ('1 mois' if months == 1 else f'{months} mois')
    title = 'Réabonnement confirmé'
    message = (
        f'Votre pack {plan_name} est renouvelé ({period}). '
        f'Valable jusqu’au {end}.'
    )
    created = []
    for user in User.objects.filter(company=subscription.company, is_active=True):
        created.append(
            create_notification(
                user=user,
                notification_type=NotificationType.SYSTEM,
                title=title,
                message=message,
                data={
                    'kind': 'subscription_renewed',
                    'link': '/subscription',
                    'end_date': str(end) if end else '',
                    'months': months,
                    'plan': plan_name,
                },
            )
        )
    return created
