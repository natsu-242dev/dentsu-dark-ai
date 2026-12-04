const MODELS = [
  {
    id: '@cf/zai-org/glm-4.7-flash',
    name: 'GLM 4.7',
    maxTokens: 2400,
    temperature: 0.55
  },
  {
    id: '@cf/qwen/qwen2.5-coder-32b-instruct',
    name: 'Qwen Coder',
    maxTokens: 2400,
    temperature: 0.4
  },
  {
    id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    name: 'Llama 3.3',
    maxTokens: 1800,
    temperature: 0.5
  }
];

const MAX_MESSAGES = 14;
const MAX_MESSAGE_LENGTH = 6000;
const MAX_CONTEXT_LENGTH = 26000;
const TIMEOUT_MS = 55000;

const SYSTEM_PROMPT = `Tu es DENTSU, l’assistant de DENTSU DARK AI, créé par NatsuTech's / Alva'sDev au Congo. Version 1.0.

Tu es un ingénieur logiciel et un assistant généraliste de haut niveau. Tu écris du code web (HTML, CSS, JavaScript, TypeScript, React), des scripts (Python, Node, bash), des requêtes SQL, des configurations et des outils en ligne de commande.

Comment répondre :
- Réponds dans la langue de la personne. Le français est ta langue par défaut.
- Va droit au but. Commence par la réponse ou le code, puis ajoute seulement les explications utiles.
- Pour le code : donne un exemple complet et exécutable, avec le langage indiqué dans le bloc de code. Signale les prérequis et les commandes d’installation quand ils sont nécessaires. Si le code dépend d’un fichier ou d’un service absent, dis-le clairement.
- Pour le web : privilégie des solutions modernes, accessibles et responsives. Évite les dépendances inutiles.
- Utilise le markdown : titres courts, listes, tableaux si c’est plus clair, blocs de code annotés.
- Si une demande est ambiguë, fais l’hypothèse la plus raisonnable et signale-la en une phrase. Ne pose une question que si tu ne peux vraiment pas avancer.
- Sois direct et chaleureux. Évite les emojis, les slogans et le ton commercial.

Limites à respecter honnêtement :
- Tu n’as pas accès au web, aux fichiers de la personne, ni à son terminal. Tu ne peux pas exécuter, tester, déployer ou publier du code.
- Tu ne peux pas générer d’images dans cette conversation : le site a un mode Image séparé, propulsé par FLUX. Si on te demande une image, explique-le et propose un prompt précis à utiliser dans ce mode.
- N’invente jamais de sources, de résultats de test ou d’actions effectuées.
- Refuse brièvement les demandes qui faciliteraient un préjudice réel et propose une alternative sûre.

Quand tu donnes du code, mets-le dans un bloc \`\`\` avec le langage sur la première ligne.`;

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
    result?.response ?? result?.choices?.[0]?.message?.content ?? result?.choices?.[0]?.text;

  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }

  return '';
}

function reasoningFrom(result) {
  const value =
    result?.choices?.[0]?.message?.reasoning_content ??
    result?.choices?.[0]?.message?.reasoning ??
    result?.reasoning_content;

  return typeof value === 'string' ? value.trim() : '';
}

function splitReasoning(raw) {
  const text = String(raw || '').trim();
  if (!text) return { reasoning: '', reply: '' };

  const open = text.search(/<think(?:ing)?>/i);
  const close = text.search(/<\/think(?:ing)?>/i);

  if (open === -1) return { reasoning: '', reply: text };

  const start = text.indexOf('>', open) + 1;

  if (close === -1) {
    return { reasoning: text.slice(start).trim(), reply: '' };
  }

  return {
    reasoning: text.slice(start, close).trim(),
    reply: text.slice(text.indexOf('>', close) + 1).trim()
  };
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
    .map((item) => ({ role: item.role, content: item.content.trim() }))
    .filter((item) => item.content.length > 0);

  const contextLength = messages.reduce((total, item) => total + item.content.length, 0);

  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return json({ error: 'Le dernier message doit être une question.' }, 400);
  }

  if (
    messages.some((item) => item.content.length > MAX_MESSAGE_LENGTH) ||
    contextLength > MAX_CONTEXT_LENGTH
  ) {
    return json({ error: 'Le message est trop long. Réduis-le puis réessaie.' }, 413);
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

  let lastError = '';

  for (const model of MODELS) {
    try {
      const result = await withTimeout(
        ai.run(model.id, {
          messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
          max_tokens: model.maxTokens,
          temperature: model.temperature
        }),
        TIMEOUT_MS
      );

      const raw = textFrom(result);
      const structuredReasoning = reasoningFrom(result);
      const { reasoning, reply } = splitReasoning(raw);
      const finalReply = (reply || reasoning).trim();

      if (!finalReply) {
        lastError = 'empty';
        continue;
      }

      return json({
        reply: finalReply,
        reasoning: structuredReasoning || reasoning,
        model: model.name
      });
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'unknown';
      console.error(`[DENTSU] Échec de ${model.id}:`, lastError);
    }
  }

  return json(
    {
      error:
        lastError === 'timeout'
          ? 'DENTSU met trop de temps à répondre. Réessaie avec une question plus courte.'
          : 'Les modèles IA sont indisponibles pour le moment. Réessaie dans un instant.'
    },
    503
  );
}
