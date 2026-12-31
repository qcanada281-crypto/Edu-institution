<?php
declare(strict_types=1);

// Snapshot recipients at publication, so a later class change cannot expose old messages.
function notice_schema(): void
{
    // The last table is created only after all preceding tables are ready.
    try {
        db_query('SELECT 1 FROM notice_jobs LIMIT 0');
        return;
    } catch (PDOException $error) {
        if ($error->getCode() !== '42S02') throw $error;
    }
    foreach ([
        "school_notices (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            request_key CHAR(36) UNIQUE NOT NULL, author_id INT UNSIGNED NOT NULL,
            absence_id INT UNSIGNED NULL UNIQUE, title VARCHAR(150) NOT NULL, body TEXT NOT NULL,
            priority VARCHAR(12) NOT NULL, audience VARCHAR(12) NOT NULL, target TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, withdrawn TINYINT NOT NULL DEFAULT 0)",
        "notice_inbox (notice_id INT UNSIGNED NOT NULL, student_id INT UNSIGNED NOT NULL,
            reader VARCHAR(8) NOT NULL, read_at DATETIME NULL, confirmed_at DATETIME NULL,
            PRIMARY KEY(notice_id,student_id,reader), INDEX inbox(student_id,reader,read_at))",
        "notice_devices (device CHAR(64) PRIMARY KEY, student_id INT UNSIGNED NOT NULL,
            reader VARCHAR(8) NOT NULL, endpoint TEXT NOT NULL, INDEX owner(student_id,reader))",
        "notice_keys (id TINYINT PRIMARY KEY, public_key VARCHAR(100) NOT NULL, private_key TEXT NOT NULL)",
        "notice_jobs (notice_id INT UNSIGNED NOT NULL, device CHAR(64) NOT NULL,
            state VARCHAR(10) DEFAULT 'waiting', attempts TINYINT DEFAULT 0,
            leased_at DATETIME NULL, PRIMARY KEY(notice_id,device), INDEX queue(state,attempts))"
    ] as $table) {
        db_query("CREATE TABLE IF NOT EXISTS $table ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }
}

function notice_input(string $name, int $limit): string
{
    $value = $_POST[$name] ?? '';
    if (!is_string($value) || trim($value) === '' || mb_strlen($value) > $limit) {
        json_response(false, 'تحقق من الحقول المطلوبة وطول النص.', [], 422);
    }
    return trim($value);
}

function notice_publish(int $author): void
{
    $title = notice_input('title', 150);
    $body = notice_input('body', 3000);
    $priority = notice_input('priority', 12);
    $audience = notice_input('audience', 12);
    $scope = notice_input('scope', 12);
    $key = notice_input('key', 36);
    $absence = (int) ($_POST['absence'] ?? 0);
    $columns = ['class'=>'class_name', 'level'=>'level', 'student'=>'student_code'];
    if (!in_array($priority, ['normal','important','urgent'], true)
        || !in_array($audience, ['student','parent','both','teacher','school'], true)
        || (in_array($audience, ['teacher','school'], true) && $scope !== 'all')
        || !preg_match('/^[a-f0-9-]{36}$/D', $key)
        || ($scope !== 'all' && !isset($columns[$scope]))) {
        json_response(false, 'اختيار غير صالح.', [], 422);
    }
    $values = $scope === 'all' ? [] : ($_POST['targets'] ?? []);
    if (!is_array($values) || count($values) > 150 || ($scope !== 'all' && !$values)) {
        json_response(false, 'حدّد المستفيدين أولاً.', [], 422);
    }
    foreach ($values as $value) {
        if (!is_string($value) || trim($value) === '' || mb_strlen($value) > 50) {
            json_response(false, 'اختيار غير صالح.', [], 422);
        }
    }
    $where = "registration_status IN ('approved','registered')";
    if ($values) {
        $where .= ' AND '.$columns[$scope].' IN ('.implode(',', array_fill(0,count($values),'?')).')';
    }
    $db = db_connection();
    $db->beginTransaction();
    if ($absence && !db_query("SELECT id FROM teacher_absences WHERE id=? AND status='approved' FOR UPDATE", [$absence])->fetch()) {
        $db->rollBack();
        json_response(false, 'يجب اعتماد الغياب أولاً.', [], 409);
    }
    $target = $values ? implode('، ', $values) : 'كل المؤسسة';
    db_query('INSERT INTO school_notices (request_key,author_id,absence_id,title,body,priority,audience,target)
        VALUES (?,?,?,?,?,?,?,?)', [$key,$author,$absence ?: null,$title,$body,$priority,$audience,$target]);
    $id = (int)$db->lastInsertId();
    $total = 0;
    $readers = match ($audience) {
        'both' => ['student','parent'],
        'school' => ['student','parent','teacher'],
        default => [$audience],
    };
    foreach ($readers as $reader) {
        // The legacy student_id column identifies a recipient within its reader namespace.
        if ($reader === 'teacher') {
            $total += db_query("INSERT INTO notice_inbox(notice_id,student_id,reader)
                SELECT ?,id,'teacher' FROM teachers WHERE status='active'", [$id])->rowCount();
            continue;
        }
        $extra = $reader === 'parent' ? " AND TRIM(guardian_phone) <> ''" : '';
        $total += db_query("INSERT INTO notice_inbox(notice_id,student_id,reader)
            SELECT ?,id,? FROM students WHERE $where $extra", [$id,$reader,...$values])->rowCount();
    }
    if (!$total) {
        $db->rollBack();
        json_response(false, 'لا يوجد مستفيدون مطابقون.', [], 422);
    }
    db_query('INSERT INTO notice_jobs(notice_id,device)
        SELECT i.notice_id,d.device FROM notice_inbox i JOIN notice_devices d
        ON i.student_id=d.student_id AND i.reader=d.reader WHERE i.notice_id=?', [$id]);
    $db->commit();
    json_response(true, 'تم النشر في حسابات المستفيدين.', ['total'=>$total,'id'=>$id]);
}

function notice_overview(): void
{
    $items = db_query("SELECT n.id,n.title,n.target,n.audience,n.created_at,n.withdrawn,
        COUNT(*) total,COUNT(i.read_at) seen,COUNT(i.confirmed_at) confirmed
        FROM school_notices n JOIN notice_inbox i ON n.id=i.notice_id
        GROUP BY n.id,n.title,n.target,n.audience,n.created_at,n.withdrawn ORDER BY n.id DESC LIMIT 50")->fetchAll();
    $groups = db_query("SELECT DISTINCT class_name,level FROM students
        WHERE registration_status IN ('approved','registered') ORDER BY level,class_name")->fetchAll();
    $jobs = db_query("SELECT j.state,COUNT(*) total FROM notice_jobs j JOIN school_notices n ON n.id=j.notice_id
        WHERE n.withdrawn=0 AND n.created_at>NOW()-INTERVAL 1 DAY AND
        (j.state='sent' OR EXISTS (SELECT 1 FROM notice_devices d JOIN notice_inbox i
        ON d.student_id=i.student_id AND d.reader=i.reader WHERE d.device=j.device AND i.notice_id=j.notice_id
        AND i.read_at IS NULL)) GROUP BY j.state")->fetchAll(PDO::FETCH_KEY_PAIR);
    json_response(true, '', compact('items','groups','jobs'));
}

function notice_absence(int $id): void
{
    $row = db_query("SELECT a.absence_date,t.full_name,t.subject_name,a.teacher_id
        FROM teacher_absences a JOIN teachers t ON t.id=a.teacher_id
        WHERE a.id=? AND a.status='approved'", [$id])->fetch();
    if (!$row) json_response(false,'لم يتم اعتماد الغياب.',[],409);
    $classes = db_query('SELECT DISTINCT class_name FROM teacher_timetable
        WHERE teacher_id=? AND day_of_week=WEEKDAY(?)+1', [$row['teacher_id'],$row['absence_date']])->fetchAll(PDO::FETCH_COLUMN);
    unset($row['teacher_id']);
    json_response(true,'',$row + ['classes'=>$classes]);
}
