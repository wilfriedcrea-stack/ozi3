<?php
/**
 * OZI Webtoon Studio - LWS Paystack Payment & Config API (ozibd.net)
 * Gère l'enregistrement sécurisé des clés Paystack depuis l'Admin,
 * l'initialisation des paiements, la vérification et les webhooks sur hébergement LWS.
 */

$origin = isset($_SERVER['HTTP_ORIGIN']) ? trim((string)$_SERVER['HTTP_ORIGIN']) : '';
$host = isset($_SERVER['HTTP_HOST']) ? trim((string)$_SERVER['HTTP_HOST']) : '';

// Autoriser uniquement les origines de confiance (même domaine / ozibd.net / localhost)
$isAllowedOrigin = false;
if ($origin !== '') {
    $parsedOriginHost = parse_url($origin, PHP_URL_HOST);
    $parsedServerHost = explode(':', $host)[0];
    if ($parsedOriginHost && (
        strcasecmp($parsedOriginHost, $parsedServerHost) === 0 ||
        preg_match('/(^|\.)ozibd\.net$/i', $parsedOriginHost) ||
        $parsedOriginHost === 'localhost' ||
        $parsedOriginHost === '127.0.0.1'
    )) {
        $isAllowedOrigin = true;
    }
}

if ($isAllowedOrigin) {
    header("Access-Control-Allow-Origin: " . $origin);
    header("Access-Control-Allow-Credentials: true");
    header("Vary: Origin");
}
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Studio-Auth, X-Firebase-Token, X-Reader-Uid, X-Paystack-Signature");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

const PAYSTACK_API_BASE = 'https://api.paystack.co';

$rootDir = dirname(__DIR__);
$dataDir = $rootDir . '/data';
$secretFile = $dataDir . '/studio-secret.key';
$studioDataFile = $dataDir . '/studio-data.json';
$configFile = $dataDir . '/paystack-config.json';
$ledgerFile = $dataDir . '/paystack-ledger.json';
$vipStoreFile = $dataDir . '/vip-store.json';

if (!file_exists($dataDir)) {
    if (!@mkdir($dataDir, 0755, true)) {
        http_response_code(500);
        echo json_encode(["success" => false, "error" => "Impossible de créer le répertoire de données LWS."]);
        exit();
    }
}

// Protéger /data contre tout accès HTTP direct (clés, sessions, achats)
$htaccessPath = $dataDir . '/.htaccess';
if (!file_exists($htaccessPath)) {
    @file_put_contents($htaccessPath, "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\n");
}

function getOrCreateSigningSecret(string $secretFile): string {
    if (file_exists($secretFile)) {
        $existing = trim((string)@file_get_contents($secretFile));
        if (strlen($existing) >= 32) {
            return $existing;
        }
    }
    $generated = bin2hex(random_bytes(32));
    @file_put_contents($secretFile, $generated, LOCK_EX);
    @chmod($secretFile, 0600);
    return $generated;
}

function verifySignedToken(?string $token, string $secret): bool {
    if (!$token || strpos($token, 'ozi_srv_v1.') !== 0) return false;
    $parts = explode('.', $token);
    if (count($parts) !== 3) return false;
    [, $payloadB64, $providedSig] = $parts;
    $expectedSig = hash_hmac('sha256', $payloadB64, $secret);
    if (!hash_equals($expectedSig, $providedSig)) return false;

    $padded = str_pad(strtr($payloadB64, '-_', '+/'), strlen($payloadB64) + (4 - strlen($payloadB64) % 4) % 4, '=');
    $decoded = json_decode((string)base64_decode($padded), true);
    if (!is_array($decoded) || empty($decoded['e'])) return false;
    return time() <= (int)$decoded['e'];
}

function readRawAuthorizationHeader(): string {
    $candidates = [
        $_SERVER['HTTP_AUTHORIZATION'] ?? '',
        $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '',
    ];
    if (function_exists('getallheaders')) {
        $hdrs = getallheaders();
        if (is_array($hdrs)) {
            foreach ($hdrs as $k => $v) {
                if (strcasecmp((string)$k, 'Authorization') === 0) {
                    $candidates[] = (string)$v;
                }
            }
        }
    } elseif (function_exists('apache_request_headers')) {
        $hdrs = apache_request_headers();
        if (is_array($hdrs)) {
            foreach ($hdrs as $k => $v) {
                if (strcasecmp((string)$k, 'Authorization') === 0) {
                    $candidates[] = (string)$v;
                }
            }
        }
    }
    foreach ($candidates as $c) {
        $trimmed = trim((string)$c);
        if ($trimmed !== '') return $trimmed;
    }
    return '';
}

function validateSameOriginForCookieAuth(): bool {
    $xrw = $_SERVER['HTTP_X_REQUESTED_WITH'] ?? '';
    return strcasecmp($xrw, 'OziStudio') === 0;
}

function isAdminAuthenticated(string $secret): bool {
    // 1) Dedicated X-Studio-Auth header (never clobbered by Firebase Bearer token)
    $studioHeader = trim((string)($_SERVER['HTTP_X_STUDIO_AUTH'] ?? ''));
    if ($studioHeader !== '' && verifySignedToken($studioHeader, $secret)) {
        return true;
    }
    // 2) Standard Authorization: Bearer ozi_srv_v1... header
    $authHeader = readRawAuthorizationHeader();
    if (preg_match('/^Bearer\s+(.+)$/i', $authHeader, $m)) {
        $bearerToken = trim($m[1]);
        if (verifySignedToken($bearerToken, $secret)) {
            return true;
        }
    }
    // 3) HttpOnly session cookie (even when a Firebase Bearer token is also present)
    if (!empty($_COOKIE['ozi_studio_session'])) {
        $cookieToken = trim((string)$_COOKIE['ozi_studio_session']);
        if (verifySignedToken($cookieToken, $secret) && validateSameOriginForCookieAuth()) {
            return true;
        }
    }
    return false;
}

function requireAdminAuth(string $secret): void {
    if (!isAdminAuthenticated($secret)) {
        http_response_code(401);
        echo json_encode(["success" => false, "error" => "Session administrateur non authentifiée."]);
        exit();
    }
}

function isPlaceholderKey(string $val): bool {
    $lower = strtolower($val);
    return $val === '' || strpos($lower, 'placeholder') !== false || strpos($lower, 'xxx') !== false || $lower === 'sk_test_ozibd_dev_secret';
}

function isValidSecretKeyFormat(string $val): bool {
    return preg_match('/^sk_(live|test)_[A-Za-z0-9_-]{8,}$/', $val) === 1 && !isPlaceholderKey($val);
}

function isValidPublicKeyFormat(string $val): bool {
    return preg_match('/^pk_(live|test)_[A-Za-z0-9_-]{8,}$/', $val) === 1 && !isPlaceholderKey($val);
}

function maskSecretKey(string $secret): string {
    if ($secret === '') return '';
    if (strlen($secret) <= 12) return substr($secret, 0, 7) . '••••';
    return substr($secret, 0, 8) . '••••••••' . substr($secret, -4);
}

function readPaystackConfig(string $configFile): array {
    if (!file_exists($configFile)) {
        return [];
    }
    $decoded = json_decode((string)@file_get_contents($configFile), true);
    return is_array($decoded) ? $decoded : [];
}

function buildConfigSummary(string $configFile, string $originUrl): array {
    $cfg = readPaystackConfig($configFile);
    $secretKey = trim((string)($cfg['secretKey'] ?? ''));
    $publicKey = trim((string)($cfg['publicKey'] ?? ''));
    $hasSecret = $secretKey !== '' && isValidSecretKeyFormat($secretKey);
    $mode = 'unconfigured';
    if ($hasSecret) {
        $mode = strpos($secretKey, 'sk_live_') === 0 ? 'live' : 'test';
    }
    $cleanBase = rtrim($originUrl !== '' ? $originUrl : 'https://ozibd.net', '/');
    return [
        'configured' => $hasSecret,
        'mode' => $mode,
        'hasSecretKey' => $hasSecret,
        'secretKeyMasked' => $hasSecret ? maskSecretKey($secretKey) : '',
        'publicKey' => $publicKey,
        'source' => $hasSecret ? 'admin' : 'none',
        'webhookUrlSuggested' => $cleanBase . '/api/paystack.php?action=webhook',
        'updatedAt' => $cfg['updatedAt'] ?? null,
    ];
}

function readLedger(string $ledgerFile): array {
    $empty = [
        'subscriptions' => [],
        'artbook_purchases' => [],
        'merch_purchases' => [],
        'coin_transactions' => [],
    ];
    if (!file_exists($ledgerFile)) {
        return $empty;
    }
    $raw = @file_get_contents($ledgerFile);
    $decoded = json_decode((string)$raw, true);
    if (!is_array($decoded)) {
        return $empty;
    }
    return [
        'subscriptions' => is_array($decoded['subscriptions'] ?? null) ? $decoded['subscriptions'] : [],
        'artbook_purchases' => is_array($decoded['artbook_purchases'] ?? null) ? $decoded['artbook_purchases'] : [],
        'merch_purchases' => is_array($decoded['merch_purchases'] ?? null) ? $decoded['merch_purchases'] : [],
        'coin_transactions' => is_array($decoded['coin_transactions'] ?? null) ? $decoded['coin_transactions'] : [],
    ];
}

function updateLedger(string $ledgerFile, callable $mutator) {
    $fp = @fopen($ledgerFile, 'c+');
    if (!$fp) {
        throw new RuntimeException("Impossible d'ouvrir le registre des paiements.");
    }
    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        throw new RuntimeException("Impossible de verrouiller le registre des paiements.");
    }
    try {
        rewind($fp);
        $raw = stream_get_contents($fp);
        $decoded = json_decode((string)$raw, true);
        if (!is_array($decoded)) {
            $decoded = [];
        }
        $ledger = [
            'subscriptions' => is_array($decoded['subscriptions'] ?? null) ? $decoded['subscriptions'] : [],
            'artbook_purchases' => is_array($decoded['artbook_purchases'] ?? null) ? $decoded['artbook_purchases'] : [],
            'merch_purchases' => is_array($decoded['merch_purchases'] ?? null) ? $decoded['merch_purchases'] : [],
            'coin_transactions' => is_array($decoded['coin_transactions'] ?? null) ? $decoded['coin_transactions'] : [],
        ];

        $result = $mutator($ledger);

        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($ledger, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
        fflush($fp);
        @chmod($ledgerFile, 0600);
        return $result;
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

function verifyFirebaseIdTokenPhp(string $rootDir): ?array {
    $idToken = '';
    $authHeader = readRawAuthorizationHeader();
    if (preg_match('/^Bearer\s+(.+)$/i', $authHeader, $m)) {
        $candidate = trim($m[1]);
        if ($candidate !== '' && strpos($candidate, 'ozi_srv_v1.') !== 0) {
            $idToken = $candidate;
        }
    }
    if ($idToken === '') {
        $fbHeader = trim((string)($_SERVER['HTTP_X_FIREBASE_TOKEN'] ?? ''));
        if ($fbHeader !== '' && strpos($fbHeader, 'ozi_srv_v1.') !== 0) {
            $idToken = $fbHeader;
        }
    }
    if ($idToken === '' || strlen($idToken) > 8192) {
        return null;
    }
    $cfgPaths = [
        $rootDir . '/data/firebase-applet-config.json',
        $rootDir . '/firebase-applet-config.json',
        dirname($rootDir) . '/firebase-applet-config.json',
    ];
    $apiKey = '';
    foreach ($cfgPaths as $p) {
        if (file_exists($p)) {
            $parsed = json_decode((string)@file_get_contents($p), true);
            if (!empty($parsed['apiKey'])) {
                $apiKey = trim((string)$parsed['apiKey']);
                break;
            }
        }
    }
    if ($apiKey === '') return null;

    $url = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' . rawurlencode($apiKey);
    $payload = json_encode(['idToken' => $idToken]);
    $body = false;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 10);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
        $body = curl_exec($ch);
        curl_close($ch);
    } else {
        $ctx = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => "Content-Type: application/json\r\n",
                'content' => $payload,
                'timeout' => 10,
            ],
        ]);
        $body = @file_get_contents($url, false, $ctx);
    }
    if ($body === false) return null;
    $json = json_decode((string)$body, true);
    $user = $json['users'][0] ?? null;
    if (!is_array($user) || empty($user['localId'])) return null;
    return [
        'uid' => trim((string)$user['localId']),
        'email' => strtolower(trim((string)($user['email'] ?? ''))),
        'emailVerified' => !empty($user['emailVerified']),
    ];
}

function resolveAuthoritativePrice(string $studioDataFile, string $paymentType, string $targetId, float $fallbackAmount): ?int {
    $decoded = [];
    if (file_exists($studioDataFile)) {
        $raw = json_decode((string)@file_get_contents($studioDataFile), true);
        if (is_array($raw)) {
            $decoded = $raw;
        }
    }

    if ($paymentType === 'artbook_purchase') {
        $artbooks = is_array($decoded['artbooks'] ?? null) ? $decoded['artbooks'] : [];
        foreach ($artbooks as $artbook) {
            if (!is_array($artbook)) continue;
            if (($artbook['id'] ?? '') === $targetId || ($artbook['slug'] ?? '') === $targetId) {
                $isFree = !empty($artbook['isFree']);
                $price = isset($artbook['price']) ? (float)$artbook['price'] : 0;
                if ($isFree || $price <= 0) {
                    return null;
                }
                return (int)round($price);
            }
        }
    } elseif ($paymentType === 'artist_subscription' || $paymentType === 'work_pass') {
        $artists = is_array($decoded['artists'] ?? null) ? $decoded['artists'] : [];
        $matched = null;
        foreach ($artists as $artist) {
            if (!is_array($artist)) continue;
            if (($artist['id'] ?? '') === $targetId || ($artist['slug'] ?? '') === $targetId) {
                $matched = $artist;
                break;
            }
        }
        if (!$matched && !empty($artists[0]) && is_array($artists[0])) {
            $matched = $artists[0];
        }
        $configuredPrice = isset($matched['premiumConfig']['priceCfa']) ? (float)$matched['premiumConfig']['priceCfa'] : 0;
        if ($configuredPrice >= 100) {
            return (int)round($configuredPrice);
        }
        return 2000;
    } elseif ($paymentType === 'merch_purchase') {
        $artists = is_array($decoded['artists'] ?? null) ? $decoded['artists'] : [];
        foreach ($artists as $artist) {
            if (!is_array($artist)) continue;
            $items = is_array($artist['merchItems'] ?? null) ? $artist['merchItems'] : [];
            foreach ($items as $item) {
                if (!is_array($item)) continue;
                if (($item['id'] ?? '') === $targetId) {
                    $available = ($item['isAvailable'] ?? true) !== false;
                    $price = isset($item['priceCfa']) ? (float)$item['priceCfa'] : 0;
                    if (!$available || $price <= 0) {
                        return null;
                    }
                    return (int)round($price);
                }
            }
        }
    }

    if ($fallbackAmount < 100 || $fallbackAmount > 10000000) {
        return null;
    }
    return (int)round($fallbackAmount);
}

function sanitizeCallbackUrlPhp(string $rawCallback, string $originUrl, string $defaultCallback): string {
    $trimmed = trim($rawCallback);
    if ($trimmed === '') return $defaultCallback;
    $parsed = @parse_url($trimmed);
    if (!is_array($parsed)) return $defaultCallback;
    $scheme = strtolower((string)($parsed['scheme'] ?? ''));
    $cbHost = strtolower((string)($parsed['host'] ?? ''));
    if (!in_array($scheme, ['http', 'https'], true) || $cbHost === '') {
        return $defaultCallback;
    }
    $originHost = strtolower((string)(parse_url($originUrl, PHP_URL_HOST) ?? 'ozibd.net'));
    $trusted = $cbHost === $originHost || $cbHost === 'ozibd.net' || preg_match('/\.ozibd\.net$/i', $cbHost) || $cbHost === 'localhost' || $cbHost === '127.0.0.1';
    return $trusted ? $trimmed : $defaultCallback;
}

function callPaystackApi(string $method, string $path, string $secretKey, ?array $payload = null): array {
    $url = PAYSTACK_API_BASE . $path;
    $headers = [
        'Authorization: Bearer ' . $secretKey,
        'Content-Type: application/json',
        'Accept: application/json',
    ];

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 20);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 10);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 2);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
        if (strtoupper($method) === 'POST') {
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload ?? []));
        }
        $body = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($body === false) {
            return ['ok' => false, 'status' => 0, 'data' => null, 'error' => $curlErr ?: 'Erreur réseau cURL vers Paystack'];
        }
        $json = json_decode((string)$body, true);
        return ['ok' => ($httpCode >= 200 && $httpCode < 300), 'status' => $httpCode, 'data' => is_array($json) ? $json : null, 'error' => null];
    }

    // Fallback sans extension cURL
    $opts = [
        'http' => [
            'method' => strtoupper($method),
            'header' => implode("\r\n", $headers) . "\r\n",
            'timeout' => 20,
            'ignore_errors' => true,
        ],
        'ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
        ],
    ];
    if (strtoupper($method) === 'POST') {
        $opts['http']['content'] = json_encode($payload ?? []);
    }
    $ctx = stream_context_create($opts);
    $body = @file_get_contents($url, false, $ctx);
    $httpCode = 0;
    if (isset($http_response_header) && is_array($http_response_header)) {
        foreach ($http_response_header as $hdr) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})/', $hdr, $m)) {
                $httpCode = (int)$m[1];
                break;
            }
        }
    }
    if ($body === false) {
        return ['ok' => false, 'status' => $httpCode, 'data' => null, 'error' => 'Impossible de contacter Paystack depuis PHP.'];
    }
    $json = json_decode((string)$body, true);
    return ['ok' => ($httpCode >= 200 && $httpCode < 300), 'status' => $httpCode, 'data' => is_array($json) ? $json : null, 'error' => null];
}

function upsertSubscription(array &$ledger, array $params): array {
    $nowTs = time();
    $nowIso = gmdate('c', $nowTs);
    $expIso = gmdate('c', $nowTs + 30 * 86400);
    $ref = (string)$params['paystackReference'];

    foreach ($ledger['subscriptions'] as $idx => $existing) {
        if (($existing['paystackReference'] ?? '') === $ref) {
            if (($existing['status'] ?? '') === 'active') {
                return $existing;
            }
            $updated = array_merge($existing, [
                'status' => 'active',
                'startDate' => $nowIso,
                'expirationDate' => $expIso,
                'customerEmail' => $params['customerEmail'] ?? ($existing['customerEmail'] ?? ''),
                'updatedAt' => $nowIso,
            ]);
            $ledger['subscriptions'][$idx] = $updated;
            return $updated;
        }
    }

    $record = [
        'subscriptionId' => 'sub_' . bin2hex(random_bytes(8)),
        'uid' => (string)$params['uid'],
        'workId' => (string)$params['workId'],
        'workTitle' => (string)($params['workTitle'] ?? 'Œuvre OZI'),
        'amount' => (int)($params['amount'] ?? 2000),
        'currency' => (string)($params['currency'] ?? 'XOF'),
        'status' => $params['status'] ?? 'active',
        'paystackReference' => $ref,
        'startDate' => $nowIso,
        'expirationDate' => ($params['status'] ?? 'active') === 'active' ? $expIso : $nowIso,
        'customerEmail' => (string)($params['customerEmail'] ?? ''),
        'createdAt' => $nowIso,
        'updatedAt' => $nowIso,
    ];
    array_unshift($ledger['subscriptions'], $record);
    return $record;
}

function upsertArtbookPurchase(array &$ledger, array $params): array {
    $nowIso = gmdate('c');
    $ref = (string)$params['paystackReference'];

    foreach ($ledger['artbook_purchases'] as $existing) {
        if (($existing['paystackReference'] ?? '') === $ref && ($existing['status'] ?? '') === 'active') {
            return $existing;
        }
    }

    $record = [
        'purchaseId' => 'art_' . bin2hex(random_bytes(8)),
        'uid' => (string)$params['uid'],
        'artbookId' => (string)$params['artbookId'],
        'artbookTitle' => (string)($params['artbookTitle'] ?? 'Artbook OZI'),
        'artistName' => (string)($params['artistName'] ?? ''),
        'amount' => (int)($params['amount'] ?? 3500),
        'currency' => (string)($params['currency'] ?? 'XOF'),
        'status' => 'active',
        'paystackReference' => $ref,
        'purchasedAt' => $nowIso,
        'customerEmail' => strtolower(trim((string)($params['customerEmail'] ?? ''))),
        'userName' => (string)($params['userName'] ?? ''),
        'createdAt' => $nowIso,
        'updatedAt' => $nowIso,
    ];
    array_unshift($ledger['artbook_purchases'], $record);
    return $record;
}

function upsertMerchPurchase(array &$ledger, array $params): array {
    $nowIso = gmdate('c');
    $ref = (string)$params['paystackReference'];

    if (!isset($ledger['merch_purchases']) || !is_array($ledger['merch_purchases'])) {
        $ledger['merch_purchases'] = [];
    }
    foreach ($ledger['merch_purchases'] as $existing) {
        if (($existing['paymentReference'] ?? ($existing['paystackReference'] ?? '')) === $ref && ($existing['status'] ?? '') === 'completed') {
            return $existing;
        }
    }

    $record = [
        'id' => 'merch_' . bin2hex(random_bytes(8)),
        'merchId' => (string)$params['merchId'],
        'merchTitle' => (string)($params['merchTitle'] ?? 'Article Merch OZI'),
        'artistId' => (string)($params['artistId'] ?? ''),
        'artistName' => (string)($params['artistName'] ?? 'Wil Soleil K'),
        'size' => (string)($params['size'] ?? ''),
        'quantity' => 1,
        'priceXof' => (int)($params['amount'] ?? 0),
        'amount' => (int)($params['amount'] ?? 0),
        'currency' => (string)($params['currency'] ?? 'XOF'),
        'userId' => (string)$params['uid'],
        'userName' => (string)($params['userName'] ?? ''),
        'customerEmail' => strtolower(trim((string)($params['customerEmail'] ?? ''))),
        'paymentGateway' => 'paystack',
        'paymentReference' => $ref,
        'paystackReference' => $ref,
        'status' => 'completed',
        'purchasedAt' => $nowIso,
        'createdAt' => $nowIso,
    ];
    array_unshift($ledger['merch_purchases'], $record);
    return $record;
}

function upsertCoinPurchase(array &$ledger, array $params): array {
    $nowIso = gmdate('c');
    $ref = (string)$params['paystackReference'];

    foreach ($ledger['coin_transactions'] as $existing) {
        if (($existing['paystackReference'] ?? '') === $ref) {
            return $existing;
        }
    }

    $record = [
        'transactionId' => 'coin_' . bin2hex(random_bytes(8)),
        'uid' => (string)$params['uid'],
        'packId' => (string)$params['packId'],
        'packName' => (string)($params['packName'] ?? 'Pack Coins'),
        'coinsAmount' => (int)($params['coinsAmount'] ?? 50),
        'amount' => (int)($params['amount'] ?? 1000),
        'currency' => (string)($params['currency'] ?? 'XOF'),
        'status' => 'completed',
        'paystackReference' => $ref,
        'customerEmail' => (string)($params['customerEmail'] ?? ''),
        'createdAt' => $nowIso,
    ];
    array_unshift($ledger['coin_transactions'], $record);
    return $record;
}

function normalizeSubscriptionStatus(array $sub): array {
    if (($sub['status'] ?? '') === 'active' && !empty($sub['expirationDate'])) {
        $expTs = strtotime((string)$sub['expirationDate']);
        if ($expTs !== false && $expTs <= time()) {
            $sub['status'] = 'expired';
        }
    }
    return $sub;
}

$secret = getOrCreateSigningSecret($secretFile);
$forwardedProto = strtolower(trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['SERVER_PORT'] ?? '') == 443) || $forwardedProto === 'https';
$scheme = $isHttps ? 'https' : 'http';
$forwardedHost = trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_HOST'] ?? ''))[0]);
$candidateHost = $forwardedHost !== '' ? $forwardedHost : $host;
$effectiveHost = preg_match('/^[a-z0-9.-]+(:\d+)?$/i', $candidateHost) ? $candidateHost : 'ozibd.net';
$originUrl = $scheme . '://' . $effectiveHost;

$action = isset($_GET['action']) ? trim((string)$_GET['action']) : '';
$method = $_SERVER['REQUEST_METHOD'];

// ================= ROUTES ADMIN CONFIG =================
if ($action === 'admin-config') {
    requireAdminAuth($secret);

    if ($method === 'GET') {
        echo json_encode([
            'success' => true,
            'config' => buildConfigSummary($configFile, $originUrl),
        ]);
        exit();
    }

    if ($method === 'POST') {
        $body = json_decode((string)file_get_contents('php://input'), true);
        if (!is_array($body)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Corps JSON invalide.']);
            exit();
        }

        $current = readPaystackConfig($configFile);
        $next = $current;

        if (!empty($body['clearSecret'])) {
            unset($next['secretKey']);
        } elseif (isset($body['secretKey']) && is_string($body['secretKey'])) {
            $trimmedSecret = trim($body['secretKey']);
            if ($trimmedSecret !== '') {
                if (!isValidSecretKeyFormat($trimmedSecret)) {
                    http_response_code(400);
                    echo json_encode([
                        'success' => false,
                        'error' => 'Clé secrète Paystack invalide. Elle doit commencer par "sk_live_" ou "sk_test_".',
                    ]);
                    exit();
                }
                $next['secretKey'] = $trimmedSecret;
            }
        }

        if (array_key_exists('publicKey', $body) && is_string($body['publicKey'])) {
            $trimmedPublic = trim($body['publicKey']);
            if ($trimmedPublic === '') {
                unset($next['publicKey']);
            } else {
                if (!isValidPublicKeyFormat($trimmedPublic)) {
                    http_response_code(400);
                    echo json_encode([
                        'success' => false,
                        'error' => 'Clé publique Paystack invalide. Elle doit commencer par "pk_live_" ou "pk_test_".',
                    ]);
                    exit();
                }
                $next['publicKey'] = $trimmedPublic;
            }
        }

        $next['updatedAt'] = gmdate('c');
        $written = @file_put_contents($configFile, json_encode($next, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), LOCK_EX);
        if ($written === false) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Impossible d\'enregistrer les clés Paystack sur LWS.']);
            exit();
        }
        @chmod($configFile, 0600);

        echo json_encode([
            'success' => true,
            'config' => buildConfigSummary($configFile, $originUrl),
        ]);
        exit();
    }

    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Méthode non autorisée.']);
    exit();
}

// ================= ADMIN SUBSCRIPTIONS & STATS =================
if ($action === 'admin-subscriptions') {
    requireAdminAuth($secret);
    $ledger = readLedger($ledgerFile);
    $subs = array_map('normalizeSubscriptionStatus', $ledger['subscriptions']);
    echo json_encode([
        'success' => true,
        'subscriptions' => $subs,
        'count' => count($subs),
        'serverTime' => gmdate('c'),
    ]);
    exit();
}

if ($action === 'admin-stats' || $action === 'admin-revenue-ledger') {
    requireAdminAuth($secret);
    $ledger = readLedger($ledgerFile);
    $subs = array_map('normalizeSubscriptionStatus', $ledger['subscriptions']);
    $artbooks = $ledger['artbook_purchases'];
    $merchList = is_array($ledger['merch_purchases'] ?? null) ? $ledger['merch_purchases'] : [];
    $coins = $ledger['coin_transactions'];

    $workPassRevenue = 0;
    $activeCount = 0;
    $expiredCount = 0;
    $pendingCount = 0;
    $byWorkMap = [];
    $byMonthMap = [];
    $entries = [];

    $ensureMonth = function (&$map, string $month) {
        if (!isset($map[$month])) {
            $map[$month] = [
                'month' => $month,
                'count' => 0,
                'revenueXof' => 0,
                'artbooksRevenueXof' => 0,
                'subscriptionsRevenueXof' => 0,
                'merchRevenueXof' => 0,
            ];
        }
    };

    foreach ($subs as $s) {
        $st = $s['status'] ?? 'pending';
        $amt = (int)($s['amount'] ?? 2000);
        $dateStr = (string)($s['startDate'] ?? ($s['createdAt'] ?? gmdate('c')));
        $month = substr($dateStr, 0, 7);

        if ($st === 'active') $activeCount++;
        elseif ($st === 'expired') $expiredCount++;
        elseif ($st === 'pending') $pendingCount++;

        if ($st === 'active' || $st === 'expired') {
            $workPassRevenue += $amt;

            $wid = (string)($s['workId'] ?? 'unknown');
            $wtitle = (string)($s['workTitle'] ?? 'PREMIUM + · Wil Soleil K');
            if (!isset($byWorkMap[$wid])) {
                $byWorkMap[$wid] = ['workId' => $wid, 'workTitle' => $wtitle, 'count' => 0, 'revenueXof' => 0];
            }
            $byWorkMap[$wid]['count']++;
            $byWorkMap[$wid]['revenueXof'] += $amt;

            $ensureMonth($byMonthMap, $month);
            $byMonthMap[$month]['count']++;
            $byMonthMap[$month]['revenueXof'] += $amt;
            $byMonthMap[$month]['subscriptionsRevenueXof'] += $amt;
        }

        $entries[] = [
            'id' => 'sub_' . ($s['subscriptionId'] ?? uniqid('', true)),
            'source' => 'artist_subscription',
            'sourceLabel' => 'Abonnement mensuel',
            'itemTitle' => (string)($s['workTitle'] ?? 'PREMIUM + · Wil Soleil K'),
            'details' => $st === 'active' ? 'Actif (30j)' : ($st === 'expired' ? 'Expiré' : 'En attente'),
            'customerName' => '',
            'customerEmail' => (string)($s['customerEmail'] ?? ''),
            'amountXof' => $amt,
            'currency' => (string)($s['currency'] ?? 'XOF'),
            'paymentReference' => (string)($s['paystackReference'] ?? ($s['subscriptionId'] ?? '')),
            'status' => $st,
            'date' => $dateStr,
            'month' => $month,
        ];
    }

    $artbooksRevenue = 0;
    foreach ($artbooks as $a) {
        $amt = (int)($a['amount'] ?? ($a['priceXof'] ?? 0));
        $dateStr = (string)($a['purchasedAt'] ?? ($a['createdAt'] ?? gmdate('c')));
        $month = substr($dateStr, 0, 7);
        $artbooksRevenue += $amt;
        $ensureMonth($byMonthMap, $month);
        $byMonthMap[$month]['count']++;
        $byMonthMap[$month]['revenueXof'] += $amt;
        $byMonthMap[$month]['artbooksRevenueXof'] += $amt;

        $entries[] = [
            'id' => 'art_' . ($a['purchaseId'] ?? ($a['id'] ?? uniqid('', true))),
            'source' => 'artbook_purchase',
            'sourceLabel' => 'EPUB & Artbook',
            'itemTitle' => (string)($a['artbookTitle'] ?? 'Artbook / EPUB'),
            'details' => (string)($a['artistName'] ?? 'Wil Soleil K'),
            'customerName' => (string)($a['userName'] ?? ''),
            'customerEmail' => (string)($a['customerEmail'] ?? ''),
            'amountXof' => $amt,
            'currency' => (string)($a['currency'] ?? 'XOF'),
            'paymentReference' => (string)($a['paystackReference'] ?? ($a['paymentReference'] ?? '')),
            'status' => 'completed',
            'date' => $dateStr,
            'month' => $month,
        ];
    }

    $merchRevenue = 0;
    foreach ($merchList as $m) {
        $amt = (int)($m['priceXof'] ?? ($m['amount'] ?? 0));
        $dateStr = (string)($m['purchasedAt'] ?? ($m['createdAt'] ?? gmdate('c')));
        $month = substr($dateStr, 0, 7);
        $merchRevenue += $amt;
        $ensureMonth($byMonthMap, $month);
        $byMonthMap[$month]['count']++;
        $byMonthMap[$month]['revenueXof'] += $amt;
        $byMonthMap[$month]['merchRevenueXof'] += $amt;

        $entries[] = [
            'id' => 'merch_' . ($m['id'] ?? uniqid('', true)),
            'source' => 'merch_purchase',
            'sourceLabel' => 'Merch',
            'itemTitle' => (string)($m['merchTitle'] ?? 'Article Merch'),
            'details' => !empty($m['size']) ? ('Taille ' . $m['size']) : (string)($m['artistName'] ?? 'Wil Soleil K'),
            'customerName' => (string)($m['userName'] ?? ''),
            'customerEmail' => (string)($m['customerEmail'] ?? ''),
            'amountXof' => $amt,
            'currency' => (string)($m['currency'] ?? 'XOF'),
            'paymentReference' => (string)($m['paymentReference'] ?? ($m['paystackReference'] ?? '')),
            'status' => (string)($m['status'] ?? 'completed'),
            'date' => $dateStr,
            'month' => $month,
        ];
    }

    $coinsRevenue = 0;
    foreach ($coins as $c) {
        $coinsRevenue += (int)($c['amount'] ?? 0);
    }

    $byWork = array_values($byWorkMap);
    usort($byWork, fn($a, $b) => $b['revenueXof'] <=> $a['revenueXof']);
    $byMonth = array_values($byMonthMap);
    usort($byMonth, fn($a, $b) => strcmp($b['month'], $a['month']));
    usort($entries, fn($a, $b) => strcmp($b['date'], $a['date']));

    $totalRevenue = $workPassRevenue + $artbooksRevenue + $merchRevenue;

    echo json_encode([
        'success' => true,
        'stats' => [
            'totalRevenueXof' => $totalRevenue,
            'workPassRevenueXof' => $workPassRevenue,
            'artbooksRevenueXof' => $artbooksRevenue,
            'merchRevenueXof' => $merchRevenue,
            'coinsRevenueXof' => $coinsRevenue,
            'activeCount' => $activeCount,
            'expiredCount' => $expiredCount,
            'pendingCount' => $pendingCount,
            'artbooksSalesCount' => count($artbooks),
            'merchSalesCount' => count($merchList),
            'coinsSalesCount' => count($coins),
            'totalTransactionsCount' => count($subs) + count($artbooks) + count($merchList),
            'byWork' => $byWork,
            'byMonth' => $byMonth,
            'byType' => [
                ['type' => 'artbook_purchase', 'label' => 'EPUB & Artbook', 'count' => count($artbooks), 'revenueXof' => $artbooksRevenue],
                ['type' => 'artist_subscription', 'label' => 'Abonnements mensuels', 'count' => $activeCount + $expiredCount, 'revenueXof' => $workPassRevenue],
                ['type' => 'merch_purchase', 'label' => 'Merch', 'count' => count($merchList), 'revenueXof' => $merchRevenue],
            ],
        ],
        'entries' => $entries,
        'serverTime' => gmdate('c'),
    ]);
    exit();
}

// ================= ADMIN SIMULATE (BAC À SABLE ADMIN UNIQUEMENT) =================
if ($action === 'simulate-success') {
    requireAdminAuth($secret);
    if ($method !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Méthode non autorisée.']);
        exit();
    }
    $body = json_decode((string)file_get_contents('php://input'), true);
    $uid = trim((string)($body['uid'] ?? ''));
    $workId = trim((string)($body['workId'] ?? ''));
    if ($uid === '' || $workId === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'uid et workId requis.']);
        exit();
    }

    $sub = updateLedger($ledgerFile, function (&$ledger) use ($uid, $workId, $body) {
        return upsertSubscription($ledger, [
            'paystackReference' => 'sim_' . time(),
            'uid' => $uid,
            'workId' => $workId,
            'workTitle' => (string)($body['workTitle'] ?? 'Œuvre OZI'),
            'amount' => (int)($body['amount'] ?? 2000),
            'currency' => 'XOF',
            'status' => 'active',
        ]);
    });

    echo json_encode([
        'success' => true,
        'subscription' => $sub,
        'message' => 'Abonnement test activé côté admin.',
    ]);
    exit();
}

// ================= INITIALIZE PAYMENT =================
if ($action === 'initialize') {
    if ($method !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'message' => 'Méthode non autorisée.']);
        exit();
    }

    $body = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($body)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Requête JSON invalide.']);
        exit();
    }

    $uid = trim((string)($body['uid'] ?? ''));
    $rawPaymentType = trim((string)($body['paymentType'] ?? ''));
    $workId = trim((string)($body['workId'] ?? ''));
    $artbookId = trim((string)($body['artbookId'] ?? ''));
    $artistId = trim((string)($body['artistId'] ?? ''));
    $merchId = trim((string)($body['merchId'] ?? ''));
    $paymentType = $rawPaymentType !== '' ? $rawPaymentType : ($artbookId !== '' ? 'artbook_purchase' : ($merchId !== '' ? 'merch_purchase' : ($artistId !== '' ? 'artist_subscription' : '')));
    $targetId = trim((string)($body['targetId'] ?? ($artbookId ?: ($merchId ?: ($artistId ?: $workId)))));

    $allowedTypes = ['artbook_purchase', 'artist_subscription', 'merch_purchase'];
    if (!in_array($paymentType, $allowedTypes, true)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Seuls les artbooks/EPUB, les abonnements mensuels artiste et le merch sont disponibles via Paystack.',
        ]);
        exit();
    }

    if ($uid === '' || $targetId === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Identifiant lecteur (uid) et identifiant cible obligatoires.',
        ]);
        exit();
    }

    $cfg = readPaystackConfig($configFile);
    $secretKey = trim((string)($cfg['secretKey'] ?? ''));
    if ($secretKey === '' || !isValidSecretKeyFormat($secretKey)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Le paiement Paystack n\'est pas encore activé. L\'administrateur doit renseigner sa clé secrète Paystack dans le tableau de bord.',
        ]);
        exit();
    }

    $cleanEmail = strtolower(trim((string)($body['email'] ?? '')));
    if ($cleanEmail === '' || !filter_var($cleanEmail, FILTER_VALIDATE_EMAIL)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Une adresse e-mail valide est requise pour recevoir votre reçu Paystack.',
        ]);
        exit();
    }

    $fallbackAmount = (float)($body['amount'] ?? 0);
    $numericAmount = resolveAuthoritativePrice($studioDataFile, $paymentType, $targetId, $fallbackAmount);
    if ($numericAmount === null) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Montant invalide ou article gratuit non éligible au paiement.',
        ]);
        exit();
    }
    $currency = strtoupper(trim((string)($body['currency'] ?? 'XOF')));
    if ($currency !== 'XOF') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Seule la devise FCFA (XOF) est acceptée.',
        ]);
        exit();
    }

    $artistName = (string)($body['artistName'] ?? 'Wil Soleil K');
    $title = trim((string)($body['title'] ?? ($body['merchTitle'] ?? ($body['artbookTitle'] ?? ($body['workTitle'] ?? ('PREMIUM + · ' . $artistName))))));

    $prefix = $paymentType === 'artbook_purchase' ? 'art' : ($paymentType === 'merch_purchase' ? 'merch' : 'sub');
    $safeTarget = preg_replace('/[^a-zA-Z0-9_-]/', '', substr($targetId, 0, 18));
    $safeUid = preg_replace('/[^a-zA-Z0-9_-]/', '', substr($uid, 0, 8));
    $reference = "ozi_{$prefix}_{$safeTarget}_{$safeUid}_" . time();

    $defaultCallback = $originUrl . '/paystack/callback?ref=' . rawurlencode($reference) . '&type=' . rawurlencode($paymentType) . '&target=' . rawurlencode($targetId);
    $callbackUrl = sanitizeCallbackUrlPhp((string)($body['callbackUrl'] ?? ''), $originUrl, $defaultCallback);

    $apiRes = callPaystackApi('POST', '/transaction/initialize', $secretKey, [
        'email' => $cleanEmail,
        'amount' => $numericAmount * 100,
        'currency' => $currency,
        'reference' => $reference,
        'callback_url' => $callbackUrl,
        'metadata' => [
            'uid' => $uid,
            'paymentType' => $paymentType,
            'targetId' => $targetId,
            'title' => $title,
            'expectedAmount' => $numericAmount,
            'workId' => $paymentType === 'artist_subscription' ? ($artistId !== '' ? $artistId : $targetId) : ($workId !== '' ? $workId : ''),
            'workTitle' => $paymentType === 'artist_subscription' ? $title : (string)($body['workTitle'] ?? ''),
            'artbookId' => $artbookId !== '' ? $artbookId : ($paymentType === 'artbook_purchase' ? $targetId : ''),
            'artbookTitle' => (string)($body['artbookTitle'] ?? ($paymentType === 'artbook_purchase' ? $title : '')),
            'artistId' => $artistId !== '' ? $artistId : ($paymentType === 'artist_subscription' ? $targetId : ''),
            'artistName' => $artistName,
            'merchId' => $merchId !== '' ? $merchId : ($paymentType === 'merch_purchase' ? $targetId : ''),
            'merchTitle' => (string)($body['merchTitle'] ?? ($paymentType === 'merch_purchase' ? $title : '')),
            'merchSize' => (string)($body['merchSize'] ?? ''),
            'email' => $cleanEmail,
            'customerName' => trim((string)($body['customerName'] ?? ($body['name'] ?? ''))),
        ],
    ]);

    $respData = $apiRes['data'];
    if ($apiRes['ok'] && !empty($respData['status']) && !empty($respData['data']['authorization_url'])) {
        if ($paymentType === 'artist_subscription') {
            $subTarget = $artistId !== '' ? $artistId : $targetId;
            updateLedger($ledgerFile, function (&$ledger) use ($uid, $subTarget, $title, $numericAmount, $currency, $respData, $reference, $cleanEmail) {
                upsertSubscription($ledger, [
                    'uid' => $uid,
                    'workId' => $subTarget,
                    'workTitle' => $title,
                    'amount' => $numericAmount,
                    'currency' => $currency,
                    'status' => 'pending',
                    'paystackReference' => $respData['data']['reference'] ?? $reference,
                    'customerEmail' => $cleanEmail,
                ]);
            });
        }

        echo json_encode([
            'success' => true,
            'authorizationUrl' => $respData['data']['authorization_url'],
            'accessCode' => $respData['data']['access_code'] ?? '',
            'reference' => $respData['data']['reference'] ?? $reference,
            'message' => 'Paiement Paystack initialisé avec succès',
        ]);
        exit();
    }

    http_response_code(400);
    echo json_encode([
        'success' => false,
        'message' => $respData['message'] ?? $apiRes['error'] ?? 'Erreur lors de l\'initialisation Paystack.',
    ]);
    exit();
}

// ================= WEBHOOK PAYSTACK =================
if ($action === 'webhook') {
    $cfg = readPaystackConfig($configFile);
    $secretKey = trim((string)($cfg['secretKey'] ?? ''));
    $signature = trim((string)($_SERVER['HTTP_X_PAYSTACK_SIGNATURE'] ?? ''));
    $rawBody = (string)file_get_contents('php://input');

    if ($secretKey === '' || !isValidSecretKeyFormat($secretKey) || $signature === '') {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'Signature Paystack invalide']);
        exit();
    }

    $computed = hash_hmac('sha512', $rawBody, $secretKey);
    if (!hash_equals($computed, $signature)) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'Signature Paystack invalide']);
        exit();
    }

    $event = json_decode($rawBody, true);
    if (is_array($event) && ($event['event'] ?? '') === 'charge.success') {
        $d = $event['data'] ?? [];
        $meta = is_array($d['metadata'] ?? null) ? $d['metadata'] : [];
        $uid = (string)($meta['uid'] ?? '');
        $paymentType = (string)($meta['paymentType'] ?? (!empty($meta['artbookId']) ? 'artbook_purchase' : (!empty($meta['merchId']) ? 'merch_purchase' : (!empty($meta['artistId']) ? 'artist_subscription' : 'work_pass'))));
        $ref = (string)($d['reference'] ?? '');
        $amount = (int)round(((float)($d['amount'] ?? 0)) / 100);
        $currency = strtoupper((string)($d['currency'] ?? 'XOF'));
        $email = (string)($d['customer']['email'] ?? ($meta['email'] ?? ''));

        $targetIdForPrice = $paymentType === 'artbook_purchase'
            ? (string)($meta['artbookId'] ?? ($meta['targetId'] ?? ''))
            : ($paymentType === 'merch_purchase'
                ? (string)($meta['merchId'] ?? ($meta['targetId'] ?? ''))
                : (string)($meta['artistId'] ?? ($meta['workId'] ?? ($meta['targetId'] ?? ''))));

        $validPrice = false;
        if ($currency === 'XOF' && $targetIdForPrice !== '') {
            $expected = resolveAuthoritativePrice($studioDataFile, $paymentType, $targetIdForPrice, (float)($meta['expectedAmount'] ?? 0));
            $validPrice = ($expected !== null && $amount >= $expected);
        }

        if ($uid !== '' && $ref !== '' && $validPrice) {
            updateLedger($ledgerFile, function (&$ledger) use ($paymentType, $meta, $uid, $ref, $amount, $currency, $email) {
                if ($paymentType === 'artbook_purchase') {
                    $artId = (string)($meta['artbookId'] ?? ($meta['targetId'] ?? ''));
                    if ($artId !== '') {
                        upsertArtbookPurchase($ledger, [
                            'paystackReference' => $ref,
                            'uid' => $uid,
                            'artbookId' => $artId,
                            'artbookTitle' => $meta['artbookTitle'] ?? ($meta['title'] ?? 'Artbook OZI'),
                            'artistName' => $meta['artistName'] ?? '',
                            'amount' => $amount,
                            'currency' => $currency,
                            'customerEmail' => $email,
                            'userName' => (string)($meta['customerName'] ?? ''),
                        ]);
                    }
                } elseif ($paymentType === 'merch_purchase') {
                    $merchId = (string)($meta['merchId'] ?? ($meta['targetId'] ?? ''));
                    if ($merchId !== '') {
                        upsertMerchPurchase($ledger, [
                            'paystackReference' => $ref,
                            'uid' => $uid,
                            'merchId' => $merchId,
                            'merchTitle' => $meta['merchTitle'] ?? ($meta['title'] ?? 'Article Merch OZI'),
                            'artistId' => (string)($meta['artistId'] ?? ''),
                            'artistName' => (string)($meta['artistName'] ?? 'Wil Soleil K'),
                            'size' => (string)($meta['merchSize'] ?? ''),
                            'amount' => $amount,
                            'currency' => $currency,
                            'customerEmail' => $email,
                            'userName' => (string)($meta['customerName'] ?? ''),
                        ]);
                    }
                } elseif ($paymentType === 'artist_subscription' || $paymentType === 'work_pass') {
                    $subTarget = (string)($meta['artistId'] ?? ($meta['workId'] ?? ($meta['targetId'] ?? '')));
                    if ($subTarget !== '') {
                        upsertSubscription($ledger, [
                            'paystackReference' => $ref,
                            'uid' => $uid,
                            'workId' => $subTarget,
                            'workTitle' => $meta['workTitle'] ?? ($meta['title'] ?? ('PREMIUM + · ' . ($meta['artistName'] ?? 'Wil Soleil K'))),
                            'amount' => $amount,
                            'currency' => $currency,
                            'customerEmail' => $email,
                            'status' => 'active',
                        ]);
                    }
                }
            });
        }
    }

    echo json_encode(['status' => 'success']);
    exit();
}

// ================= VERIFY TRANSACTION =================
if ($action === 'verify') {
    $reference = trim((string)($_GET['reference'] ?? ''));
    if ($reference === '' || !preg_match('/^[a-zA-Z0-9_.\-]{4,128}$/', $reference)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'verified' => false, 'message' => 'Référence Paystack invalide.']);
        exit();
    }

    $cfg = readPaystackConfig($configFile);
    $secretKey = trim((string)($cfg['secretKey'] ?? ''));
    if ($secretKey === '' || !isValidSecretKeyFormat($secretKey)) {
        echo json_encode([
            'success' => false,
            'verified' => false,
            'status' => 'unconfigured',
            'message' => 'Passerelle Paystack non configurée.',
        ]);
        exit();
    }

    $apiRes = callPaystackApi('GET', '/transaction/verify/' . rawurlencode($reference), $secretKey);
    $respData = $apiRes['data'];
    $d = is_array($respData['data'] ?? null) ? $respData['data'] : null;

    if (!$apiRes['ok'] || empty($respData['status']) || !$d || ($d['status'] ?? '') !== 'success') {
        echo json_encode([
            'success' => false,
            'verified' => false,
            'status' => $d['status'] ?? 'pending',
            'message' => 'Paiement non encore validé ou en attente.',
        ]);
        exit();
    }

    $meta = is_array($d['metadata'] ?? null) ? $d['metadata'] : [];
    $uid = trim((string)($meta['uid'] ?? ''));
    $paymentType = trim((string)($meta['paymentType'] ?? (!empty($meta['artbookId']) ? 'artbook_purchase' : (!empty($meta['merchId']) ? 'merch_purchase' : (!empty($meta['artistId']) ? 'artist_subscription' : '')))));
    $targetId = trim((string)($meta['targetId'] ?? ($meta['artistId'] ?? ($meta['merchId'] ?? ($meta['workId'] ?? ($meta['artbookId'] ?? ''))))));

    $queryUid = trim((string)($_GET['uid'] ?? ($_SERVER['HTTP_X_READER_UID'] ?? '')));
    if ($uid === '' || $targetId === '' || $paymentType === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'verified' => false,
            'message' => 'Métadonnées de transaction signées incomplètes.',
        ]);
        exit();
    }
    if ($queryUid !== '' && $queryUid !== $uid && !isAdminAuthenticated($secret)) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'verified' => false,
            'message' => 'Référence non associée à cet utilisateur.',
        ]);
        exit();
    }

    $currency = strtoupper((string)($d['currency'] ?? 'XOF'));
    if ($currency !== 'XOF') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'verified' => false,
            'message' => 'Devise de transaction invalide (XOF attendu).',
        ]);
        exit();
    }

    $paidAmount = (int)round(((float)($d['amount'] ?? 0)) / 100);
    $expectedPrice = resolveAuthoritativePrice($studioDataFile, $paymentType, $targetId, (float)($meta['expectedAmount'] ?? $paidAmount));
    if ($expectedPrice === null || $paidAmount < $expectedPrice) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'verified' => false,
            'message' => 'Montant réglé insuffisant pour cet article.',
        ]);
        exit();
    }

    $customerEmail = (string)($d['customer']['email'] ?? ($meta['email'] ?? ''));

    $activated = updateLedger($ledgerFile, function (&$ledger) use ($paymentType, $reference, $uid, $targetId, $meta, $paidAmount, $currency, $customerEmail) {
        if ($paymentType === 'artbook_purchase') {
            return [
                'key' => 'purchase',
                'record' => upsertArtbookPurchase($ledger, [
                    'paystackReference' => $reference,
                    'uid' => $uid,
                    'artbookId' => $targetId,
                    'artbookTitle' => $meta['artbookTitle'] ?? ($meta['title'] ?? 'Artbook OZI'),
                    'artistName' => $meta['artistName'] ?? '',
                    'amount' => $paidAmount,
                    'currency' => $currency,
                    'customerEmail' => $customerEmail,
                    'userName' => (string)($meta['customerName'] ?? ''),
                ]),
                'message' => 'Artbook débloqué avec succès !',
            ];
        } elseif ($paymentType === 'merch_purchase') {
            return [
                'key' => 'purchase',
                'record' => upsertMerchPurchase($ledger, [
                    'paystackReference' => $reference,
                    'uid' => $uid,
                    'merchId' => $targetId,
                    'merchTitle' => $meta['merchTitle'] ?? ($meta['title'] ?? 'Article Merch OZI'),
                    'artistId' => (string)($meta['artistId'] ?? ''),
                    'artistName' => (string)($meta['artistName'] ?? 'Wil Soleil K'),
                    'size' => (string)($meta['merchSize'] ?? ''),
                    'amount' => $paidAmount,
                    'currency' => $currency,
                    'customerEmail' => $customerEmail,
                    'userName' => (string)($meta['customerName'] ?? ''),
                ]),
                'message' => 'Commande Merch confirmée avec succès !',
            ];
        }
        return [
            'key' => 'subscription',
            'record' => upsertSubscription($ledger, [
                'paystackReference' => $reference,
                'uid' => $uid,
                'workId' => (string)($meta['artistId'] ?? $targetId),
                'workTitle' => $meta['workTitle'] ?? ($meta['title'] ?? ('PREMIUM + · ' . ($meta['artistName'] ?? 'Wil Soleil K'))),
                'amount' => $paidAmount,
                'currency' => $currency,
                'customerEmail' => $customerEmail,
                'status' => 'active',
            ]),
            'message' => 'Abonnement mensuel Premium + confirmé et actif !',
        ];
    });

    echo json_encode([
        'success' => true,
        'verified' => true,
        'paymentType' => $paymentType,
        $activated['key'] => $activated['record'],
        'message' => $activated['message'],
    ]);
    exit();
}

// ================= CHECK ACCESS =================
if ($action === 'check-access') {
    $uid = trim((string)($_GET['uid'] ?? ($_SERVER['HTTP_X_READER_UID'] ?? '')));
    $workId = trim((string)($_GET['workId'] ?? ''));
    $artbookId = trim((string)($_GET['artbookId'] ?? ''));
    if ($uid === '') {
        http_response_code(400);
        echo json_encode(['hasAccess' => false, 'reason' => 'missing_uid']);
        exit();
    }
    $isAdmin = isAdminAuthenticated($secret);
    $fbUser = null;
    if (!$isAdmin) {
        $fbUser = verifyFirebaseIdTokenPhp($rootDir);
        if (!$fbUser) {
            http_response_code(401);
            echo json_encode(['hasAccess' => false, 'reason' => 'auth_required']);
            exit();
        }
        if ($fbUser['uid'] !== $uid) {
            http_response_code(403);
            echo json_encode(['hasAccess' => false, 'reason' => 'forbidden']);
            exit();
        }
    }
    $ledger = readLedger($ledgerFile);

    if ($workId !== '' && $uid !== '') {
        $isOwner = ($fbUser && !empty($fbUser['emailVerified']) && strtolower((string)$fbUser['email']) === 'wilfriedcrea@gmail.com');
        if ($isAdmin || $isOwner) {
            echo json_encode([
                'hasAccess' => true,
                'reason' => 'active',
                'remainingDays' => 365,
                'daysRemaining' => 365,
                'serverTime' => gmdate('c'),
            ]);
            exit();
        }

        $bestSub = null;
        $bestExpTs = 0;
        foreach ($ledger['subscriptions'] as $rawSub) {
            $sub = normalizeSubscriptionStatus($rawSub);
            if (($sub['uid'] ?? '') === $uid && ($sub['workId'] ?? '') === $workId && ($sub['status'] ?? '') === 'active') {
                $expTs = strtotime((string)($sub['expirationDate'] ?? '')) ?: 0;
                if ($expTs > $bestExpTs) {
                    $bestExpTs = $expTs;
                    $bestSub = $sub;
                }
            }
        }
        if ($bestSub) {
            $remainingDays = $bestExpTs ? max(1, (int)ceil(($bestExpTs - time()) / 86400)) : 30;
            echo json_encode([
                'hasAccess' => true,
                'reason' => 'active',
                'subscription' => $bestSub,
                'remainingDays' => $remainingDays,
                'daysRemaining' => $remainingDays,
                'serverTime' => gmdate('c'),
            ]);
            exit();
        }
        echo json_encode([
            'hasAccess' => false,
            'reason' => 'no_subscription',
            'serverTime' => gmdate('c'),
        ]);
        exit();
    }

    if ($uid !== '' && $artbookId !== '') {
        foreach ($ledger['artbook_purchases'] as $purchase) {
            if (($purchase['uid'] ?? '') === $uid && ($purchase['artbookId'] ?? '') === $artbookId && ($purchase['status'] ?? '') === 'active') {
                echo json_encode([
                    'hasAccess' => true,
                    'purchase' => $purchase,
                ]);
                exit();
            }
        }
        echo json_encode(['hasAccess' => false]);
        exit();
    }

    echo json_encode(['hasAccess' => false, 'reason' => 'missing_params']);
    exit();
}

// ================= USER SUBSCRIPTIONS & PURCHASES =================
if ($action === 'user-subscriptions') {
    $uid = trim((string)($_GET['uid'] ?? ''));
    if ($uid === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'subscriptions' => []]);
        exit();
    }
    if (!isAdminAuthenticated($secret)) {
        $fbUser = verifyFirebaseIdTokenPhp($rootDir);
        if (!$fbUser || $fbUser['uid'] !== $uid) {
            http_response_code($fbUser ? 403 : 401);
            echo json_encode(['success' => false, 'error' => 'Authentification requise.']);
            exit();
        }
    }
    $ledger = readLedger($ledgerFile);
    $subs = [];
    foreach ($ledger['subscriptions'] as $s) {
        if (($s['uid'] ?? '') === $uid) {
            $subs[] = normalizeSubscriptionStatus($s);
        }
    }
    echo json_encode([
        'success' => true,
        'subscriptions' => $subs,
        'serverTime' => gmdate('c'),
    ]);
    exit();
}

if ($action === 'user-purchases') {
    $uid = trim((string)($_GET['uid'] ?? ''));
    if ($uid === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'purchases' => []]);
        exit();
    }
    if (!isAdminAuthenticated($secret)) {
        $fbUser = verifyFirebaseIdTokenPhp($rootDir);
        if (!$fbUser || $fbUser['uid'] !== $uid) {
            http_response_code($fbUser ? 403 : 401);
            echo json_encode(['success' => false, 'error' => 'Authentification requise.']);
            exit();
        }
    }
    $ledger = readLedger($ledgerFile);
    $purchases = array_values(array_filter($ledger['artbook_purchases'], fn($p) => ($p['uid'] ?? '') === $uid));
    echo json_encode([
        'success' => true,
        'purchases' => $purchases,
    ]);
    exit();
}

if ($action === 'purchases-by-email') {
    $clientIp = trim((string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    $rateFile = $dataDir . '/paystack-recovery-ratelimit.json';
    $nowTs = time();
    $rateFp = @fopen($rateFile, 'c+');
    if ($rateFp && flock($rateFp, LOCK_EX)) {
        rewind($rateFp);
        $rateData = json_decode((string)stream_get_contents($rateFp), true);
        if (!is_array($rateData)) $rateData = [];
        $ipBucket = $rateData[$clientIp] ?? ['count' => 0, 'resetAt' => $nowTs + 900];
        if (!is_array($ipBucket) || ($ipBucket['resetAt'] ?? 0) <= $nowTs) {
            $ipBucket = ['count' => 0, 'resetAt' => $nowTs + 900];
        }
        $ipBucket['count'] = ((int)$ipBucket['count']) + 1;
        $rateData[$clientIp] = $ipBucket;
        if (count($rateData) > 500) {
            $rateData = array_filter($rateData, fn($b) => is_array($b) && ($b['resetAt'] ?? 0) > $nowTs);
        }
        rewind($rateFp);
        ftruncate($rateFp, 0);
        fwrite($rateFp, json_encode($rateData));
        fflush($rateFp);
        @chmod($rateFile, 0600);
        flock($rateFp, LOCK_UN);
        fclose($rateFp);
        if ($ipBucket['count'] > 20) {
            http_response_code(429);
            echo json_encode([
                'success' => false,
                'message' => 'Trop de recherches effectuées. Veuillez patienter quelques minutes.',
                'purchases' => [],
            ]);
            exit();
        }
    } elseif ($rateFp) {
        fclose($rateFp);
    }

    $rawEmail = (string)($_GET['email'] ?? '');
    if ($rawEmail === '' && $method === 'POST') {
        $body = json_decode((string)file_get_contents('php://input'), true);
        if (is_array($body)) {
            $rawEmail = (string)($body['email'] ?? '');
        }
    }
    $cleanEmail = strtolower(trim($rawEmail));
    if ($cleanEmail === '' || !filter_var($cleanEmail, FILTER_VALIDATE_EMAIL)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Veuillez saisir une adresse e-mail valide.',
            'purchases' => [],
        ]);
        exit();
    }

    $isAdmin = isAdminAuthenticated($secret);
    $fbUser = $isAdmin ? null : verifyFirebaseIdTokenPhp($rootDir);
    $isOwner = ($fbUser && $fbUser['emailVerified'] && $fbUser['email'] === $cleanEmail);

    $ledger = readLedger($ledgerFile);
    $matched = [];
    $seenRefs = [];
    foreach ($ledger['artbook_purchases'] as $p) {
        if (!is_array($p)) continue;
        $pEmail = strtolower(trim((string)($p['customerEmail'] ?? $p['userEmail'] ?? '')));
        $pStatus = strtolower(trim((string)($p['status'] ?? '')));
        if ($pEmail === $cleanEmail && in_array($pStatus, ['active', 'completed'], true)) {
            $dedupKey = (string)($p['paystackReference'] ?? $p['purchaseId'] ?? uniqid('', true));
            if (isset($seenRefs[$dedupKey])) continue;
            $seenRefs[$dedupKey] = true;
            if ($isAdmin || $isOwner) {
                $matched[] = $p;
            } else {
                $matched[] = [
                    'id' => $p['purchaseId'] ?? ($p['id'] ?? ''),
                    'artbookId' => $p['artbookId'] ?? '',
                    'artbookTitle' => $p['artbookTitle'] ?? '',
                    'artistName' => $p['artistName'] ?? '',
                    'priceXof' => (int)($p['amount'] ?? ($p['priceXof'] ?? 0)),
                    'status' => $p['status'] ?? 'completed',
                    'purchasedAt' => $p['purchasedAt'] ?? ($p['createdAt'] ?? ''),
                    'downloadAuthorized' => true,
                    'paymentReference' => $p['paystackReference'] ?? ($p['paymentReference'] ?? ''),
                ];
            }
        }
    }

    echo json_encode([
        'success' => true,
        'purchases' => $matched,
        'count' => count($matched),
    ]);
    exit();
}

// ================= ESPACE MEMBRE VIP SÉCURISÉ (LWS PHP) =================
if (strpos($action, 'vip-') === 0) {
    $isAdmin = isAdminAuthenticated($secret);
    $fbUser = verifyFirebaseIdTokenPhp($rootDir);
    if (!$isAdmin && !$fbUser) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Authentification requise.']);
        exit();
    }
    $isOwner = ($fbUser && !empty($fbUser['emailVerified']) && strtolower((string)$fbUser['email']) === 'wilfriedcrea@gmail.com');

    $sanitizeSlugPhp = function (string $raw): string {
        $s = strtolower(trim($raw));
        $s = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s;
        $s = preg_replace('/[^a-z0-9]+/', '-', $s);
        return substr(trim((string)$s, '-'), 0, 160);
    };

    $readVipPhp = function () use ($vipStoreFile): array {
        if (!file_exists($vipStoreFile)) return ['content' => [], 'questions' => []];
        $decoded = json_decode((string)@file_get_contents($vipStoreFile), true);
        if (!is_array($decoded)) return ['content' => [], 'questions' => []];
        return [
            'content' => is_array($decoded['content'] ?? null) ? $decoded['content'] : [],
            'questions' => is_array($decoded['questions'] ?? null) ? $decoded['questions'] : [],
        ];
    };

    $writeVipPhp = function (array $store) use ($vipStoreFile): void {
        @file_put_contents($vipStoreFile, json_encode($store, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), LOCK_EX);
        @chmod($vipStoreFile, 0600);
    };

    $hasMemberAccessPhp = function (string $slug, string $explicitId) use ($isAdmin, $isOwner, $fbUser, $ledgerFile, $studioDataFile, $sanitizeSlugPhp): bool {
        if ($isAdmin || $isOwner) return true;
        if (!$fbUser) return false;
        $ids = [];
        if ($explicitId !== '') $ids[$explicitId] = true;
        if ($slug !== '') $ids[$slug] = true;
        if (file_exists($studioDataFile)) {
            $sd = json_decode((string)@file_get_contents($studioDataFile), true);
            $artists = is_array($sd['artists'] ?? null) ? $sd['artists'] : [];
            foreach ($artists as $a) {
                if (!is_array($a)) continue;
                $aSlug = $sanitizeSlugPhp((string)($a['slug'] ?? ($a['name'] ?? '')));
                if ($aSlug === $slug || ($a['id'] ?? '') === $explicitId) {
                    if (!empty($a['id'])) $ids[(string)$a['id']] = true;
                    if (!empty($a['slug'])) $ids[(string)$a['slug']] = true;
                }
            }
        }
        $ledger = readLedger($ledgerFile);
        foreach ($ledger['subscriptions'] as $rawSub) {
            $sub = normalizeSubscriptionStatus($rawSub);
            if (($sub['uid'] ?? '') === $fbUser['uid'] && ($sub['status'] ?? '') === 'active' && isset($ids[(string)($sub['workId'] ?? '')])) {
                return true;
            }
        }
        return false;
    };

    $isAllowedVideoPhp = function (string $url): bool {
        $u = trim($url);
        if ($u === '' || !preg_match('/^https:\/\//i', $u)) return false;
        $parts = @parse_url($u);
        $host = strtolower((string)($parts['host'] ?? ''));
        $path = (string)($parts['path'] ?? '');
        if (in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'], true)) {
            return preg_match('/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/', $u) === 1;
        }
        if (in_array($host, ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'], true)) {
            return preg_match('/vimeo\.com\/(?:video\/)?(\d{6,14})/', $u) === 1;
        }
        return preg_match('/\.(mp4|webm|ogg)$/i', $path) === 1;
    };

    $isSafeImgPhp = function (string $url): bool {
        if ($url === '') return true;
        if (strlen($url) > 900000) return false;
        return preg_match('/^(https:\/\/|\/|data:image\/(webp|png|jpeg|jpg|gif);base64,)/i', $url) === 1;
    };

    if ($action === 'vip-content') {
        $slug = $sanitizeSlugPhp((string)($_GET['artistSlug'] ?? 'wil-soleil-k'));
        $aid = trim((string)($_GET['artistId'] ?? ''));
        if (!$hasMemberAccessPhp($slug, $aid)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => 'Abonnement Premium + actif requis.']);
            exit();
        }
        $store = $readVipPhp();
        $items = array_values(array_filter($store['content'], fn($i) => is_array($i) && $sanitizeSlugPhp((string)($i['artistSlug'] ?? '')) === $slug));
        usort($items, fn($a, $b) => strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? '')));
        echo json_encode(['success' => true, 'items' => $items]);
        exit();
    }

    if ($action === 'vip-content-create') {
        if (!$isAdmin && !$isOwner) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => "Action réservée à l'auteur."]);
            exit();
        }
        $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $section = (string)($body['section'] ?? '');
        $title = substr(trim((string)($body['title'] ?? '')), 0, 160);
        if (!in_array($section, ['story', 'gallery', 'video', 'note'], true) || $title === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Section ou titre invalide.']);
            exit();
        }
        $coverUrl = trim((string)($body['coverUrl'] ?? ''));
        $mediaUrl = trim((string)($body['mediaUrl'] ?? ''));
        if (!$isSafeImgPhp($coverUrl)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Image de couverture invalide.']);
            exit();
        }
        if ($section === 'video') {
            if (!$isAllowedVideoPhp($mediaUrl)) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'Lien vidéo non supporté (YouTube, Vimeo ou MP4 HTTPS uniquement).']);
                exit();
            }
        } elseif (!$isSafeImgPhp($mediaUrl)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Image invalide.']);
            exit();
        }
        $slug = $sanitizeSlugPhp((string)($body['artistSlug'] ?? 'wil-soleil-k'));
        $now = gmdate('c');
        $item = [
            'id' => 'vip-' . $section . '-' . time() . '-' . bin2hex(random_bytes(3)),
            'artistId' => substr(trim((string)($body['artistId'] ?? $slug)), 0, 128),
            'artistSlug' => $slug,
            'section' => $section,
            'title' => $title,
            'description' => substr(trim((string)($body['description'] ?? '')), 0, 1200),
            'coverUrl' => $coverUrl,
            'mediaUrl' => $mediaUrl,
            'contentText' => $section === 'note'
                ? substr(trim((string)($body['contentText'] ?? '')), 0, 100000)
                : ($section === 'story' ? substr(trim((string)($body['contentText'] ?? '')), 0, 40000) : ''),
            'tag' => substr(trim((string)($body['tag'] ?? '')), 0, 60),
            'authorUid' => $fbUser['uid'] ?? 'admin',
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        $store = $readVipPhp();
        array_unshift($store['content'], $item);
        $writeVipPhp($store);
        echo json_encode(['success' => true, 'item' => $item]);
        exit();
    }

    if ($action === 'vip-content-update') {
        if (!$isAdmin && !$isOwner) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => "Action réservée à l'auteur."]);
            exit();
        }
        $id = trim((string)($_GET['id'] ?? ''));
        $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $store = $readVipPhp();
        $foundIndex = -1;
        foreach ($store['content'] as $idx => $entry) {
            if (($entry['id'] ?? '') === $id) {
                $foundIndex = $idx;
                break;
            }
        }
        if ($foundIndex < 0) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Contenu introuvable.']);
            exit();
        }
        $item = $store['content'][$foundIndex];
        $title = array_key_exists('title', $body) ? substr(trim((string)$body['title']), 0, 160) : (string)($item['title'] ?? '');
        if ($title === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Le titre est obligatoire.']);
            exit();
        }
        $coverUrl = array_key_exists('coverUrl', $body) ? trim((string)$body['coverUrl']) : (string)($item['coverUrl'] ?? '');
        $mediaUrl = array_key_exists('mediaUrl', $body) ? trim((string)$body['mediaUrl']) : (string)($item['mediaUrl'] ?? '');
        if (!$isSafeImgPhp($coverUrl)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Image de couverture invalide.']);
            exit();
        }
        $sec = (string)($item['section'] ?? '');
        if ($sec === 'video') {
            if (!$isAllowedVideoPhp($mediaUrl)) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'Lien vidéo non supporté (YouTube, Vimeo ou MP4 HTTPS uniquement).']);
                exit();
            }
        } elseif (!$isSafeImgPhp($mediaUrl)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Image invalide.']);
            exit();
        }
        $item['title'] = $title;
        if (array_key_exists('description', $body)) {
            $item['description'] = substr(trim((string)$body['description']), 0, 1200);
        }
        if (array_key_exists('tag', $body)) {
            $item['tag'] = substr(trim((string)$body['tag']), 0, 60);
        }
        $item['coverUrl'] = $coverUrl;
        $item['mediaUrl'] = $mediaUrl;
        if (array_key_exists('contentText', $body)) {
            $item['contentText'] = $sec === 'note'
                ? substr(trim((string)$body['contentText']), 0, 100000)
                : ($sec === 'story' ? substr(trim((string)$body['contentText']), 0, 40000) : '');
        }
        $item['updatedAt'] = gmdate('c');
        $store['content'][$foundIndex] = $item;
        $writeVipPhp($store);
        echo json_encode(['success' => true, 'item' => $item]);
        exit();
    }

    if ($action === 'vip-content-delete') {
        if (!$isAdmin && !$isOwner) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => "Action réservée à l'auteur."]);
            exit();
        }
        $id = trim((string)($_GET['id'] ?? ''));
        $store = $readVipPhp();
        $store['content'] = array_values(array_filter($store['content'], fn($i) => ($i['id'] ?? '') !== $id));
        $writeVipPhp($store);
        echo json_encode(['success' => true]);
        exit();
    }

    if ($action === 'vip-questions') {
        $slug = $sanitizeSlugPhp((string)($_GET['artistSlug'] ?? 'wil-soleil-k'));
        $aid = trim((string)($_GET['artistId'] ?? ''));
        if (!$hasMemberAccessPhp($slug, $aid)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => 'Abonnement Premium + actif requis.']);
            exit();
        }
        $store = $readVipPhp();
        $items = array_values(array_filter($store['questions'], fn($q) => is_array($q) && $sanitizeSlugPhp((string)($q['artistSlug'] ?? '')) === $slug));
        usort($items, function ($a, $b) {
            $pa = !empty($a['isPinned']) ? 1 : 0;
            $pb = !empty($b['isPinned']) ? 1 : 0;
            if ($pa !== $pb) return $pb <=> $pa;
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });
        echo json_encode(['success' => true, 'items' => $items]);
        exit();
    }

    if ($action === 'vip-question-create') {
        $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $slug = $sanitizeSlugPhp((string)($body['artistSlug'] ?? 'wil-soleil-k'));
        $aid = substr(trim((string)($body['artistId'] ?? $slug)), 0, 128);
        if (!$hasMemberAccessPhp($slug, $aid)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => 'Abonnement Premium + actif requis.']);
            exit();
        }
        $text = substr(trim((string)($body['questionText'] ?? '')), 0, 1500);
        if (strlen($text) < 2) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => "Veuillez écrire une question d'au moins 2 caractères."]);
            exit();
        }
        $rawPhoto = trim((string)($body['authorPhotoUrl'] ?? ''));
        $now = gmdate('c');
        $q = [
            'id' => 'vipq-' . time() . '-' . bin2hex(random_bytes(3)),
            'artistId' => $aid,
            'artistSlug' => $slug,
            'authorUid' => $fbUser['uid'] ?? 'admin',
            'authorName' => substr(trim((string)($body['authorName'] ?? 'Membre VIP')), 0, 80) ?: 'Membre VIP',
            'authorPhotoUrl' => ($isSafeImgPhp($rawPhoto) && strlen($rawPhoto) <= 120000) ? $rawPhoto : '',
            'questionText' => $text,
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        $store = $readVipPhp();
        array_unshift($store['questions'], $q);
        $writeVipPhp($store);
        echo json_encode(['success' => true, 'question' => $q]);
        exit();
    }

    if ($action === 'vip-question-answer') {
        if (!$isAdmin && !$isOwner) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => "Seul l'auteur peut répondre officiellement."]);
            exit();
        }
        $id = trim((string)($_GET['id'] ?? ''));
        $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $ans = substr(trim((string)($body['answerText'] ?? '')), 0, 3000);
        if ($ans === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Veuillez écrire une réponse.']);
            exit();
        }
        $store = $readVipPhp();
        $found = false;
        foreach ($store['questions'] as &$q) {
            if (($q['id'] ?? '') === $id) {
                $now = gmdate('c');
                $q['answerText'] = $ans;
                $q['answeredAt'] = $now;
                $q['answeredByName'] = substr(trim((string)($body['answeredByName'] ?? 'Wil Soleil K')), 0, 80);
                $q['updatedAt'] = $now;
                $found = true;
                break;
            }
        }
        if (!$found) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Question introuvable.']);
            exit();
        }
        $writeVipPhp($store);
        echo json_encode(['success' => true]);
        exit();
    }

    if ($action === 'vip-question-pin') {
        if (!$isAdmin && !$isOwner) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => "Action réservée à l'auteur."]);
            exit();
        }
        $id = trim((string)($_GET['id'] ?? ''));
        $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $store = $readVipPhp();
        foreach ($store['questions'] as &$q) {
            if (($q['id'] ?? '') === $id) {
                $q['isPinned'] = !empty($body['isPinned']);
                $q['updatedAt'] = gmdate('c');
                break;
            }
        }
        $writeVipPhp($store);
        echo json_encode(['success' => true]);
        exit();
    }

    if ($action === 'vip-question-delete') {
        $id = trim((string)($_GET['id'] ?? ''));
        $store = $readVipPhp();
        $kept = [];
        $deleted = false;
        foreach ($store['questions'] as $q) {
            if (($q['id'] ?? '') === $id) {
                $isAuthor = ($fbUser && ($q['authorUid'] ?? '') === $fbUser['uid']);
                if (!$isAdmin && !$isOwner && !$isAuthor) {
                    http_response_code(403);
                    echo json_encode(['success' => false, 'error' => 'Accès refusé.']);
                    exit();
                }
                $deleted = true;
                continue;
            }
            $kept[] = $q;
        }
        if ($deleted) {
            $store['questions'] = $kept;
            $writeVipPhp($store);
        }
        echo json_encode(['success' => true]);
        exit();
    }
}

http_response_code(400);
echo json_encode(['success' => false, 'error' => 'Action Paystack inconnue.']);
