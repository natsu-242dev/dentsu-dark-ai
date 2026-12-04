import fs from 'node:fs';

const src = fs.readFileSync('/home/ubuntu/project/app.js', 'utf8');
const start = src.indexOf('function decideUpdate(');
let depth = 0;
// On part de l'accolade du corps, après la liste des paramètres.
let i = src.indexOf(') {', start) + 2;
for (; i < src.length; i += 1) {
  if (src[i] === '{') depth += 1;
  else if (src[i] === '}') {
    depth -= 1;
    if (depth === 0) break;
  }
}

const fnSource = src.slice(start, i + 1);
const decideUpdate = new Function(`${fnSource}; return decideUpdate;`)();

const cases = [
  [{ current: '1.0.4', latest: '1.0.4', build: 'abc', seen: 'abc' }, 'current', 'version et build identiques → rien à faire'],
  [{ current: '1.0.4', latest: '1.0.5', build: 'abc', seen: 'abc' }, 'update', 'nouveau numéro de version → mise à jour'],
  [{ current: '1.0.4', latest: '1.0.4', build: 'def', seen: 'abc' }, 'refresh', 'nouveau build, même version → silencieux'],
  [{ current: '1.0.4', latest: '1.0.4', build: 'local', seen: '' }, 'current', 'environnement local → rien'],
  [{ current: '1.0.4', latest: '1.0.4', build: '', seen: '' }, 'current', 'build absent → rien'],
  [{ current: '1.0.4', latest: '', build: 'abc', seen: '' }, 'current', 'version absente → rien'],
  [{ current: '1.0.4', latest: '1.0.4', build: 'def', seen: '' }, 'refresh', 'premier lancement après déploiement → silencieux'],
  [{ current: '1.0.4', latest: '2.0.0', build: 'def', seen: 'def' }, 'update', 'saut de version majeur → mise à jour']
];

let fails = 0;
for (const [input, expected, label] of cases) {
  const got = decideUpdate(input);
  const ok = got === expected;
  if (!ok) fails += 1;
  console.log(ok ? 'OK  ' : 'FAIL', label, ok ? '' : `(attendu ${expected}, reçu ${got})`);
}

console.log(`\n${cases.length - fails}/${cases.length} cas passés`);
process.exit(fails ? 1 : 0);
