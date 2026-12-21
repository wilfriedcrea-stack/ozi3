<?php
/**
 * Sitemap XML dynamique pour Google Search Console (https://ozibd.net/sitemap.xml).
 * Lit directement /data/studio-data.json pour inclure automatiquement chaque artiste,
 * œuvre publiée, artbook et article sans intervention manuelle.
 */

header('Content-Type: application/xml; charset=utf-8');
header('Cache-Control: public, max-age=3600');

$SITE_ORIGIN = 'https://ozibd.net';

function sm_esc(string $v): string {
    return htmlspecialchars($v, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

function sm_slugify(?string $value): string {
    $str = trim((string)$value);
    if ($str === '') return '';
    if (function_exists('iconv')) {
        $translit = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $str);
        if (is_string($translit) && $translit !== '') {
            $str = $translit;
        }
    }
    $str = strtolower($str);
    $str = (string)preg_replace('/[^a-z0-9]+/', '-', $str);
    return trim($str, '-');
}

function sm_lastmod(?string $iso): string {
    if (!$iso) return '';
    $ts = strtotime($iso);
    if ($ts === false || $ts <= 0) return '';
    return gmdate('Y-m-d', $ts);
}

$urls = [];
$seen = [];

$addUrl = function (string $path, string $changefreq, string $priority, string $lastmod = '') use (&$urls, &$seen, $SITE_ORIGIN) {
    $loc = $SITE_ORIGIN . $path;
    if (isset($seen[$loc])) return;
    $seen[$loc] = true;
    $urls[] = [
        'loc' => $loc,
        'changefreq' => $changefreq,
        'priority' => $priority,
        'lastmod' => $lastmod,
    ];
};

// Pages principales
$addUrl('/', 'daily', '1.0');
$addUrl('/oeuvres', 'daily', '0.9');
$addUrl('/artistes', 'weekly', '0.9');
$addUrl('/articles', 'weekly', '0.8');
$addUrl('/discussion', 'weekly', '0.6');

// Données dynamiques LWS
$dataFile = __DIR__ . '/data/studio-data.json';
$data = [];
if (file_exists($dataFile)) {
    $raw = @file_get_contents($dataFile);
    $decoded = is_string($raw) ? json_decode($raw, true) : null;
    if (is_array($decoded)) {
        $data = isset($decoded['data']) && is_array($decoded['data']) ? $decoded['data'] : $decoded;
    }
}

$artists = is_array($data['artists'] ?? null) ? $data['artists'] : [];
foreach ($artists as $a) {
    if (!is_array($a)) continue;
    $slug = trim((string)($a['slug'] ?? '')) ?: sm_slugify((string)($a['name'] ?? '')) ?: (string)($a['id'] ?? '');
    if ($slug !== '') {
        $addUrl('/artiste/' . rawurlencode($slug), 'weekly', '0.9', sm_lastmod($a['updatedAt'] ?? ($a['createdAt'] ?? '')));
    }
}

$series = is_array($data['series'] ?? null) ? $data['series'] : [];
foreach ($series as $s) {
    if (!is_array($s)) continue;
    if (isset($s['published']) && $s['published'] === false) continue;
    $slug = trim((string)($s['slug'] ?? '')) ?: sm_slugify((string)($s['title'] ?? '')) ?: (string)($s['id'] ?? '');
    if ($slug !== '') {
        $addUrl('/oeuvre/' . rawurlencode($slug), 'weekly', '0.9', sm_lastmod($s['updatedAt'] ?? ($s['publishedAt'] ?? '')));
    }
}

$artbooks = is_array($data['artbooks'] ?? null) ? $data['artbooks'] : [];
foreach ($artbooks as $ab) {
    if (!is_array($ab)) continue;
    $slug = trim((string)($ab['slug'] ?? '')) ?: sm_slugify((string)($ab['title'] ?? '')) ?: (string)($ab['id'] ?? '');
    if ($slug !== '') {
        $addUrl('/artbook/' . rawurlencode($slug), 'monthly', '0.8', sm_lastmod($ab['updatedAt'] ?? ($ab['createdAt'] ?? '')));
    }
}

$articles = is_array($data['articles'] ?? null) ? $data['articles'] : [];
foreach ($articles as $art) {
    if (!is_array($art)) continue;
    if (isset($art['published']) && $art['published'] === false) continue;
    $slug = trim((string)($art['slug'] ?? '')) ?: sm_slugify((string)($art['title'] ?? '')) ?: (string)($art['id'] ?? '');
    if ($slug !== '') {
        $addUrl('/article/' . rawurlencode($slug), 'monthly', '0.7', sm_lastmod($art['updatedAt'] ?? ($art['date'] ?? '')));
    }
}

echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach ($urls as $u) {
    echo "  <url>\n";
    echo '    <loc>' . sm_esc($u['loc']) . "</loc>\n";
    if ($u['lastmod'] !== '') {
        echo '    <lastmod>' . sm_esc($u['lastmod']) . "</lastmod>\n";
    }
    echo '    <changefreq>' . sm_esc($u['changefreq']) . "</changefreq>\n";
    echo '    <priority>' . sm_esc($u['priority']) . "</priority>\n";
    echo "  </url>\n";
}
echo "</urlset>\n";
