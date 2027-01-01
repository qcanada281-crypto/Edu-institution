"""Targeted update of an existing school installation. Never exports a database."""
import io, os, sys, subprocess, tempfile, uuid, runpy
from pathlib import Path, PurePosixPath

ft = runpy.run_path(str(Path(__file__).with_name('publish-localization.py')))
targets = ['backend/config.php','backend/portal_access.php','backend/admin_auth.php',
           'backend/teacher_auth.php','backend/login.php','backend/portal_auth.php',
           'backend/portal_announcements.php','backend/portal_notices.php',
           'backend/reset_password.php','backend/gallery_api.php','js/teacher.js',
           'js/portal.js','uploads/.htaccess','images/gallery/.htaccess','.htaccess']
new_files = {'backend/portal_access.php','images/gallery/.htaccess'}
def command(args, data=None):
    return subprocess.run(args, input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,check=True).stdout

def norm(data):
    return data.replace(b'\r\n',b'\n').rstrip(b'\n') + b'\n'

def base(path):
    if path in new_files: return b''
    if path == '.htaccess':
        return b'RewriteEngine On\nRewriteCond %{HTTPS} !=on\nRewriteRule ^ https://kawkab-alouloum.site.je%{REQUEST_URI} [R=302,L]\n'
    return norm(command(['git','show','30e0af7:'+path]))

def local(path):
    if path == '.htaccess':
        line = next(l for l in Path('tools/infinityfree.cjs').read_text('utf8').splitlines() if l.startswith("write('.htaccess', '"))
        return line[len("write('.htaccess', '"):-3].replace("\\'", "'").replace("\\n","\n").encode()
    return norm(Path(path).read_bytes())

def prepare(path, old):
    before, after = base(path), local(path)
    if old is None and path not in new_files:
        if path in ('backend/login.php','backend/reset_password.php','uploads/.htaccess'):
            print('Not installed, preserved:',path,flush=True)
            return None
        raise RuntimeError('Missing '+path)
    remote = norm(old) if old else b''
    if remote == after: return old
    if path == 'backend/config.php':
        if b'database.php' not in remote or b'/i18n.php' not in remote: raise RuntimeError('Unexpected config')
        # Preserve the host-specific connection settings in all three inputs.
        def settings(src):
            start=src.index(b'const DB_HOST')
            end=src.index(b'    $lastException = null;',start)
            return src[start:end]
        host = settings(remote)
        before=before.replace(settings(before),host,1)
        after=after.replace(settings(after),host,1)
    if path == '.htaccess':
        header=after.split(b'RewriteEngine On')[0]
        if header in remote: return old
        if b'RewriteEngine On' not in remote or b'Content-Security-Policy' in remote:
            raise RuntimeError('Unexpected site headers')
        result = header + remote
    elif remote == before:
        result = after
    elif path in new_files:
        raise RuntimeError('Existing custom file '+path)
    else:
        with tempfile.TemporaryDirectory(prefix='school-merge-') as folder:
            names=[]
            for n,data in enumerate((remote,before,after)):
                file=Path(folder)/str(n)
                file.write_bytes(data)
                names.append(str(file))
            try:
                result=command(['git','merge-file','-p',*names])
            except subprocess.CalledProcessError:
                raise RuntimeError('Host changes overlap '+path) from None
    if path == 'backend/config.php' and (settings(result)!=host or b'function school_begin_login(' not in result):
        raise RuntimeError('Configuration mismatch')
    if path.endswith('.php'): command([ft['PHP'],'-l'],result)
    if path.endswith('.js'): command(['node','--check'],result)
    return old if result==remote else result

def upload(ftp, path, data):
    suffix=PurePosixPath(path).suffix or '.txt'
    stage=str(PurePosixPath(path).with_name('preview-'+uuid.uuid4().hex+suffix))
    ftp.storbinary('STOR '+stage,io.BytesIO(data))
    if ft['read'](ftp,stage)!=data: raise RuntimeError('Staging failed '+path)
    return stage

def login(secret):
    ftp=ft['connect']()
    ftp.login(ft['USER'],secret)
    ftp.prot_p()
    ftp.cwd('/htdocs')
    return ftp

def publish(secret):
    original, changed, staged, attempted = {}, {}, {}, []
    backup=Path(tempfile.mkdtemp(prefix='school-restore-'))
    print('Backup:',backup,flush=True)
    ftp=login(secret)
    try:
        for path in targets:
            print('Checking',path,flush=True)
            data=ft['read'](ftp,path)
            original[path]=data
            if data is not None:
                out=backup/path
                out.parent.mkdir(parents=True,exist_ok=True)
                out.write_bytes(data)
                if out.read_bytes()!=data: raise RuntimeError('Backup failed')
            update=prepare(path,data)
            if update!=data: changed[path]=update
        if 'images/gallery/.htaccess' in changed:
            try: ftp.cwd('/htdocs/images/gallery')
            except Exception: ftp.mkd('/htdocs/images/gallery')
            ftp.cwd('/htdocs')
        for path,data in changed.items():
            print('Staging',path,flush=True)
            staged[path]=upload(ftp,path,data)
        for path,stage in staged.items():
            if ft['read'](ftp,path)!=original[path]: raise RuntimeError('Concurrent change '+path)
        for path,stage in staged.items():
            attempted.append(path)
            ftp.rename(stage,path)
            if ft['read'](ftp,path)!=changed[path]: raise RuntimeError('Mismatch '+path)
            print('Verified',path,flush=True)
        print('Release verified:',len(changed),flush=True)
    except Exception:
        if attempted:
            ftp.close()
            ftp=login(secret)
            for path in reversed(attempted):
                current=ft['read'](ftp,path)
                if current==original[path]: continue
                if current!=changed[path]: raise RuntimeError('Review required '+path)
                if original[path] is None: ftp.delete(path)
                else: ftp.rename(upload(ftp,path,original[path]),path)
                if ft['read'](ftp,path)!=original[path]: raise RuntimeError('Restore failed '+path)
                print('Restored',path,flush=True)
        raise
    finally:
        for path,stage in staged.items():
            if path not in attempted:
                try: ftp.delete(stage)
                except Exception: pass
        ftp.close()

if __name__=='__main__':
    if sys.argv[1:]==['--check']:
        for path in targets:
            raw=base(path)
            if path=='backend/config.php': raw=raw.replace(b"const DB_HOST",b"// database.php\nconst DB_HOST",1)
            if path=='backend/admin_auth.php': raw=raw.replace(b'<?php',b'<?php\n// host',1)
            result=prepare(path,raw or None)
            if not result or prepare(path,result)!=result: raise RuntimeError(path)
        print('Offline release checks passed',len(targets))
    elif sys.argv[1:]==['--publish']:
        import tkinter as tk
        from tkinter import simpledialog
        root=tk.Tk()
        root.withdraw()
        root.attributes('-topmost',True)
        secret=simpledialog.askstring('Kawkab Al Ouloum | FTPS',
            'Publier la mise à jour de sécurité sur kawkab-alouloum.site.je\n'
            'ftpupload.net  ·  if0_43810714\n\nMot de passe FTP (non enregistré)',show='*',parent=root)
        root.destroy()
        if not secret: sys.exit('Cancelled')
        try: publish(secret)
        except Exception as exc:
            print(type(exc).__name__,str(exc).replace(secret,'***') if isinstance(exc,RuntimeError) else 'Transfer stopped',flush=True)
            sys.exit(1)
        finally: secret=None
