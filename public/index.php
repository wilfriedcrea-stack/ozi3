<?php
/**
 * Point d'entrée principal SEO & SSR léger pour l'hébergement LWS (ozibd.net).
 * Injecte dynamiquement <title>, <meta name="description">, <link rel="canonical">,
 * OpenGraph, Twitter Card, Schema.org JSON-LD et un contenu HTML sémantique complet
 * directement dans la réponse HTML initiale avant même l'exécution de JavaScript.
 * Élimine totalement les erreurs « Soft 404 » sur Google Search Console pour toutes les pages
 * (artistes, œuvres, artbooks, articles, catalogue, accueil).
 */

// 1. Délégation vers share.php si paramètre de partage ?oeuvre=... présent
if (isset($_GET['oeuvre']) && trim((string)$_GET['oeuvre']) !== '') {
    $shareFile = __DIR__ . '/share.php';
    if (file_exists($shareFile)) {
        require $shareFile;
        exit;
    }
}

$SITE_ORIGIN = 'https://ozibd.net';
$DEFAULT_IMAGE = 'https://ozibd.net/REF.png';
$DEFAULT_TITLE = 'OZI — Plateforme & Studio de Webtoons, Mangas & BD';
$DEFAULT_DESC = 'Découvrez OZI (ozibd.net), la plateforme officielle de lecture de Webtoons, Mangas, Bandes Dessinées et Romans originaux ivoiriens et africains.';

function ozi_esc(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function ozi_slugify(?string $value): string {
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

function ozi_plain_text(?string $raw, int $maxLen = 160): string {
    $text = strip_tags((string)$raw);
    $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $text = (string)preg_replace('/\s+/', ' ', $text);
    $text = trim($text);
    if ($text === '') return '';
    if (function_exists('mb_strlen') && function_exists('mb_substr')) {
        if (mb_strlen($text, 'UTF-8') > $maxLen) {
            return rtrim(mb_substr($text, 0, $maxLen - 1, 'UTF-8')) . '…';
        }
        return $text;
    }
    if (strlen($text) > $maxLen) {
        return rtrim(substr($text, 0, $maxLen - 1)) . '…';
    }
    return $text;
}

function ozi_normalize_url(?string $raw, string $fallback = ''): string {
    $trimmed = trim((string)$raw);
    if ($trimmed === '') return $fallback;
    if (preg_match('/^(javascript|data|vbscript):/i', $trimmed)) return $fallback;
    if (preg_match('/^https?:\/\//i', $trimmed)) {
        if (preg_match('/^http:\/\/(www\.)?ozibd\.net\//i', $trimmed)) {
            return (string)preg_replace('/^http:\/\//i', 'https://', $trimmed);
        }
        return $trimmed;
    }
    if (strpos($trimmed, '//') === 0) {
        return 'https:' . $trimmed;
    }
    if (preg_match('/^(www\.)?ozibd\.net\//i', $trimmed)) {
        return 'https://' . $trimmed;
    }
    if (strpos($trimmed, '/') === 0) {
        return 'https://ozibd.net' . $trimmed;
    }
    return $fallback;
}

function ozi_normalize_social(?string $raw): string {
    $trimmed = trim((string)$raw);
    if ($trimmed === '') return '';
    if (preg_match('/^(javascript|data|vbscript):/i', $trimmed)) return '';
    if (preg_match('/^https?:\/\//i', $trimmed)) return $trimmed;
    return 'https://' . ltrim($trimmed, '/');
}

function ozi_normalize_credit(string $val): string {
    return trim((string)preg_replace('/\s+/', ' ', str_replace('-', ' ', ozi_slugify($val))));
}

function ozi_series_matches_artist(array $seriesItem, array $artist): bool {
    if (isset($seriesItem['published']) && $seriesItem['published'] === false) return false;
    $artistName = ozi_normalize_credit((string)($artist['name'] ?? ''));
    $artistSlug = ozi_normalize_credit((string)($artist['slug'] ?? ''));
    $featuredTitle = ozi_normalize_credit((string)($artist['featuredSeriesTitle'] ?? ''));

    $workTitle = ozi_normalize_credit((string)($seriesItem['title'] ?? ''));
    if ($featuredTitle !== '' && $workTitle === $featuredTitle) {
        return true;
    }

    foreach (['author', 'artist'] as $field) {
        $credit = (string)($seriesItem[$field] ?? '');
        if ($credit === '') continue;
        $normCredit = ozi_normalize_credit($credit);
        if ($artistName !== '' && ($normCredit === $artistName || strpos(' ' . $normCredit . ' ', ' ' . $artistName . ' ') !== false)) {
            return true;
        }
        if ($artistSlug !== '' && ($normCredit === $artistSlug || strpos(' ' . $normCredit . ' ', ' ' . $artistSlug . ' ') !== false)) {
            return true;
        }
    }
    return false;
}

function ozi_load_studio_data(): array {
    $dataFile = __DIR__ . '/data/studio-data.json';
    if (!file_exists($dataFile)) return [];
    $raw = @file_get_contents($dataFile);
    if (!is_string($raw) || $raw === '') return [];
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) return [];
    return isset($decoded['data']) && is_array($decoded['data']) ? $decoded['data'] : $decoded;
}

function ozi_find_by_slug(array $items, string $query, string $titleKey = 'title'): ?array {
    $qLower = strtolower(trim($query));
    $qSlug = ozi_slugify($query);
    if ($qLower === '') return null;
    foreach ($items as $item) {
        if (!is_array($item)) continue;
        $id = strtolower((string)($item['id'] ?? ''));
        $slug = strtolower((string)($item['slug'] ?? ''));
        $titleSlug = ozi_slugify((string)($item[$titleKey] ?? ''));
        if ($id === $qLower || $slug === $qLower || ($qSlug !== '' && ($slug === $qSlug || $titleSlug === $qSlug))) {
            return $item;
        }
    }
    return null;
}

function ozi_replace_or_inject_meta(string $html, string $attr, string $key, string $content): string {
    $pattern = '/<meta\s+[^>]*' . preg_quote($attr, '/') . '="' . preg_quote($key, '/') . '"[^>]*>/i';
    $tag = '<meta ' . $attr . '="' . ozi_esc($key) . '" content="' . ozi_esc($content) . '" />';
    if (preg_match($pattern, $html)) {
        return (string)preg_replace($pattern, $tag, $html, 1);
    }
    return (string)preg_replace('/<\/head>/i', "    " . $tag . "\n  </head>", $html, 1);
}

function ozi_replace_or_inject_canonical(string $html, string $href): string {
    $tag = '<link rel="canonical" href="' . ozi_esc($href) . '" />';
    if (preg_match('/<link\s+[^>]*rel="canonical"[^>]*>/i', $html)) {
        return (string)preg_replace('/<link\s+[^>]*rel="canonical"[^>]*>/i', $tag, $html, 1);
    }
    return (string)preg_replace('/<\/head>/i', "    " . $tag . "\n  </head>", $html, 1);
}

function ozi_json_ld(array $schema): string {
    $json = json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
    return is_string($json) ? $json : '{}';
}

// Charger les données catalogue locales (lecture disque rapide < 2 ms)
$studioData = ozi_load_studio_data();
$artists = is_array($studioData['artists'] ?? null) ? $studioData['artists'] : [];
$artbooks = is_array($studioData['artbooks'] ?? null) ? $studioData['artbooks'] : [];
$allSeries = is_array($studioData['series'] ?? null) ? $studioData['series'] : [];
$publishedSeries = array_values(array_filter($allSeries, function ($s) {
    return is_array($s) && (!isset($s['published']) || $s['published'] !== false);
}));
$articles = array_values(array_filter(
    is_array($studioData['articles'] ?? null) ? $studioData['articles'] : [],
    function ($a) {
        return is_array($a) && (!isset($a['published']) || $a['published'] !== false);
    }
));

// Analyser la route demandée
$requestUri = (string)($_SERVER['REQUEST_URI'] ?? '/');
$rawPath = (string)(parse_url($requestUri, PHP_URL_PATH) ?: '/');
$cleanPath = rawurldecode($rawPath);
$cleanPath = '/' . ltrim($cleanPath, '/');
if ($cleanPath !== '/' && substr($cleanPath, -1) === '/') {
    $cleanPath = rtrim($cleanPath, '/');
}

// Valeurs SEO par défaut
$title = $DEFAULT_TITLE;
$description = $DEFAULT_DESC;
$canonical = $SITE_ORIGIN . ($cleanPath === '/' ? '/' : $cleanPath);
$ogType = 'website';
$ogImage = $DEFAULT_IMAGE;
$robots = 'index, follow';
$schema = [
    '@context' => 'https://schema.org',
    '@type' => 'WebSite',
    'name' => 'OZI — Webtoons, Mangas & BD',
    'alternateName' => 'OZIBD',
    'url' => $SITE_ORIGIN . '/',
    'description' => $DEFAULT_DESC,
];
$ssrBodyHtml = '';

// Liens de navigation communs pour le maillage interne visible dans le HTML
$commonNavHtml = '<nav aria-label="Navigation principale OZI" style="margin-top:24px;display:flex;flex-wrap:wrap;justify-content:center;gap:14px;font-size:13px;">'
    . '<a href="/" style="color:#ff8679;text-decoration:none;">Accueil</a>'
    . '<a href="/oeuvres" style="color:#e2e8f0;text-decoration:none;">Catalogue des œuvres</a>'
    . '<a href="/artistes" style="color:#e2e8f0;text-decoration:none;">Artistes &amp; Artbooks</a>'
    . '<a href="/articles" style="color:#e2e8f0;text-decoration:none;">Articles</a>'
    . '<a href="/discussion" style="color:#e2e8f0;text-decoration:none;">Communauté</a>'
    . '</nav>';

// Correspondance des routes
if (preg_match('/^\/artiste\/([^\/]+)\/vip\/?$/i', $cleanPath, $m)) {
    $slugQuery = rawurldecode($m[1]);
    $artist = ozi_find_by_slug($artists, $slugQuery, 'name');
    $artistName = $artist ? trim((string)($artist['name'] ?? 'Artiste OZI')) : 'Artiste OZI';
    $title = 'Espace Membre VIP — ' . $artistName . ' | OZI';
    $description = 'Espace membre privé réservé aux abonnés Premium de ' . $artistName . ' sur OZI.';
    $robots = 'noindex, nofollow';
} elseif (preg_match('/^\/artiste\/([^\/]+)$/i', $cleanPath, $m)) {
    $slugQuery = $m[1];
    $artist = ozi_find_by_slug($artists, $slugQuery, 'name');

    if ($artist) {
        $artistName = trim((string)($artist['name'] ?? 'Artiste OZI'));
        $artistSlug = trim((string)($artist['slug'] ?? '')) ?: ozi_slugify($artistName) ?: $slugQuery;
        $artistBio = trim((string)($artist['bio'] ?? ''));
        $artistCountry = trim((string)($artist['country'] ?? ''));
        $artistSpecs = is_array($artist['specialties'] ?? null) ? array_values(array_filter($artist['specialties'], 'is_string')) : [];
        $artistPhoto = ozi_normalize_url($artist['bannerAvatarUrl'] ?? ($artist['photoUrl'] ?? ''), $DEFAULT_IMAGE);
        $artistBanner = ozi_normalize_url($artist['bannerUrl'] ?? '', $artistPhoto);
        $canonical = $SITE_ORIGIN . '/artiste/' . rawurlencode($artistSlug);
        $title = $artistName . ' — Artiste, Bio & Œuvres | OZI';
        $descSource = $artistBio !== ''
            ? $artistName . ' : ' . $artistBio . ($artistCountry !== '' ? ' (' . $artistCountry . ').' : '') . ' Découvrez ses œuvres et artbooks sur OZI.'
            : 'Découvrez le profil, la biographie, les œuvres et les artbooks de ' . $artistName . ' sur OZI (ozibd.net).';
        $description = ozi_plain_text($descSource, 160);
        $ogType = 'profile';
        $ogImage = $artistPhoto ?: $artistBanner;

        // Artbooks et œuvres liés à cet artiste
        $relatedArtbooks = array_values(array_filter($artbooks, function ($ab) use ($artist, $artistName) {
            if (!is_array($ab)) return false;
            return ($ab['artistId'] ?? '') === ($artist['id'] ?? '')
                || strcasecmp((string)($ab['artistName'] ?? ''), $artistName) === 0;
        }));
        $relatedWorks = array_values(array_filter($publishedSeries, function ($s) use ($artist) {
            return ozi_series_matches_artist($s, $artist);
        }));

        $sameAs = [];
        if (is_array($artist['socials'] ?? null)) {
            foreach (['youtube', 'instagram', 'twitter', 'artstation'] as $net) {
                $netUrl = ozi_normalize_social($artist['socials'][$net] ?? '');
                if ($netUrl !== '') $sameAs[] = $netUrl;
            }
        }

        $schema = [
            '@context' => 'https://schema.org',
            '@type' => 'Person',
            'name' => $artistName,
            'url' => $canonical,
            'image' => $ogImage,
            'description' => $artistBio !== '' ? $artistBio : $description,
            'jobTitle' => !empty($artistSpecs) ? implode(', ', $artistSpecs) : 'Auteur & Illustrateur',
        ];
        if ($artistCountry !== '') {
            $schema['nationality'] = $artistCountry;
        }
        if (!empty($sameAs)) {
            $schema['sameAs'] = $sameAs;
        }

        $artbooksHtml = '';
        if (!empty($relatedArtbooks)) {
            $items = '';
            foreach ($relatedArtbooks as $ab) {
                $abSlug = trim((string)($ab['slug'] ?? '')) ?: ozi_slugify((string)($ab['title'] ?? '')) ?: (string)($ab['id'] ?? '');
                $abTitle = (string)($ab['title'] ?? 'Artbook');
                $items .= '<li style="margin:6px 0;"><a href="/artbook/' . ozi_esc($abSlug) . '" style="color:#ff8679;">' . ozi_esc($abTitle) . '</a></li>';
            }
            $artbooksHtml = '<section style="margin-top:20px;"><h2 style="font-size:16px;margin-bottom:8px;color:#fff;">Artbooks de ' . ozi_esc($artistName) . '</h2><ul style="list-style:none;padding:0;margin:0;">' . $items . '</ul></section>';
        }

        $worksHtml = '';
        if (!empty($relatedWorks)) {
            $items = '';
            foreach ($relatedWorks as $w) {
                $wSlug = trim((string)($w['slug'] ?? '')) ?: ozi_slugify((string)($w['title'] ?? '')) ?: (string)($w['id'] ?? '');
                $wTitle = (string)($w['title'] ?? 'Œuvre');
                $items .= '<li style="margin:6px 0;"><a href="/oeuvre/' . ozi_esc($wSlug) . '" style="color:#ff8679;">' . ozi_esc($wTitle) . '</a></li>';
            }
            $worksHtml = '<section style="margin-top:20px;"><h2 style="font-size:16px;margin-bottom:8px;color:#fff;">Œuvres de ' . ozi_esc($artistName) . '</h2><ul style="list-style:none;padding:0;margin:0;">' . $items . '</ul></section>';
        }

        $socialsHtml = '';
        if (!empty($sameAs)) {
            $links = '';
            foreach (['youtube' => 'YouTube', 'instagram' => 'Instagram', 'twitter' => 'Twitter / X', 'artstation' => 'ArtStation'] as $net => $label) {
                $netUrl = ozi_normalize_social($artist['socials'][$net] ?? '');
                if ($netUrl !== '') {
                    $links .= '<a href="' . ozi_esc($netUrl) . '" rel="noopener noreferrer" style="color:#e2e8f0;margin:0 8px;">' . ozi_esc($label) . '</a>';
                }
            }
            $socialsHtml = '<div style="margin-top:12px;font-size:13px;">' . $links . '</div>';
        }

        $specsHtml = !empty($artistSpecs)
            ? '<p style="font-size:13px;color:#cbd5e1;margin:8px 0 0;">Spécialités : ' . ozi_esc(implode(' · ', $artistSpecs)) . '</p>'
            : '';

        $ssrBodyHtml = '<main style="max-width:720px;margin:0 auto;padding:40px 20px;text-align:center;">'
            . '<img src="' . ozi_esc($ogImage) . '" alt="' . ozi_esc($artistName) . '" style="width:128px;height:128px;border-radius:9999px;object-fit:cover;margin-bottom:16px;" />'
            . '<h1 style="font-size:32px;font-weight:800;margin:0 0 10px;color:#ffffff;">' . ozi_esc($artistName) . '</h1>'
            . ($artistCountry !== '' ? '<p style="font-size:13px;color:#ff8679;margin:0 0 12px;font-weight:600;">' . ozi_esc($artistCountry) . '</p>' : '')
            . '<p style="font-size:15px;line-height:1.6;color:#cbd5e1;margin:0;">' . ozi_esc($artistBio !== '' ? $artistBio : $description) . '</p>'
            . $specsHtml
            . $socialsHtml
            . $artbooksHtml
            . $worksHtml
            . $commonNavHtml
            . '</main>';
    } else {
        // Ne pas renvoyer « Artiste introuvable » : si l'artiste est récent (Firestore), React le chargera
        $prettyName = ucwords(str_replace('-', ' ', $slugQuery));
        $title = $prettyName . ' — Artiste | OZI';
        $description = 'Découvrez le profil, les œuvres et les artbooks de ' . $prettyName . ' sur OZI (ozibd.net).';
        $ssrBodyHtml = '<main style="max-width:720px;margin:0 auto;padding:40px 20px;text-align:center;">'
            . '<h1 style="font-size:28px;font-weight:800;margin:0 0 10px;color:#ffffff;">' . ozi_esc($prettyName) . '</h1>'
            . '<p style="font-size:14px;color:#cbd5e1;">Profil artiste officiel sur OZI — Webtoons, Mangas &amp; BD.</p>'
            . $commonNavHtml
            . '</main>';
    }
} elseif (preg_match('/^\/oeuvre\/([^\/]+)$/i', $cleanPath, $m)) {
    $slugQuery = $m[1];
    $work = ozi_find_by_slug($publishedSeries, $slugQuery, 'title');

    if ($work) {
        $workTitle = trim((string)($work['title'] ?? 'Œuvre OZI'));
        $workSlug = trim((string)($work['slug'] ?? '')) ?: ozi_slugify($workTitle) ?: $slugQuery;
        $workAuthor = trim((string)($work['author'] ?? ''));
        $workGenre = trim((string)($work['genre'] ?? ''));
        $workSynopsis = trim((string)($work['synopsis'] ?? ''));
        $workCover = ozi_normalize_url($work['coverUrl'] ?? '', $DEFAULT_IMAGE);
        $canonical = $SITE_ORIGIN . '/oeuvre/' . rawurlencode($workSlug);
        $title = $workTitle . ' — Lire sur OZI Webtoons & Mangas';
        $description = ozi_plain_text(
            $workSynopsis !== ''
                ? $workSynopsis
                : 'Lisez ' . $workTitle . ($workAuthor !== '' ? ' par ' . $workAuthor : '') . ' sur OZI (ozibd.net).',
            160
        );
        $ogType = 'book';
        $ogImage = $workCover;

        $schema = [
            '@context' => 'https://schema.org',
            '@type' => 'Book',
            'name' => $workTitle,
            'url' => $canonical,
            'image' => $ogImage,
            'description' => $description,
            'inLanguage' => 'fr',
        ];
        if ($workAuthor !== '') {
            $schema['author'] = ['@type' => 'Person', 'name' => $workAuthor];
        }
        if ($workGenre !== '') {
            $schema['genre'] = $workGenre;
        }

        $chaptersList = is_array($work['chapters'] ?? null) ? $work['chapters'] : [];
        $chaptersCount = count($chaptersList);
        $authorLink = $workAuthor !== ''
            ? '<p style="font-size:14px;color:#ff8679;margin:0 0 12px;">Par <a href="/artiste/' . ozi_esc(ozi_slugify($workAuthor)) . '" style="color:#ff8679;">' . ozi_esc($workAuthor) . '</a>' . ($workGenre !== '' ? ' · ' . ozi_esc($workGenre) : '') . '</p>'
            : '';

        $ssrBodyHtml = '<main style="max-width:720px;margin:0 auto;padding:40px 20px;text-align:center;">'
            . '<img src="' . ozi_esc($ogImage) . '" alt="' . ozi_esc($workTitle) . '" style="width:180px;max-width:60vw;aspect-ratio:2/3;object-fit:cover;border-radius:12px;margin-bottom:16px;" />'
            . '<h1 style="font-size:30px;font-weight:800;margin:0 0 8px;color:#ffffff;">' . ozi_esc($workTitle) . '</h1>'
            . $authorLink
            . '<p style="font-size:15px;line-height:1.6;color:#cbd5e1;margin:0 0 12px;">' . ozi_esc($workSynopsis !== '' ? $workSynopsis : $description) . '</p>'
            . ($chaptersCount > 0 ? '<p style="font-size:13px;color:#94a3b8;">' . $chaptersCount . ' chapitre(s) disponible(s) en lecture sur OZI.</p>' : '')
            . $commonNavHtml
            . '</main>';
    }
} elseif (preg_match('/^\/artbook\/([^\/]+)$/i', $cleanPath, $m)) {
    $slugQuery = $m[1];
    $ab = ozi_find_by_slug($artbooks, $slugQuery, 'title');

    if ($ab) {
        $abTitle = trim((string)($ab['title'] ?? 'Artbook OZI'));
        $abArtist = trim((string)($ab['artistName'] ?? ''));
        $abSlug = trim((string)($ab['slug'] ?? '')) ?: ozi_slugify($abTitle) ?: $slugQuery;
        $abDesc = trim((string)($ab['description'] ?? ''));
        $abCover = ozi_normalize_url($ab['coverUrl'] ?? '', $DEFAULT_IMAGE);
        $canonical = $SITE_ORIGIN . '/artbook/' . rawurlencode($abSlug);
        $title = $abTitle . ($abArtist !== '' ? ' — ' . $abArtist : '') . ' | Artbook OZI';
        $description = ozi_plain_text(
            $abDesc !== '' ? $abDesc : 'Découvrez l’artbook "' . $abTitle . '"' . ($abArtist !== '' ? ' de ' . $abArtist : '') . ' sur OZI.',
            160
        );
        $ogType = 'book';
        $ogImage = $abCover;

        $schema = [
            '@context' => 'https://schema.org',
            '@type' => 'Book',
            'name' => $abTitle,
            'url' => $canonical,
            'image' => $ogImage,
            'description' => $description,
            'bookFormat' => 'https://schema.org/EBook',
        ];
        if ($abArtist !== '') {
            $schema['author'] = ['@type' => 'Person', 'name' => $abArtist];
        }

        $ssrBodyHtml = '<main style="max-width:720px;margin:0 auto;padding:40px 20px;text-align:center;">'
            . '<img src="' . ozi_esc($ogImage) . '" alt="' . ozi_esc($abTitle) . '" style="width:180px;max-width:60vw;object-fit:cover;border-radius:10px;margin-bottom:16px;" />'
            . '<h1 style="font-size:30px;font-weight:800;margin:0 0 8px;color:#ffffff;">' . ozi_esc($abTitle) . '</h1>'
            . ($abArtist !== '' ? '<p style="font-size:14px;color:#ff8679;margin:0 0 12px;">Par <a href="/artiste/' . ozi_esc(ozi_slugify($abArtist)) . '" style="color:#ff8679;">' . ozi_esc($abArtist) . '</a></p>' : '')
            . '<p style="font-size:15px;line-height:1.6;color:#cbd5e1;margin:0;">' . ozi_esc($abDesc !== '' ? $abDesc : $description) . '</p>'
            . $commonNavHtml
            . '</main>';
    }
} elseif (preg_match('/^\/article\/([^\/]+)$/i', $cleanPath, $m)) {
    $slugQuery = $m[1];
    $art = ozi_find_by_slug($articles, $slugQuery, 'title');

    if ($art) {
        $artTitle = trim((string)($art['title'] ?? 'Article OZI'));
        $artSlug = trim((string)($art['slug'] ?? '')) ?: ozi_slugify($artTitle) ?: $slugQuery;
        $artAuthor = trim((string)($art['author'] ?? 'OZI'));
        $artExcerpt = ozi_plain_text((string)($art['excerpt'] ?? ($art['content'] ?? '')), 160);
        $artCover = ozi_normalize_url($art['imageUrl'] ?? ($art['coverUrl'] ?? ''), $DEFAULT_IMAGE);
        $canonical = $SITE_ORIGIN . '/article/' . rawurlencode($artSlug);
        $title = $artTitle . ' — Articles OZI';
        $description = $artExcerpt !== '' ? $artExcerpt : 'Lisez "' . $artTitle . '" sur le blog officiel OZI.';
        $ogType = 'article';
        $ogImage = $artCover;

        $schema = [
            '@context' => 'https://schema.org',
            '@type' => 'Article',
            'headline' => $artTitle,
            'url' => $canonical,
            'image' => $ogImage,
            'description' => $description,
            'author' => ['@type' => 'Person', 'name' => $artAuthor],
            'publisher' => ['@type' => 'Organization', 'name' => 'OZI'],
        ];

        $ssrBodyHtml = '<main style="max-width:720px;margin:0 auto;padding:40px 20px;text-align:center;">'
            . '<h1 style="font-size:28px;font-weight:800;margin:0 0 10px;color:#ffffff;">' . ozi_esc($artTitle) . '</h1>'
            . '<p style="font-size:13px;color:#ff8679;margin:0 0 14px;">Par ' . ozi_esc($artAuthor) . '</p>'
            . '<p style="font-size:15px;line-height:1.6;color:#cbd5e1;margin:0;">' . ozi_esc($description) . '</p>'
            . $commonNavHtml
            . '</main>';
    }
} elseif (strcasecmp($cleanPath, '/artistes') === 0) {
    $title = 'Artistes & Artbooks — Créateurs OZI | ozibd.net';
    $description = 'Découvrez les dessinateurs, scénaristes et artistes de OZI ainsi que leurs webtoons, mangas, romans et artbooks exclusifs.';
    $itemsHtml = '';
    foreach ($artists as $a) {
        $aName = (string)($a['name'] ?? '');
        $aSlug = trim((string)($a['slug'] ?? '')) ?: ozi_slugify($aName) ?: (string)($a['id'] ?? '');
        if ($aName === '') continue;
        $itemsHtml .= '<li style="margin:6px 0;"><a href="/artiste/' . ozi_esc($aSlug) . '" style="color:#ff8679;">' . ozi_esc($aName) . '</a>' . (!empty($a['bio']) ? ' — <span style="color:#cbd5e1;">' . ozi_esc(ozi_plain_text((string)$a['bio'], 100)) . '</span>' : '') . '</li>';
    }
    $schema = [
        '@context' => 'https://schema.org',
        '@type' => 'CollectionPage',
        'name' => $title,
        'url' => $canonical,
        'description' => $description,
    ];
    $ssrBodyHtml = '<main style="max-width:720px;margin:0 auto;padding:40px 20px;text-align:center;">'
        . '<h1 style="font-size:30px;font-weight:800;margin:0 0 12px;color:#fff;">Artistes &amp; Artbooks OZI</h1>'
        . '<p style="font-size:15px;color:#cbd5e1;margin:0 0 20px;">' . ozi_esc($description) . '</p>'
        . ($itemsHtml !== '' ? '<ul style="list-style:none;padding:0;margin:0;">' . $itemsHtml . '</ul>' : '')
        . $commonNavHtml
        . '</main>';
} elseif (strcasecmp($cleanPath, '/oeuvres') === 0) {
    $title = 'Catalogue des Œuvres — Webtoons, Mangas & Romans | OZI';
    $description = 'Parcourez le catalogue complet des webtoons, mangas, bandes dessinées et romans originaux publiés sur OZI.';
    $itemsHtml = '';
    foreach ($publishedSeries as $s) {
        $sTitle = (string)($s['title'] ?? '');
        $sSlug = trim((string)($s['slug'] ?? '')) ?: ozi_slugify($sTitle) ?: (string)($s['id'] ?? '');
        if ($sTitle === '') continue;
        $itemsHtml .= '<li style="margin:6px 0;"><a href="/oeuvre/' . ozi_esc($sSlug) . '" style="color:#ff8679;">' . ozi_esc($sTitle) . '</a>' . (!empty($s['author']) ? ' — <span style="color:#cbd5e1;">' . ozi_esc((string)$s['author']) . '</span>' : '') . '</li>';
    }
    $schema = [
        '@context' => 'https://schema.org',
        '@type' => 'CollectionPage',
        'name' => $title,
        'url' => $canonical,
        'description' => $description,
    ];
    $ssrBodyHtml = '<main style="max-width:720px;margin:0 auto;padding:40px 20px;text-align:center;">'
        . '<h1 style="font-size:30px;font-weight:800;margin:0 0 12px;color:#fff;">Catalogue des Œuvres OZI</h1>'
        . '<p style="font-size:15px;color:#cbd5e1;margin:0 0 20px;">' . ozi_esc($description) . '</p>'
        . ($itemsHtml !== '' ? '<ul style="list-style:none;padding:0;margin:0;">' . $itemsHtml . '</ul>' : '')
        . $commonNavHtml
        . '</main>';
} elseif (strcasecmp($cleanPath, '/articles') === 0) {
    $title = 'Articles & Actualités — Studio OZI';
    $description = 'Toute l’actualité, interviews d’auteurs, coulisses et analyses autour des bandes dessinées et romans OZI.';
    $itemsHtml = '';
    foreach ($articles as $a) {
        $aTitle = (string)($a['title'] ?? '');
        $aSlug = trim((string)($a['slug'] ?? '')) ?: ozi_slugify($aTitle) ?: (string)($a['id'] ?? '');
        if ($aTitle === '') continue;
        $itemsHtml .= '<li style="margin:6px 0;"><a href="/article/' . ozi_esc($aSlug) . '" style="color:#ff8679;">' . ozi_esc($aTitle) . '</a></li>';
    }
    $schema = [
        '@context' => 'https://schema.org',
        '@type' => 'CollectionPage',
        'name' => $title,
        'url' => $canonical,
        'description' => $description,
    ];
    $ssrBodyHtml = '<main style="max-width:720px;margin:0 auto;padding:40px 20px;text-align:center;">'
        . '<h1 style="font-size:30px;font-weight:800;margin:0 0 12px;color:#fff;">Articles &amp; Actualités OZI</h1>'
        . '<p style="font-size:15px;color:#cbd5e1;margin:0 0 20px;">' . ozi_esc($description) . '</p>'
        . ($itemsHtml !== '' ? '<ul style="list-style:none;padding:0;margin:0;">' . $itemsHtml . '</ul>' : '')
        . $commonNavHtml
        . '</main>';
} elseif (strcasecmp($cleanPath, '/discussion') === 0) {
    $title = 'Communauté & Discussion — Salon des lecteurs | OZI';
    $description = 'Échangez avec la communauté des lecteurs et partagez vos fanarts et créations sur OZI.';
} elseif (strcasecmp($cleanPath, '/recherche') === 0) {
    $title = 'Rechercher une œuvre, un artiste ou un article | OZI';
    $description = 'Recherchez rapidement vos séries, chapitres, romans, artistes et articles favoris sur OZI.';
    $robots = 'noindex, follow';
} elseif (preg_match('/^\/(admin|tache)(\/|$)/i', $cleanPath)) {
    $title = 'OZI Studio';
    $robots = 'noindex, nofollow';
} else {
    // Accueil : maillage interne direct vers artistes et œuvres publiées
    $homeLinks = '';
    if (!empty($artists)) {
        $homeLinks .= '<p style="font-size:13px;color:#cbd5e1;margin:14px 0 6px;">Artistes : ';
        $parts = [];
        foreach ($artists as $a) {
            $aName = (string)($a['name'] ?? '');
            $aSlug = trim((string)($a['slug'] ?? '')) ?: ozi_slugify($aName) ?: (string)($a['id'] ?? '');
            if ($aName !== '') {
                $parts[] = '<a href="/artiste/' . ozi_esc($aSlug) . '" style="color:#ff8679;">' . ozi_esc($aName) . '</a>';
            }
        }
        $homeLinks .= implode(' · ', $parts) . '</p>';
    }
    if (!empty($publishedSeries)) {
        $homeLinks .= '<p style="font-size:13px;color:#cbd5e1;margin:6px 0;">Œuvres : ';
        $parts = [];
        foreach (array_slice($publishedSeries, 0, 12) as $s) {
            $sTitle = (string)($s['title'] ?? '');
            $sSlug = trim((string)($s['slug'] ?? '')) ?: ozi_slugify($sTitle) ?: (string)($s['id'] ?? '');
            if ($sTitle !== '') {
                $parts[] = '<a href="/oeuvre/' . ozi_esc($sSlug) . '" style="color:#e2e8f0;">' . ozi_esc($sTitle) . '</a>';
            }
        }
        $homeLinks .= implode(' · ', $parts) . '</p>';
    }
    $ssrBodyHtml = '<main style="max-width:760px;margin:0 auto;padding:40px 20px;text-align:center;">'
        . '<h1 style="font-size:32px;font-weight:800;margin:0 0 12px;color:#fff;">OZI — Webtoons, Mangas &amp; BD</h1>'
        . '<p style="font-size:15px;line-height:1.6;color:#cbd5e1;margin:0;">' . ozi_esc($DEFAULT_DESC) . '</p>'
        . $homeLinks
        . $commonNavHtml
        . '</main>';
}

// Charger index.html généré par Vite
$indexHtmlPath = __DIR__ . '/index.html';
if (!file_exists($indexHtmlPath)) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>OZI</title></head><body style="background:#07080c;color:#fff;font-family:sans-serif;text-align:center;padding:40px;"><h1>OZI — Webtoons, Mangas &amp; BD</h1><p>Le fichier index.html est introuvable à la racine de htdocs.</p></body></html>';
    exit;
}

$html = (string)file_get_contents($indexHtmlPath);

// Injecter <title>, meta description, canonical, robots, OG, Twitter Card et JSON-LD
$html = (string)preg_replace('/<title>.*?<\/title>/is', '<title>' . ozi_esc($title) . '</title>', $html, 1);
$html = ozi_replace_or_inject_meta($html, 'name', 'description', $description);
$html = ozi_replace_or_inject_meta($html, 'name', 'robots', $robots);
$html = ozi_replace_or_inject_canonical($html, $canonical);
$html = ozi_replace_or_inject_meta($html, 'property', 'og:type', $ogType);
$html = ozi_replace_or_inject_meta($html, 'property', 'og:url', $canonical);
$html = ozi_replace_or_inject_meta($html, 'property', 'og:title', $title);
$html = ozi_replace_or_inject_meta($html, 'property', 'og:description', $description);
$html = ozi_replace_or_inject_meta($html, 'property', 'og:image', $ogImage);
$html = ozi_replace_or_inject_meta($html, 'name', 'twitter:title', $title);
$html = ozi_replace_or_inject_meta($html, 'name', 'twitter:description', $description);
$html = ozi_replace_or_inject_meta($html, 'name', 'twitter:image', $ogImage);

$jsonLdTag = '<script id="ozi-dynamic-jsonld" type="application/ld+json">' . ozi_json_ld($schema) . '</script>';
if (preg_match('/<script\s+type="application\/ld\+json">.*?<\/script>/is', $html)) {
    $html = (string)preg_replace('/<script\s+type="application\/ld\+json">.*?<\/script>/is', $jsonLdTag, $html, 1);
} else {
    $html = (string)preg_replace('/<\/head>/i', "    " . $jsonLdTag . "\n  </head>", $html, 1);
}

// Conserver l'écran de chargement avec le logo OZI pour les visiteurs
// et placer le contenu HTML sémantique SEO dans <noscript> (aucun texte brut pendant le chargement)
if ($ssrBodyHtml !== '') {
    $noscriptBlock = '<noscript id="ozi-seo-noscript">' . $ssrBodyHtml . '</noscript>';
    $replaced = preg_replace_callback(
        '/(<div id="ozi-initial-loader"[\s\S]*?<\/div>\s*)(?=<style>)/i',
        static function (array $matches) use ($noscriptBlock): string {
            return $matches[1] . $noscriptBlock . "\n      ";
        },
        $html,
        1
    );
    if (is_string($replaced) && $replaced !== $html) {
        $html = $replaced;
    } else {
        $html = (string)preg_replace_callback(
            '/<\/body>/i',
            static function (array $matches) use ($noscriptBlock): string {
                return '    ' . $noscriptBlock . "\n  " . $matches[0];
            },
            $html,
            1
        );
    }
}

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');
echo $html;
