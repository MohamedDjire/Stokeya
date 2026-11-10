"""One-shot on cPanel: migrate + create ops admin from env (OPS_ADMIN_PASSWORD)."""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
sys.path.insert(0, str(ROOT))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')

import django
django.setup()

from django.core.management import call_command

print('MIGRATE…', flush=True)
call_command('migrate', '--noinput')
print('OPS ADMIN…', flush=True)
call_command('ensure_ops_admin')
print('DONE', flush=True)
