<?php
declare(strict_types=1);

function school_language(): string
{
    return ($_COOKIE['school_lang'] ?? '') === 'fr' ? 'fr' : 'ar';
}

// Read the same JSON object used by static hosts. Never execute catalogue code.
function school_text(string $source, array $values = []): string
{
    static $messages = null;
    if ($messages === null) {
        $messages = [];
        $script = file_get_contents(__DIR__ . '/../js/messages.js');
        if ($script !== false) {
            $json = substr($script, strpos($script, '{'), strrpos($script, '}') - strpos($script, '{') + 1);
            foreach (json_decode($json, true) ?? [] as $entry) {
                foreach ($entry as $label) {
                    $messages[$label] ??= $entry;
                }
            }
        }
    }
    $text = $messages[trim($source)][school_language()] ?? $source;
    return $values ? strtr($text, $values) : $text;
}

function school_json(array $payload, int $flags = 0): string|false
{
    foreach (['message', 'error'] as $field) {
        if (isset($payload[$field]) && is_string($payload[$field])) {
            $payload[$field] = school_text($payload[$field]);
        }
    }
    return json_encode($payload, $flags);
}
