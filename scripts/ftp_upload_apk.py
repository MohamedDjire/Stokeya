"""Remplace stokeya.com/stokeya.apk par un nouvel APK (FTP LWS du site).

Usage : FTP_PASS=... python scripts/ftp_upload_apk.py chemin/vers/app.apk
"""
import os
import sys
from ftplib import FTP
from pathlib import Path

HOST = 'web51.lws-hosting.com'
USER = 'c2796648c@stokeya.com'
PASSWORD = os.environ.get('FTP_PASS', '')


def main() -> int:
    if not PASSWORD:
        print('FTP_PASS missing', file=sys.stderr)
        return 1
    if len(sys.argv) < 2 or not Path(sys.argv[1]).is_file():
        print('Usage: ftp_upload_apk.py <fichier.apk>', file=sys.stderr)
        return 1
    apk = Path(sys.argv[1])
    ftp = FTP()
    ftp.connect(HOST, 21, timeout=300)
    ftp.login(USER, PASSWORD)
    ftp.set_pasv(True)
    # Envoi sous un nom temporaire puis renommage : le lien n'est jamais cassé pendant l'envoi.
    with open(apk, 'rb') as handle:
        ftp.storbinary('STOR stokeya.apk.part', handle, blocksize=1024 * 256)
    try:
        ftp.delete('stokeya.apk')
    except Exception:
        pass
    ftp.rename('stokeya.apk.part', 'stokeya.apk')
    print('APK OK', apk.stat().st_size, 'octets')
    ftp.quit()
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
