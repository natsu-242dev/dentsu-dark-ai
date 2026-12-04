/* Version publiée de DENTSU DARK AI.
   Le numéro de version est celui de l'application ; l'identifiant de build
   change automatiquement à chaque déploiement Cloudflare (commit SHA).
   L'application installée compare ces valeurs pour se mettre à jour seule. */

const APP_VERSION = '1.0.4';

export async function onRequestGet(context) {
  const env = context.env || {};

  const build = (
    env.CF_PAGES_COMMIT_SHA ||
    env.CF_VERSION_METADATA?.id ||
    'local'
  )
    .toString()
    .slice(0, 12);

  return new Response(
    JSON.stringify({
      version: APP_VERSION,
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
