/* =========================================================
   DENTSU DARK AI — logique de l'interface
   ========================================================= */

const STORAGE_KEY = 'dentsu-dark-ai.conversations.v1';
const ACTIVE_KEY = 'dentsu-dark-ai.active.v1';
const MAX_SAVED_CONVERSATIONS = 12;
const MAX_SAVED_MESSAGES = 30;
const MAX_CONTEXT_MESSAGES = 14;

const $ = (id) => document.getElementById(id);

const els = {
  home: $('home'),
  chat: $('chat'),
  chatScroll: $('chat-scroll'),
  messages: $('messages'),
  heroForm: $('hero-form'),
  heroInput: $('hero-input'),
  heroSend: $('hero-send'),
  heroHint: $('hero-hint'),
  form: $('chat-form'),
  input: $('message-input'),
  send: $('send-button'),
  count: $('character-count'),
  hint: $('composer-hint'),
  typing: $('typing-row'),
  thinkingLabel: $('thinking-label'),
  thinkingTime: $('thinking-time'),
  thinkingSteps: $('thinking-steps'),
  modelChip: $('model-chip'),
  historyPanel: $('history-panel'),
  historyScrim: $('history-scrim'),
  historyList: $('history'),
  historyClear: $('history-clear'),
  confirm: $('confirm'),
  confirmTitle: $('confirm-title'),
  confirmCopy: $('confirm-copy'),
  confirmOk: $('confirm-ok'),
  confirmCancel: $('confirm-cancel'),
  confirmScrim: $('confirm-scrim'),
  aboutPanel: $('about-panel'),
  aboutScrim: $('about-scrim'),
  updatePill: $('update-pill'),
  updatePillLabel: $('update-pill-label'),
  updateStatus: $('update-status'),
  installButton: $('install-button'),
  installNote: $('install-note'),
  aboutInstall: $('about-install'),
  loading: $('loading'),
  loadingStep: $('loading-step'),
  toast: $('toast'),
  iosTip: $('ios-tip')
};

const state = {
  conversations: readConversations(),
  activeId: localStorage.getItem(ACTIVE_KEY),
  messages: [],
  mode: 'chat',
  view: 'home',
  busy: false,
  lastModel: ''
};

/* ---------------- Stockage ---------------- */

function readConversations() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved)
      ? saved.filter(
          (item) => item && typeof item.id === 'string' && Array.isArray(item.messages)
        )
      : [];
  } catch {
    return [];
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
}

function saveConversation() {
  if (!state.messages.length) return;
  if (!state.activeId) state.activeId = makeId();

  const firstQuestion = state.messages.find((item) => item.role === 'user')?.content;
  const conversation = {
    id: state.activeId,
    title: (firstQuestion || 'Nouvelle conversation').replace(/\s+/g, ' ').slice(0, 60),
    messages: state.messages.slice(-MAX_SAVED_MESSAGES),
    updatedAt: Date.now()
  };

  state.conversations = [
    conversation,
    ...state.conversations.filter((item) => item.id !== state.activeId)
  ]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_CONVERSATIONS);

  writeConversations(state.conversations);

  try {
    localStorage.setItem(ACTIVE_KEY, state.activeId);
  } catch {
    /* stockage indisponible */
  }
  renderHistory();
}

function writeConversations(conversations) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  } catch {
    const light = conversations.map((conversation) => ({
      ...conversation,
      messages: conversation.messages.map((message) =>
        message.image ? { ...message, image: '', imageLost: true } : message
      )
    }));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(light));
    } catch {
      /* on continue sans historique */
    }
  }
}

/* ---------------- Markdown ---------------- */

const escapeHtml = (value) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const KEYWORDS = {
  js: 'const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|await|async|import|export|from|default|try|catch|finally|throw|typeof|instanceof|of|in|this|super|yield|delete|void|static|get|set|null|undefined|true|false|interface|type|enum|implements|public|private|readonly|as|satisfies',
  python:
    'def|class|return|if|elif|else|for|while|break|continue|import|from|as|try|except|finally|raise|with|lambda|yield|global|nonlocal|pass|assert|del|in|is|not|and|or|None|True|False|async|await|self',
  bash: 'if|then|else|elif|fi|for|while|do|done|case|esac|function|return|export|local|echo|cd|source|sudo|npm|bun|node|python|git|curl|mkdir|rm|cp|mv',
  css: 'important|media|supports|keyframes|from|to|root|var'
};

const HIGHLIGHT_SPECS = {
  js: {
    re: /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b)|(\b(?:[\w$]+)\b)(?=\s*\()|(\b(?:[\w$]+)\b)/g,
    groups: ['com', 'str', 'num', 'fun', 'key']
  },
  python: {
    re: /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d+(?:\.\d+)?\b)|(\b(?:[\w]+)\b)(?=\s*\()|(\b(?:[\w]+)\b)/g,
    groups: ['com', 'str', 'num', 'fun', 'key']
  },
  bash: {
    re: /(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d+\b)|(\b(?:[\w.-]+)\b)/g,
    groups: ['com', 'str', 'num', 'key']
  },
  css: {
    re: /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|s|ms)?\b)|(--?[a-zA-Z][\w-]*)/g,
    groups: ['com', 'str', 'num', 'fun']
  },
  html: {
    re: /(<!--[\s\S]*?-->)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(<\/?[a-zA-Z][\w:-]*)|([a-zA-Z-]+)(?==)/g,
    groups: ['com', 'str', 'tag', 'attr']
  },
  json: {
    re: /("(?:\\.|[^"\\\n])*")\s*:|("(?:\\.|[^"\\\n])*")|(\b\d+(?:\.\d+)?\b)|(\btrue\b|\bfalse\b|\bnull\b)/g,
    groups: ['key', 'str', 'num', 'key']
  }
};

function languageFamily(lang) {
  const name = String(lang || '').toLowerCase();
  if (/^(js|jsx|javascript|ts|tsx|typescript|mjs|cjs)$/.test(name)) return 'js';
  if (/^(py|python)$/.test(name)) return 'python';
  if (/^(sh|bash|shell|zsh|console|terminal)$/.test(name)) return 'bash';
  if (/^(css|scss|sass|less)$/.test(name)) return 'css';
  if (/^(html|xml|svg|vue|svelte)$/.test(name)) return 'html';
  if (name === 'json' || name === 'jsonc') return 'json';
  return '';
}

function highlight(code, lang) {
  const family = languageFamily(lang);
  const spec = HIGHLIGHT_SPECS[family];
  if (!spec) return escapeHtml(code);

  const keywordSet = new Set((KEYWORDS[family] || '').split('|').filter(Boolean));
  let output = '';
  let cursor = 0;
  let match;
  spec.re.lastIndex = 0;

  while ((match = spec.re.exec(code)) !== null) {
    output += escapeHtml(code.slice(cursor, match.index));

    let index = 0;
    for (let group = 1; group < match.length; group += 1) {
      if (match[group] === undefined) continue;
      index = group - 1;
      break;
    }

    const kind = spec.groups[index] || '';
    const text = match[0];
    const isKeyword = kind === 'key' && keywordSet.has(text);

    if (kind === 'key' && !isKeyword && family !== 'json') {
      output += escapeHtml(text);
    } else {
      output += `<span class="tok-${isKeyword ? 'key' : kind}">${escapeHtml(text)}</span>`;
    }

    cursor = spec.re.lastIndex;
    if (text === '') spec.re.lastIndex += 1;
  }

  output += escapeHtml(code.slice(cursor));
  return output;
}

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function safeUrl(raw) {
  try {
    const url = new URL(raw, window.location.origin);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

const INLINE_PATTERN =
  /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|~~[^~\n]+~~|\[[^\]\n]+\]\([^)\s]+\))/g;

function appendInline(parent, text) {
  let cursor = 0;
  let match;
  INLINE_PATTERN.lastIndex = 0;

  while ((match = INLINE_PATTERN.exec(text)) !== null) {
    if (match.index > cursor) {
      parent.append(document.createTextNode(text.slice(cursor, match.index)));
    }

    const token = match[0];
    let node;

    if (token.startsWith('`')) {
      node = el('code');
      node.textContent = token.slice(1, -1);
    } else if (token.startsWith('**') || token.startsWith('__')) {
      node = el('strong');
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith('~~')) {
      node = el('del');
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith('[')) {
      const parts = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      const href = parts ? safeUrl(parts[2]) : '';
      if (parts && href) {
        node = el('a');
        node.href = href;
        node.target = '_blank';
        node.rel = 'noopener noreferrer';
        node.textContent = parts[1];
      }
    } else {
      node = el('em');
      node.textContent = token.slice(1, -1);
    }

    if (node) parent.append(node);
    else parent.append(document.createTextNode(token));

    cursor = INLINE_PATTERN.lastIndex;
  }

  if (cursor < text.length) {
    parent.append(document.createTextNode(text.slice(cursor)));
  }
}

function createCodeBlock(code, lang) {
  const wrapper = el('div', 'code-block');
  const head = el('div', 'code-head');
  const label = el('span', 'code-lang');
  label.textContent = lang || 'code';

  const copy = el('button', 'code-copy');
  copy.type = 'button';
  copy.textContent = 'Copier';
  copy.addEventListener('click', async () => {
    const done = await copyText(code);
    copy.textContent = done ? 'Copié' : 'Impossible';
    window.setTimeout(() => {
      copy.textContent = 'Copier';
    }, 1600);
  });

  head.append(label, copy);

  const pre = el('pre');
  const codeEl = el('code');
  codeEl.innerHTML = highlight(code.replace(/\n$/, ''), lang);
  pre.append(codeEl);
  wrapper.append(head, pre);
  return wrapper;
}

function isBlockStart(line) {
  return (
    /^\s*```/.test(line) ||
    /^\s*#{1,4}\s+/.test(line) ||
    /^\s*[-*+]\s+/.test(line) ||
    /^\s*\d+[.)]\s+/.test(line) ||
    /^\s*>\s?/.test(line) ||
    /^\s*(?:---|\*\*\*|___)\s*$/.test(line)
  );
}

function markdownToBlocks(text) {
  const blocks = [];
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  let i = 0;

  const flushParagraph = (buffer) => {
    if (!buffer.length) return;
    const paragraph = el('p');
    appendInline(paragraph, buffer.join(' ').trim());
    blocks.push(paragraph);
    buffer.length = 0;
  };

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    const fence = line.match(/^\s*```([^\n`]*)$/);
    if (fence) {
      const lang = fence[1].trim().split(/\s+/)[0];
      const body = [];
      i += 1;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(createCodeBlock(body.join('\n'), lang));
      continue;
    }

    if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) {
      blocks.push(el('hr'));
      i += 1;
      continue;
    }

    const heading = line.match(/^\s*(#{1,4})\s+(.*)$/);
    if (heading) {
      const node = el(heading[1].length <= 2 ? 'h2' : 'h3');
      appendInline(node, heading[2]);
      blocks.push(node);
      i += 1;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quote = el('blockquote');
      const body = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        body.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      appendInline(quote, body.join(' '));
      blocks.push(quote);
      continue;
    }

    const tableSeparator = (lines[i + 1] || '').trim();
    if (line.includes('|') && /^\|?[\s:-]*\|[\s:|-]*$/.test(tableSeparator)) {
      const parseRow = (row) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const table = el('table');
      const thead = el('thead');
      const headRow = el('tr');
      for (const cell of parseRow(line)) {
        const th = el('th');
        appendInline(th, cell);
        headRow.append(th);
      }
      thead.append(headRow);
      table.append(thead);

      const tbody = el('tbody');
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        const row = el('tr');
        for (const cell of parseRow(lines[i])) {
          const td = el('td');
          appendInline(td, cell);
          row.append(td);
        }
        tbody.append(row);
        i += 1;
      }
      table.append(tbody);
      blocks.push(table);
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const list = el('ul');
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const item = el('li');
        appendInline(item, lines[i].replace(/^\s*[-*+]\s+/, ''));
        list.append(item);
        i += 1;
      }
      blocks.push(list);
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const list = el('ol');
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        const item = el('li');
        appendInline(item, lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        list.append(item);
        i += 1;
      }
      blocks.push(list);
      continue;
    }

    const buffer = [];
    while (i < lines.length && lines[i].trim() && (buffer.length === 0 || !isBlockStart(lines[i]))) {
      buffer.push(lines[i].trim());
      i += 1;
    }
    flushParagraph(buffer);
  }

  return blocks;
}

function renderMarkdown(text, container = document.createDocumentFragment()) {
  for (const block of markdownToBlocks(text)) container.append(block);
  return container;
}

/* ---------------- Messages ---------------- */

function imageBlock(message, index) {
  const wrapper = el('div', 'generated');

  if (message.image) {
    const img = document.createElement('img');
    img.src = message.image;
    img.alt = message.prompt ? `Image générée : ${message.prompt}` : 'Image générée par DENTSU';
    img.loading = 'lazy';
    wrapper.append(img);
  } else {
    const missing = el('div', 'generated-note');
    missing.textContent =
      'Cette image n’est plus conservée dans le navigateur. Tu peux la régénérer.';
    wrapper.append(missing);
  }

  const bar = el('div', 'generated-bar');
  const prompt = el('p', 'generated-prompt');
  prompt.textContent = message.prompt || '';

  const actions = el('div', 'generated-actions');

  if (message.image) {
    const download = el('a');
    download.href = message.image;
    download.download = 'dentsu-image.jpg';
    download.textContent = 'Télécharger';
    actions.append(download);
  }

  if (index === state.messages.length - 1) {
    const again = el('button');
    again.type = 'button';
    again.textContent = 'Régénérer';
    again.addEventListener('click', () => {
      if (state.busy) return;
      state.mode = 'image';
      regenerate();
    });
    actions.append(again);
  }

  bar.append(prompt, actions);
  wrapper.append(bar);
  return wrapper;
}

function createMessageElement(message, index, options = {}) {
  const row = el('article', `msg msg--${message.role}`);
  row.style.setProperty('--i', String(Math.min(index, 7)));
  if (message.error) row.classList.add('is-error');

  if (message.role === 'user') {
    const bubble = el('div', 'bubble');
    bubble.textContent = message.content;
    row.append(bubble);
    return row;
  }

  if (message.image || message.imagePrompt) row.append(imageBlock(message, index));

  if (message.content) {
    const bubble = el('div', options.error ? 'bubble' : 'bubble prose');
    if (options.error) bubble.textContent = message.content;
    else bubble.append(renderMarkdown(message.content));
    row.append(bubble);
  }

  if (options.actions !== false && message.content && !message.error) {
    row.append(messageActions(message, index));
  }

  return row;
}

function messageActions(message, index) {
  const actions = el('div', 'msg-actions');

  const copy = el('button', 'msg-action');
  copy.type = 'button';
  copy.textContent = 'Copier';
  copy.addEventListener('click', async () => {
    const done = await copyText(message.content);
    copy.textContent = done ? 'Copié' : 'Impossible';
    window.setTimeout(() => {
      copy.textContent = 'Copier';
    }, 1600);
  });
  actions.append(copy);

  if (index === state.messages.length - 1) {
    const redo = el('button', 'msg-action');
    redo.type = 'button';
    redo.textContent = 'Régénérer';
    redo.addEventListener('click', () => regenerate());
    actions.append(redo);
  }

  return actions;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/* ---------------- Vue ---------------- */

function setView() {
  const isChat = state.view === 'chat' && state.messages.length > 0;
  els.home.hidden = isChat;
  els.chat.hidden = !isChat;
  document.body.classList.toggle('is-chat', isChat);
  $('composer-dock').hidden = !isChat;
  $('history-toggle').hidden = !(isChat || state.conversations.length > 0);
  $('new-chat').hidden = !isChat;
  updateModeUi();
}

function renderAll() {
  els.messages.replaceChildren();
  state.messages.forEach((message, index) => {
    els.messages.append(createMessageElement(message, index));
  });
  setView();
  if (state.view === 'chat') scrollToBottom(false);
}

function scrollToBottom(smooth = true) {
  window.requestAnimationFrame(() => {
    els.chatScroll.scrollTo({ top: els.chatScroll.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  });
}

function nearBottom() {
  const { scrollTop, scrollHeight, clientHeight } = els.chatScroll;
  return scrollHeight - (scrollTop + clientHeight) < 220;
}

function activeInput() {
  return state.view === 'chat' ? els.input : els.heroInput;
}

function activeSend() {
  return state.view === 'chat' ? els.send : els.heroSend;
}

function updateComposer() {
  const input = activeInput();
  if (!input) return;

  const length = input.value.length;
  els.count.textContent = `${length} / 6000`;
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
  activeSend().disabled = state.busy || !input.value.trim();
}

function updateModeUi() {
  document.querySelectorAll('.mode').forEach((button) => {
    button.setAttribute('aria-checked', String(button.dataset.mode === state.mode));
  });

  els.heroInput.placeholder = 'Décris ton projet, ton bug ou ton idée…';
  els.input.placeholder = state.mode === 'image' ? 'Décris l’image à générer…' : 'Écris ta question…';

  if (state.mode === 'image') {
    els.modelChip.hidden = false;
    els.modelChip.textContent = 'FLUX';
    els.heroHint.textContent = 'Entrée pour générer · une image par demande';
  } else {
    els.modelChip.hidden = !state.lastModel || !state.messages.length;
    els.modelChip.textContent = state.lastModel || '';
    els.heroHint.textContent = 'Entrée pour envoyer · Maj + Entrée pour une nouvelle ligne';
  }
}

/* ---------------- Écran de chargement ---------------- */

let loadingHideTimer = null;
let loadingAutoTimer = null;

function showLoading(duration = 1000) {
  const bar = els.loading;
  if (!bar) return;

  window.clearTimeout(loadingHideTimer);
  window.clearTimeout(loadingAutoTimer);

  bar.hidden = false;
  bar.classList.remove('is-visible');
  window.requestAnimationFrame(() => bar.classList.add('is-visible'));

  // Filet de sécurité : l'anneau ne doit jamais rester bloqué à l'écran.
  loadingAutoTimer = window.setTimeout(() => hideLoading(), duration);
}

function hideLoading() {
  const bar = els.loading;
  if (!bar) return;

  window.clearTimeout(loadingAutoTimer);
  bar.classList.remove('is-visible');
  window.clearTimeout(loadingHideTimer);
  loadingHideTimer = window.setTimeout(() => {
    bar.hidden = true;
  }, 200);
}

/* ---------------- Indicateur de réflexion ---------------- */

const THINKING_STEPS = [
  'Je lis la demande',
  'Je rassemble le contexte',
  'Je construis la réponse',
  'Je relis le code'
];

let thinkingTimer = null;
let thinkingStart = 0;
let stepTimer = null;

function startThinking() {
  els.typing.hidden = false;
  els.thinkingSteps.replaceChildren();
  thinkingStart = performance.now();

  const tick = () => {
    const elapsed = (performance.now() - thinkingStart) / 1000;
    els.thinkingTime.textContent = `${elapsed.toFixed(1).replace('.', ',')} s`;
  };
  tick();
  thinkingTimer = window.setInterval(tick, 120);

  let step = 0;
  const showStep = () => {
    const line = el('span');
    line.textContent = THINKING_STEPS[step % THINKING_STEPS.length];
    els.thinkingSteps.replaceChildren(line);
    step += 1;
  };
  showStep();
  stepTimer = window.setInterval(showStep, 1500);
  scrollToBottom();
}

function stopThinking() {
  els.typing.hidden = true;
  window.clearInterval(thinkingTimer);
  window.clearInterval(stepTimer);
  thinkingTimer = null;
  stepTimer = null;
}

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

/* ---------------- Envoi ---------------- */

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    throw new Error('Le serveur a renvoyé une réponse illisible.');
  }

  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string' ? data.error : `La demande a échoué (erreur ${response.status}).`
    );
  }

  return data;
}

function apiMessages() {
  return state.messages
    .filter(
      (message) =>
        (message.role === 'user' || message.role === 'assistant') &&
        typeof message.content === 'string' &&
        message.content.trim() &&
        !message.error
    )
    .slice(-MAX_CONTEXT_MESSAGES)
    .map((message) => ({ role: message.role, content: message.content }));
}

async function submit(rawText, options = {}) {
  const text = rawText.trim();
  if (!text || state.busy) return;

  const mode = options.mode || state.mode;

  // Quoi qu'il arrive, l'anneau disparaît au plus tard au bout d'une seconde.
  window.setTimeout(hideLoading, 1000);

  if (!options.reuse) {
    state.messages.push({ role: 'user', content: text, mode });
  }

  state.view = 'chat';
  state.busy = true;
  els.heroInput.value = '';
  els.input.value = '';
  setView();
  updateComposer();
  renderAll();
  saveConversation();

  startThinking();

  try {
    if (mode === 'image') await runImage(text);
    else await runChat();
  } catch (error) {
    stopThinking();
    hideLoading();
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'Impossible de joindre DENTSU. Vérifie ta connexion et réessaie.';
    await appendAssistant({ role: 'assistant', content: message, error: true });
  } finally {
    state.busy = false;
    updateComposer();
    saveConversation();
    updateModeUi();
  }
}

async function runChat() {
  const startedAt = performance.now();
  const data = await postJson('/api/chat', { messages: apiMessages() });

  if (typeof data?.reply !== 'string' || !data.reply.trim()) {
    throw new Error('DENTSU n’a pas renvoyé de réponse. Réessaie.');
  }

  const elapsed = performance.now() - startedAt;
  if (elapsed < 200) await wait(200 - elapsed);

  stopThinking();

  const message = {
    role: 'assistant',
    content: data.reply.trim()
  };

  state.messages.push(message);
  if (typeof data.model === 'string' && data.model) {
    state.lastModel = data.model;
    updateModeUi();
  }

  await appendAssistant(message, { animate: true });
  saveConversation();
}

async function runImage(prompt) {
  const data = await postJson('/api/image', { prompt });
  if (typeof data?.image !== 'string' || !data.image.startsWith('data:image')) {
    throw new Error('Aucune image n’a été renvoyée. Réessaie avec une autre description.');
  }

  stopThinking();
  const message = {
    role: 'assistant',
    content: '',
    image: data.image,
    prompt: data.prompt || prompt
  };
  state.messages.push(message);
  state.view = 'chat';

  els.messages.append(createMessageElement(message, state.messages.length - 1, { actions: false }));
  setView();
  scrollToBottom();
  saveConversation();
}

async function appendAssistant(message, options = {}) {
  const node = createMessageElement(message, state.messages.length - 1, {
    error: Boolean(message.error),
    actions: false
  });
  els.messages.append(node);

  const bubble = node.querySelector('.bubble.prose');
  if (bubble && options.animate) {
    const blocks = markdownToBlocks(message.content);
    bubble.replaceChildren();
    for (const block of blocks) {
      block.classList.add('block-in');
      bubble.append(block);
      if (nearBottom()) scrollToBottom(false);
      await wait(blocks.length > 14 ? 24 : 44);
    }
  }

  if (!message.error && message.content) {
    node.append(messageActions(message, state.messages.length - 1));
  }

  if (nearBottom()) scrollToBottom();
}

function regenerate() {
  if (state.busy) return;

  let lastUserIndex = -1;
  for (let index = state.messages.length - 1; index >= 0; index -= 1) {
    if (state.messages[index].role === 'user') {
      lastUserIndex = index;
      break;
    }
  }
  if (lastUserIndex < 0) return;

  const lastUser = state.messages[lastUserIndex];
  state.messages = state.messages.slice(0, lastUserIndex + 1);
  state.mode = lastUser.mode === 'image' ? 'image' : 'chat';
  state.view = 'chat';
  updateModeUi();
  submit(lastUser.content, { reuse: true, mode: state.mode });
}

/* ---------------- Historique ---------------- */

function formatDate(timestamp) {
  const date = new Date(timestamp || Date.now());
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return 'Aujourd’hui';

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Hier';

  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

function renderHistory() {
  els.historyList.replaceChildren();

  if (els.historyClear) {
    els.historyClear.hidden = state.conversations.length === 0;
  }

  if (!state.conversations.length) {
    const empty = el('p', 'history-empty');
    empty.textContent = 'Tes conversations apparaîtront ici, sur cet appareil uniquement.';
    els.historyList.append(empty);
    return;
  }

  for (const conversation of state.conversations) {
    const row = el('div', 'history-row');
    row.setAttribute('aria-current', String(conversation.id === state.activeId));

    const button = el('button', 'history-item');
    button.type = 'button';
    button.addEventListener('click', () => {
      loadConversation(conversation.id);
      closeHistory();
    });

    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('width', '15');
    icon.setAttribute('height', '15');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M5 6h14M5 12h8M5 18h5');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.7');
    path.setAttribute('stroke-linecap', 'round');
    icon.append(path);

    const text = el('span', 'history-item-text');
    const title = el('span', 'history-title');
    title.textContent = conversation.title || 'Conversation';
    const date = el('span', 'history-date');
    date.textContent = formatDate(conversation.updatedAt);
    text.append(title, date);

    button.append(icon, text);
    row.append(button, deleteButton(conversation));
    els.historyList.append(row);
  }
}

function deleteButton(conversation) {
  const remove = el('button', 'history-delete');
  remove.type = 'button';
  remove.setAttribute('aria-label', `Supprimer « ${conversation.title || 'cette conversation'} »`);
  remove.title = 'Supprimer';

  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('width', '14');
  icon.setAttribute('height', '14');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M4 7h16M9 7V5h6v2M6 7l1 12h10l1-12M10 11v5M14 11v5');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  icon.append(path);
  remove.append(icon);

  remove.addEventListener('click', (event) => {
    event.stopPropagation();
    askConfirm({
      title: 'Supprimer cette discussion ?',
      copy: `« ${conversation.title || 'Conversation'} » sera retirée de cet appareil. Cette action est définitive.`,
      label: 'Supprimer',
      onConfirm: () => deleteConversation(conversation.id)
    });
  });

  return remove;
}

function deleteConversation(id) {
  state.conversations = state.conversations.filter((item) => item.id !== id);
  writeConversations(state.conversations);

  if (state.activeId === id) {
    state.activeId = null;
    state.messages = [];
    state.lastModel = '';
    state.view = 'home';
    try {
      localStorage.removeItem(ACTIVE_KEY);
    } catch {
      /* stockage indisponible */
    }
    els.input.value = '';
    renderAll();
    updateComposer();
  }

  renderHistory();
  if (!state.conversations.length) closeHistory();
  toast('Discussion supprimée');
}

function clearAllConversations() {
  state.conversations = [];
  state.activeId = null;
  state.messages = [];
  state.lastModel = '';
  state.view = 'home';
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* stockage indisponible */
  }
  els.input.value = '';
  renderAll();
  updateComposer();
  renderHistory();
  closeHistory();
  toast('Historique effacé');
}

let confirmAction = null;
let confirmReturnFocus = null;

function askConfirm({ title, copy, label = 'Supprimer', onConfirm }) {
  confirmAction = onConfirm;
  confirmReturnFocus = document.activeElement;
  els.confirmTitle.textContent = title;
  els.confirmCopy.textContent = copy;
  els.confirmOk.textContent = label;
  els.confirm.hidden = false;
  window.requestAnimationFrame(() => els.confirm.classList.add('is-open'));
  els.confirmCancel.focus();
}

function closeConfirm() {
  els.confirm.classList.remove('is-open');
  confirmAction = null;
  window.setTimeout(() => {
    els.confirm.hidden = true;
  }, 180);
  if (confirmReturnFocus instanceof HTMLElement && !confirmReturnFocus.closest('[hidden]')) {
    confirmReturnFocus.focus();
  }
}

let historyReturnFocus = null;

function openHistory() {
  historyReturnFocus = document.activeElement;
  els.historyPanel.hidden = false;
  els.historyScrim.hidden = false;
  window.requestAnimationFrame(() => {
    els.historyPanel.classList.add('is-open');
    els.historyScrim.classList.add('is-visible');
  });
  $('history-close').focus();
}

function closeHistory() {
  els.historyPanel.classList.remove('is-open');
  els.historyScrim.classList.remove('is-visible');
  window.setTimeout(() => {
    els.historyPanel.hidden = true;
    els.historyScrim.hidden = true;
  }, 260);
  if (historyReturnFocus instanceof HTMLElement) historyReturnFocus.focus();
}

function loadConversation(id) {
  const conversation = state.conversations.find((item) => item.id === id);
  if (!conversation) return;

  state.activeId = conversation.id;
  state.messages = conversation.messages
    .filter(
      (item) =>
        item &&
        (item.role === 'user' || item.role === 'assistant') &&
        (typeof item.content === 'string' || typeof item.image === 'string')
    )
    .slice(-MAX_SAVED_MESSAGES);

  state.view = 'chat';
  try {
    localStorage.setItem(ACTIVE_KEY, state.activeId);
  } catch {
    /* stockage indisponible */
  }

  showLoading(600);
  window.setTimeout(() => {
    renderAll();
    renderHistory();
    hideLoading();
  }, 600);
}

function startNewConversation() {
  state.activeId = null;
  state.messages = [];
  state.lastModel = '';
  state.mode = 'chat';
  state.view = 'home';
  try {
    localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* stockage indisponible */
  }
  renderAll();
  renderHistory();
  els.input.value = '';
  updateComposer();
  els.heroInput.focus({ preventScroll: true });
}

function goHome() {
  state.view = 'home';
  setView();
  renderHistory();
  updateComposer();
  els.heroInput.focus({ preventScroll: true });
}

/* ---------------- À propos ---------------- */

let aboutReturnFocus = null;

function openAbout() {
  aboutReturnFocus = document.activeElement;
  els.aboutPanel.hidden = false;
  els.aboutScrim.hidden = false;
  window.requestAnimationFrame(() => {
    els.aboutPanel.classList.add('is-open');
    els.aboutScrim.classList.add('is-visible');
  });
  $('about-close').focus();
}

function closeAbout() {
  els.aboutPanel.classList.remove('is-open');
  els.aboutScrim.classList.remove('is-visible');
  window.setTimeout(() => {
    els.aboutPanel.hidden = true;
    els.aboutScrim.hidden = true;
  }, 280);
  if (aboutReturnFocus instanceof HTMLElement) aboutReturnFocus.focus();
}

/* ---------------- Application installable (PWA) ---------------- */

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  window.matchMedia('(display-mode: minimal-ui)').matches ||
  window.navigator.standalone === true;

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let deferredPrompt = null;

function updateInstallUi() {
  const installed = isStandalone();
  const canPrompt = Boolean(deferredPrompt);
  const showButton = canPrompt && !installed;

  els.installButton.hidden = !showButton;
  els.aboutInstall.hidden = !showButton;
  els.installNote.hidden = installed || !(canPrompt || isIos());
}

async function triggerInstall() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice.catch(() => null);
    deferredPrompt = null;
    if (choice?.outcome === 'accepted') {
      toast('Installation lancée');
      closeAbout();
    } else {
      toast('Installation annulée');
    }
    updateInstallUi();
    return;
  }

  if (isIos()) {
    els.iosTip.hidden = false;
    return;
  }

  toast('Utilise le menu du navigateur, puis « Installer l’application »');
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
  updateInstallUi();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  updateInstallUi();
  toast('DENTSU est installée');
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js?v=3.3.0')
      .then((registration) => {
        swRegistration = registration;
        registration.update().catch(() => {});
        window.setTimeout(() => checkForUpdates(), 2500);
      })
      .catch(() => {
        /* le site reste utilisable sans service worker */
      });
  });
}

/* ---------------- Mises à jour ---------------- */

const APP_VERSION =
  document.querySelector('meta[name="app-version"]')?.content?.trim() || '1.0.0';

let swRegistration = null;
let pendingUpdate = '';
let updateApplying = false;
let lastUpdateCheck = 0;

function setUpdateStatus(text) {
  if (els.updateStatus) els.updateStatus.textContent = text;
}

function showUpdatePill(version) {
  if (!els.updatePill) return;
  els.updatePill.hidden = false;
  if (els.updatePillLabel) {
    els.updatePillLabel.textContent = version
      ? `Mise à jour ${version} prête`
      : 'Mise à jour prête';
  }
  window.requestAnimationFrame(() => els.updatePill.classList.add('is-visible'));
}

function hideUpdatePill() {
  if (!els.updatePill) return;
  els.updatePill.classList.remove('is-visible');
  window.setTimeout(() => {
    els.updatePill.hidden = true;
  }, 200);
}

async function applyUpdate() {
  if (updateApplying) return;
  updateApplying = true;

  setUpdateStatus('Mise à jour…');
  toast('Mise à jour en cours…');

  // 1. Le nouveau service worker prend la main tout de suite.
  const registration = swRegistration || (await navigator.serviceWorker?.getRegistration());
  try {
    await registration?.update?.();
  } catch {
    /* on continue : le rechargement reste la solution */
  }
  navigator.serviceWorker?.controller?.postMessage('skip-waiting');

  // 2. On purge les caches applicatifs pour ne pas resservir l'ancienne version.
  try {
    const keys = await caches?.keys?.();
    if (keys?.length) {
      await Promise.all(keys.filter((key) => key.startsWith('dentsu')).map((key) => caches.delete(key)));
    }
  } catch {
    /* caches indisponibles */
  }

  // 3. Rechargement propre avec une URL neuve pour contourner tout cache restant.
  const url = new URL(window.location.href);
  url.searchParams.set('v', String(Date.now()));
  window.location.replace(url.toString());
}

/* Décide quoi faire face à la version publiée :
   - 'current' : rien à faire ;
   - 'refresh' : nouveau build, même numéro (silencieux) ;
   - 'update'  : nouveau numéro, on propose/applique la mise à jour. */
function decideUpdate({ current, latest, build, seen }) {
  if (!latest) return 'current';
  if (latest !== current) return 'update';
  if (!build || build === 'local') return 'current';
  if (build === seen) return 'current';
  return 'refresh';
}

async function checkForUpdates({ manual = false } = {}) {
  if (updateApplying) return 'applying';

  lastUpdateCheck = Date.now();

  if (manual) setUpdateStatus('Vérification…');

  let data = null;

  try {
    const response = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) throw new Error('version indisponible');
    data = await response.json();
  } catch {
    if (manual) setUpdateStatus('Impossible de vérifier. Vérifie ta connexion.');
    return 'offline';
  }

  const latest = String(data?.version || '').trim();
  const build = String(data?.build || '').trim();

  if (!latest) {
    if (manual) setUpdateStatus('Impossible de vérifier. Réessaie plus tard.');
    return 'unknown';
  }

  const decision = decideUpdate({ current: APP_VERSION, latest, build, seen: readSeenBuild() });

  if (decision === 'current') {
    swRegistration?.update().catch(() => {});
    setUpdateStatus(`Version ${APP_VERSION} · à jour`);
    if (manual) toast('DENTSU est déjà à jour');
    return 'current';
  }

  // Nouveau code déployé mais même numéro de version : le service worker
  // récupère les fichiers en arrière-plan, sans pastille ni rechargement.
  if (decision === 'refresh') {
    swRegistration?.update().catch(() => {});
    setUpdateStatus(`Version ${APP_VERSION} · à jour`);
    if (manual) toast('DENTSU est à jour');
    return 'current';
  }

  pendingUpdate = latest;
  setUpdateStatus(`Mise à jour ${latest} disponible`);
  showUpdatePill(latest);
  swRegistration?.update().catch(() => {});

  // Application installée : on applique dès que l'écran d'accueil est visible,
  // jamais pendant une réponse.
  if (isStandalone() && !state.busy && state.view === 'home') {
    window.setTimeout(() => {
      if (!state.busy && state.view === 'home' && !document.hidden) applyUpdate();
    }, 1500);
  }

  if (manual) toast('Mise à jour prête');
  return 'available';
}

function readSeenBuild() {
  try {
    return sessionStorage.getItem('dentsu-build') || '';
  } catch {
    return '';
  }
}

function writeSeenBuild(build) {
  try {
    sessionStorage.setItem('dentsu-build', build);
  } catch {
    /* stockage indisponible */
  }
}

window.addEventListener('load', () => {
  window.setTimeout(() => checkForUpdates(), 3500);

  // Retour au premier plan (app installée rouverte) : on vérifie les mises à jour.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (Date.now() - lastUpdateCheck < 45000) return;
    checkForUpdates();
  });
});

// Un nouveau service worker est prêt : on propose la mise à jour.
navigator.serviceWorker?.addEventListener('message', (event) => {
  if (event.data?.type === 'update-ready' && !updateApplying) {
    pendingUpdate = event.data.version || pendingUpdate;
    showUpdatePill(pendingUpdate);
  }
});

/* ---------------- Toast ---------------- */

let toastTimer = null;

function toast(text) {
  els.toast.textContent = text;
  els.toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => els.toast.classList.remove('is-visible'), 2400);
}

/* ---------------- Révélation au scroll ---------------- */

function setupReveals() {
  const items = [...document.querySelectorAll('.reveal')];

  if (!('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
  );

  items.forEach((item, index) => {
    item.style.setProperty('--delay', String(index % 4));
    observer.observe(item);
  });
}

/* ---------------- Logos ---------------- */

function injectLogos() {
  const template = $('brand-logo-template');
  if (!template) return;

  const clone = (target) => {
    if (!target) return;
    const node = template.content.cloneNode(true);
    const svg = node.querySelector('svg');
    if (svg) svg.removeAttribute('id');
    target.replaceChildren(node);
  };

  clone($('hero-logo'));
  clone($('about-logo'));
}

/* ---------------- Introduction ---------------- */

const INTRO_KEY = 'dentsu-dark-ai.intro.v2';

function playIntro() {
  const intro = $('intro');
  if (!intro) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen = (() => {
    try {
      return sessionStorage.getItem(INTRO_KEY) === '1';
    } catch {
      return false;
    }
  })();

  if (seen) {
    intro.remove();
    return;
  }

  const status = $('intro-status');
  const steps = ['Initialisation de DENTSU', 'Connexion au moteur', 'Prêt'];
  let index = 0;

  const stepTimer = window.setInterval(() => {
    index = Math.min(index + 1, steps.length - 1);
    if (status) status.textContent = steps[index];
  }, 760);

  const finish = () => {
    window.clearInterval(stepTimer);
    intro.classList.add('is-done');
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      /* stockage indisponible */
    }
    window.setTimeout(() => intro.remove(), 700);
  };

  window.setTimeout(finish, reduce ? 700 : 2750);

  intro.addEventListener('click', () => {
    if (reduce) finish();
  });
}

/* ---------------- Événements ---------------- */

els.heroForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = els.heroInput.value.trim();
  if (!text || state.busy) return;

  showLoading(900);
  // La conversation apparaît tout de suite derrière l'anneau, l'IA démarre déjà.
  submit(text);
});

els.form.addEventListener('submit', (event) => {
  event.preventDefault();
  submit(els.input.value);
});

[els.heroInput, els.input].forEach((input) => {
  input.addEventListener('input', updateComposer);

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const form = input === els.heroInput ? els.heroForm : els.form;
      if (input.value.trim() && !state.busy) form.requestSubmit();
    }
  });
});

document.querySelectorAll('.mode').forEach((button) => {
  button.addEventListener('click', () => {
    if (state.busy) return;
    state.mode = button.dataset.mode === 'image' ? 'image' : 'chat';
    updateModeUi();
    activeInput().focus({ preventScroll: true });
  });
});

document.querySelectorAll('[data-prompt]').forEach((button) => {
  button.addEventListener('click', () => {
    const prompt = button.dataset.prompt || '';
    state.mode = button.dataset.mode === 'image' ? 'image' : 'chat';
    updateModeUi();
    els.heroInput.value = prompt;
    updateComposer();
    showLoading(900);
    submit(prompt);
  });
});

$('back-home').addEventListener('click', goHome);
$('new-chat').addEventListener('click', startNewConversation);
$('history-toggle').addEventListener('click', openHistory);
$('history-close').addEventListener('click', closeHistory);
els.historyScrim.addEventListener('click', closeHistory);

els.historyClear.addEventListener('click', () => {
  askConfirm({
    title: 'Effacer tout l’historique ?',
    copy: 'Toutes les discussions enregistrées sur cet appareil seront supprimées. Cette action est définitive.',
    label: 'Tout effacer',
    onConfirm: clearAllConversations
  });
});

els.confirmOk.addEventListener('click', () => {
  const action = confirmAction;
  closeConfirm();
  if (typeof action === 'function') action();
});
els.confirmCancel.addEventListener('click', closeConfirm);
els.confirmScrim.addEventListener('click', closeConfirm);

$('about-button').addEventListener('click', openAbout);
$('about-footer').addEventListener('click', openAbout);
$('history-about').addEventListener('click', () => {
  closeHistory();
  window.setTimeout(openAbout, 260);
});
$('about-close').addEventListener('click', closeAbout);
els.aboutScrim.addEventListener('click', closeAbout);

$('update-check').addEventListener('click', () => checkForUpdates({ manual: true }));
$('update-apply').addEventListener('click', applyUpdate);
$('update-dismiss').addEventListener('click', hideUpdatePill);

[els.installButton, els.aboutInstall, $('install-note-button')].forEach((button) => {
  if (button) button.addEventListener('click', triggerInstall);
});

$('ios-tip-close').addEventListener('click', () => {
  els.iosTip.hidden = true;
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!els.confirm.hidden) {
    closeConfirm();
    return;
  }
  if (!els.aboutPanel.hidden) closeAbout();
  if (!els.historyPanel.hidden) closeHistory();
  if (!els.iosTip.hidden) els.iosTip.hidden = true;
});

els.chatScroll.addEventListener('scroll', () => {
  els.chatScroll.dataset.stick = nearBottom() ? 'true' : 'false';
});

/* ---------------- Démarrage ---------------- */

document.documentElement.classList.add('js');
injectLogos();
setupReveals();
renderHistory();
updateInstallUi();
setView();
playIntro();

const params = new URLSearchParams(window.location.search);

if (params.get('new') === '1') {
  startNewConversation();
  params.delete('new');
  const clean = params.toString();
  window.history.replaceState({}, '', clean ? `/?${clean}` : '/');
}

const saved = state.conversations.find((item) => item.id === state.activeId);
if (saved) {
  state.activeId = saved.id;
  state.messages = saved.messages.slice(-MAX_SAVED_MESSAGES);
  state.view = 'chat';
  renderAll();
  renderHistory();
} else {
  state.activeId = null;
  state.messages = [];
  state.view = 'home';
  setView();
}

updateComposer();
