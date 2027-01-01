<?php
declare(strict_types=1);
require_once __DIR__.'/config.php';
require_once __DIR__.'/notice_store.php';
require_once __DIR__.'/notice_push.php';
ensure_post_request();
require_admin_access(['director']);
if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'XMLHttpRequest') json_response(false,'طلب غير مسموح.',[],403);
$author = (int)($_SESSION['admin_id'] ?? $_SESSION['user_id']);
session_write_close();
try {
    notice_schema();
    $id = (int)($_POST['id'] ?? 0);
    switch ($_POST['action'] ?? '') {
        case 'overview': notice_overview(); break;
        case 'absence': notice_absence($id); break;
        case 'publish': notice_publish($author); break;
        case 'withdraw':
            db_query('UPDATE school_notices SET withdrawn=1 WHERE id=?',[$id]);
            json_response(true,'تم سحب الإعلان.');
            break;
        case 'retry':
            db_query("UPDATE notice_jobs SET state='waiting' WHERE state='failed' AND attempts<3");
            push_batch();
            break;
        case 'deliver': push_batch(); break;
        default: json_response(false,'طلب غير صالح.',[],400);
    }
} catch (Throwable $error) {
    if (db_connection()->inTransaction()) db_connection()->rollBack();
    if ($error->getCode()==='23000') json_response(false,'سبق نشر هذا الإعلان أو الغياب.',[],409);
    error_log('Admin notices: '.$error->getCode());
    json_response(false,'تعذرت العملية. حدّث اللائحة للتحقق من حالة النشر.',[],500);
}
