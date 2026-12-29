// Zeepy Browser 1.0, by Zeepy
// Page translation through Google Translate. This is the free address many add-ons use, not
// Google's paid API, so it can change or say no. The app then falls back to Google's own page.
const { session } = require('electron');

const LANGS = { en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', ms: 'Bahasa Melayu', ta: 'தமிழ்', id: 'Bahasa Indonesia', ja: '日本語', ko: '한국어', tl: 'Filipino', th: 'ไทย', vi: 'Tiếng Việt',
  hi: 'हिन्दी', bn: 'বাংলা', te: 'తెలుగు', ur: 'اردو', my: 'မြန်မာ', km: 'ខ្មែរ', ar: 'العربية', fa: 'فارسی', tr: 'Türkçe', he: 'עברית', es: 'Español', pt: 'Português', fr: 'Français', de: 'Deutsch', it: 'Italiano',
  nl: 'Nederlands', pl: 'Polski', ru: 'Русский', uk: 'Українська', ro: 'Română', cs: 'Čeština', el: 'Ελληνικά', hu: 'Magyar', sv: 'Svenska', da: 'Dansk', no: 'Norsk', fi: 'Suomi' };
const BASE = 'https://translate.googleapis.com/translate_a/';
const memory = new Map();

// A separate session, so none of the user's cookies go along with the text.
const ask = async (url, body) => {
  const r = await session.fromPartition('pane-ui').fetch(url, { method: 'POST', body, credentials: 'omit', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`Google Translate said no (${r.status})`);
  return r.json();
};
async function batch(texts, to) {
  const q = texts.map((t) => `q=${encodeURIComponent(t)}`).join('&');
  try {
    const d = await ask(`${BASE}t?client=gtx&format=text&sl=auto&tl=${to}`, q);
    const out = Array.isArray(d) ? d.map((x) => (Array.isArray(x) ? x[0] : x)) : [];
    if (out.length === texts.length && out.every((x) => typeof x === 'string')) return out;
  } catch (e) { if (/429/.test(e.message)) throw e; }
  // Second way in: one block of text, a line each.
  const d = await ask(`${BASE}single?client=gtx&dt=t&sl=auto&tl=${to}`, `q=${encodeURIComponent(texts.map((t) => t.replace(/\s*\n\s*/g, ' ')).join('\n'))}`);
  const lines = (d && d[0] || []).map((x) => x[0] || '').join('').split('\n');
  if (lines.length !== texts.length) throw new Error('Google Translate sent back something unexpected');
  return lines;
}
async function translate(texts, to) {
  if (!Object.hasOwn(LANGS, to)) throw new Error('Unknown language');
  const key = (t) => `${to} ${t}`;
  const need = [...new Set(texts.filter((t) => !memory.has(key(t))))];
  const jobs = [];
  let group = [];
  let size = 0;
  for (const t of need) {
    if (group.length && (size + t.length > 3500 || group.length >= 80)) { jobs.push(group); group = []; size = 0; }
    group.push(t); size += t.length;
  }
  if (group.length) jobs.push(group);
  const found = new Map();
  const worker = async () => { for (let g = jobs.shift(); g; g = jobs.shift()) (await batch(g, to)).forEach((o, i) => found.set(g[i], o)); };
  await Promise.all([worker(), worker(), worker()]);
  const out = texts.map((t) => (found.has(t) ? found.get(t) : memory.get(key(t))));
  if (memory.size > 20000) memory.clear();
  for (const [t, o] of found) memory.set(key(t), o);
  return out;
}
module.exports = { LANGS, translate, forget: () => memory.clear() };
