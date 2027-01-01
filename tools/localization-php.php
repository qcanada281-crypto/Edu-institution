<?php
declare(strict_types=1);
require_once __DIR__ . '/../backend/i18n.php';

function check_translation(bool $result): void
{
    if (!$result) throw new RuntimeException('Localization check failed');
}

foreach (['fr', 'ar', 'invalid'] as $language) {
    $_COOKIE['school_lang'] = $language;
    $fr = $language === 'fr';
    check_translation(school_language() === ($fr ? 'fr' : 'ar'));
    $payload = ['message' => 'معلومات الدخول غير صحيحة.', 'data' => ['name' => 'Parent', 'code' => 'S1']];
    $result = json_decode(school_json($payload), true, 512, JSON_THROW_ON_ERROR);
    check_translation($result['data'] === $payload['data']);
    check_translation($result['message'] === ($fr ? 'Identifiants incorrects.' : $payload['message']));
    check_translation(school_text('Session expirée.') === ($fr ? 'Session expirée.' : 'انتهت الجلسة.'));
    check_translation(school_text('Unknown #12') === 'Unknown #12');
    check_translation(school_text('تم تسجيل دخول {} بنجاح.', ['{}' => 'X']) ===
        ($fr ? 'Connexion réussie au compte X.' : 'تم تسجيل دخول X بنجاح.'));
}
echo "PHP localization OK\n";

