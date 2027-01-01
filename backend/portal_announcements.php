<?php
declare(strict_types=1);

session_name('SchoolPortal');
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/portal_access.php';
header('Cache-Control: no-store');

try {
    $student = require_portal_student($_SERVER['HTTP_X_PORTAL_TOKEN'] ?? null);
    session_write_close();
    ensure_announcements_table();
    $className = $student['class_name'];
    
    // Fetch announcements
    $announcements = db_query(
        "SELECT a.id, a.title, a.content, a.type, a.created_at,
            a.file_path, a.file_path AS attachment_url,
            t.full_name as teacher_name
         FROM announcements a
         JOIN teachers t ON a.teacher_id = t.id
         WHERE a.class_name = :class_name OR a.class_name IS NULL OR a.class_name = 'all'
         ORDER BY a.created_at DESC",
        ['class_name' => $className]
    )->fetchAll(PDO::FETCH_ASSOC);
    
    json_response(true, 'تم جلب الإعلانات بنجاح.', ['announcements' => $announcements]);
} catch (Throwable $e) {
    error_log('Portal Announcements List Error: ' . $e->getMessage());
    json_response(false, 'حدث خطأ أثناء جلب الإعلانات.', [], 500);
}
