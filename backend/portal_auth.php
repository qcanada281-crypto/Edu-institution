<?php
declare(strict_types=1);

session_name('SchoolPortal');
require_once __DIR__ . '/config.php';
header('Cache-Control: no-store');

ensure_students_table();

ensure_post_request();

function login_portal_student(): array
{
    $missing = require_fields($_POST, ['student_code', 'birth_date']);
    if (!empty($missing)) {
        json_response(false, 'المرجو إدخال كود الطالب وتاريخ الازدياد.');
    }

    $studentCode = strtoupper(clean_input((string) ($_POST['student_code'] ?? '')));
    $birthDate = clean_input((string) ($_POST['birth_date'] ?? ''));

    if (!preg_match('/^[A-Z0-9\-]{5,20}$/', $studentCode)) {
        json_response(false, 'صيغة كود الطالب غير صحيحة.');
    }

    if (!preg_match('/^\d{4}\-\d{2}\-\d{2}$/', $birthDate)) {
        json_response(false, 'تاريخ الازدياد غير صالح.');
    }

    $reader = ($_POST['reader'] ?? '') === 'parent' ? 'parent' : 'student';
    if (!check_rate_limit('portal_login', 20, 60)) {
        json_response(false, 'Veuillez patienter une minute.', [], 429);
    }
    $student = db_query(
        'SELECT
            id,
            student_code,
            first_name,
            last_name,
            guardian_phone,
            class_name,
            level,
            birth_date
         FROM students
         WHERE student_code = :student_code
           AND birth_date = :birth_date
         LIMIT 1',
        [
            'student_code' => $studentCode,
            'birth_date' => $birthDate,
        ]
    )->fetch();

    $phone = static fn($value) => preg_replace('/[^0-9]/', '', (string)$value);
    $registered = $phone($student['guardian_phone'] ?? '');
    if (!$student || ($reader === 'parent' && (strlen($registered)<8
        || !hash_equals($registered, $phone($_POST['guardian_phone'] ?? ''))))) {
        json_response(false, 'المعطيات غير صحيحة. تأكد من كود الطالب وتاريخ الازدياد.', [], 401);
    }
    return [$student, $reader];
}

try {
    $refresh = ($_POST['action'] ?? '') === 'records';
    if ($refresh) {
        $token = $_SERVER['HTTP_X_PORTAL_TOKEN'] ?? '';
        if (empty($_SESSION['portal_token']) || !hash_equals($_SESSION['portal_token'], $token)
            || ($_SESSION['user_role'] ?? '') !== 'student' || empty($_SESSION['logged_in'])) {
            json_response(false, 'Session expirée.', [], 401);
        }
        $student = db_query(
            'SELECT id, student_code, first_name, last_name, class_name, level FROM students WHERE id=?',
            [(int)$_SESSION['user_id']]
        )->fetch();
        if (!$student) json_response(false, 'Session expirée.', [], 401);
        $reader = $_SESSION['reader'];
        session_write_close();
    } else {
        [$student, $reader] = login_portal_student();
    }

    $gradeRows = db_query(
        'SELECT
            subject_name,
            continuous_score,
            exam_score,
            coefficient,
            semester
         FROM grades
         WHERE student_id = :student_id
         ORDER BY semester ASC, subject_name ASC',
        ['student_id' => (int) $student['id']]
    )->fetchAll();

    $gradesBySemester = [];
    $globalWeightedSum = 0.0;
    $globalCoefficientSum = 0.0;

    foreach ($gradeRows as $row) {
        $semester = trim((string) ($row['semester'] ?? 'S1'));
        if ($semester === '') {
            $semester = 'S1';
        }

        $continuous = (float) $row['continuous_score'];
        $exam = (float) $row['exam_score'];
        $coefficient = (float) $row['coefficient'];
        if ($coefficient <= 0) {
            $coefficient = 1.0;
        }

        $average = ($continuous * 0.4) + ($exam * 0.6);
        $globalWeightedSum += ($average * $coefficient);
        $globalCoefficientSum += $coefficient;

        if (!isset($gradesBySemester[$semester])) {
            $gradesBySemester[$semester] = [];
        }

        $gradesBySemester[$semester][] = [
            'subject_name' => (string) $row['subject_name'],
            'continuous_score' => number_format($continuous, 2, '.', ''),
            'exam_score' => number_format($exam, 2, '.', ''),
            'coefficient' => number_format($coefficient, 2, '.', ''),
            'average' => number_format($average, 2, '.', ''),
        ];
    }

    $subjectColumn = has_table_column('attendance', 'absence_subject') ? 'absence_subject' : 'NULL AS absence_subject';
    $attendanceRows = db_query(
        'SELECT
            absence_date,
            ' . $subjectColumn . ',
            session_label,
            justified,
            notes
         FROM attendance
         WHERE student_id = :student_id
         ORDER BY absence_date DESC, id DESC',
        ['student_id' => (int) $student['id']]
    )->fetchAll();

    $attendanceRecords = [];
    $justifiedAbsences = 0;

    foreach ($attendanceRows as $row) {
        $isJustified = (int) $row['justified'] === 1;
        if ($isJustified) {
            $justifiedAbsences++;
        }

        $attendanceRecords[] = [
            'absence_date' => (string) $row['absence_date'],
            'session_label' => (string) $row['session_label'],
            'absence_subject' => (string) ($row['absence_subject'] ?? ''),
            'justified' => $isJustified,
            'notes' => $row['notes'] !== null ? (string) $row['notes'] : '',
        ];
    }

    $totalAbsences = count($attendanceRecords);
    $unjustifiedAbsences = $totalAbsences - $justifiedAbsences;
    $attendanceRate = $totalAbsences > 0
        ? max(0, 100 - (int) round(($unjustifiedAbsences / max(1, $totalAbsences)) * 100))
        : 100;

    $globalAverage = $globalCoefficientSum > 0 ? ($globalWeightedSum / $globalCoefficientSum) : 0.0;

    $semesters = array_keys($gradesBySemester);
    sort($semesters);

    if (!$refresh) {
        secure_session_regenerate();
        $_SESSION = [
            'user_id'=>(int)$student['id'], 'user_role'=>'student', 'logged_in'=>true,
            'reader'=>$reader, 'portal_token'=>bin2hex(random_bytes(24))
        ];
    }
    json_response(true, $refresh ? '' : 'تم تسجيل الدخول بنجاح.', [
        'reader'=>$reader,
        'token'=>$_SESSION['portal_token'],
        'student' => [
            'student_code' => (string) $student['student_code'],
            'full_name' => (string) $student['first_name'] . ' ' . (string) $student['last_name'],
            'class_name' => (string) $student['class_name'],
            'level' => (string) $student['level'],
        ],
        'semesters' => $semesters,
        'grades_by_semester' => $gradesBySemester,
        'attendance' => [
            'records' => $attendanceRecords,
            'stats' => [
                'total_absences' => $totalAbsences,
                'justified_absences' => $justifiedAbsences,
                'unjustified_absences' => $unjustifiedAbsences,
                'attendance_rate' => $attendanceRate,
            ],
        ],
        'summary' => [
            'general_average' => number_format($globalAverage, 2, '.', ''),
            'mention' => calculate_mention($globalAverage),
        ],
    ]);
} catch (Throwable $exception) {
    error_log('Portal Auth Error: ' . $exception->getMessage());
    json_response(false, $refresh ? 'Actualisation impossible.' : 'وقع خطأ أثناء تسجيل الدخول للبوابة.', [], 500);
}

