<?php
/**
 * OZI Webtoon Studio - LWS Upload Backend (Hardened)
 * Handles authenticated image and audio uploads to ozibd.net CDN storage
 */

$origin = isset($_SERVER['HTTP_ORIGIN']) ? trim((string)$_SERVER['HTTP_ORIGIN']) : '';
$rawHost = isset($_SERVER['HTTP_HOST']) ? trim((string)$_SERVER['HTTP_HOST']) : 'ozibd.net';
$host = preg_match('/^[a-z0-9.-]+(:\d+)?$/i', $rawHost) ? $rawHost : 'ozibd.net';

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
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Origin, X-Requested-With, Content-Type, Accept, Authorization");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["success" => false, "error" => "Méthode non autorisée. Utilisez POST."]);
    exit();
}

// Vérifier l'authentification administrateur (même clé HMAC que studio-data.php)
$rootDir = dirname(__DIR__);
$dataDir = $rootDir . '/data';
$secretFile = $dataDir . '/studio-secret.key';

function verifyUploadToken(string $secretFile): bool {
    $secret = trim((string)(getenv('STUDIO_SESSION_SECRET') ?: ''));
    if (strlen($secret) < 32 && file_exists($secretFile)) {
        $secret = trim((string)@file_get_contents($secretFile));
    }
    if (strlen($secret) < 32) return false;

    $token = null;
    $isBearer = false;
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/^Bearer\s+(.+)$/i', trim((string)$authHeader), $m)) {
        $token = trim($m[1]);
        $isBearer = true;
    } elseif (!empty($_COOKIE['ozi_studio_session'])) {
        $token = trim((string)$_COOKIE['ozi_studio_session']);
    }

    if (!$token || strpos($token, 'ozi_srv_v1.') !== 0) return false;
    if (!$isBearer) {
        $xrw = $_SERVER['HTTP_X_REQUESTED_WITH'] ?? '';
        if (strcasecmp($xrw, 'OziStudio') !== 0) return false;
    }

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

if (!verifyUploadToken($secretFile)) {
    http_response_code(401);
    echo json_encode(["success" => false, "error" => "Session administrateur requise pour téléverser un fichier."]);
    exit();
}

if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
    $errorCode = isset($_FILES['file']) ? $_FILES['file']['error'] : 'NO_FILE';
    http_response_code(400);
    echo json_encode(["success" => false, "error" => "Erreur lors du transfert du fichier (Code: " . $errorCode . ")"]);
    exit();
}

$maxFileBytes = 50 * 1024 * 1024; // 50 Mo
$fileSize = (int)($_FILES['file']['size'] ?? 0);
if ($fileSize <= 0 || $fileSize > $maxFileBytes) {
    http_response_code(400);
    echo json_encode(["success" => false, "error" => "Fichier vide ou supérieur à 50 Mo."]);
    exit();
}

$category = isset($_POST['category']) ? trim($_POST['category']) : 'covers';
$allowedCategories = ['covers', 'banners', 'chapters', 'audio', 'authors', 'articles', 'shop'];
if (!in_array($category, $allowedCategories, true)) {
    $category = 'covers';
}

$uploadsRoot = $rootDir . '/uploads/';
$targetDir = $uploadsRoot . $category . '/';

if (!file_exists($targetDir)) {
    if (!@mkdir($targetDir, 0755, true)) {
        http_response_code(500);
        echo json_encode(["success" => false, "error" => "Impossible de créer le dossier de destination sur le serveur LWS."]);
        exit();
    }
}

// Protéger /uploads contre l'exécution de scripts sans déclencher d'erreur 500 (Options -ExecCGI interdit sur certains mutualisés LWS)
$uploadsHtaccess = $rootDir . '/uploads/.htaccess';
$safeUploadsHtaccess = "<FilesMatch \"\\.(php|php3|php4|php5|phtml|pl|py|jsp|asp|htm|shtml|sh|cgi|svg)$\">\n    <IfModule mod_authz_core.c>\n        Require all denied\n    </IfModule>\n</FilesMatch>\n";
$needsHtaccessRepair = !file_exists($uploadsHtaccess);
if (!$needsHtaccessRepair) {
    $existingHtaccess = (string)@file_get_contents($uploadsHtaccess);
    if (stripos($existingHtaccess, 'ExecCGI') !== false || stripos($existingHtaccess, 'Options ') !== false || stripos($existingHtaccess, 'Order Allow,Deny') !== false) {
        $needsHtaccessRepair = true;
    }
}
if ($needsHtaccessRepair) {
    @file_put_contents($uploadsHtaccess, $safeUploadsHtaccess);
}
if (!file_exists($uploadsRoot . 'index.html')) {
    @file_put_contents($uploadsRoot . 'index.html', '');
}
if (!file_exists($targetDir . 'index.html')) {
    @file_put_contents($targetDir . 'index.html', '');
}

$originalName = (string)$_FILES['file']['name'];
$extension = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
$allowedExtensions = ['webp', 'jpg', 'jpeg', 'png', 'gif', 'mp3', 'ogg', 'wav'];
if (!in_array($extension, $allowedExtensions, true)) {
    http_response_code(400);
    echo json_encode(["success" => false, "error" => "Extension de fichier non autorisée."]);
    exit();
}

// Vérification réelle du type MIME (magic bytes)
$tmpPath = (string)$_FILES['file']['tmp_name'];
$finfo = function_exists('finfo_open') ? @finfo_open(FILEINFO_MIME_TYPE) : false;
$detectedMime = $finfo ? (string)@finfo_file($finfo, $tmpPath) : '';
if ($finfo) @finfo_close($finfo);

$allowedMimeMap = [
    'webp' => ['image/webp'],
    'jpg' => ['image/jpeg'],
    'jpeg' => ['image/jpeg'],
    'png' => ['image/png'],
    'gif' => ['image/gif'],
    'mp3' => ['audio/mpeg', 'audio/mp3', 'application/octet-stream'],
    'ogg' => ['audio/ogg', 'application/ogg'],
    'wav' => ['audio/wav', 'audio/x-wav', 'audio/vnd.wave'],
];

if ($detectedMime !== '' && isset($allowedMimeMap[$extension]) && !in_array($detectedMime, $allowedMimeMap[$extension], true)) {
    http_response_code(400);
    echo json_encode(["success" => false, "error" => "Contenu réel du fichier non conforme à son extension."]);
    exit();
}

if (in_array($extension, ['webp', 'jpg', 'jpeg', 'png', 'gif'], true) && function_exists('getimagesize')) {
    if (@getimagesize($tmpPath) === false) {
        http_response_code(400);
        echo json_encode(["success" => false, "error" => "Image corrompue ou invalide."]);
        exit();
    }
}

$baseName = pathinfo($originalName, PATHINFO_FILENAME);
$cleanBaseName = preg_replace('/[^a-zA-Z0-9_\-]/', '_', $baseName) ?: 'media';
$fileName = $cleanBaseName . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $extension;
$targetFilePath = $targetDir . $fileName;

if (move_uploaded_file($tmpPath, $targetFilePath)) {
    $forwardedProto = strtolower(trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['SERVER_PORT'] ?? '') == 443) || $forwardedProto === 'https';
    $protocol = $isHttps ? "https://" : "http://";
    $publicUrl = $protocol . $host . '/uploads/' . $category . '/' . $fileName;

    echo json_encode([
        "success" => true,
        "url" => $publicUrl,
        "path" => 'htdocs/uploads/' . $category . '/' . $fileName,
        "name" => $fileName,
        "size" => filesize($targetFilePath),
        "category" => $category,
        "uploadedAt" => date('c')
    ]);
} else {
    http_response_code(500);
    echo json_encode(["success" => false, "error" => "Échec de l'écriture du fichier sur le serveur."]);
}
