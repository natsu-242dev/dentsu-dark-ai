/* Vérifie la détection de langue utilisée par l'API de chat. */
import fs from 'node:fs';

const src = fs.readFileSync('/home/ubuntu/project/functions/api/chat.js', 'utf8');
const start = src.indexOf('const LATIN_HINTS');
const end = src.indexOf('function json(body');
const code = src.slice(start, end);

const factory = new Function(`${code}; return { guessLanguage, languageDirective };`);
const { guessLanguage, languageDirective } = factory();

const cases = [
  ['Hello! Can you tell me what you are in one sentence?', 'en'],
  ['Hola, dame un consejo corto para dormir mejor.', 'es'],
  ['Olá, qual é a capital do Brasil?', 'pt'],
  ['Salut, donne-moi une blague courte.', 'fr'],
  ['مرحبا، أعطني نصيحة قصيرة', 'arabe'],
  ['Привет, как дела?', 'russe'],
  ['你好，请给我一个建议', 'chinois'],
  ['こんにちは、元気ですか', 'japonais'],
  ['Bonjour, can you help me?', 'en']  // mixte : l'anglais domine
];

let fails = 0;
for (const [text, expected] of cases) {
  const got = guessLanguage(text);
  const ok = got === expected;
  if (!ok) fails += 1;
  console.log(ok ? 'OK  ' : 'FAIL', `${expected.padEnd(8)} ← ${text.slice(0, 46)}`, ok ? '' : `(reçu ${got || 'aucune'})`);
}

const directive = languageDirective([{ role: 'user', content: 'Hello, how are you?' }]);
const okDirective = directive.includes('anglais');
if (!okDirective) fails += 1;
console.log(okDirective ? 'OK  ' : 'FAIL', 'consigne injectée avec la langue');

const fallback = languageDirective([{ role: 'user', content: '12345' }]);
const okFallback = /langue exacte/.test(fallback);
if (!okFallback) fails += 1;
console.log(okFallback ? 'OK  ' : 'FAIL', 'repli neutre quand la langue est indécidable');

console.log(`\n${cases.length + 2 - fails}/${cases.length + 2} vérifications passées`);
process.exit(fails ? 1 : 0);
