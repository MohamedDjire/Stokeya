"""Upload security-hardening backend files to stokeya-api FTP jail."""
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
    'common/throttles.py',
    'common/uploads.py',
    'backend/settings.py',
    'backend/urls.py',
    'authentication/views.py',
    'authentication/password_reset.py',
    'dashboard/platform_actions.py',
    'dashboard/platform.py',
    'payments/views.py',
    'shops/views.py',
    'products/views.py',
    'setup_ops_once.py',
]


def connect() -> FTP:
    ftp = FTP()
    ftp.connect(HOST, 21, timeout=90)
    ftp.login(USER, PASSWORD)
    ftp.set_pasv(True)
    return ftp


def ensure_dir(ftp: FTP, path: str) -> None:
    if not path:
        return
    current = ''
    for part in path.strip('/').split('/'):
        current += '/' + part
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
        except Exception:
            print(f'RETRY {attempt} {remote_path}')
            try:
                ftp.close()
            except Exception:
                pass
            time.sleep(1.5 * attempt)
            ftp = connect()
    raise RuntimeError(f'FAILED {remote_path}')


def harden_remote_env(ftp: FTP) -> None:
    import io
    import re
    import secrets

    buf = io.BytesIO()
    try:
        ftp.retrbinary('RETR .env', buf.write)
    except error_perm:
        print('ENV missing on server')
        return False
    text = buf.getvalue().decode('utf-8', errors='replace')
    original = text
    flags = []

    def upsert(key: str, value: str) -> None:
        nonlocal text
        pattern = re.compile(rf'^{re.escape(key)}=.*$', re.M)
        line = f'{key}={value}'
        if pattern.search(text):
            text = pattern.sub(line, text, count=1)
        else:
            if not text.endswith('\n'):
                text += '\n'
            text += line + '\n'

    if re.search(r'^DEBUG\s*=\s*(True|1|yes)\s*$', text, re.I | re.M) or not re.search(r'^DEBUG\s*=', text, re.M):
        upsert('DEBUG', 'False')
        flags.append('debug_false')
    if re.search(r'^CORS_ALLOW_ALL_ORIGINS\s*=\s*(True|1|yes)\s*$', text, re.I | re.M) or not re.search(
        r'^CORS_ALLOW_ALL_ORIGINS\s*=', text, re.M
    ):
        upsert('CORS_ALLOW_ALL_ORIGINS', 'False')
        flags.append('cors_closed')
    upsert('DJANGO_ADMIN_ENABLED', 'False')
    flags.append('admin_off')

    cors = re.search(r'^CORS_ALLOWED_ORIGINS=(.*)$', text, re.M)
    origins = [p.strip() for p in (cors.group(1) if cors else '').split(',') if p.strip()]
    for origin in ('https://stokeya.com', 'https://www.stokeya.com'):
        if origin not in origins:
            origins.append(origin)
            flags.append('cors_origins')
    if origins:
        upsert('CORS_ALLOWED_ORIGINS', ','.join(origins))

    hosts = re.search(r'^ALLOWED_HOSTS=(.*)$', text, re.M)
    host_list = [p.strip() for p in (hosts.group(1) if hosts else '').split(',') if p.strip()]
    for host in ('api.stokeya.com', 'stokeya.com'):
        if host not in host_list:
            host_list.append(host)
            flags.append('hosts')
    if host_list:
        upsert('ALLOWED_HOSTS', ','.join(host_list))

    secret_match = re.search(r'^SECRET_KEY=(.*)$', text, re.M)
    secret = (secret_match.group(1).strip().strip('"').strip("'") if secret_match else '')
    if not secret or secret.startswith('django-insecure'):
        upsert('SECRET_KEY', secrets.token_urlsafe(64))
        flags.append('secret_rotated')
    else:
        flags.append('secret_ok')

    if not re.search(r'^FRONTEND_URL\s*=', text, re.M):
        upsert('FRONTEND_URL', 'https://stokeya.com')
        flags.append('frontend_url')

    secret_match = re.search(r'^SECRET_KEY=(.*)$', text, re.M)
    secret = (secret_match.group(1).strip().strip('"').strip("'") if secret_match else '')
    if not secret or secret.startswith('django-insecure'):
        print('ENV secret still invalid')
        return False
    if text != original:
        payload = io.BytesIO(text.encode('utf-8'))
        ftp.storbinary('STOR .env', payload)
        flags.append('env_written')
    print('ENV', ' '.join(flags) or 'unchanged')
    return True


def main() -> int:
    if not PASSWORD:
        print('FTP_PASS missing', file=sys.stderr)
        return 1
    ftp = connect()
    print('PWD', ftp.pwd())
    if harden_remote_env(ftp) is False:
        return 2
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
    print('PUT passenger_wsgi.py')
    print('API TOTAL', ok)
    try:
        ftp.quit()
    except Exception:
        pass
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
