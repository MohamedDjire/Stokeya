from django.conf import settings
from django.db import models

from common.models import TimeStampedModel


class PlatformEvent(TimeStampedModel):
    """Anonymous / authenticated traffic events for Stokeya platform admin."""

    class Kind(models.TextChoices):
        PAGE_VIEW = 'page_view', 'Page view'
        LOGIN = 'login', 'Login'
        REGISTER = 'register', 'Register'
        SHOP_VIEW = 'shop_view', 'Shop view'
        LOGOUT = 'logout', 'Logout'

    kind = models.CharField(max_length=20, choices=Kind.choices, db_index=True)
    path = models.CharField(max_length=255, blank=True, db_index=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='platform_events',
    )
    company = models.ForeignKey(
        'companies.Company',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='platform_events',
    )
    session_key = models.CharField(max_length=64, blank=True, db_index=True)
    meta = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['kind', 'created_at']),
            models.Index(fields=['created_at']),
        ]

    def __str__(self):
        return f'{self.kind} {self.path} @ {self.created_at:%Y-%m-%d %H:%M}'
