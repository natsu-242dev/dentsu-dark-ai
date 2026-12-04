/* Serveur local de DENTSU DARK AI.
   Sert les fichiers statiques et imite /api/version pour tester la mise à jour
   sans être en ligne. Les routes IA restent propres à Cloudflare. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const PORT = Number(process.env.PORT || 3000);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

async function versionPayload() {
  try {
    const meta = await readFile(join(ROOT, 'index.html'), 'utf8');
    const match = meta.match(/name="app-version"\s+content="([^"]+)"/);
    return {
      version: match ? match[1] : '0.0.0',
      build: 'local',
      released: 'dev'
    };
  } catch {
    return { version: '0.0.0', build: 'local', released: 'dev' };
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/api/version') {
    // Même logique qu'en ligne : la version vient de la meta de index.html.
    const { onRequestGet } = await import('../functions/api/version.js');
    const response = await onRequestGet({
      env: {},
      request: { url: `http://localhost:${PORT}/api/version` }
    });
    const payload = await response.json();

    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify({ ...payload, build: 'local', released: 'dev' }));
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    res.writeHead(501, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Les routes IA ne fonctionnent qu’en ligne.' }));
    return;
  }

  const relative = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, relative);

  try {
    const info = await stat(file);
    if (info.isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(ROOT, 'index.html');
  }

  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Introuvable');
  }
}).listen(PORT, '0.0.0.0', () => {
  console.log(`DENTSU aperçu local : http://0.0.0.0:${PORT}`);
});
