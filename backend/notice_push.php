<?php
declare(strict_types=1);

// Send only an empty wake-up. No student names, class data or announcements leave the portal.
function push_origin(string $endpoint): string
{
    if (strlen($endpoint)>2048 || !preg_match('~^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)?push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)/[a-zA-Z0-9_:.%?=&/-]+$~D', $endpoint, $match)) {
        throw new InvalidArgumentException('Unsupported push service');
    }
    return 'https://'.$match[1];
}

function push_encode(string $bytes): string
{
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

function push_keys(): array
{
    if (!extension_loaded('openssl') || !extension_loaded('curl')) throw new RuntimeException('Push unavailable');
    $sql = 'SELECT public_key,private_key FROM notice_keys WHERE id=1';
    $keys = db_query($sql)->fetch();
    if ($keys) return $keys;
    $options = ['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1'];
    $localConfig = dirname(PHP_BINARY).'/extras/openssl/openssl.cnf';
    if (PHP_OS_FAMILY==='Windows' && is_file($localConfig)) $options['config'] = $localConfig;
    $key = openssl_pkey_new($options);
    if (!$key || !openssl_pkey_export($key,$pem,null,$options)) throw new RuntimeException('Cannot initialize Web Push');
    $ec = openssl_pkey_get_details($key)['ec'];
    $public = push_encode(chr(4).str_pad($ec['x'],32,chr(0),STR_PAD_LEFT).str_pad($ec['y'],32,chr(0),STR_PAD_LEFT));
    db_query('INSERT IGNORE INTO notice_keys VALUES (1,?,?)', [$public,$pem]);
    return db_query($sql)->fetch();
}

// RFC 8292. OpenSSL emits two DER integers, ES256 expects two fixed-width fields.
function push_authorization(string $origin, array $keys): string
{
    $claims = ['aud'=>$origin,'exp'=>time()+3600,'sub'=>'mailto:admin@kawkab-ouloum.ma'];
    $jwt = push_encode('{"typ":"JWT","alg":"ES256"}').'.'.push_encode(json_encode($claims));
    if (!openssl_sign($jwt,$der,$keys['private_key'],OPENSSL_ALGO_SHA256)) throw new RuntimeException('Signing failed');
    $offset = 2;
    $raw = '';
    for ($i=0;$i<2;$i++) {
        $length = ord($der[$offset+1]);
        $integer = ltrim(substr($der,$offset+2,$length),chr(0));
        $raw .= str_pad($integer,32,chr(0),STR_PAD_LEFT);
        $offset += 2+$length;
    }
    return 'Authorization: vapid t='.$jwt.'.'.push_encode($raw).', k='.$keys['public_key'];
}

function push_batch(): void
{
    $jobs = db_query("SELECT j.notice_id,j.device,d.endpoint,n.priority FROM notice_jobs j
        JOIN notice_devices d ON d.device=j.device
        JOIN notice_inbox i ON i.notice_id=j.notice_id AND i.student_id=d.student_id AND i.reader=d.reader
        JOIN school_notices n ON n.id=j.notice_id
        WHERE n.withdrawn=0 AND i.read_at IS NULL AND n.created_at>NOW()-INTERVAL 1 DAY
        AND j.attempts<3 AND (j.state='waiting' OR (j.state='sending' AND j.leased_at<NOW()-INTERVAL 2 MINUTE))
        ORDER BY j.notice_id LIMIT 12")->fetchAll();
    if (!$jobs) json_response(true,'',['more'=>false]);
    $keys = push_keys();
    $multi = curl_multi_init();
    $pending = [];
    foreach ($jobs as $job) {
        $params = [$job['notice_id'],$job['device']];
        $origin = push_origin($job['endpoint']);
        $auth = push_authorization($origin,$keys);
        if (!db_query("UPDATE notice_jobs SET state='sending', leased_at=NOW(),attempts=attempts+1
            WHERE notice_id=? AND device=? AND (state='waiting' OR (state='sending' AND leased_at<NOW()-INTERVAL 2 MINUTE))",$params)->rowCount()) continue;
        $ch = curl_init($job['endpoint']);
        curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>'',CURLOPT_RETURNTRANSFER=>true,
            CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>8,CURLOPT_FOLLOWLOCATION=>false,
            CURLOPT_HTTPHEADER=>[$auth,'TTL: 86400','Urgency: '.($job['priority']==='urgent'?'high':'normal')]]);
        curl_multi_add_handle($multi,$ch);
        $pending[] = [$ch,$params];
    }
    do {
        $result = curl_multi_exec($multi,$running);
        if ($running) curl_multi_select($multi,0.5);
    } while ($running && $result===CURLM_OK);
    foreach ($pending as [$ch,$params]) {
        $code = curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
        $state = $code>=200 && $code<300 ? 'sent' : 'failed';
        db_query('UPDATE notice_jobs SET state=? WHERE notice_id=? AND device=?',[$state,...$params]);
        if (in_array($code,[404,410],true)) db_query('DELETE FROM notice_devices WHERE device=?',[$params[1]]);
        curl_multi_remove_handle($multi,$ch);
    }
    curl_multi_close($multi);
    json_response(true,'',['more'=>count($jobs)===12]);
}
