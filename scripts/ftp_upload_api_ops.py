"""Upload ops-related backend files to stokeya-api FTP jail (with reconnect)."""
import os
import sys
import time
from ftplib import FTP, error_perm
from pathlib import Path

HOST = 'web51.lws-hosting.com'
USER = 'stokeyaapi@damastudio.org'
PASSWORD = os.environ.get('FTP_PASS', '')
ROOT = Path(__file__).resolve().parents[1] / 'backend'

FILES = [
    'dashboard/models.py',
    'dashboard/platform.py',
    'dashboard/platform_actions.py',
    'dashboard/urls.py',
    'dashboard/admin.py',
    'dashboard/migrations/__init__.py',
    'dashboard/migrations/0001_initial.py',
    'dashboard/management/__init__.py',
    'dashboard/management/commands/__init__.py',
    'dashboard/management/commands/ensure_ops_admin.py',
    'authentication/views.py',
    'authentication/serializers.py',
    'passenger_wsgi.py',
    'setup_ops_once.py',
    'companies/migrations/0006_alter_subscription_preferred_payment_method.py',
]


def connect() -> FTP:
    ftp = FTP()
    ftp.connect(HOST, 21, timeout=90)
    ftp.login(USER, PASSWORD)
    ftp.set_pasv(True)
    return ftp


def ensure_dir(ftp: FTP, path: str) -> None:
    if not path or path == '.':
        return
    current = ''
    for part in path.replace('\\', '/').strip('/').split('/'):
        current = f'{current}/{part}' if current else part
        try:
            ftp.mkd(current)
        except error_perm:
            pass


def put(ftp: FTP, local_path: Path, remote_path: str) -> FTP:
    for attempt in range(1, 6):
        try:
            parent = str(Path(remote_path).parent).replace('\\', '/')
            if parent not in ('.', ''):
                ensure_dir(ftp, parent)
            with open(local_path, 'rb') as handle:
                ftp.storbinary(f'STOR {remote_path}', handle)
            return ftp
        except Exception as exc:
            print(f'RETRY {attempt} {remote_path}: {type(exc).__name__}')
            try:
                ftp.close()
            except Exception:
                pass
            time.sleep(1.5 * attempt)
            ftp = connect()
    raise RuntimeError(f'FAILED {remote_path}')


def main() -> int:
    if not PASSWORD:
        print('FTP_PASS missing', file=sys.stderr)
        return 1
    ftp = connect()
    print('PWD', ftp.pwd())
    ok = 0
    for rel in FILES:
        local = ROOT / rel
        if not local.exists():
            print('SKIP missing', rel)
            continue
        remote = rel.replace('\\', '/')
        ftp = put(ftp, local, remote)
        print('PUT', remote)
        ok += 1
    ftp = put(ftp, ROOT / 'passenger_wsgi.py', 'passenger_wsgi.py')
    print('API TOTAL', ok)
    try:
        ftp.quit()
    except Exception:
        pass
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
