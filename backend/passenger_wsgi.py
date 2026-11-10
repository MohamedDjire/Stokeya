import os
import sys

APP_DIR = os.path.dirname(__file__)
os.chdir(APP_DIR)
sys.path.insert(0, APP_DIR)
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')

from django.core.wsgi import get_wsgi_application

application = get_wsgi_application()

# Apply pending migrations on reload (Passenger hosts without shell access).
try:
    from django.core.management import call_command
    call_command('migrate', '--noinput', verbosity=0)
except Exception:
    pass
# Touch this file after each upload so Passenger reloads the API.
# Reload: shop orders full page, time, untreated bold, renewal notif.
