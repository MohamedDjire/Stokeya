from django.contrib import admin

from .models import PlatformEvent


@admin.register(PlatformEvent)
class PlatformEventAdmin(admin.ModelAdmin):
    list_display = ['kind', 'path', 'user', 'company', 'session_key', 'created_at']
    list_filter = ['kind', 'created_at']
    search_fields = ['path', 'session_key', 'user__email', 'company__name']
    readonly_fields = ['created_at', 'updated_at']
