from rest_framework.permissions import SAFE_METHODS, BasePermission

from companies.subscription_service import SUBSCRIPTION_EXPIRED_MESSAGE, company_writes_allowed

_BILLING_PATH_FRAGMENTS = (
    '/company/subscription/change/',
    '/company/subscription/settings/',
    '/payments/wave/subscription/',
)


def _allows_expired_write(request, view) -> bool:
    if getattr(view, 'allow_expired_subscription', False):
        return True
    if getattr(request.user, 'is_superuser', False):
        return True
    path = request.path or ''
    if any(fragment in path for fragment in _BILLING_PATH_FRAGMENTS):
        return True
    if '/payments/saspay/checkout/' in path and not request.data.get('sale_id'):
        return True
    if '/notifications/' in path:
        return True
    return False


def _can_write_with_subscription(request, view) -> bool:
    if request.method in SAFE_METHODS:
        return True
    if _allows_expired_write(request, view):
        return True
    return company_writes_allowed(getattr(request.user, 'company', None))


class IsCompanyMember(BasePermission):
    message = SUBSCRIPTION_EXPIRED_MESSAGE

    def has_permission(self, request, view):
        if not (
            request.user
            and request.user.is_authenticated
            and request.user.company_id is not None
        ):
            return False
        if _can_write_with_subscription(request, view):
            return True
        self.message = SUBSCRIPTION_EXPIRED_MESSAGE
        return False


class IsCompanyAdmin(BasePermission):
    message = SUBSCRIPTION_EXPIRED_MESSAGE

    def has_permission(self, request, view):
        if not (
            request.user
            and request.user.is_authenticated
            and request.user.is_company_admin
        ):
            return False
        if _can_write_with_subscription(request, view):
            return True
        self.message = SUBSCRIPTION_EXPIRED_MESSAGE
        return False


class HasFlag(BasePermission):
    """Vérifie un flag granulaire (défini via view.required_flag)."""

    message = SUBSCRIPTION_EXPIRED_MESSAGE

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if not _can_write_with_subscription(request, view):
            self.message = SUBSCRIPTION_EXPIRED_MESSAGE
            return False
        flag = getattr(view, 'required_flag', None)
        if not flag:
            return True
        from accounts.utils import user_has_flag
        return user_has_flag(request.user, flag)
