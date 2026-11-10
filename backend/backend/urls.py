from django.contrib import admin
from django.urls import include, path, re_path
from django.conf import settings
from django.conf.urls.static import static
from django.views.static import serve as django_serve

from shops.urls import merchant_urlpatterns, order_urlpatterns, public_urlpatterns


def serve_media(request, path):
    """Serve uploads with cache headers (Passenger has no /media Alias)."""
    response = django_serve(request, path, document_root=settings.MEDIA_ROOT)
    response['Cache-Control'] = 'public, max-age=604800'
    return response


urlpatterns = []
if settings.DEBUG or getattr(settings, 'DJANGO_ADMIN_ENABLED', False):
    urlpatterns.append(path('admin/', admin.site.urls))
urlpatterns += [
    path('api/v1/auth/', include('authentication.urls')),
    path('api/v1/company/', include('companies.urls')),
    path('api/v1/', include('branches.urls')),
    path('api/v1/', include('warehouses.urls')),
    path('api/v1/', include('units.urls')),
    path('api/v1/', include('categories.urls')),
    path('api/v1/', include('brands.urls')),
    path('api/v1/', include('products.urls')),
    path('api/v1/dashboard/', include('dashboard.urls')),
    path('api/v1/', include('inventory.urls')),
    path('api/v1/', include('sales.urls')),
    path('api/v1/payments/', include('payments.urls')),
    path('api/v1/', include('customers.urls')),
    path('api/v1/', include('suppliers.urls')),
    path('api/v1/', include('purchases.urls')),
    path('api/v1/', include('expenses.urls')),
    path('api/v1/reports/', include('reports.urls')),
    path('api/v1/', include('accounts.urls')),
    path('api/v1/', include('notifications.urls')),
    path('api/v1/shop/', include((public_urlpatterns, 'shops'), namespace='shop-public')),
    path('api/v1/shop-orders/', include((order_urlpatterns, 'shops'), namespace='shop-orders')),
    path('api/v1/', include((merchant_urlpatterns, 'shops-merchant'), namespace='shops-merchant')),
]

# Serve uploaded media even when DEBUG=False (Passenger/cPanel has no /media Alias).
# django.conf.urls.static.static() is a no-op outside DEBUG.
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
else:
    urlpatterns += [
        re_path(r'^media/(?P<path>.*)$', serve_media),
    ]
