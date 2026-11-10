from django.urls import path

from .platform import PlatformOverviewView, PlatformTrackView
from .platform_actions import (
    PlatformCompaniesView,
    PlatformCompanyActionView,
    PlatformLoginView,
    PlatformUserActionView,
    PlatformUsersView,
)
from .views import DashboardView

urlpatterns = [
    path('', DashboardView.as_view(), name='dashboard'),
    path('platform/overview/', PlatformOverviewView.as_view(), name='platform-overview'),
    path('platform/track/', PlatformTrackView.as_view(), name='platform-track'),
    path('platform/login/', PlatformLoginView.as_view(), name='platform-login'),
    path('platform/users/', PlatformUsersView.as_view(), name='platform-users'),
    path('platform/users/<int:user_id>/action/', PlatformUserActionView.as_view(), name='platform-user-action'),
    path('platform/companies/', PlatformCompaniesView.as_view(), name='platform-companies'),
    path(
        'platform/companies/<int:company_id>/action/',
        PlatformCompanyActionView.as_view(),
        name='platform-company-action',
    ),
]
