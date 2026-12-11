"""Envoi des notifications push vers les téléphones (service Expo Push)."""

import logging
import requests

from .models import PushDevice

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'
_BATCH = 100


def _is_expo_token(token: str) -> bool:
    return token.startswith('ExponentPushToken[') or token.startswith('ExpoPushToken[')


def _send(messages, tokens):
    for start in range(0, len(messages), _BATCH):
        chunk = messages[start:start + _BATCH]
        try:
            resp = requests.post(
                EXPO_PUSH_URL,
                json=chunk,
                headers={'Accept': 'application/json', 'Content-Type': 'application/json'},
                timeout=6,
            )
            tickets = resp.json().get('data', []) if resp.ok else []
        except Exception:  # réseau : on ne bloque jamais l'appelant
            logger.warning('Expo push: envoi impossible', exc_info=True)
            continue
        # Jetons invalides (application désinstallée…) : on les désactive.
        dead = [
            chunk[i]['to'] for i, t in enumerate(tickets)
            if isinstance(t, dict) and t.get('status') == 'error'
            and (t.get('details') or {}).get('error') == 'DeviceNotRegistered'
        ]
        if dead:
            PushDevice.objects.filter(token__in=dead).update(is_active=False)


# Canal Android des commandes et son : sonnerie de notification du téléphone.
# Doivent correspondre à l'app mobile (mobile/src/orders/push.ts).
ORDERS_CHANNEL = 'commandes_tel'
ORDERS_SOUND = 'default'


def send_push_to_users(users, *, title, body, data=None, channel=ORDERS_CHANNEL, badge=None, sound=ORDERS_SOUND):
    """Envoie une notification push à tous les téléphones actifs des utilisateurs.

    L'envoi est fait tout de suite (délai court) : sur l'hébergement Passenger, un fil
    d'exécution lancé après la réponse peut être interrompu et la notification perdue.
    """
    user_ids = [u.pk for u in users]
    if not user_ids:
        return
    tokens = list(
        PushDevice.objects.filter(user_id__in=user_ids, is_active=True)
        .values_list('token', flat=True)
    )
    tokens = [t for t in tokens if _is_expo_token(t)]
    if not tokens:
        return
    messages = [
        {
            'to': token,
            'title': title,
            'body': body,
            'data': data or {},
            'sound': sound or 'default',
            'priority': 'high',
            'channelId': channel,
            **({'badge': int(badge)} if badge is not None else {}),
        }
        for token in tokens
    ]
    _send(messages, tokens)
