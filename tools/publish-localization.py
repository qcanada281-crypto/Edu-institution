"""Incremental AR/FR release for the existing school account. Run from project root."""
import io
import json
import ftplib
import ssl
import subprocess
import sys
import uuid
from pathlib import Path, PurePosixPath
from school_ftps import SchoolFTPS

HOST = 'ftpupload.net'
USER = 'if0_43810714'
PHP = 'D:/xammpp/php/php.exe'
ENDPOINTS = ('config', 'admin_auth', 'courses_api', 'gallery_api', 'logout', 'blog_api',
             'get_courses', 'notifications_api', 'subscribe_newletter', 'forgot_password', 'dashboard')


def build():
    return {key: value.encode() for key, value in json.loads(subprocess.check_output(
        ['node', 'tools/localization-release.cjs', '--json'])).items()}


def patch_endpoint(name, raw):
    # Use the remote source as the base. Never send local settings or seed code.
    source = raw.decode('utf8')
    if name == 'config':
        if 'function json_response(' not in source or 'database.php' not in source:
            raise ValueError('Unexpected hosting configuration')
        anchor = 'function json_response('
        if "'/i18n.php'" not in source:
            source = source.replace(anchor, "require_once __DIR__ . '/i18n.php';\n\n"+anchor, 1)
        start = source.index(anchor)
        end = source.index('\n}', start)
        method = source[start:end].replace('echo json_encode([', 'echo school_json([')
        if 'echo school_json([' not in method:
            raise ValueError('Unexpected JSON helper')
        source = source[:start] + method + source[end:]
    elif name == 'admin_auth':
        for before, after in [
            ("'تم تسجيل دخول ' . $roleLabel . ' بنجاح.'",
             "school_text('تم تسجيل دخول {} بنجاح.', ['{}' => school_text($roleLabel)])"),
            ("'البريد الإلكتروني لا يطابق حساب ' . $roleLabel . '.'",
             "school_text('البريد الإلكتروني لا يطابق حساب {}.', ['{}' => school_text($roleLabel)])")]:
            source = source.replace(before, after)
    elif name in ('notifications_api', 'forgot_password', 'dashboard'):
        # Only replace files matching the exact development baseline for these routes.
        path = 'backend/' + name + '.php'
        baseline = subprocess.check_output(['git', 'show', 'HEAD:'+path]).replace(b'\r\n', b'\n')
        updated = Path(path).read_bytes().replace(b'\r\n', b'\n')
        if raw.replace(b'\r\n', b'\n') == updated:
            return raw
        if raw.replace(b'\r\n', b'\n') != baseline:
            print('Preserved host-specific version:', path, flush=True)
            return raw
        source = updated.decode()
    elif 'config.php' in source:
        source = source.replace('echo json_encode([', 'echo school_json([')
    data = source.encode()
    subprocess.run([PHP, '-l'], input=data, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return data


def connect():
    context = ssl.create_default_context()
    context.maximum_version = ssl.TLSVersion.TLSv1_2
    ftp = SchoolFTPS(context=context, timeout=30)
    ftp.connect(HOST, 21)
    ftp.auth()
    return ftp


def read(ftp, path):
    buf = io.BytesIO()
    try:
        ftp.retrbinary('RETR ' + path, buf.write)
    except ftplib.error_perm as e:
        if str(e).startswith('550'):
            return None
        raise
    return buf.getvalue()


def send(ftp, path, data):
    stage = str(PurePosixPath(path).with_name('preview-'+uuid.uuid4().hex+PurePosixPath(path).suffix))
    ftp.storbinary('STOR '+stage, io.BytesIO(data))
    if read(ftp, stage) != data:
        raise ValueError('Incomplete transfer: '+path)
    ftp.rename(stage, path)
    if read(ftp, path) != data:
        raise ValueError('Verification failed: '+path)
    print('Verified:', path, flush=True)


def publish(release, password):
    with connect() as ftp:
        ftp.login(USER, password)
        ftp.prot_p()
        ftp.cwd('/htdocs')
        changes = {}
        for name in ENDPOINTS:
            path = 'backend/'+name+'.php'
            original = read(ftp, path)
            if not original:
                if name == 'config':
                    raise ValueError('Missing hosting configuration')
                print('Absent:', path, flush=True)
                continue
            data = patch_endpoint(name, original)
            if data != original:
                changes[path] = data
        for path, data in release.items():
            if path.endswith('.html') and changes:
                for endpoint, patch in changes.items():
                    send(ftp, endpoint, patch)
                changes.clear()
            if read(ftp, path) != data:
                send(ftp, path, data)
            else:
                print('Unchanged:', path, flush=True)
    print('Release verified', flush=True)


if __name__ == '__main__':
    files = build()
    if '--check' in sys.argv:
        for endpoint in ENDPOINTS:
            path = 'backend/'+endpoint+'.php'
            old = subprocess.check_output(['git', 'show', 'HEAD:'+path])
            if endpoint == 'config':
                old += b'\n// database.php\n'
            patch_endpoint(endpoint, old)
        print('Offline checks passed', len(files), len(ENDPOINTS))
    elif '--tls' in sys.argv:
        with connect() as server:
            print('FTPS verified', server.sock.version())
    else:
        import tkinter as tk
        from tkinter import simpledialog
        root = tk.Tk()
        root.withdraw()
        root.attributes('-topmost', True)
        secret = simpledialog.askstring('Kawkab Al Ouloum | FTPS',
            'Publier la version AR / FR sur kawkab-alouloum.site.je\n'
            'ftpupload.net  ·  if0_43810714\n\nMot de passe FTP (non enregistré)', show='*', parent=root)
        root.destroy()
        if not secret:
            sys.exit('Cancelled')
        try:
            publish(files, secret)
        finally:
            secret = None
