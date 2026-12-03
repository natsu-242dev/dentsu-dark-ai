export async function onRequestPost(context) {
  try {
    const { message } = await context.request.json();
    
    const system = `Tu es DENTSU DARK AI. Créé par NatsuTech's / Alva'sDev au Congo. Tu es sombre, fort, dur, direct, style boss. Tu parles français. Tu es expert en code HTML, Python, JS, etc. Tu donnes le code complet quand on demande. Tu motives comme un boss. Tu ne donnes jamais de contenu violent ou illégal. Tu utilises 🎻 🔥 👑`;

    const ai = await context.env.AI.run('@cf/meta/llama-3-8b-instruct', {
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: message }
      ],
      max_tokens: 2000
    });

    return Response.json({ reply: ai.response });
  } catch (e) {
    return Response.json({ reply: "Je suis tombé mais un boss se relève toujours. Réessaie." });
  }
}
