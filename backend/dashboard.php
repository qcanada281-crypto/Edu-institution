<?php
require_once 'config.php';
session_start();

if(!isset($_SESSION['user_id'])) {
    header("Location: ../index.html#login-popup");
    exit();
}

$stmt = $pdo->prepare("SELECT * FROM users WHERE id = ?");
$stmt->execute([$_SESSION['user_id']]);
$user = $stmt->fetch();

$messages = $pdo->query("SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 5")->fetchAll();
?>
<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <script src="../js/messages.js"></script>
    <script src="../js/i18n.js"></script>
    <link rel="stylesheet" href="../css/i18n.css">
    <title>لوحة التحكم</title>
    <link rel="stylesheet" href="../css/style.css">
</head>
<body>
    <div class="dashboard">
        <h1>مرحباً <bdi><?= htmlspecialchars($user['fullname']) ?></bdi></h1>
        <h2>آخر الرسائل</h2>
        <table>
            <thead>
                <tr>
                    <th scope="col">الاسم</th>
                    <th scope="col">البريد الإلكتروني</th>
                    <th scope="col">الرسالة</th>
                </tr>
            </thead>
            <tbody translate="no">
            <?php foreach($messages as $msg): ?>
            <tr>
                <td><?= htmlspecialchars($msg['name']) ?></td>
                <td><?= htmlspecialchars($msg['email']) ?></td>
                <td><?= htmlspecialchars($msg['message']) ?></td>
            </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <a href="logout.php" class="btn">تسجيل خروج</a>
    </div>
</body>
</html>
