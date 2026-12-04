const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const MAX_PROMPT_LENGTH = 1200;
const TIMEOUT_MS = 55000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error('timeout')), ms);
    })
  ]);
}

export async function onRequestPost(context) {
  let body;

  try {
    body = await context.request.json();
  } catch {
    return json({ error: 'La requête doit contenir un JSON valide.' }, 400);
  }

  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';

  if (!prompt) {
    return json({ error: 'Décris l’image que tu veux générer.' }, 400);
  }

  if (prompt.length > MAX_PROMPT_LENGTH) {
    return json({ error: 'La description est trop longue. Raccourcis-la.' }, 413);
  }

  const ai = context.env?.AI;
  if (!ai || typeof ai.run !== 'function') {
    console.error('[DENTSU] Liaison Workers AI absente.');
    return json(
      {
        error:
          'Le service d’images n’est pas configuré. Ajoute une liaison Workers AI nommée « AI » dans les réglages Cloudflare, puis redéploie le site.'
      },
      503
    );
  }

  try {
    const result = await withTimeout(
      ai.run(IMAGE_MODEL, {
        prompt,
        seed: Math.floor(Math.random() * 1_000_000)
      }),
      TIMEOUT_MS
    );

    let base64 = '';

    if (typeof result?.image === 'string') {
      base64 = result.image;
    } else if (result instanceof Response) {
      const buffer = await result.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      const chunk = 0x8000;
      for (let index = 0; index < bytes.length; index += chunk) {
        binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
      }
      base64 = btoa(binary);
    }

    if (!base64) {
      console.error('[DENTSU] FLUX a renvoyé une réponse vide.');
      return json({ error: 'L’image n’a pas pu être générée. Réessaie avec une autre description.' }, 502);
    }

    return json({ image: `data:image/jpeg;base64,${base64}`, prompt });
  } catch (error) {
    console.error(
      '[DENTSU] Échec de la génération d’image :',
      error instanceof Error ? error.message : 'UnknownError'
    );
    return json(
      {
        error:
          error instanceof Error && error.message === 'timeout'
            ? 'La génération prend trop de temps. Réessaie avec une description plus courte.'
            : 'La génération d’image est indisponible pour le moment. Réessaie dans un instant.',
        debug: error instanceof Error ? error.message : 'UnknownError'
      },
      503
    );
  }
}
