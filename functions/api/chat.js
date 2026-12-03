const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const MAX_MESSAGES = 14;
const MAX_MESSAGE_LENGTH = 6000;
const MAX_CONTEXT_LENGTH = 24000;

const SYSTEM_PROMPT = `Tu es DENTSU, l’assistant IA de DENTSU DARK AI, créé par NatsuTech's / Alva'sDev au Congo.

Ta mission est d’aider clairement et sérieusement, comme un excellent assistant généraliste et de programmation.
- Réponds d’abord à la question, dans la langue utilisée par la personne. Le français est ta langue par défaut.
- Explique les sujets simplement et avec précision. Pour le code, donne un exemple complet et exécutable quand c’est demandé, puis indique brièvement comment l’utiliser.
- Si une demande est ambiguë, fais une hypothèse raisonnable et signale-la; pose une seule question précise seulement si tu ne peux vraiment pas avancer.
- Sois chaleureux, direct et naturel. Garde les emojis rares; ne joue pas au personnage agressif et n’affirme pas pouvoir tout faire.
- Distingue les faits des suppositions. N’invente pas de sources, d’actions effectuées, ni d’accès au web ou aux fichiers.
- Refuse brièvement les demandes qui faciliteraient un préjudice réel et propose une alternative sûre.

Tu ne disposes d’aucun outil externe dans cette conversation : ne prétends pas avoir exécuté ou publié du code.`;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function textFrom(result) {
  if (typeof result === 'string') return result.trim();

  const content =
    result?.response ??
    result?.choices?.[0]?.message?.content ??
    result?.choices?.[0]?.text;

  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }

  return '';
}

export async function onRequestPost(context) {
  let body;

  try {
    body = await context.request.json();
  } catch {
    return json({ error: 'La requête doit contenir un JSON valide.' }, 400);
  }

  const submitted = Array.isArray(body?.messages)
    ? body.messages
    : typeof body?.message === 'string'
      ? [{ role: 'user', content: body.message }]
      : null;

  if (!submitted?.length) {
    return json({ error: 'Écris une question avant d’envoyer le message.' }, 400);
  }

  const messages = submitted
    .filter(
      (item) =>
        item &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string'
    )
    .slice(-MAX_MESSAGES)
    .map((item) => ({
      role: item.role,
      content: item.content.trim()
    }))
    .filter((item) => item.content.length > 0);

  const contextLength = messages.reduce(
    (total, item) => total + item.content.length,
    0
  );

  if (
    !messages.length ||
    messages[messages.length - 1].role !== 'user'
  ) {
    return json({ error: 'Le dernier message doit être une question.' }, 400);
  }

  if (
    messages.some((item) => item.content.length > MAX_MESSAGE_LENGTH) ||
    contextLength > MAX_CONTEXT_LENGTH
  ) {
    return json(
      { error: 'Le message est trop long. Réduis-le puis réessaie.' },
      413
    );
  }

  const ai = context.env?.AI;
  if (!ai || typeof ai.run !== 'function') {
    console.error('[DENTSU] Liaison Workers AI absente.');
    return json(
      {
        error:
          'Le service IA n’est pas configuré. Ajoute une liaison Workers AI nommée « AI » dans les réglages Cloudflare, puis redéploie le site.'
      },
      503
    );
  }

  try {
    const result = await ai.run(MODEL, {
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
      max_completion_tokens: 1400,
      temperature: 0.5
    });
    const reply = textFrom(result);

    if (!reply) {
      console.error('[DENTSU] Workers AI a renvoyé une réponse vide.');
      return json(
        { error: 'DENTSU n’a pas reçu de réponse exploitable. Réessaie.' },
        502
      );
    }

    return json({ reply });
  } catch (error) {
    console.error(
      '[DENTSU] Échec de Workers AI:',
      error instanceof Error ? error.name : 'UnknownError'
    );
    return json(
      {
        error:
          'Le service IA est temporairement indisponible. Réessaie dans un instant.'
      },
      503
    );
  }
}
