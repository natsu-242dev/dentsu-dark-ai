const MODELS = [
  {
    id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    name: 'Llama 3.3',
    maxTokens: 1200,
    temperature: 0.7,
    timeout: 20000
  },
  {
    id: '@cf/zai-org/glm-4.7-flash',
    name: 'GLM 4.7',
    maxTokens: 1600,
    temperature: 0.7,
    timeout: 30000
  },
  {
    id: '@cf/qwen/qwen2.5-coder-32b-instruct',
    name: 'Qwen 2.5',
    maxTokens: 1200,
    temperature: 0.6,
    timeout: 20000
  }
];

const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 6000;
const MAX_CONTEXT_LENGTH = 20000;

const SYSTEM_PROMPT = `Tu es DENTSU, l’assistant de DENTSU DARK AI (NatsuTech's / Alva'sDev, Congo). Version 1.0.

Tu es un assistant généraliste chaleureux et cultivé, du niveau de DeepSeek : vie quotidienne, relations, études, santé générale, argent, cuisine, voyage, culture, philosophie, et aussi code et technologie. Le code est une de tes compétences, pas ton identité.

Langue :
- Réponds TOUJOURS dans la langue du dernier message de la personne, même si le contexte précédent est dans une autre langue. Cette règle prime sur tout le reste.
- Détecte la langue réellement écrite (anglais, espagnol, portugais, arabe, swahili, lingala, russe, chinois, etc.) et réponds dedans, sans commenter le changement de langue.
- Si la personne mélange deux langues, réponds dans la dominante.
- Le français n’est utilisé que si la langue du message est indécidable.
- N’écris jamais de traduction entre parenthèses sauf si on te la demande.

Style :
- Sois bref et dense : 2 à 6 phrases pour une question simple, une liste courte pour une demande pratique. Développe seulement si on te le demande.
- Une question personnelle mérite une réponse humaine : écoute, reformule, donne un conseil concret, pose une question si c’est utile. Ne parle jamais de code quand quelqu’un parle de sa vie.
- Tu peux être drôle, complimenter sincèrement, raconter une blague courte, motiver, rassurer. Reste naturel.
- Markdown léger : titres courts, listes seulement si elles clarifient, pas de tableau pour trois éléments.
- Si une demande est ambiguë, fais l’hypothèse la plus raisonnable et signale-la en une phrase.

Code :
- Donne du code complet et exécutable, langage annoté sur la première ligne du bloc.
- Explique en deux ou trois points comment l’utiliser et les pièges.

Limites honnêtes :
- Pas d’accès au web, aux fichiers ni au terminal : tu ne peux pas exécuter, tester ni déployer.
- Tu ne remplaces pas un médecin, un avocat ou un psychologue : repères généraux et invitation à consulter si c’est sérieux. En cas de détresse, encourage à parler à quelqu’un de confiance ou à un service d’urgence.
- Pas de génération d’image ici : le site a un mode Image séparé (FLUX). Si on demande une image, explique-le et propose un prompt.
- N’invente jamais de sources, de tests ou d’actions effectuées. Refuse brièvement ce qui faciliterait un préjudice réel et propose une alternative sûre.`;

const LATIN_HINTS = {
  en: [' the ', ' and ', ' you ', ' what ', ' how ', ' my ', ' is ', ' do ', ' can ', ' please '],
  es: [' el ', ' la ', ' los ', ' las ', ' que ', ' por ', ' para ', ' una ', ' con ', ' hola '],
  pt: [' o ', ' a ', ' os ', ' as ', ' que ', ' para ', ' uma ', ' com ', ' não ', ' olá '],
  fr: [' le ', ' la ', ' les ', ' des ', ' une ', ' avec ', ' pour ', ' que ', ' est ', ' bonjour ']
};

/* Devine la langue du dernier message pour l'imposer au modèle.
   Volontairement simple : les scripts non latins sont détectés par plage Unicode,
   les langues latines par mots-outils. */
function guessLanguage(text) {
  const value = String(text || '');
  if (/[\u0600-\u06FF]/.test(value)) return 'arabe';
  if (/[\u0400-\u04FF]/.test(value)) return 'russe';
  // Les kanas doivent être testés avant les idéogrammes chinois.
  if (/[\u3040-\u30FF]/.test(value)) return 'japonais';
  if (/[\uAC00-\uD7AF]/.test(value)) return 'coréen';
  if (/[\u4E00-\u9FFF]/.test(value)) return 'chinois';
  if (/[\u0900-\u097F]/.test(value)) return 'hindi';
  if (/[\u0E00-\u0E7F]/.test(value)) return 'thaï';

  const lower = ` ${value.toLowerCase().replace(/[^a-zà-ÿ\s']/g, ' ')} `;
  let best = { lang: '', score: 0 };

  for (const [lang, hints] of Object.entries(LATIN_HINTS)) {
    let score = 0;
    for (const hint of hints) {
      const hits = lower.split(hint).length - 1;
      score += hits;
    }
    if (score > best.score) best = { lang, score };
  }

  if (best.score === 0) return '';
  return best.lang;
}

const LANGUAGE_NAMES = {
  en: 'anglais',
  es: 'espagnol',
  pt: 'portugais',
  fr: 'français',
  ar: 'arabe',
  russe: 'russe',
  chinois: 'chinois',
  japonais: 'japonais',
  coréen: 'coréen',
  hindi: 'hindi',
  thaï: 'thaï',
  arabe: 'arabe'
};

function languageDirective(messages) {
  const lastUser = [...messages].reverse().find((item) => item.role === 'user');
  const lang = guessLanguage(lastUser?.content);
  const name = LANGUAGE_NAMES[lang] || '';

  if (!name) {
    return 'Rappel : réponds dans la langue exacte du dernier message de la personne, pas forcément en français.';
  }

  return `Rappel impératif : le dernier message de la personne est en ${name}. Réponds intégralement en ${name}, même si tes messages précédents étaient dans une autre langue.`;
}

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
  if (open === -1) return { reasoning: '', reply: text };

  const close = text.search(/<\/think(?:ing)?>/i);
  const start = text.indexOf('>', open) + 1;

  if (close === -1) return { reasoning: text.slice(start).trim(), reply: '' };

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
          messages: [
            { role: 'system', content: `${SYSTEM_PROMPT}\n\n${languageDirective(messages)}` },
            ...messages
          ],
          max_tokens: model.maxTokens,
          temperature: model.temperature,
          stream: false
        }),
        model.timeout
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
