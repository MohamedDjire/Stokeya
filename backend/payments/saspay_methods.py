"""Moyens SasPay, dans l'ordre d'encaissement STOKEYA : mobile money, carte, autres."""

# Réseaux actifs du catalogue SasPay, déjà ordonnés (Wave, Orange, MTN, puis le reste).
MOBILE_MONEY = {
    'BF': [('moov_bf', 'Moov'), ('orange_bf', 'Orange Money')],
    'BJ': [('mtn_bj', 'MTN MoMo'), ('moov_bj', 'Moov Money'), ('celtiis_bj', 'Celtiis Cash')],
    'CD': [('orange_cd', 'Orange Money'), ('airtel_cd', 'Airtel'), ('vodacom_cd', 'Vodacom')],
    'CI': [
        ('wave_ci', 'Wave'),
        ('orange_ci', 'Orange Money'),
        ('mtn_ci', 'MTN MoMo'),
        ('moov_ci', 'Moov Money'),
        ('djamo_ci', 'Djamo'),
    ],
    'CM': [('orange_cm', 'Orange Money'), ('mtn_cm', 'MTN MoMo')],
    'GH': [('mtn_gh', 'MTN MoMo'), ('vodafone_gh', 'Vodafone'), ('tigo_gh', 'Airtel / Tigo')],
    'GN': [('mtn_gn', 'MTN MoMo')],
    'KE': [('mpesa_ke', 'M-Pesa')],
    'ML': [('orange_ml', 'Orange Money'), ('moov_ml', 'Moov Money'), ('mobi_cash_ml', 'Mobi Cash')],
    'MW': [('airtel_mw', 'Airtel Money'), ('tnm_mw', 'TNM Mpamba')],
    'NE': [('airtel_ne', 'Airtel')],
    'NG': [('mtn_ng', 'MTN'), ('airtel_ng', 'Airtel Money')],
    'RW': [('mtn_rw', 'MTN MoMo'), ('airtel_rw', 'Airtel')],
    'SN': [
        ('wave_sn', 'Wave'),
        ('orange_sn', 'Orange Money'),
        ('freemoney_sn', 'Free Money'),
        ('wizall_sn', 'Wizall'),
    ],
    'TG': [('moov_tg', 'Moov Money'), ('togocel', 'Togocel Money')],
    'TZ': [
        ('mpesa_tz', 'M-Pesa'),
        ('tigo_tz', 'Tigo'),
        ('airtel_tz', 'Airtel'),
        ('halopesa_tz', 'Halopesa'),
    ],
    'UG': [('mtn_ug', 'MTN MoMo'), ('airtel_ug', 'Airtel')],
    'ZM': [('mtn_zm', 'MTN MoMo'), ('airtel_zm', 'Airtel'), ('zamtel_zm', 'Zamtel')],
}

_RANK = (
    'orange', 'mtn', 'wave', 'moov', 'freemoney', 'free', 'wizall',
    'celtiis', 'togocel', 'airtel', 'mpesa', 'vodafone', 'tigo',
    'halopesa', 'mobi', 'zamtel', 'tnm', 'vodacom',
)

DIAL_CODES = {
    'SN': '+221', 'CI': '+225', 'BJ': '+229', 'BF': '+226', 'ML': '+223',
    'TG': '+228', 'NE': '+227', 'CM': '+237', 'GN': '+224', 'CD': '+243',
    'GH': '+233', 'KE': '+254', 'NG': '+234', 'RW': '+250', 'TZ': '+255',
    'UG': '+256', 'ZM': '+260', 'MW': '+265',
}

COUNTRY_NAMES = {
    'SN': 'Sénégal', 'CI': "Côte d'Ivoire", 'BJ': 'Bénin', 'BF': 'Burkina Faso',
    'ML': 'Mali', 'TG': 'Togo', 'NE': 'Niger', 'CM': 'Cameroun', 'GN': 'Guinée',
    'CD': 'RD Congo', 'GH': 'Ghana', 'KE': 'Kenya', 'NG': 'Nigeria',
    'RW': 'Rwanda', 'TZ': 'Tanzanie', 'UG': 'Ouganda', 'ZM': 'Zambie', 'MW': 'Malawi',
}

PREPAY_OTP = {'orange_ci', 'orange_bf'}
OTP_HINTS = {
    'orange_ci': 'Composez #144*82# sur votre ligne Orange, notez le code, puis saisissez-le ici.',
    'orange_bf': 'Obtenez d’abord le code Orange Money par USSD, puis saisissez-le ici.',
}

LOCAL_PHONE_LENGTH = {
    'SN': 9, 'CI': 10, 'BJ': 10, 'BF': 8, 'ML': 8, 'TG': 8, 'NE': 8,
    'CM': 9, 'GN': 9, 'CD': 9, 'GH': 9, 'KE': 9, 'NG': 10, 'RW': 9,
    'TZ': 9, 'UG': 9, 'ZM': 9, 'MW': 9,
}

# Djamo ouvre une page, comme Wave. MTN et Moov envoient un SMS / une demande.
PAGE_NETWORKS = {'wave_ci', 'wave_sn', 'wave_ml', 'djamo_ci', 'card', 'crypto'}


def _rank(code: str) -> tuple:
    head = (code or '').split('_', 1)[0]
    try:
        return (_RANK.index(head), code)
    except ValueError:
        return (len(_RANK), code)


def _methods(pairs, kind):
    ordered = sorted(pairs, key=lambda item: _rank(item[0]))
    return [
        {
            'code': code,
            'label': label,
            'kind': kind,
            'requires_phone': kind == 'mobile_money',
            'requires_otp': code in PREPAY_OTP,
            'otp_hint': OTP_HINTS.get(code, ''),
        }
        for code, label in ordered
    ]


def normalize_country(code: str) -> str:
    raw = (code or '').strip().upper()
    if raw in COUNTRY_NAMES or raw in MOBILE_MONEY:
        return raw
    return ''


def local_phone_digits(phone: str, country: str) -> str:
    """Garde les chiffres locaux. Ex. CI : 07 00 00 00 00 → 0700000000."""
    digits = ''.join(ch for ch in (phone or '') if ch.isdigit())
    dial = DIAL_CODES.get((country or '').upper(), '').lstrip('+')
    if dial and digits.startswith(dial) and len(digits) > len(dial):
        digits = digits[len(dial):]
    if digits.startswith('00') and dial and digits[2:].startswith(dial):
        digits = digits[2 + len(dial):]
    expected = LOCAL_PHONE_LENGTH.get((country or '').upper())
    if expected and len(digits) > expected:
        digits = digits[-expected:]
    return digits


def international_phone(phone: str, country: str) -> str:
    digits = local_phone_digits(phone, country)
    dial = DIAL_CODES.get((country or '').upper(), '').lstrip('+')
    expected = LOCAL_PHONE_LENGTH.get((country or '').upper())
    if not digits:
        return ''
    if expected and len(digits) != expected:
        raise ValueError(
            f'Le numéro {COUNTRY_NAMES.get((country or "").upper(), "") or "du pays"} '
            f'doit contenir {expected} chiffres. Vous en avez saisi {len(digits)}.'
        )
    return f'+{dial}{digits}' if dial else digits


def build_groups(country_code: str, live_mobile=None, extras=None) -> dict:
    """live_mobile : liste (code, nom) renvoyée par SasPay, ou None pour le catalogue local."""
    country = (country_code or 'SN').upper()
    if live_mobile:
        pairs = [(code, name) for code, name in live_mobile if code and code not in ('card', 'crypto')]
    else:
        pairs = list(MOBILE_MONEY.get(country) or MOBILE_MONEY['SN'])
        country = country if country in MOBILE_MONEY else 'SN'

    extra_pairs = [(code, name) for code, name in (extras or []) if code]
    groups = [
        {
            'code': 'mobile_money',
            'label': 'Mobile Money',
            'methods': _methods(pairs, 'mobile_money'),
        },
    ]
    groups.append({
        'code': 'card',
        'label': 'Carte bancaire',
        'methods': _methods([('card', 'Carte bancaire')], 'card'),
    })
    other = [
        (code, name) for code, name in extra_pairs
        if code not in ('card',) and code not in {item[0] for item in pairs}
    ]
    if other:
        groups.append({
            'code': 'other',
            'label': 'Autres moyens',
            'methods': _methods(other, 'other'),
        })
    return {
        'country': country,
        'country_name': COUNTRY_NAMES.get(country, country),
        'dial_code': DIAL_CODES.get(country, ''),
        'local_phone_length': LOCAL_PHONE_LENGTH.get(country, 0),
        'groups': groups,
    }
