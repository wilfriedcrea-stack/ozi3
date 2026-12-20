<?php
/**
 * OZI Webtoon Studio - LWS Studio Data Persistence & Auth API (ozibd.net)
 * Gère les sessions administrateur signées, la configuration initiale sécurisée
 * (password_hash), le rate-limiting et la persistance catalogue LWS.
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
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Origin, X-Requested-With, Content-Type, Accept, Authorization");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

$rootDir = dirname(__DIR__);
$dataDir = $rootDir . '/data';
$dataFile = $dataDir . '/studio-data.json';
$authFile = $dataDir . '/studio-auth.json';
$secretFile = $dataDir . '/studio-secret.key';
$rateLimitFile = $dataDir . '/studio-rate-limit.json';

if (!file_exists($dataDir)) {
    if (!@mkdir($dataDir, 0755, true)) {
        http_response_code(500);
        echo json_encode(["success" => false, "error" => "Impossible de créer le répertoire de données LWS."]);
        exit();
    }
}

// Protéger /data contre tout accès HTTP direct
$htaccessPath = $dataDir . '/.htaccess';
if (!file_exists($htaccessPath)) {
    @file_put_contents($htaccessPath, "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\n");
}

// Auto-réparation sûre de /uploads/.htaccess (supprime Options -ExecCGI / Order Allow,Deny qui provoquent des HTTP 500 sur mutualisé LWS)
$uploadsDir = $rootDir . '/uploads';
$uploadsHtaccessPath = $uploadsDir . '/.htaccess';
if (is_dir($uploadsDir) && file_exists($uploadsHtaccessPath)) {
    $existingUploadsHtaccess = (string)@file_get_contents($uploadsHtaccessPath);
    if (
        stripos($existingUploadsHtaccess, 'ExecCGI') !== false ||
        stripos($existingUploadsHtaccess, 'Options ') !== false ||
        stripos($existingUploadsHtaccess, 'Order Allow,Deny') !== false
    ) {
        $safeUploadsHtaccess = "<FilesMatch \"\\.(php|php3|php4|php5|phtml|pl|py|jsp|asp|htm|shtml|sh|cgi|svg)$\">\n    <IfModule mod_authz_core.c>\n        Require all denied\n    </IfModule>\n</FilesMatch>\n";
        @file_put_contents($uploadsHtaccessPath, $safeUploadsHtaccess);
        if (!file_exists($uploadsDir . '/index.html')) {
            @file_put_contents($uploadsDir . '/index.html', '');
        }
    }
}

function getOrCreateSigningSecret(string $secretFile): string {
    $envSecret = trim((string)(getenv('STUDIO_SESSION_SECRET') ?: ''));
    if (strlen($envSecret) >= 32) {
        return $envSecret;
    }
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

function getAuthConfig(string $authFile): array {
    $defaultUsers = ['admin', 'wilfriedcrea@gmail.com'];
    if (file_exists($authFile)) {
        $raw = @file_get_contents($authFile);
        $decoded = json_decode((string)$raw, true);
        if (is_array($decoded)) {
            $users = is_array($decoded['allowedUsernames'] ?? null)
                ? array_values(array_unique(array_merge($defaultUsers, array_map('strtolower', array_filter($decoded['allowedUsernames'], 'is_string')))))
                : $defaultUsers;
            return [
                'bcryptHash' => (string)($decoded['bcryptHash'] ?? ''),
                'passwordHash' => strtolower((string)($decoded['passwordHash'] ?? '')),
                'allowedUsernames' => $users,
            ];
        }
    }
    return [
        'bcryptHash' => '',
        'passwordHash' => '',
        'allowedUsernames' => $defaultUsers,
    ];
}

function isAdminConfigured(array $cfg): bool {
    $envPass = trim((string)(getenv('ADMIN_PASSCODE') ?: ''));
    if ($envPass !== '') return true;
    if (!empty($cfg['bcryptHash'])) return true;
    if (!empty($cfg['passwordHash']) && preg_match('/^[a-f0-9]{64}$/', $cfg['passwordHash'])) return true;
    return false;
}

function verifyStudioPassword(string $password, array $cfg): array {
    $clean = trim($password);
    if ($clean === '') return ['valid' => false, 'upgrade' => false];

    $envPass = trim((string)(getenv('ADMIN_PASSCODE') ?: ''));
    if ($envPass !== '') {
        return ['valid' => hash_equals(hash('sha256', $clean), hash('sha256', $envPass)), 'upgrade' => false];
    }

    if (!empty($cfg['bcryptHash'])) {
        return ['valid' => password_verify($clean, $cfg['bcryptHash']), 'upgrade' => false];
    }

    $storedHash = $cfg['passwordHash'] ?? '';
    if (preg_match('/^[a-f0-9]{64}$/', $storedHash)) {
        $salted = hash('sha256', "OZI_SALT_PW_{$clean}_SECURE_2026");
        if (hash_equals(strtolower($storedHash), strtolower($salted))) {
            return ['valid' => true, 'upgrade' => true];
        }
        $unsalted = hash('sha256', $clean);
        if (hash_equals(strtolower($storedHash), strtolower($unsalted))) {
            return ['valid' => true, 'upgrade' => true];
        }
    }
    return ['valid' => false, 'upgrade' => false];
}

function checkRateLimitPhp(string $rateLimitFile, string $ip): array {
    $data = [];
    if (file_exists($rateLimitFile)) {
        $decoded = json_decode((string)@file_get_contents($rateLimitFile), true);
        if (is_array($decoded)) $data = $decoded;
    }
    $entry = $data[$ip] ?? null;
    if (is_array($entry) && !empty($entry['lockedUntil']) && time() < (int)$entry['lockedUntil']) {
        return ['limited' => true, 'retryAfterSeconds' => max(1, (int)$entry['lockedUntil'] - time())];
    }
    return ['limited' => false, 'retryAfterSeconds' => 0];
}

function recordFailurePhp(string $rateLimitFile, string $ip): array {
    $fp = @fopen($rateLimitFile, 'c+');
    if (!$fp) return ['locked' => false, 'retryAfterSeconds' => 0];
    flock($fp, LOCK_EX);
    rewind($fp);
    $data = json_decode((string)stream_get_contents($fp), true);
    if (!is_array($data)) $data = [];
    $entry = $data[$ip] ?? ['count' => 0, 'lockedUntil' => 0];
    $count = ((int)($entry['count'] ?? 0)) + 1;
    $lockedUntil = 0;
    if ($count >= 5) {
        $lockedUntil = time() + 900;
    } elseif ($count >= 3) {
        $lockedUntil = time() + 60;
    }
    $data[$ip] = ['count' => $count, 'lockedUntil' => $lockedUntil];
    rewind($fp);
    ftruncate($fp, 0);
    fwrite($fp, json_encode($data));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    @chmod($rateLimitFile, 0600);
    return ['locked' => $lockedUntil > 0, 'retryAfterSeconds' => max(0, $lockedUntil - time())];
}

function clearRateLimitPhp(string $rateLimitFile, string $ip): void {
    if (!file_exists($rateLimitFile)) return;
    $fp = @fopen($rateLimitFile, 'c+');
    if (!$fp) return;
    flock($fp, LOCK_EX);
    rewind($fp);
    $data = json_decode((string)stream_get_contents($fp), true);
    if (is_array($data) && isset($data[$ip])) {
        unset($data[$ip]);
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($data));
        fflush($fp);
    }
    flock($fp, LOCK_UN);
    fclose($fp);
}

function issueSignedToken(string $username, string $secret, int $ttlSeconds = 86400): string {
    $now = time();
    $payload = json_encode([
        'u' => strtolower(trim($username)),
        'i' => $now,
        'e' => $now + $ttlSeconds,
        'n' => bin2hex(random_bytes(8)),
    ]);
    $payloadB64 = rtrim(strtr(base64_encode((string)$payload), '+/', '-_'), '=');
    $sig = hash_hmac('sha256', $payloadB64, $secret);
    return "ozi_srv_v1.{$payloadB64}.{$sig}";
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

function extractRequestToken(): ?string {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/^Bearer\s+(.+)$/i', trim((string)$authHeader), $m)) {
        return trim($m[1]);
    }
    if (!empty($_COOKIE['ozi_studio_session'])) {
        return trim((string)$_COOKIE['ozi_studio_session']);
    }
    return null;
}

function validateSameOriginForCookieAuth(): bool {
    $xrw = $_SERVER['HTTP_X_REQUESTED_WITH'] ?? '';
    if (strcasecmp($xrw, 'OziStudio') !== 0) {
        return false;
    }
    return true;
}

function setAdminCookiePhp(string $token, bool $isHttps, int $maxAge = 86400): void {
    if (PHP_VERSION_ID >= 70300) {
        setcookie('ozi_studio_session', $token, [
            'expires' => $maxAge > 0 ? time() + $maxAge : time() - 3600,
            'path' => '/',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => $isHttps ? 'None' : 'Lax',
        ]);
    }
}

$action = isset($_GET['action']) ? trim((string)$_GET['action']) : '';
$secret = getOrCreateSigningSecret($secretFile);
$forwardedProto = strtolower(trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['SERVER_PORT'] ?? '') == 443) || $forwardedProto === 'https';
$clientIp = trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown'))[0]);

// GET: Bootstrap status, session check ou données publiques du catalogue studio
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if ($action === 'bootstrap-status') {
        $authCfg = getAuthConfig($authFile);
        $configured = isAdminConfigured($authCfg);
        echo json_encode([
            "success" => true,
            "configured" => $configured,
            "needsBootstrap" => !$configured,
        ]);
        exit();
    }

    if ($action === 'session') {
        $token = extractRequestToken();
        $isBearer = !empty($_SERVER['HTTP_AUTHORIZATION']) || !empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION']);
        $ok = (bool)($token && verifySignedToken($token, $secret) && ($isBearer || validateSameOriginForCookieAuth()));
        echo json_encode(["success" => true, "authenticated" => $ok]);
        exit();
    }

    if (!file_exists($dataFile)) {
        echo json_encode([
            "success" => true,
            "data" => [
                "artists" => [],
                "deletedArtistIds" => [],
                "artbooks" => [],
                "deletedArtbookIds" => [],
                "updatedAt" => null
            ]
        ]);
        exit();
    }
    $raw = @file_get_contents($dataFile);
    $parsed = json_decode((string)$raw, true);
    if (!is_array($parsed)) {
        $parsed = [];
    }
    echo json_encode(["success" => true, "data" => $parsed]);
    exit();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["success" => false, "error" => "Méthode non autorisée."]);
    exit();
}

$rawBody = file_get_contents('php://input');
$body = json_decode((string)$rawBody, true);
if (!is_array($body)) {
    http_response_code(400);
    echo json_encode(["success" => false, "error" => "Corps JSON invalide."]);
    exit();
}

// Configuration initiale unique (First-Run Admin Setup/Claim)
if ($action === 'bootstrap-claim') {
    $limit = checkRateLimitPhp($rateLimitFile, $clientIp);
    if ($limit['limited']) {
        http_response_code(429);
        echo json_encode(["success" => false, "error" => "Trop de tentatives. Réessayez dans {$limit['retryAfterSeconds']}s."]);
        exit();
    }
    $authCfg = getAuthConfig($authFile);
    if (isAdminConfigured($authCfg)) {
        http_response_code(409);
        echo json_encode(["success" => false, "error" => "Un mot de passe administrateur est déjà configuré."]);
        exit();
    }
    $username = strtolower(trim((string)($body['username'] ?? 'admin'))) ?: 'admin';
    if (!preg_match('/^[a-z0-9._%+\-@]{3,160}$/', $username)) {
        recordFailurePhp($rateLimitFile, $clientIp);
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Identifiant invalide."]);
        exit();
    }
    $password = trim((string)($body['password'] ?? ''));
    if (strlen($password) < 8 || strlen($password) > 128) {
        recordFailurePhp($rateLimitFile, $clientIp);
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Le mot de passe doit contenir entre 8 et 128 caractères."]);
        exit();
    }
    $allowedUsers = array_values(array_unique(array_merge(['admin', 'wilfriedcrea@gmail.com'], [$username])));
    $nextCfg = [
        'bcryptHash' => password_hash($password, PASSWORD_DEFAULT),
        'allowedUsernames' => $allowedUsers,
        'claimedAt' => date('c'),
        'updatedAt' => date('c'),
    ];
    @file_put_contents($authFile, json_encode($nextCfg, JSON_PRETTY_PRINT), LOCK_EX);
    @chmod($authFile, 0600);
    clearRateLimitPhp($rateLimitFile, $clientIp);

    $token = issueSignedToken($username, $secret, 86400);
    setAdminCookiePhp($token, $isHttps, 86400);
    echo json_encode(["success" => true, "token" => $token]);
    exit();
}

// Login Studio -> génère un jeton signé + cookie HttpOnly
if ($action === 'login') {
    $limit = checkRateLimitPhp($rateLimitFile, $clientIp);
    if ($limit['limited']) {
        http_response_code(429);
        echo json_encode(["success" => false, "retryAfterSeconds" => $limit['retryAfterSeconds'], "error" => "Console verrouillée temporairement. Réessayez dans {$limit['retryAfterSeconds']}s."]);
        exit();
    }

    $username = strtolower(trim((string)($body['username'] ?? '')));
    $password = (string)($body['password'] ?? '');
    $authCfg = getAuthConfig($authFile);

    if (!isAdminConfigured($authCfg)) {
        http_response_code(403);
        echo json_encode(["success" => false, "needsBootstrap" => true, "error" => "Premier accès : veuillez définir le mot de passe administrateur initial."]);
        exit();
    }

    $allowed = in_array($username, array_map('strtolower', $authCfg['allowedUsernames']), true);
    $pwCheck = $allowed ? verifyStudioPassword($password, $authCfg) : ['valid' => false, 'upgrade' => false];

    if (!$allowed || !$pwCheck['valid']) {
        $fail = recordFailurePhp($rateLimitFile, $clientIp);
        http_response_code($fail['locked'] ? 429 : 401);
        echo json_encode(["success" => false, "retryAfterSeconds" => $fail['retryAfterSeconds'], "error" => "Identifiants Studio invalides."]);
        exit();
    }

    if ($pwCheck['upgrade']) {
        $nextCfg = [
            'bcryptHash' => password_hash(trim($password), PASSWORD_DEFAULT),
            'allowedUsernames' => $authCfg['allowedUsernames'],
            'updatedAt' => date('c'),
        ];
        @file_put_contents($authFile, json_encode($nextCfg, JSON_PRETTY_PRINT), LOCK_EX);
        @chmod($authFile, 0600);
    }

    clearRateLimitPhp($rateLimitFile, $clientIp);
    $token = issueSignedToken($username, $secret, 86400);
    setAdminCookiePhp($token, $isHttps, 86400);
    echo json_encode(["success" => true, "token" => $token]);
    exit();
}

if ($action === 'logout') {
    setAdminCookiePhp('', $isHttps, 0);
    echo json_encode(["success" => true]);
    exit();
}

// Vérification d'authentification obligatoire pour toute écriture
$token = extractRequestToken();
$isBearer = !empty($_SERVER['HTTP_AUTHORIZATION']) || !empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION']);
if (!$token || !verifySignedToken($token, $secret) || (!$isBearer && !validateSameOriginForCookieAuth())) {
    http_response_code(401);
    echo json_encode(["success" => false, "error" => "Session administrateur non authentifiée."]);
    exit();
}

if ($action === 'change-password') {
    $newPassword = trim((string)($body['newPassword'] ?? ''));
    if (strlen($newPassword) < 8 || strlen($newPassword) > 128) {
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Le nouveau mot de passe doit contenir entre 8 et 128 caractères."]);
        exit();
    }
    $cfg = getAuthConfig($authFile);
    $nextCfg = [
        'bcryptHash' => password_hash($newPassword, PASSWORD_DEFAULT),
        'allowedUsernames' => $cfg['allowedUsernames'],
        'updatedAt' => date('c'),
    ];
    @file_put_contents($authFile, json_encode($nextCfg, JSON_PRETTY_PRINT), LOCK_EX);
    @chmod($authFile, 0600);
    echo json_encode(["success" => true]);
    exit();
}

// Écriture des données du Studio (fusion propre des champs autorisés)
$currentData = [];
if (file_exists($dataFile)) {
    $decoded = json_decode((string)@file_get_contents($dataFile), true);
    if (is_array($decoded)) {
        $currentData = $decoded;
    }
}

$allowedKeys = [
    'artists',
    'deletedArtistIds',
    'artbooks',
    'deletedArtbookIds',
    'series',
    'deletedSeriesIds',
    'heroSlides',
    'articles',
    'teasers',
    'pressReleases',
    'siteBannerUrl',
    'appVersion'
];

foreach ($allowedKeys as $key) {
    if (array_key_exists($key, $body)) {
        $currentData[$key] = $body[$key];
    }
}
$currentData['updatedAt'] = date('c');

$encoded = json_encode($currentData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if ($encoded === false || @file_put_contents($dataFile, $encoded, LOCK_EX) === false) {
    http_response_code(500);
    echo json_encode(["success" => false, "error" => "Échec d'enregistrement sur LWS."]);
    exit();
}

echo json_encode([
    "success" => true,
    "updatedAt" => $currentData['updatedAt']
]);
