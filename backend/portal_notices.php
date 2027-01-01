<?php
declare(strict_types=1);
$teacherPortal = ($_POST['portal'] ?? '') === 'teacher';
if (!$teacherPortal) session_name('SchoolPortal');
require_once __DIR__.'/config.php';
require_once __DIR__.'/portal_access.php';
require_once __DIR__.'/notice_store.php';
require_once __DIR__.'/notice_push.php';
ensure_post_request();
header('Cache-Control: no-store');
$action = $_POST['action'] ?? '';
if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'XMLHttpRequest'
    || ($_SESSION['user_role'] ?? '') !== ($teacherPortal ? 'teacher' : 'student')
    || empty($_SESSION['logged_in']) || empty($_SESSION['user_id'])) {
    json_response(false,'Veuillez vous reconnecter.',[],401);
}
try {
    if (!$teacherPortal) {
        $submitted = $_POST['token'] ?? null;
        if ($action === 'logout') {
            // Logout must still work if the student record is no longer available.
            if (!portal_session_matches($_SESSION, $submitted)) {
                json_response(false, 'Session expirée.', [], 401);
            }
        } else {
            require_portal_student($submitted);
        }
    }
    $owner = [(int)$_SESSION['user_id'], $teacherPortal ? 'teacher' : $_SESSION['reader']];
    if ($teacherPortal) {
        if (!db_query("SELECT 1 FROM teachers WHERE id=? AND status='active'",[$owner[0]])->fetchColumn()) {
            json_response(false,'يرجى تسجيل الدخول مجدداً.',[],401);
        }
        if ($action === 'connect' && (int)($_POST['teacher_id'] ?? 0) === $owner[0]) {
            if (($_SESSION['notice_teacher_id'] ?? null) !== $owner[0]) {
                unset($_SESSION['device']);
                $_SESSION['notice_teacher_id'] = $owner[0];
                $_SESSION['teacher_notice_token'] = bin2hex(random_bytes(24));
            }
            json_response(true,'',['token'=>$_SESSION['teacher_notice_token']]);
        }
        $token = $_SESSION['teacher_notice_token'] ?? '';
        if (!$token || !is_string($_POST['token'] ?? null) || !hash_equals($token, $_POST['token'])
            || ($_SESSION['notice_teacher_id'] ?? null) !== $owner[0]) {
            json_response(false,'يرجى تسجيل الدخول مجدداً.',[],401);
        }
    }
    if ($action==='logout') {
        $device = $_SESSION['device'] ?? '';
        $_SESSION = [];
        session_destroy();
        if ($device) db_query('DELETE FROM notice_devices WHERE device=? AND student_id=? AND reader=?',[$device,...$owner]);
        json_response(true,'');
    }
    if ($action==='session') json_response(true,'');
    if (empty($_SESSION['notices_ready'])) {
        notice_schema();
        $_SESSION['notices_ready'] = true;
    }
    if ($action==='key') {
        $keys = push_keys();
        json_response(true,'',['key'=>$keys['public_key']]);
    }
    if (in_array($action, ['device','subscribe','unsubscribe'], true)) {
        $endpoint = (string)($_POST['endpoint'] ?? '');
        push_origin($endpoint);
        $device = hash('sha256',$endpoint);
        if ($action==='device') {
            $enabled = (bool)db_query('SELECT 1 FROM notice_devices WHERE device=? AND student_id=? AND reader=?',
                [$device,...$owner])->fetchColumn();
            if ($enabled) $_SESSION['device'] = $device;
            json_response(true,'',['enabled'=>$enabled]);
        }
        if ($action==='subscribe') {
            db_query('INSERT INTO notice_devices(device,student_id,reader,endpoint) VALUES (?,?,?,?)
                ON DUPLICATE KEY UPDATE student_id=VALUES(student_id),reader=VALUES(reader)',[$device,...$owner,$endpoint]);
            $_SESSION['device'] = $device;
        } else {
            db_query('DELETE FROM notice_devices WHERE device=? AND student_id=? AND reader=?',[$device,...$owner]);
            unset($_SESSION['device']);
        }
        json_response(true,'');
    }
    session_write_close();
    $id = (int)($_POST['id'] ?? 0);
    if ($action==='read' || $action==='confirm' || $action==='read_all') {
        $condition = $action==='read_all' ? 'notice_id<=?' : 'notice_id=?';
        $ack = $action==='confirm' ? ',confirmed_at=COALESCE(confirmed_at,NOW())' : '';
        db_query("UPDATE notice_inbox SET read_at=COALESCE(read_at,NOW()) $ack
            WHERE student_id=? AND reader=? AND $condition", [...$owner,$id]);
    } elseif ($action!=='list') json_response(false,'Action invalide.',[],400);
    $before = (int)($_POST['before'] ?? 0);
    $from = ' FROM notice_inbox i JOIN school_notices n ON i.notice_id=n.id
        WHERE i.student_id=? AND i.reader=? AND n.withdrawn=0';
    $count = (int)db_query("SELECT COUNT(*) $from AND i.read_at IS NULL",$owner)->fetchColumn();
    $items = db_query("SELECT n.id,n.title,n.body,n.priority,n.created_at,i.read_at,i.confirmed_at $from".
        ($before ? ' AND n.id<?' : '').' ORDER BY n.id DESC LIMIT 21',$before?[...$owner,$before]:$owner)->fetchAll();
    json_response(true,'',['items'=>array_slice($items,0,20),'more'=>count($items)>20,'unread'=>$count]);
} catch (Throwable $error) {
    error_log('Portal notices: '.$error->getCode());
    json_response(false,'Service indisponible. Réessayez plus tard.',[],503);
}
