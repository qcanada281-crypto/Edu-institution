<?php
/**
 * Gallery Management API
 * Handles adding, editing, deleting, and listing gallery photos
 */

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config.php';

final class GalleryInputError extends RuntimeException {}

ensure_gallery_photos_table();

// Get PDO connection
$pdo = db_connection();

// Verify admin access for admin operations
function verify_admin_access(): void
{
    if (
        !isset($_SESSION['logged_in']) ||
        $_SESSION['logged_in'] !== true ||
        !isset($_SESSION['user_role']) ||
        !isset($_SESSION['user_email'])
    ) {
        http_response_code(401);
        echo school_json([
            'success' => false,
            'error' => 'يجب تسجيل الدخول أولاً'
        ]);
        exit;
    }

    $allowed_roles = ['director', 'secretary'];
    if (!in_array((string) $_SESSION['user_role'], $allowed_roles, true)) {
        http_response_code(403);
        echo school_json([
            'success' => false,
            'error' => 'ليس لديك صلاحيات كافية'
        ]);
        exit;
    }
}

try {
    $action = $_GET['action'] ?? $_POST['action'] ?? null;
    
    // Only check admin access for admin operations
    if (in_array($action, ['admin_list', 'upload', 'edit', 'delete', 'get'])) {
        verify_admin_access();
    }
    
    switch ($action) {
        case 'get':
            $id = (int)($_GET['id'] ?? $_POST['id'] ?? 0);
            if ($id <= 0) {
                throw new GalleryInputError('معرف الصورة غير صحيح');
            }
            $stmt = $pdo->prepare("SELECT * FROM `gallery_photos` WHERE id = ?");
            $stmt->execute([$id]);
            $photo = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$photo) {
                throw new GalleryInputError('الصورة غير موجودة');
            }
            echo school_json([
                'success' => true,
                'data' => $photo
            ]);
            break;

        case 'list':
            // Fetch all gallery photos
            $category = $_GET['category'] ?? null;
            
            if ($category && in_array($category, ['trips', 'events', 'ceremonies', 'activities', 'other'])) {
                $stmt = $pdo->prepare("
                    SELECT * FROM `gallery_photos`
                    WHERE category = ? AND is_published = 1
                    ORDER BY photo_date DESC, created_at DESC
                ");
                $stmt->execute([$category]);
            } else {
                $stmt = $pdo->query("
                    SELECT * FROM `gallery_photos`
                    WHERE is_published = 1
                    ORDER BY photo_date DESC, created_at DESC
                ");
            }
            
            $photos = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            echo school_json([
                'success' => true,
                'count' => count($photos),
                'data' => $photos
            ]);
            break;
            
        case 'admin_list':
            // Fetch all photos for admin (including unpublished)
            $stmt = $pdo->query("
                SELECT * FROM `gallery_photos`
                ORDER BY photo_date DESC, created_at DESC
            ");
            
            $photos = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            echo school_json([
                'success' => true,
                'count' => count($photos),
                'data' => $photos
            ]);
            break;
            
        case 'upload':
            // Handle file upload
            $uploadedFile = $_FILES['photo_file'] ?? $_FILES['image'] ?? null;
            if (!is_array($uploadedFile) || ($uploadedFile['error'] ?? null) !== UPLOAD_ERR_OK
                || !is_string($uploadedFile['tmp_name'] ?? null) || !is_uploaded_file($uploadedFile['tmp_name'])) {
                throw new GalleryInputError('لم يتم اختيار صورة');
            }
            
            $title = trim($_POST['title'] ?? '');
            $description = trim($_POST['description'] ?? '');
            $category = trim($_POST['category'] ?? '');
            $photo_date = trim($_POST['photo_date'] ?? date('Y-m-d'));
            $author_name = trim($_POST['author_name'] ?? $_SESSION['user_name'] ?? 'المؤسسة');
            $location_label = trim($_POST['location'] ?? $_POST['location_label'] ?? '');
            
            if (empty($title)) {
                throw new GalleryInputError('اسم الصورة مطلوب');
            }
            
            if (!in_array($category, ['trips', 'events', 'ceremonies', 'activities', 'other'])) {
                throw new GalleryInputError('فئة الصورة غير صحيحة');
            }
            
            // Validate file
            $file = $uploadedFile;
            if ($file['size'] > 5 * 1024 * 1024) { // 5MB max
                throw new GalleryInputError('حجم الصورة أكبر من 5MB');
            }
            $ext = school_gallery_extension($file['tmp_name']);
            if ($ext === null) {
                throw new GalleryInputError('صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP');
            }
            
            // Create unique filename
            $upload_dir = __DIR__ . '/../images/gallery/';
            if (!is_dir($upload_dir)) {
                mkdir($upload_dir, 0755, true);
            }
            
            $filename = 'photo_' . bin2hex(random_bytes(16)) . '.' . $ext;
            $filepath = $upload_dir . $filename;
            
            if (!move_uploaded_file($file['tmp_name'], $filepath)) {
                throw new GalleryInputError('فشل تحميل الصورة');
            }
            
            // Save to database
            $stmt = $pdo->prepare("
                INSERT INTO `gallery_photos`
                (title, description, category, image_path, image_filename, location_label, author_name, photo_date, is_published)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
            ");

            $image_path = 'images/gallery/' . $filename;
            $stmt->execute([$title, $description, $category, $image_path, $filename, $location_label, $author_name, $photo_date]);
            
            $photo_id = $pdo->lastInsertId();
            
            // Get the inserted photo
            $stmt = $pdo->prepare("SELECT * FROM `gallery_photos` WHERE id = ?");
            $stmt->execute([$photo_id]);
            $photo = $stmt->fetch(PDO::FETCH_ASSOC);
            
            echo school_json([
                'success' => true,
                'message' => 'تم رفع الصورة بنجاح',
                'data' => $photo
            ]);
            break;
            
        case 'edit':
            // Edit photo details
            $id = (int)($_POST['id'] ?? 0);
            $title = trim($_POST['title'] ?? '');
            $description = trim($_POST['description'] ?? '');
            $category = trim($_POST['category'] ?? '');
            $location_label = trim($_POST['location'] ?? $_POST['location_label'] ?? '');
            $photo_date = trim($_POST['photo_date'] ?? date('Y-m-d'));
            $author_name = trim($_POST['author_name'] ?? '');
            $is_published = isset($_POST['is_published']) ? (int)$_POST['is_published'] : 1;
            
            if ($id === 0) {
                throw new GalleryInputError('معرف الصورة غير صحيح');
            }
            
            if (empty($title)) {
                throw new GalleryInputError('اسم الصورة مطلوب');
            }
            
            if (!in_array($category, ['trips', 'events', 'ceremonies', 'activities', 'other'])) {
                throw new GalleryInputError('فئة الصورة غير صحيحة');
            }
            
            // Verify photo exists
            $stmt = $pdo->prepare("SELECT * FROM `gallery_photos` WHERE id = ?");
            $stmt->execute([$id]);
            $photo = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$photo) {
                throw new GalleryInputError('الصورة غير موجودة');
            }

            $image_path = $photo['image_path'];
            $filename = $photo['image_filename'];

            // Check if new image file was uploaded
            $uploadedFile = $_FILES['photo_file'] ?? $_FILES['image'] ?? null;
            if ($uploadedFile !== null && ($uploadedFile['error'] ?? null) !== UPLOAD_ERR_NO_FILE) {
                if (($uploadedFile['error'] ?? null) !== UPLOAD_ERR_OK || !is_string($uploadedFile['tmp_name'] ?? null)
                    || !is_uploaded_file($uploadedFile['tmp_name'])) {
                    throw new GalleryInputError('لم يتم اختيار صورة');
                }
                $ext = school_gallery_extension($uploadedFile['tmp_name']);
                if ($ext === null) {
                    throw new GalleryInputError('صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP');
                }
                if ($uploadedFile['size'] > 5 * 1024 * 1024) {
                    throw new GalleryInputError('حجم الصورة أكبر من 5MB');
                }
                $upload_dir = __DIR__ . '/../images/gallery/';
                if (!is_dir($upload_dir)) {
                    mkdir($upload_dir, 0755, true);
                }
                $new_filename = 'photo_' . bin2hex(random_bytes(16)) . '.' . $ext;
                $new_filepath = $upload_dir . $new_filename;

                if (move_uploaded_file($uploadedFile['tmp_name'], $new_filepath)) {
                    // Delete old file if exists and not default
                    if (!empty($photo['image_path'])) {
                        $old_file = __DIR__ . '/../' . $photo['image_path'];
                        if (file_exists($old_file) && is_file($old_file) && strpos($photo['image_path'], 'kawkab_alouloum') === false) {
                            @unlink($old_file);
                        }
                    }
                    $image_path = 'images/gallery/' . $new_filename;
                    $filename = $new_filename;
                }
            }

            // Update photo
            $stmt = $pdo->prepare("
                UPDATE `gallery_photos`
                SET title = ?, description = ?, category = ?, location_label = ?, photo_date = ?, author_name = ?, is_published = ?, image_path = ?, image_filename = ?
                WHERE id = ?
            ");
            
            $stmt->execute([$title, $description, $category, $location_label, $photo_date, $author_name, $is_published, $image_path, $filename, $id]);
            
            // Get updated photo
            $stmt = $pdo->prepare("SELECT * FROM `gallery_photos` WHERE id = ?");
            $stmt->execute([$id]);
            $updatedPhoto = $stmt->fetch(PDO::FETCH_ASSOC);

            echo school_json([
                'success' => true,
                'message' => 'تم تحديث الصورة بنجاح',
                'data' => $updatedPhoto
            ]);
            break;
            
        case 'delete':
            // Delete photo
            $id = (int)($_POST['id'] ?? 0);
            
            if ($id === 0) {
                throw new GalleryInputError('معرف الصورة غير صحيح');
            }
            
            // Get photo to delete file
            $stmt = $pdo->prepare("SELECT * FROM `gallery_photos` WHERE id = ?");
            $stmt->execute([$id]);
            $photo = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$photo) {
                throw new GalleryInputError('الصورة غير موجودة');
            }
            
            // Delete file
            $file_path = __DIR__ . '/../' . $photo['image_path'];
            if (file_exists($file_path)) {
                unlink($file_path);
            }
            
            // Delete from database
            $stmt = $pdo->prepare("DELETE FROM `gallery_photos` WHERE id = ?");
            $stmt->execute([$id]);
            
            echo school_json([
                'success' => true,
                'message' => 'تم حذف الصورة بنجاح'
            ]);
            break;
            
        default:
            throw new GalleryInputError('إجراء غير معروف');
    }
    
} catch (Throwable $e) {
    $expected = $e instanceof GalleryInputError;
    if (!$expected) {
        school_security_event('gallery_error');
    }
    http_response_code($expected ? 400 : 500);
    echo school_json([
        'success' => false,
        'error' => $expected ? $e->getMessage() : 'وقع خطأ أثناء إرسال الطلب، المرجو المحاولة لاحقاً.'
    ]);
    exit;
}
?>
