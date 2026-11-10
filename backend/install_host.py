"""Installe les dépendances puis prépare la base. À lancer depuis cPanel."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent

CORE = [
    'Django>=6.0,<7.0',
    'djangorestframework>=3.15,<4.0',
    'djangorestframework-simplejwt>=5.4,<6.0',
    'django-cors-headers>=4.6,<5.0',
    'django-filter>=24.0,<26.0',
    'python-decouple>=3.8,<4.0',
    'whitenoise>=6.8,<7.0',
    'requests>=2.32,<3.0',
    'openpyxl>=3.1,<4.0',
    'gunicorn>=23.0,<24.0',
]
OPTIONAL = [
    'Pillow>=12.0,<13.0',
    'pdfplumber>=0.11,<1.0',
]


def run(args):
    print('+ ' + ' '.join(args), flush=True)
    subprocess.check_call(args, cwd=ROOT)


run([sys.executable, '-m', 'pip', 'install', '--upgrade', 'pip'])
run([sys.executable, '-m', 'pip', 'install', *CORE])
for package in OPTIONAL:
    try:
        run([sys.executable, '-m', 'pip', 'install', package])
    except subprocess.CalledProcessError:
        print('IGNORE ' + package, flush=True)
run([sys.executable, 'manage.py', 'migrate', '--noinput'])
run([sys.executable, 'manage.py', 'collectstatic', '--noinput'])
print('DONE', flush=True)
