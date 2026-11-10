from rest_framework.throttling import AnonRateThrottle


class LoginRateThrottle(AnonRateThrottle):
    scope = 'login'


class RegisterRateThrottle(AnonRateThrottle):
    scope = 'register'


class PasswordResetRateThrottle(AnonRateThrottle):
    scope = 'password_reset'


class ShopWriteRateThrottle(AnonRateThrottle):
    scope = 'shop_write'


class PublicTrackRateThrottle(AnonRateThrottle):
    scope = 'track'


class BurstRateThrottle(AnonRateThrottle):
    scope = 'burst'
