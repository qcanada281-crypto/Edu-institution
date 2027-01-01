<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
session_save_path(sys_get_temp_dir());
require __DIR__ . '/../backend/config.php';

function check_policy(bool $ok, string $name): void {
    if (!$ok) throw new RuntimeException($name);
}

$fixture = tempnam(sys_get_temp_dir(), 'school');
$log = tempnam(sys_get_temp_dir(), 'event');
try {
    $before = session_id();
    $_SESSION = ['admin_role'=>'director', 'portal_token'=>'fixture'];
    $oldToken = generate_csrf_token();
    check_policy(verify_csrf_token($oldToken), 'csrf round trip');
    school_begin_login();
    check_policy(session_id() !== $before && array_keys($_SESSION) === ['authenticated_at'], 'rotate and clear');
    check_policy(!verify_csrf_token($oldToken), 'discard previous token');
    $password = bin2hex(random_bytes(12));
    $hash = password_hash($password, PASSWORD_DEFAULT);
    check_policy(password_verify($password, $hash) && !password_verify('other', $hash), 'PHP password round trip');
    $db = new PDO('sqlite::memory:');
    $db->exec('CREATE TABLE rate_limits (ip_address TEXT, action_key TEXT, attempts INTEGER, window_start INTEGER, PRIMARY KEY(ip_address,action_key))');
    $db->beginTransaction();
    foreach ([100=>true,101=>true,102=>false,159=>false,160=>true] as $now=>$ok) {
        check_policy(school_take_attempt($db, 'fixture', 'login', 2, 60, $now) === $ok, 'attempt window');
    }
    check_policy(school_take_attempt($db, 'fixture', 'other', 2, 60, 160), 'independent action');
    $db->rollBack();
    check_policy((int)$db->query('SELECT COUNT(*) FROM rate_limits')->fetchColumn() === 0, 'rollback');
    $_SESSION['logged_in'] = true;
    $start = $_SESSION['authenticated_at'];
    check_policy(!school_session_expired($_SESSION, $start + 28799), 'within lifetime');
    check_policy(school_session_expired($_SESSION, $start + 28800), 'absolute expiry');
    check_policy(school_session_expired($_SESSION, $start - 1), 'invalid clock');
    check_policy(school_session_expired(['logged_in'=>true], $start), 'legacy session');
    check_policy(!school_session_expired([], $start), 'guest');
    check_policy(school_admin_allowed('director', null) && school_admin_allowed('secretary', null), 'admin defaults');
    check_policy(!school_admin_allowed('secretary', ['director']) && !school_admin_allowed('teacher', ['teacher']), 'role limits');
    check_policy(require_fields(['x'=>[], 'y'=>0], ['x','y']) === ['x'], 'scalar fields');
    foreach ([['POST','cross-site',true],['GET','cross-site',false],['POST','same-origin',false],['POST','',false]] as [$method,$site,$expected]) {
        check_policy(school_cross_site_write(['REQUEST_METHOD'=>$method,'HTTP_SEC_FETCH_SITE'=>$site]) === $expected, 'fetch metadata');
    }
    file_put_contents($fixture, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='));
    check_policy(school_gallery_extension($fixture) === 'png', 'PNG');
    file_put_contents($fixture, str_repeat(' ', 5242881), FILE_APPEND);
    clearstatcache();
    check_policy(school_gallery_extension($fixture) === null, 'size limit');
    file_put_contents($fixture, 'plain text');
    clearstatcache();
    check_policy(school_gallery_extension($fixture) === null, 'non-image');
    ini_set('error_log', $log);
    school_security_event('http_403');
    school_security_event('private fixture');
    $events = file_get_contents($log);
    check_policy(str_contains($events, 'http_403') && !str_contains($events, 'fixture'), 'event allowlist');
    foreach (['admin_auth','teacher_auth','login','portal_auth'] as $flow) {
        $source = file_get_contents(__DIR__ . '/../backend/' . $flow . '.php');
        check_policy(substr_count($source, 'school_begin_login();') === 1, $flow);
    }
    $reset = file_get_contents(__DIR__ . '/../backend/reset_password.php');
    check_policy(!str_contains($reset, 'getMessage(') && !str_contains($reset, "'debug'"), 'reset error contract');
    $config = file_get_contents(__DIR__ . '/../backend/config.php');
    check_policy(str_contains($config, 'PDO::ATTR_EMULATE_PREPARES => false') && str_contains($config, 'PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION'), 'PDO configuration');
    check_policy(str_contains($config, 'Cache-Control: private, no-store'), 'cache policy');
    check_policy(substr_count(file_get_contents(__DIR__ . '/../backend/gallery_api.php'), 'school_gallery_extension(') === 2, 'both gallery operations');
    echo "Security policy checks passed\n";
} finally {
    session_destroy();
    unlink($fixture);
    unlink($log);
}
