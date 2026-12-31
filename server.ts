import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import JSZip from 'jszip';
import { paystackRouter } from './server/routes/paystackRoutes';
import { vipRouter } from './server/routes/vipRoutes';
import { isAdminAuthorized, studioDataRouter } from './server/routes/studioDataRoutes';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function addDistDirToZip(zip: JSZip, dirPath: string, rootPath: string) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    const relativePath = path.relative(rootPath, fullPath).replace(/\\/g, '/');
    if (entry.name.endsWith('.zip')) continue;
    if (relativePath === 'assets/aistudio' || relativePath.startsWith('assets/aistudio/')) continue;
    if (entry.isDirectory()) {
      addDistDirToZip(zip, fullPath, rootPath);
    } else if (entry.isFile()) {
      zip.file(relativePath, fs.readFileSync(fullPath), { binary: true, createFolders: false });
    }
  }
}

async function createServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // 1. JSON body parser with rawBody capture for Paystack Webhook HMAC verification
  app.use(express.json({
    limit: '15mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    }
  }));

  // 3. Health & Diagnostic Check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'online',
      service: 'OZIBD Full-Stack Server',
      serverTime: new Date().toISOString(),
      modules: {
        paystack: true,
        subscriptions: true,
        premiumAccessControl: true,
        studioDataPersistence: true,
      },
    });
  });

  // 4. Mount Studio Persistence, Uploads & Paystack Routes
  app.use('/uploads', express.static(path.join(__dirname, 'server', 'data', 'uploads'), {
    maxAge: '7d',
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }));
  app.use('/uploads', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).type('text/plain').send('Media not found');
  });
  app.use('/api', studioDataRouter);
  app.use('/api/paystack', paystackRouter);
  app.use('/api/vip', vipRouter);
  app.use('/api/premium', paystackRouter);
  app.use('/api/artbooks', paystackRouter);

  // 4b. Direct LWS Pack ZIP Download Endpoint (generates fresh Windows/LWS DOS ZIP from dist/)
  app.get('/api/lws-pack/download', async (req, res) => {
    if (!isAdminAuthorized(req)) {
      return res.status(401).json({ error: 'Authentification administrateur requise.' });
    }
    try {
      const distDir = path.join(__dirname, 'dist');
      if (fs.existsSync(path.join(distDir, 'index.html'))) {
        const zip = new JSZip();
        addDistDirToZip(zip, distDir, distDir);
        const buffer = await zip.generateAsync({
          type: 'nodebuffer',
          compression: 'DEFLATE',
          compressionOptions: { level: 6 },
          platform: 'DOS',
        });
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="ozibd-lws-dist.zip"');
        res.setHeader('Content-Length', String(buffer.length));
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).send(buffer);
      }

      const fallbackZip = path.join(__dirname, 'public', 'ozibd-lws-dist.zip');
      if (fs.existsSync(fallbackZip)) {
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="ozibd-lws-dist.zip"');
        res.setHeader('Cache-Control', 'no-store');
        return res.sendFile(fallbackZip);
      }

      return res.status(404).json({ error: 'Pack LWS introuvable. Veuillez exécuter npm run build.' });
    } catch (err: any) {
      console.error('[OZIBD Server] Error generating LWS pack:', err);
      return res.status(500).json({ error: err?.message || 'Erreur génération ZIP' });
    }
  });

  // 5. OpenGraph Share Card Handler (/share.php) for social media previews
  const escapeHtml = (val: string): string =>
    val
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const sanitizeShareCover = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return 'https://ozibd.net/REF.png';
    if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
      return trimmed;
    }
    return 'https://ozibd.net/REF.png';
  };

  app.get('/share.php', (req, res) => {
    const title = String(req.query.title || req.query.oeuvre || 'cette œuvre').slice(0, 180);
    const slug = String(req.query.oeuvre || req.query.series || 'malick').slice(0, 160);
    const author = String(req.query.author || '').slice(0, 120);
    const desc = String(req.query.desc || '').slice(0, 300);
    const rawCover = String(req.query.cover || '');
    const cover = sanitizeShareCover(rawCover);
    const shareTitle = `Allez découvrir "${title}"`;
    const shareDesc = desc
      ? `Allez découvrir "${title}" — ${desc}`
      : `Allez découvrir "${title}"${author ? ` de ${author}` : ''} sur la plateforme officielle OZI Webtoons, Mangas & BD !`;
    const targetUrl = `/oeuvre/${encodeURIComponent(slug)}`;
    const safeJsTarget = JSON.stringify(targetUrl).replace(/</g, '\\u003c');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(shareTitle)}</title>
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="OZI — Webtoons, Mangas &amp; BD">
  <meta property="og:title" content="${escapeHtml(shareTitle)}">
  <meta property="og:description" content="${escapeHtml(shareDesc)}">
  <meta property="og:image" content="${escapeHtml(cover)}">
</head>
<body style="background:#07080c;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
  <script>window.location.replace(${safeJsTarget});</script>
</body>
</html>`);
  });

  // 6. Mode Vite Dev vs Production
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.use((_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[OZIBD Server] 🚀 Serveur Full-Stack démarré sur http://0.0.0.0:${PORT}`);
    console.log(`[OZIBD Server] 💳 Modules Paystack & Abonnements Premium actifs.`);
  });
}

createServer().catch((err) => {
  console.error('[OZIBD Server] Fatal error starting server:', err);
  process.exit(1);
});
