/* Version publiée de DENTSU DARK AI.
   La version est lue dans index.html (meta app-version) : une seule source de
   vérité. Le build vient de Cloudflare et change à chaque déploiement.
   L'application installée compare ces valeurs pour se mettre à jour seule. */

const FALLBACK_VERSION = '1.0.5';

function extractVersion(html) {
  const match = String(html || '').match(/name="app-version"\s+content="([^"]+)"/);
  return match?.[1]?.trim() || '';
}

async function readVersionFromPage(context) {
  const origin = new URL(context.request?.url || 'https://dentsu-dark-ai.pages.dev').origin;

  // 1. Liaison Workers Assets, quand elle est disponible.
  try {
    const assets = context.env?.ASSETS;
    if (assets && typeof assets.fetch === 'function') {
      const response = await assets.fetch(new Request(`${origin}/index.html`, { cache: 'no-store' }));
      if (response.ok) {
        const found = extractVersion(await response.text());
        if (found) return found;
      }
    }
  } catch {
    /* on essaie la suite */
  }

  // 2. Lecture de la page publiée par HTTP (fonctionne sur Cloudflare Pages).
  try {
    const response = await fetch(`${origin}/index.html`, { cf: { cacheTtl: 0 } });
    if (response.ok) {
      const found = extractVersion(await response.text());
      if (found) return found;
    }
  } catch {
    /* on retombe sur la constante */
  }

  return FALLBACK_VERSION;
}

export async function onRequestGet(context) {
  const env = context.env || {};
  const version = await readVersionFromPage(context);

  const build = (
    env.CF_PAGES_COMMIT_SHA ||
    env.CF_VERSION_METADATA?.id ||
    'local'
  )
    .toString()
    .slice(0, 12);

  return new Response(
    JSON.stringify({
      version,
      build,
      released: env.CF_PAGES_BRANCH ? String(env.CF_PAGES_BRANCH) : 'main'
    }),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
        'Access-Control-Allow-Origin': '*'
      }
    }
  );
}
