"""Upload Web/dist to stokeya.com FTP jail (with reconnect/retry)."""
import os
import sys
import time
from ftplib import FTP, error_perm
from pathlib import Path

HOST = 'web51.lws-hosting.com'
USER = 'c2796648c@stokeya.com'
PASSWORD = os.environ.get('FTP_PASS', '')
LOCAL = Path(__file__).resolve().parents[1] / 'Web' / 'dist'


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
    if not LOCAL.exists():
        print('dist missing', file=sys.stderr)
        return 1
    ftp = connect()
    print('PWD', ftp.pwd())
    count = 0
    for dirpath, _dirnames, filenames in os.walk(LOCAL):
        rel = os.path.relpath(dirpath, LOCAL).replace('\\', '/')
        remote_dir = '' if rel == '.' else rel
        if remote_dir:
            try:
                ensure_dir(ftp, remote_dir)
            except Exception:
                ftp = connect()
                ensure_dir(ftp, remote_dir)
        for name in filenames:
            local_path = Path(dirpath) / name
            remote_path = name if not remote_dir else f'{remote_dir}/{name}'
            ftp = put(ftp, local_path, remote_path)
            count += 1
            if count % 25 == 0:
                print('…', count)
    print('WEB TOTAL', count)
    try:
        ftp.quit()
    except Exception:
        pass
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
