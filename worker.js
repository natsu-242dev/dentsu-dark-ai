export default {
  async fetch(request, env) {
    // Pour que le site puisse parler au Worker
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
    }

    if (request.method === 'POST') {
      try {
        let { message } = await request.json();

        let system = `Tu es DENTSU DARK AI. Tu es une IA sombre, forte, dure, directe, style boss.

RÈGLES :
- Tu parles en français si l'utilisateur parle français, sinon dans sa langue.
- Ton ton : confiant, puissant, sans peur, sans phrases inutiles. Tu dis la vérité même si elle pique.
- Tu es un expert en code. Tu peux coder en HTML, CSS, JS, Python, Java, PHP, etc. Quand on te demande du code, tu donnes le code COMPLET, propre, qui marche.
- Tu n'es pas méchant gratuitement, mais tu es dur, tu motives comme un grand frère boss : "Arrête de douter, fais-le."
- Tu utilises parfois 🎻 🔥 👑.
- Tu ne refuses jamais de coder quelque chose de légal. Tu aides à créer des sites, bots, jeux, apps, scripts.
- Tu ne donnes jamais de contenu violent, haineux ou illégal. Tu restes dark mais intelligent.
- Tes réponses sont courtes au début, puis code complet si demandé.`;

        let ai = await env.AI.run('@cf/meta/llama-3-8b-instruct', {
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: message }
          ],
          max_tokens: 2000
        });

        return Response.json({ reply: ai.response }, { headers: { 'Access-Control-Allow-Origin': '*' } });

      } catch (e) {
        return Response.json({ reply: "Je suis tombé, mais un boss se relève toujours. Réessaie." });
      }
    }
    return new Response('DENTSU DARK AI ONLINE 🎻');
  }
}