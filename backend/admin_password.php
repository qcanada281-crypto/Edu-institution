<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';
ensure_post_request();
$role = require_admin_access(['director', 'secretary']);
$profile = get_admin_login_profile($role);
$id = (int) ($_SESSION['user_id'] ?? 0);
if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'XMLHttpRequest'
    || !$profile || $id <= 0 || ($_SESSION['user_role'] ?? '') !== $role
    || ($_POST['expected_role'] ?? $role) !== $role
    || strtolower((string) ($_SESSION['user_email'] ?? '')) !== $profile['email']) {
    json_response(false, 'يرجى تسجيل الدخول من جديد.', [], 403);
}
if (($_POST['action'] ?? '') === 'check_session') {
    json_response(true, 'الجلسة صالحة.');
}

$current = $_POST['current_password'] ?? null;
$new = $_POST['new_password'] ?? null;
if (!is_string($current) || $current === '' || !is_string($new)
    || !preg_match('/^.{10,}$/usD', $new) || strlen($new) > 72 || str_contains($new, "\0")) {
    json_response(false, 'أدخل كلمة المرور الحالية وكلمة جديدة من 10 أحرف على الأقل وبحد أقصى 72 بايت.', [], 400);
}
if ($new !== ($_POST['confirmation'] ?? null) || $new === $current) {
    json_response(false, 'تأكد من تطابق الكلمتين الجديدتين واختلافهما عن الحالية.', [], 400);
}
if (!check_rate_limit('admin_password_' . $id, 5, 60)) {
    json_response(false, 'محاولات كثيرة. انتظر دقيقة ثم حاول مجدداً.', [], 429);
}

try {
    $account = db_query(
        "SELECT code FROM admins WHERE id = :id AND email = :email AND status = 'active'",
        ['id' => $id, 'email' => $profile['email']]
    )->fetch();
    if (!$account || !password_verify($current, $account['code'])) {
        json_response(false, 'كلمة المرور الحالية غير صحيحة.', [], 400);
    }
    $update = db_query(
        "UPDATE admins SET code = :new WHERE id = :id AND status = 'active' AND BINARY code = :old",
        ['new' => password_hash($new, PASSWORD_DEFAULT), 'id' => $id, 'old' => $account['code']]
    );
    if ($update->rowCount() !== 1) {
        json_response(false, 'تغيّرت بيانات الحساب. سجّل الدخول من جديد.', [], 409);
    }
    secure_session_regenerate();
    json_response(true, 'تم تغيير كلمة المرور بنجاح.');
} catch (Throwable $exception) {
    json_response(false, 'تعذر تغيير كلمة المرور. حاول لاحقاً.', [], 500);
}
