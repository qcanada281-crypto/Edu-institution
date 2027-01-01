import ftplib
import ssl
import sys
from pathlib import Path, PurePosixPath
import re


class SchoolFTPS(ftplib.FTP_TLS):
    def ntransfercmd(self, cmd, rest=None):
        if not self._prot_p:
            raise RuntimeError("TLS requis")
        data, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        try:
            return self.context.wrap_socket(
                data, server_hostname=self.host, session=self.sock.session
            ), size
        except Exception:
            data.close()
            raise


def transfer(action, name, local, stage, password):
    if name not in {
        "backend/admin_records.php", "backend/admin_password.php", "backend/notice_store.php", "backend/notice_push.php",
        "backend/admin_notices.php", "backend/portal_notices.php",
        "backend/public_teachers.php", "backend/parent_attendance.php", "backend/transcript_lookup.php", "backend/teacher_profile.php",
        "backend/portal_access.php", "backend/portal_auth.php", "backend/portal_announcements.php",
    } and not re.fullmatch(
        r"backend/preview-[a-f0-9]{32}\.php|(?:css/|js/|images/)?[\w ().-]+\.(?:html|css|js|webp|jpe?g|png)", name
    ):
        raise ValueError("Nom invalide")
    if action == "send" and not re.fullmatch(r"preview-[a-f0-9]{32}\.[a-z]+", PurePosixPath(name).name):
        raise ValueError("Envoi direct refuse")
    if stage and (action != "read" or not re.fullmatch(r"preview-[a-f0-9]{32}\.[a-z]+", PurePosixPath(stage).name)
                  or PurePosixPath(stage).parent != PurePosixPath(name).parent):
        raise ValueError("Chemin invalide")
    ctx = ssl.create_default_context()
    ctx.maximum_version = ssl.TLSVersion.TLSv1_2
    ftp = SchoolFTPS(context=ctx, timeout=22)
    try:
        ftp.connect("ftpupload.net", 21)
        ftp.auth()
        ftp.login("if0_43810714", password)
        ftp.prot_p()
        ftp.cwd("/htdocs")
        if stage:
            ftp.rename(stage, name)
        if action == "send":
            with Path(local).open("rb") as src:
                ftp.storbinary("STOR " + name, src)
        else:
            with Path(local).open("wb") as dst:
                try:
                    ftp.retrbinary("RETR " + name, dst.write)
                except ftplib.error_perm as exc:
                    if str(exc).startswith("550") and not stage:
                        return 78
                    raise
        return 0
    finally:
        ftp.close()


if __name__ == "__main__":
    secret = ""
    try:
        secret = sys.stdin.buffer.readline().decode("utf-8-sig").rstrip("\r\n")
        if sys.argv[1] == "check":
            sys.exit(0 if secret == "dummy" else 1)
        sys.exit(transfer(*sys.argv[1:4], sys.argv[4] if len(sys.argv) > 4 else "", secret))
    except Exception as exc:
        print(str(exc).replace(secret, "***") if secret else type(exc).__name__, file=sys.stderr)
        sys.exit(1)
