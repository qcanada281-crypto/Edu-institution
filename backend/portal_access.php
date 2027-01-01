<?php
declare(strict_types=1);

function portal_phone(string $value): string
{
    return preg_replace('/[^0-9]/', '', $value);
}

// Server-only change detector, never an authentication token or a response field.
function portal_identity_stamp(array $student, string $reader): string
{
    $identity = [$reader, (int)$student['id'], (string)$student['student_code'], (string)$student['birth_date']];
    if ($reader === 'parent') {
        $identity[] = portal_phone((string)($student['guardian_phone'] ?? ''));
    }
    return hash('sha256', json_encode($identity, JSON_THROW_ON_ERROR));
}

function portal_session_matches(array $session, mixed $token): bool
{
    return ($session['logged_in'] ?? null) === true
        && ($session['user_role'] ?? null) === 'student'
        && in_array($session['reader'] ?? null, ['student', 'parent'], true)
        && is_int($session['user_id'] ?? null) && $session['user_id'] > 0
        && is_string($token) && $token !== ''
        && is_string($session['portal_token'] ?? null)
        && hash_equals($session['portal_token'], $token);
}

function portal_identity_matches(array $session, array $student): bool
{
    $reader = $session['reader'] ?? null;
    if (!in_array($reader, ['student', 'parent'], true)
        || !isset($student['id'], $student['student_code'], $student['birth_date'])
        || ($session['user_id'] ?? null) !== (int)$student['id']
        || !is_string($session['portal_identity'] ?? null)) {
        return false;
    }
    if ($reader === 'parent' && strlen(portal_phone((string)($student['guardian_phone'] ?? ''))) < 8) {
        return false;
    }
    return hash_equals($session['portal_identity'], portal_identity_stamp($student, $reader));
}

// Resolve the student from the authenticated session, including their current class.
function require_portal_student(mixed $token): array
{
    if (!portal_session_matches($_SESSION, $token)) {
        json_response(false, 'Session expirée.', [], 401);
    }
    $student = db_query(
        'SELECT id, student_code, birth_date, guardian_phone, first_name, last_name, class_name, level
         FROM students WHERE id = ? LIMIT 1',
        [$_SESSION['user_id']]
    )->fetch();
    if (!$student || !portal_identity_matches($_SESSION, $student)) {
        $_SESSION = [];
        session_destroy();
        json_response(false, 'Session expirée.', [], 401);
    }
    unset($student['birth_date'], $student['guardian_phone']);
    return $student;
}
