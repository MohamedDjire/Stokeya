"""SasPay : checkout hébergé et confirmation d'abonnement.

La clé secrète ne sort jamais de Django. Un paiement n'active un pack
qu'après vérification du montant et du statut auprès de l'API SasPay.
"""
import hashlib
import hmac
import json
import logging
import time
import uuid
from datetime import timedelta
from decimal import Decimal, InvalidOperation, ROUND_CEILING, ROUND_HALF_UP
from urllib.parse import quote, urlparse

import requests
from django.conf import settings
from django.utils import timezone

from sales.models import PaymentStatus

from .models import (
    CheckoutStatus,
    PaymentProvider,
    SubscriptionWaveCheckout,
    WaveCheckout,
    WaveWebhookEvent,
)
from .saspay_methods import (
    PAGE_NETWORKS,
    build_groups,
    international_phone,
    normalize_country,
)
from .wave_service import PaymentError, mark_checkout_completed

logger = logging.getLogger(__name__)

REF_MARKER = 'STOKEYA:'
SUCCESS_STATUSES = {'SUCCESS', 'PAID', 'COMPLETED'}
FAIL_STATUSES = {'FAILED', 'CANCELLED', 'CANCELED', 'EXPIRED'}
WEBHOOK_TOLERANCE_SECONDS = 300
# Tarif mobile money CI le plus courant : évite d'attendre /pricing/my-rates/ à chaque paiement.
_HOSTED_FALLBACK_PERCENT = Decimal('3.75')
_RATES_TTL_SECONDS = 1800
_rates_cache: dict = {'at': 0.0, 'rows': None}


class SasPaySignatureError(PaymentError):
    pass


def _money(value) -> Decimal:
    try:
        return Decimal(str(value if value is not None else '0')).quantize(Decimal('0.01'))
    except (InvalidOperation, ValueError):
        return Decimal('0.00')


def _api_base() -> str:
    return (settings.SASPAY_API_URL or 'https://api.saspay.me/api/v1').rstrip('/')


def _headers() -> dict:
    key = (settings.SASPAY_SECRET_KEY or '').strip()
    if not key:
        raise PaymentError('SASPAY_SECRET_KEY non configurée.')
    return {
        'Authorization': f'Bearer {key}',
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }


def _unwrap(payload):
    """L'API renvoie souvent { data: { id, checkout_url, ... } }."""
    if not isinstance(payload, dict):
        return {}
    data = payload.get('data')
    if isinstance(data, dict) and data:
        return data
    return payload


def _checkout_url(remote: dict) -> str:
    if not isinstance(remote, dict):
        return ''
    for key in ('checkout_url', 'payment_url', 'launch_url', 'url'):
        value = remote.get(key)
        if isinstance(value, str) and value.startswith('http'):
            return value
    return ''


def _request(method: str, path: str, body=None, extra_headers=None, timeout: float = 20) -> dict:
    url = f'{_api_base()}{path}'
    headers = _headers()
    if extra_headers:
        headers.update(extra_headers)
    try:
        response = requests.request(
            method,
            url,
            headers=headers,
            json=body,
            timeout=timeout,
        )
    except requests.RequestException as exc:
        logger.warning('SasPay injoignable: %s', exc.__class__.__name__)
        raise PaymentError('SasPay est momentanément injoignable.') from exc

    try:
        payload = response.json()
    except ValueError:
        payload = {}

    if response.status_code >= 400:
        message = _error_message(payload, response.status_code)
        logger.info('SasPay %s %s -> %s %s', method, path, response.status_code, message)
        raise PaymentError(message)
    return _unwrap(payload)


def _error_message(payload, status_code: int) -> str:
    if isinstance(payload, dict):
        error = payload.get('error')
        if isinstance(error, dict) and error.get('message'):
            return str(error['message'])
        if payload.get('message'):
            return str(payload['message'])
    return f'SasPay a refusé la requête ({status_code}).'


def _country_code(company) -> str:
    raw = (getattr(company, 'country', '') or '').strip().upper()
    if len(raw) == 2 and raw.isalpha():
        return raw
    return (settings.SASPAY_DEFAULT_COUNTRY or 'SN').strip().upper()[:2] or 'SN'


def _customer(user, company):
    email = (getattr(user, 'email', '') or getattr(company, 'email', '') or '').strip()
    if not email:
        raise PaymentError('Un e-mail est requis pour payer avec SasPay.')
    name = ''
    if user is not None and hasattr(user, 'get_full_name'):
        name = (user.get_full_name() or '').strip()
    if not name:
        name = (getattr(company, 'name', '') or 'Client STOKEYA').strip()
    return email, name


def _as_list(payload) -> list:
    if isinstance(payload, list):
        return payload
    if not isinstance(payload, dict):
        return []
    for key in ('results', 'data', 'countries', 'networks'):
        value = payload.get(key)
        if isinstance(value, list):
            return value
    return []


def _public_get(path: str) -> dict | list:
    url = f'{_api_base()}{path}'
    headers = {'Accept': 'application/json'}
    key = (getattr(settings, 'SASPAY_SECRET_KEY', '') or '').strip()
    if key:
        headers['Authorization'] = f'Bearer {key}'
    try:
        response = requests.get(url, headers=headers, timeout=15)
    except requests.RequestException:
        return {}
    if response.status_code >= 400:
        return {}
    try:
        return response.json()
    except ValueError:
        return {}


def _country_ids() -> dict:
    raw = _public_get('/countries/')
    rows = raw if isinstance(raw, list) else _as_list(_unwrap(raw) if isinstance(raw, dict) else raw)
    if not rows and isinstance(raw, dict):
        rows = _as_list(raw)
    mapping = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        code = str(row.get('code') or row.get('iso') or '').upper()
        if code and row.get('id'):
            mapping[str(row['id'])] = code
    return mapping


def _live_mobile(country_code: str):
    """Réseaux mobile money actifs du pays, lus chez SasPay. None si l'API ne répond pas."""
    if not (getattr(settings, 'SASPAY_SECRET_KEY', '') or '').strip():
        return None
    id_to_iso = _country_ids()
    found = []
    seen = set()
    for page in range(1, 8):
        raw = _public_get(f'/networks/?page={page}&page_size=100')
        rows = raw if isinstance(raw, list) else _as_list(_unwrap(raw) if isinstance(raw, dict) else raw)
        if not rows and isinstance(raw, dict):
            rows = _as_list(raw)
        if not rows:
            break
        for row in rows:
            if not isinstance(row, dict) or row.get('is_active') is False:
                continue
            code = str(row.get('code') or '')
            if not code or code in seen or code in ('card', 'crypto'):
                continue
            country = row.get('country')
            iso = ''
            if isinstance(country, dict):
                iso = str(country.get('code') or country.get('iso') or '').upper()
            elif isinstance(country, str) and len(country) == 2:
                iso = country.upper()
            else:
                iso = id_to_iso.get(str(country), '')
            if iso != country_code:
                continue
            seen.add(code)
            found.append((code, str(row.get('name') or code)))
        if isinstance(raw, dict) and not raw.get('next'):
            break
    return found or None


def _live_global_payin():
    """Carte / crypto réellement routés sur le compte. La carte n'est pas toujours active."""
    found = []
    rows = _my_rates_rows(allow_fetch=True)
    if not isinstance(rows, list):
        return found
    for row in rows:
        if not isinstance(row, dict):
            continue
        code = str(row.get('network_code') or '')
        payin = row.get('payin') or {}
        if code not in ('card', 'crypto') or not payin.get('available'):
            continue
        found.append((code, str(row.get('network_name') or code)))
    return found


def list_payment_methods(company, requested_country: str = '') -> dict:
    country = normalize_country(requested_country) or _country_code(company)
    try:
        live = _live_mobile(country)
    except Exception:
        logger.exception('Catalogue SasPay indisponible')
        live = None
    extras = _live_global_payin()
    return build_groups(country, live, extras)


def _instruction_text(value) -> str:
    if isinstance(value, list):
        return ' '.join(str(item).strip() for item in value if str(item).strip())
    if isinstance(value, str):
        return value.strip()
    return ''


def _instructions_failed(text: str) -> bool:
    lowered = (text or '').lower()
    return 'erreur est survenue' in lowered or 'an error occurred' in lowered


def _return_url_is_public(url: str) -> bool:
    """Wave refuse une URL de retour locale : la page de paiement ne s'ouvre pas."""
    parsed = urlparse((url or '').strip())
    host = (parsed.hostname or '').lower()
    if parsed.scheme != 'https' or not host:
        return False
    if host in {'localhost', '127.0.0.1', '0.0.0.0', '::1'} or host.endswith('.local'):
        return False
    return True


def _return_url(client_reference: str) -> str:
    base = (settings.SASPAY_RETURN_URL or settings.WAVE_SUCCESS_URL or '').strip()
    if not _return_url_is_public(base):
        return ''
    sep = '&' if '?' in base else '?'
    return f'{base}{sep}ref={quote(client_reference, safe="")}'


def _split_name(name: str, company) -> tuple[str, str]:
    parts = [part for part in (name or '').split() if part]
    first = parts[0] if parts else 'Client'
    last = ' '.join(parts[1:]) if len(parts) > 1 else (getattr(company, 'name', '') or 'STOKEYA')
    return first[:60], last[:60]


def _allowed_network(company, network: str, country: str = '') -> str:
    network = (network or '').strip()
    catalog = list_payment_methods(company, country)
    codes = {
        method['code']
        for group in catalog['groups']
        for method in group['methods']
    }
    if network not in codes:
        raise PaymentError('Ce moyen de paiement n’est pas disponible pour votre pays.')
    return catalog['country']


def _my_rates_rows(*, allow_fetch: bool = True):
    """Tarifs SasPay en mémoire (~30 min) pour ne pas ralentir chaque paiement."""
    now = time.monotonic()
    cached = _rates_cache.get('rows')
    age = now - float(_rates_cache.get('at') or 0)
    if cached is not None and age < _RATES_TTL_SECONDS:
        return cached
    if not allow_fetch:
        return cached
    url = f'{_api_base()}/pricing/my-rates/'
    try:
        response = requests.get(url, headers=_headers(), timeout=4)
        payload = response.json() if response.status_code < 400 else {}
    except (requests.RequestException, ValueError):
        logger.warning('SasPay tarifs indisponibles, cache ou tarif de secours.')
        return cached
    data = _unwrap(payload) if isinstance(payload, dict) else {}
    rows = data.get('data') if isinstance(data, dict) else None
    if not isinstance(rows, list):
        rows = payload.get('data') if isinstance(payload, dict) else None
    if isinstance(rows, list):
        _rates_cache['rows'] = rows
        _rates_cache['at'] = now
        return rows
    return cached


def _network_payin(network: str):
    rows = _my_rates_rows()
    if not isinstance(rows, list):
        return None
    for row in rows:
        if row.get('network_code') != network:
            continue
        payin = row.get('payin') or {}
        tiers = payin.get('tiers') or []
        tier = tiers[0] if tiers else {}
        return {
            'percent': Decimal(str(tier.get('percent') or '0')),
            'fixed': Decimal(str(tier.get('fixed') or '0')),
            'mode': str(tier.get('fee_charge_mode') or 'ADD_ON').upper(),
        }
    return None


def _fee_xof(amount: Decimal, percent: Decimal, fixed: Decimal) -> Decimal:
    """SasPay arrondit au franc supérieur la part passerelle et la part plateforme."""
    gateway_percent = percent * Decimal('0.6')
    platform_percent = percent - gateway_percent

    def component(rate: Decimal) -> Decimal:
        raw = amount * rate / Decimal('100')
        return raw.quantize(Decimal('1'), rounding=ROUND_CEILING)

    extra = fixed.quantize(Decimal('1'), rounding=ROUND_CEILING) if fixed else Decimal('0')
    return component(gateway_percent) + component(platform_percent) + extra


def _net_amount(customer_amount: Decimal, percent: Decimal, fixed: Decimal) -> Decimal:
    """Montant à envoyer pour que le client soit débité exactement du prix affiché."""
    target = customer_amount.quantize(Decimal('1'), rounding=ROUND_HALF_UP)
    if percent > 0:
        guess = (target - fixed) / (Decimal(1) + percent / Decimal('100'))
        start = int(guess.quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    else:
        start = int(target - fixed)
    for delta in range(-3, 40):
        candidate = Decimal(start - delta)
        if candidate <= 0:
            continue
        if candidate + _fee_xof(candidate, percent, fixed) == target:
            return candidate.quantize(Decimal('0.01'))
    return customer_amount.quantize(Decimal('0.01'))


def _debited(payload) -> Decimal | None:
    if not isinstance(payload, dict):
        return None
    amounts = payload.get('amounts')
    if isinstance(amounts, dict) and amounts.get('charged') not in (None, ''):
        return _money(amounts.get('charged'))
    if payload.get('debited_amount') not in (None, ''):
        return _money(payload.get('debited_amount'))
    return None


def _provider_amount(customer_amount: Decimal, network: str) -> tuple[Decimal, str]:
    """Le client paie le prix affiché. Les frais sont déduits de ce que le marchand reçoit."""
    customer_amount = _money(customer_amount)
    if network in ('card', 'crypto'):
        return customer_amount, 'DEDUCTED'
    info = _network_payin(network)
    if not info or info['mode'] == 'DEDUCTED' or (info['percent'] <= 0 and info['fixed'] <= 0):
        return customer_amount, 'DEDUCTED'
    net = _net_amount(customer_amount, info['percent'], info['fixed'])
    if net <= 0 or net >= customer_amount:
        return customer_amount, 'DEDUCTED'
    return net, 'ADD_ON'


def _hosted_provider_amount(customer_amount: Decimal, country: str) -> tuple[Decimal, str]:
    """Sur la page hébergée le réseau n'est pas encore choisi : on part du tarif le plus haut
    du pays pour que le total payé par le client ne dépasse jamais le prix affiché."""
    customer_amount = _money(customer_amount)
    country = (country or 'CI').upper()
    # Cache seulement : ne bloque pas le clic sur un nouvel appel tarifs.
    rows = _my_rates_rows(allow_fetch=False)
    best_percent = Decimal('0')
    best_fixed = Decimal('0')
    if isinstance(rows, list):
        for row in rows:
            if not isinstance(row, dict):
                continue
            if str(row.get('country_code') or '').upper() != country:
                continue
            code = str(row.get('network_code') or '')
            if code in ('card', 'crypto'):
                continue
            payin = row.get('payin') or {}
            if not payin.get('available'):
                continue
            tiers = payin.get('tiers') or []
            tier = tiers[0] if tiers else {}
            percent = Decimal(str(tier.get('percent') or '0'))
            fixed = Decimal(str(tier.get('fixed') or '0'))
            if percent > best_percent or (percent == best_percent and fixed > best_fixed):
                best_percent = percent
                best_fixed = fixed
    if best_percent <= 0 and best_fixed <= 0:
        best_percent = _HOSTED_FALLBACK_PERCENT
        best_fixed = Decimal('0')
    net = _net_amount(customer_amount, best_percent, best_fixed)
    if net <= 0 or net >= customer_amount:
        return customer_amount, 'DEDUCTED'
    return net, 'ADD_ON'


def _submit_softpay(body: dict) -> dict:
    remote = _request(
        'POST',
        '/payments/softpay/',
        body,
        extra_headers={'Idempotency-Key': str(uuid.uuid4())},
    )
    remote['checkout_url'] = _checkout_url(remote)
    if (
        body.get('return_url')
        and not remote['checkout_url']
        and _instructions_failed(_instruction_text(remote.get('instructions')))
    ):
        logger.info('SasPay softpay sans page de paiement, nouvel essai sans URL de retour')
        retry = dict(body)
        retry.pop('return_url', None)
        remote = _request(
            'POST',
            '/payments/softpay/',
            retry,
            extra_headers={'Idempotency-Key': str(uuid.uuid4())},
        )
        remote['checkout_url'] = _checkout_url(remote)
    return remote


def _stored_payment(payment_id: str) -> dict:
    """Lit la transaction enregistrée, sans redemander au réseau.

    GET /payments/{id}/verify/ relance le réseau. Sur MTN, cet appel dans les
    premières secondes répond « Transaction Found » et SasPay passe le paiement
    en FAILED avant que le SMS n'arrive.
    """
    return _request('GET', f'/transactions/{payment_id}/')


def _charged_amount(payment_id: str) -> Decimal | None:
    """Montant débité en XOF. La carte est convertie en USD : on ne la compare pas au prix FCFA."""
    try:
        stored = _stored_payment(payment_id)
    except PaymentError:
        return None
    currency = str(stored.get('currency') or '').upper()
    if currency and currency not in ('XOF', 'FCFA'):
        return None
    return _debited(stored)


def _hosted_checkout(*, amount, description, country, email, name, phone, client_reference, metadata, return_url):
    """Page de paiement unique : le client choisit Wave, MTN, Orange, Moov, Djamo ou carte."""
    customer_amount = _money(amount)
    provider_amount, fee_mode = _hosted_provider_amount(customer_amount, country)
    body = {
        'amount': f'{provider_amount:.2f}',
        'currency': 'XOF',
        'country': country,
        'description': description[:240],
        'customer_email': email,
        'customer_name': (name or 'Client STOKEYA')[:120],
        'customer_phone': phone or '',
        'fee_charge_mode': fee_mode,
        'metadata': {**(metadata or {}), 'client_reference': client_reference},
    }
    if return_url:
        body['return_url'] = return_url
    remote = _request('POST', '/checkout-sessions/', body, timeout=12)
    remote['checkout_url'] = _checkout_url(remote)
    remote['instructions'] = ''
    remote['mode'] = 'checkout'
    remote['id'] = str(remote.get('id') or '')
    remote['provider_amount'] = f'{provider_amount:.2f}'
    remote['customer_amount'] = f'{customer_amount:.2f}'
    if not remote.get('checkout_url'):
        raise PaymentError('La page de paiement n’a pas pu s’ouvrir. Réessayez dans un instant.')
    return remote


def _start_hosted(*, amount, description, country, email, name, phone, client_reference, metadata, company):
    country = normalize_country(country) or _country_code(company)
    raw_phone = (phone or getattr(company, 'phone', '') or '').strip()
    try:
        phone = international_phone(raw_phone, country) if raw_phone else ''
    except ValueError:
        phone = ''
    return_url = _return_url(client_reference)
    if not return_url:
        return_url = (
            'https://stokeya.com/payment/success'
            f'?ref={quote(client_reference, safe="")}'
        )
    first_name, last_name = _split_name(name, company)
    return _hosted_checkout(
        amount=amount,
        description=description,
        country=country,
        email=email,
        name=f'{first_name} {last_name}',
        phone=phone,
        client_reference=client_reference,
        metadata=metadata,
        return_url=return_url,
    )


def _start_softpay(*, amount, description, country, email, name, phone, network, client_reference, metadata, company, otp=''):
    country = _allowed_network(company, network, country)
    raw_phone = (phone or getattr(company, 'phone', '') or '').strip()
    if network in ('card', 'crypto'):
        try:
            phone = international_phone(raw_phone, country) if raw_phone else ''
        except ValueError:
            phone = ''
    else:
        try:
            phone = international_phone(raw_phone, country)
        except ValueError as exc:
            raise PaymentError(str(exc)) from exc
    if network not in ('card', 'crypto') and not phone:
        raise PaymentError('Indiquez le numéro mobile qui va payer.')
    if not phone:
        phone = '+2250700000000'
    first_name, last_name = _split_name(name, company)
    return_url = _return_url(client_reference)
    if not return_url and network in PAGE_NETWORKS:
        return_url = (
            'https://stokeya.com/payment/success'
            f'?ref={quote(client_reference, safe="")}'
        )
    customer_amount = _money(amount)
    if network == 'card':
        remote = _hosted_checkout(
            amount=customer_amount,
            description=description,
            country=country,
            email=email,
            name=f'{first_name} {last_name}',
            phone=phone,
            client_reference=client_reference,
            metadata=metadata,
            return_url=return_url,
        )
        remote['provider_amount'] = f'{customer_amount:.2f}'
        remote['customer_amount'] = f'{customer_amount:.2f}'
        if not remote.get('checkout_url'):
            raise PaymentError('La page de paiement n’a pas pu s’ouvrir. Réessayez dans un instant.')
        return remote
    provider_amount, fee_mode = _provider_amount(customer_amount, network)
    body = {
        'amount': f'{provider_amount:.2f}',
        'currency': 'XOF',
        'country': country,
        'network': network,
        'description': description[:240],
        'fee_charge_mode': fee_mode,
        'customer': {
            'email': email,
            'first_name': first_name,
            'last_name': last_name,
            'phone': phone,
        },
        'metadata': {**metadata, 'network': network},
        **({'otp': otp} if otp else {}),
    }
    if return_url:
        body['return_url'] = return_url
    remote = _submit_softpay(body)
    payment_id = str(remote.get('id') or '')
    charged = _charged_amount(payment_id) if payment_id else None
    if charged is not None and charged != customer_amount:
        adjusted = _money(provider_amount - (charged - customer_amount))
        if adjusted <= 0:
            raise PaymentError('Le montant à payer ne correspond pas au prix affiché.')
        body['amount'] = f'{adjusted:.2f}'
        body['fee_charge_mode'] = 'ADD_ON'
        provider_amount = adjusted
        remote = _submit_softpay(body)
        payment_id = str(remote.get('id') or '')
        charged = _charged_amount(payment_id) if payment_id else None
        if charged is not None and charged != customer_amount:
            raise PaymentError('Le montant à payer ne correspond pas au prix affiché.')
    if not payment_id:
        raise PaymentError('Le paiement n’a pas pu être créé.')
    remote['id'] = payment_id
    remote['provider_amount'] = f'{provider_amount:.2f}'
    remote['customer_amount'] = f'{customer_amount:.2f}'
    remote['instructions'] = _instruction_text(remote.get('instructions'))
    needs_page = network in PAGE_NETWORKS or _instructions_failed(remote['instructions'])
    if needs_page and not remote.get('checkout_url'):
        remote = _hosted_checkout(
            amount=customer_amount,
            description=description,
            country=country,
            email=email,
            name=f'{first_name} {last_name}',
            phone=phone,
            client_reference=client_reference,
            metadata=metadata,
            return_url=return_url,
        )
        remote['provider_amount'] = f'{customer_amount:.2f}'
        remote['customer_amount'] = f'{customer_amount:.2f}'
        if not remote.get('checkout_url'):
            raise PaymentError('La page de paiement n’a pas pu s’ouvrir. Réessayez dans un instant.')
    return remote


def create_subscription_session(*, company, plan, user, billing_cycle='monthly', months=1, network='', phone='', otp='', country=''):
    from companies.subscription_service import normalize_months, price_for_months

    months = normalize_months(months, billing_cycle)

    amount = price_for_months(plan, months)
    if amount <= 0:
        raise PaymentError('Ce pack ne nécessite pas de paiement.')

    cycle = 'annual' if months >= 12 else 'monthly'
    client_reference = (
        f'SUB-{company.id}-{plan.code}-{months}m-'
        f'{timezone.now().strftime("%Y%m%d%H%M%S")}'
    )
    email, name = _customer(user, company)
    description = f'Abonnement STOKEYA {plan.name} {REF_MARKER}{client_reference}'
    remote = _start_hosted(
        amount=amount,
        description=description,
        country=country or _country_code(company),
        email=email,
        name=name,
        phone=phone or getattr(user, 'phone', ''),
        client_reference=client_reference,
        company=company,
        metadata={
            'client_reference': client_reference,
            'company_id': company.id,
            'plan_code': plan.code,
            'months': months,
            'kind': 'subscription',
            'network': network or 'hosted',
        },
    )
    return SubscriptionWaveCheckout.objects.create(
        company=company,
        plan=plan,
        billing_cycle=cycle,
        months=months,
        provider=PaymentProvider.SASPAY,
        session_id=remote['id'][:100],
        client_reference=client_reference[:100],
        amount=amount,
        currency='XOF',
        wave_launch_url=remote['checkout_url'],
        raw_response={
            'id': remote['id'],
            'mode': remote.get('mode') or 'checkout',
            'network': network or 'hosted',
            'transaction_id': remote['id'],
            'status': remote.get('status') or 'PENDING',
            'checkout_url': remote.get('checkout_url') or '',
            'instructions': remote.get('instructions') or '',
            'provider_amount': remote.get('provider_amount') or '',
            'customer_amount': remote.get('customer_amount') or '',
        },
    )


def create_sale_session(*, sale, user, network='', phone='', otp='', country=''):
    amount = Decimal(sale.total)
    if amount <= 0:
        raise PaymentError('Montant invalide.')

    client_reference = f'SALE-{sale.id}-{timezone.now().strftime("%Y%m%d%H%M%S")}'
    email, name = _customer(user, sale.company)
    customer = getattr(sale, 'customer', None)
    if customer is not None and getattr(customer, 'email', ''):
        email = customer.email
    if customer is not None and getattr(customer, 'name', ''):
        name = customer.name
    description = f'Vente STOKEYA {sale.reference} {REF_MARKER}{client_reference}'
    remote = _start_hosted(
        amount=amount,
        description=description,
        country=country or _country_code(sale.company),
        email=email,
        name=name,
        phone=phone or getattr(user, 'phone', ''),
        client_reference=client_reference,
        company=sale.company,
        metadata={
            'client_reference': client_reference,
            'company_id': sale.company_id,
            'sale_id': sale.id,
            'sale_reference': sale.reference,
            'kind': 'sale',
            'network': network or 'hosted',
        },
    )
    checkout = WaveCheckout.objects.create(
        sale=sale,
        provider=PaymentProvider.SASPAY,
        session_id=remote['id'][:100],
        client_reference=client_reference[:100],
        amount=amount,
        currency='XOF',
        wave_launch_url=remote['checkout_url'],
        raw_response={
            'id': remote['id'],
            'mode': remote.get('mode') or 'checkout',
            'network': network or 'hosted',
            'transaction_id': remote['id'],
            'status': remote.get('status') or 'PENDING',
            'checkout_url': remote.get('checkout_url') or '',
            'instructions': remote.get('instructions') or '',
            'provider_amount': remote.get('provider_amount') or '',
            'customer_amount': remote.get('customer_amount') or '',
        },
    )
    payment = sale.payments.filter(method__in=['mobile_money', 'card']).first()
    if payment:
        payment.reference = checkout.session_id
        payment.status = 'pending'
        payment.save(update_fields=['reference', 'status', 'updated_at'])
    sale.payment_status = PaymentStatus.UNPAID
    sale.save(update_fields=['payment_status', 'updated_at'])
    return checkout


def fetch_checkout_status(session_id: str) -> dict:
    return _request('GET', f'/checkout-sessions/{session_id}/status/')


def verify_payment(payment_id: str) -> dict:
    return _request('GET', f'/payments/{payment_id}/verify/')


def _reference_from(*sources) -> str:
    for source in sources:
        if not isinstance(source, dict):
            continue
        metadata = source.get('metadata') or {}
        if isinstance(metadata, dict) and metadata.get('client_reference'):
            return str(metadata['client_reference'])
        description = str(source.get('description') or '')
        if REF_MARKER in description:
            return description.split(REF_MARKER, 1)[1].strip().split()[0]
    return ''


def _assert_amount(checkout: SubscriptionWaveCheckout, *sources) -> None:
    expected = _money(checkout.amount)
    provider_amount = _money((checkout.raw_response or {}).get('provider_amount') or expected)
    seen = None
    debited = None
    currency = 'XOF'
    for source in sources:
        if not isinstance(source, dict):
            continue
        if debited is None:
            debited = _debited(source)
        if source.get('currency'):
            currency = str(source['currency']).upper()
        for key in ('requested_amount', 'amount'):
            if source.get(key) not in (None, ''):
                seen = _money(source.get(key))
                break
        if seen is not None and debited is not None:
            break
    if seen is None:
        raise PaymentError('Le montant confirmé ne correspond pas au paiement.')
    if currency in ('', 'XOF', 'FCFA'):
        amount_ok = seen == expected or seen == provider_amount
        debit_ok = debited is None or debited == expected
        if not amount_ok or not debit_ok:
            logger.warning(
                'Montant SasPay refusé pour %s (attendu %s, reçu %s, débité %s %s)',
                checkout.client_reference, expected, seen, debited, currency,
            )
            raise PaymentError('Le montant confirmé ne correspond pas au paiement.')
        return
    # Carte et crypto : SasPay convertit le montant XOF de la session en USD.
    if currency != 'USD':
        logger.warning(
            'Devise SasPay inattendue pour %s : %s',
            checkout.client_reference, currency,
        )
        raise PaymentError('Le montant confirmé ne correspond pas au paiement.')


def _lookup_reference(reference: str):
    if not reference:
        return None
    if reference.startswith('SUB-'):
        return SubscriptionWaveCheckout.objects.filter(
            client_reference=reference,
            provider=PaymentProvider.SASPAY,
        ).order_by('-created_at').first()
    return (
        WaveCheckout.objects.filter(
            client_reference=reference,
            provider=PaymentProvider.SASPAY,
        ).order_by('-created_at').first()
        or SubscriptionWaveCheckout.objects.filter(
            client_reference=reference,
            provider=PaymentProvider.SASPAY,
        ).order_by('-created_at').first()
    )


def _find_checkout(transaction_id: str, *sources):
    found = _lookup_reference(_reference_from(*sources))
    if found:
        return found

    if not transaction_id:
        return None

    found = (
        SubscriptionWaveCheckout.objects.filter(
            provider=PaymentProvider.SASPAY,
            raw_response__transaction_id=str(transaction_id),
        ).order_by('-created_at').first()
        or WaveCheckout.objects.filter(
            provider=PaymentProvider.SASPAY,
            raw_response__transaction_id=str(transaction_id),
        ).order_by('-created_at').first()
    )
    if found:
        return found

    since = timezone.now() - timedelta(days=2)
    pending = list(
        SubscriptionWaveCheckout.objects.filter(
            provider=PaymentProvider.SASPAY,
            created_at__gte=since,
        ).exclude(status=CheckoutStatus.COMPLETED).order_by('-created_at')[:15]
    ) + list(
        WaveCheckout.objects.filter(
            provider=PaymentProvider.SASPAY,
            created_at__gte=since,
        ).exclude(status=CheckoutStatus.COMPLETED).order_by('-created_at')[:15]
    )
    for checkout in pending:
        if not checkout.session_id:
            continue
        try:
            remote = fetch_checkout_status(checkout.session_id)
        except PaymentError:
            continue
        if str(remote.get('transaction_id') or '') == str(transaction_id):
            return checkout
    return None


def _remember_transaction(checkout: SubscriptionWaveCheckout, transaction_id: str):
    if not transaction_id:
        return
    raw = dict(checkout.raw_response or {})
    if raw.get('transaction_id') == str(transaction_id):
        return
    raw['transaction_id'] = str(transaction_id)
    checkout.raw_response = raw
    checkout.save(update_fields=['raw_response', 'updated_at'])


def _mark_failed(checkout: SubscriptionWaveCheckout, status: str):
    if checkout.status == CheckoutStatus.COMPLETED:
        return
    checkout.status = (
        CheckoutStatus.EXPIRED if status == 'EXPIRED' else CheckoutStatus.FAILED
    )
    checkout.save(update_fields=['status', 'updated_at'])


def sync_checkout(checkout: SubscriptionWaveCheckout) -> SubscriptionWaveCheckout:
    """Interroge SasPay et n'active l'abonnement que si le paiement est prouvé."""
    if checkout.provider != PaymentProvider.SASPAY or checkout.status == CheckoutStatus.COMPLETED:
        return checkout
    if not checkout.session_id:
        return checkout

    if (checkout.raw_response or {}).get('mode') == 'softpay':
        try:
            stored = _stored_payment(checkout.session_id)
        except PaymentError:
            return checkout
        stored_status = str(stored.get('status') or '').upper()
        if stored_status not in SUCCESS_STATUSES:
            if stored_status in FAIL_STATUSES:
                _mark_failed(checkout, stored_status)
                checkout.refresh_from_db()
            return checkout
        verified = verify_payment(checkout.session_id)
        verified_status = str(verified.get('status') or '').upper()
        if verified_status in SUCCESS_STATUSES:
            _assert_amount(checkout, verified)
            mark_checkout_completed(checkout.client_reference, provider=PaymentProvider.SASPAY)
            checkout.refresh_from_db()
            sale = getattr(checkout, 'sale', None)
            if sale is not None:
                sale.refresh_from_db()
            return checkout
        if verified_status in FAIL_STATUSES:
            _mark_failed(checkout, verified_status)
            checkout.refresh_from_db()
        return checkout

    remote = fetch_checkout_status(checkout.session_id)
    session_status = str(remote.get('status') or '').upper()
    tx_status = str(remote.get('transaction_status') or '').upper()
    transaction_id = str(remote.get('transaction_id') or '')
    _remember_transaction(checkout, transaction_id)

    if tx_status in SUCCESS_STATUSES or session_status == 'PAID':
        if not transaction_id:
            return checkout
        verified = verify_payment(transaction_id)
        verified_status = str(verified.get('status') or '').upper()
        if verified_status not in SUCCESS_STATUSES:
            return checkout
        _assert_amount(checkout, verified, remote)
        mark_checkout_completed(checkout.client_reference, provider=PaymentProvider.SASPAY)
        checkout.refresh_from_db()
        sale = getattr(checkout, 'sale', None)
        if sale is not None:
            sale.refresh_from_db()
        return checkout

    if tx_status in FAIL_STATUSES or session_status in FAIL_STATUSES:
        _mark_failed(checkout, tx_status or session_status)
        checkout.refresh_from_db()
    return checkout


def verify_webhook_signature(raw_body: bytes, signature: str, timestamp: str) -> bool:
    secret = (settings.SASPAY_WEBHOOK_SECRET or '').strip()
    if not secret or not signature or not timestamp:
        return False
    try:
        ts = int(timestamp)
    except (TypeError, ValueError):
        return False
    if abs(int(time.time()) - ts) > WEBHOOK_TOLERANCE_SECONDS:
        return False
    signed = f'{timestamp}.'.encode() + raw_body
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.strip().lower())


def handle_webhook(raw_body: bytes, signature: str, timestamp: str) -> None:
    if not verify_webhook_signature(raw_body, signature, timestamp):
        raise SasPaySignatureError('Signature webhook SasPay invalide.')

    try:
        payload = json.loads(raw_body.decode('utf-8') or '{}')
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise PaymentError('Corps de webhook illisible.') from exc
    if not isinstance(payload, dict):
        raise PaymentError('Corps de webhook illisible.')

    event = str(payload.get('event') or '')
    data = payload.get('data') if isinstance(payload.get('data'), dict) else {}
    transaction_id = str(data.get('id') or '')
    event_id = f'saspay:{event}:{transaction_id or data.get("reference") or timestamp}'[:200]
    if WaveWebhookEvent.objects.filter(event_id=event_id, processed=True).exists():
        return

    if event == 'transaction.success':
        verified = verify_payment(transaction_id) if transaction_id else {}
        if str(verified.get('status') or data.get('status') or '').upper() not in SUCCESS_STATUSES:
            raise PaymentError('Paiement SasPay non confirmé.')
        checkout = _find_checkout(transaction_id, verified, data)
        if checkout is None:
            logger.warning('Webhook SasPay sans abonnement correspondant: %s', event_id)
        else:
            _remember_transaction(checkout, transaction_id or str(verified.get('id') or ''))
            try:
                _assert_amount(checkout, verified, data)
            except PaymentError:
                logger.warning('Webhook SasPay ignoré, montant incorrect: %s', event_id)
            else:
                mark_checkout_completed(checkout.client_reference, provider=PaymentProvider.SASPAY)
    elif event in ('transaction.failed', 'transaction.cancelled'):
        checkout = _find_checkout(transaction_id, data)
        if checkout is not None:
            status = str(data.get('status') or '').upper()
            _mark_failed(checkout, status or 'FAILED')

    WaveWebhookEvent.objects.update_or_create(
        event_id=event_id,
        defaults={
            'event_type': event[:100],
            'payload': payload,
            'processed': True,
            'provider': PaymentProvider.SASPAY,
        },
    )
