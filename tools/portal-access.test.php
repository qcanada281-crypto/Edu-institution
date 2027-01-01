<?php
declare(strict_types=1);

// CLI only. The session, account data and query result below are synthetic.
if (PHP_SAPI !== 'cli') exit;
require_once __DIR__ . '/../backend/portal_access.php';

function check_access(bool $ok, string $label): void
{
    if (!$ok) throw new RuntimeException($label);
}

function db_query(string $sql, array $args): object
{
    global $fixture, $reads;
    check_access($args === [17], 'Only the session chooses the student');
    ++$reads;
    return new class($fixture) {
        public function __construct(private array|false $row) {}
        public function fetch(): array|false { return $this->row; }
    };
}

function json_response(bool $success, string $message, array $data, int $status): never
{
    check_access(!$success && $status === 401 && !$data, 'Expected a private, empty denial');
    throw new DomainException('denied');
}

function expect_denial(mixed $token): void
{
    try {
        require_portal_student($token);
    } catch (DomainException $e) {
        return;
    }
    throw new RuntimeException('Expected denial');
}

ini_set('session.use_cookies', '0');
session_save_path(sys_get_temp_dir());
session_cache_limiter('');
$base = ['id'=>17, 'student_code'=>'TEST17', 'birth_date'=>'2010-01-01',
    'guardian_phone'=>'0000 0000 01', 'class_name'=>'A'];
$fixture = $base;
$reads = 0;
$_POST = ['user_id'=>91, 'reader'=>'parent'];
foreach (['student', 'parent'] as $reader) {
    $session = ['logged_in'=>true, 'user_id'=>17, 'user_role'=>'student', 'reader'=>$reader,
        'portal_token'=>'fixture', 'portal_identity'=>portal_identity_stamp($base, $reader)];
    check_access(session_start(), 'Test session must be active');
    $_SESSION = $session;
    $previous = $reads;
    foreach ([null, '', 'other', []] as $invalid) expect_denial($invalid);
    foreach (['logged_in'=>false, 'user_role'=>'teacher', 'reader'=>'unknown', 'user_id'=>0] as $key=>$value) {
        $_SESSION = array_replace($session, [$key=>$value]);
        expect_denial('fixture');
    }
    check_access($previous === $reads, 'No lookup for invalid sessions');
    $_SESSION = $session;
    $fixture = array_replace($base, ['class_name'=>'B', 'guardian_phone'=>'0000000001']);
    $result = require_portal_student('fixture');
    check_access($result['class_name'] === 'B', 'Use current class');
    check_access(!array_key_exists('guardian_phone',$result) && !array_key_exists('birth_date',$result),
        'Private login details excluded');
    session_destroy();
    $changed = array_replace($base, ['guardian_phone'=>'0000000002']);
    check_access(portal_identity_matches($session,$changed) === ($reader==='student'), 'Guardian change');
    $cases = [false, array_replace($base,['id'=>91]), array_replace($base,['student_code'=>'NEW17']),
        array_replace($base,['birth_date'=>'2010-02-02'])];
    if ($reader === 'parent') $cases[] = $changed;
    foreach ($cases as $fixture) {
        check_access(session_start(), 'Test session must be active');
        $_SESSION = $session;
        expect_denial('fixture');
        check_access(!$_SESSION && session_status() === PHP_SESSION_NONE, 'Stale session revoked');
    }
}
echo "Portal access checks passed\n";
