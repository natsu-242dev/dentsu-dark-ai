# Project notes

freecode reads this file before every change. Add anything it should always remember about this project.

## DENTSU DARK AI — notes

- Site statique Cloudflare Pages + fonctions `functions/api/{chat,image,version}.js`.
- Mise à jour de l'app installée : `meta[name="app-version"]` dans `index.html`, exposé par
  `/api/version` (build = SHA Cloudflare). `app.js` compare, affiche la pastille, purge les
  caches `dentsu*` et recharge avec `?v=<timestamp>`. Décision testée dans
  `tools/checks/update-decision.mjs`.
- À chaque publication : incrémenter `app-version`, `?v=` des assets et `CACHE` dans `sw.js`.
- Aperçu local : `node tools/dev-server.mjs` (sert `/api/version`, pas les routes IA).
