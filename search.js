// Zeepy Browser 1.0, by Zeepy
// Past searches, what to suggest while typing, and which AI a question goes to.
const store = require('./store');

const AIS = {
  google: ['Google AI Mode', 'https://www.google.com/search?udm=50&q=%s'], bing: ['Copilot Search', 'https://www.bing.com/copilotsearch?q=%s'], brave: ['Ask Brave', 'https://search.brave.com/ask?q=%s'], duck: ['Duck.ai', 'https://duckduckgo.com/?ia=chat&q=%s'],
  // Claude's own site needs an account. Duck.ai offers a free Claude model without one.
  duckclaude: ['Claude on Duck.ai', 'https://duckduckgo.com/?ia=chat&q=%s'],
  chatgpt: ['ChatGPT', 'https://chatgpt.com/?q=%s'], claude: ['Claude', 'https://claude.ai/new?q=%s'], perplexity: ['Perplexity', 'https://www.perplexity.ai/search/new?q=%s'], grok: ['Grok', 'https://grok.com/?q=%s'],
  // These do not take a question from the address, so it is typed on the page.
  gemini: ['Gemini', 'https://gemini.google.com/app', true], copilot: ['Copilot', 'https://copilot.microsoft.com/', true], deepseek: ['DeepSeek', 'https://chat.deepseek.com/', true],
};
// Which ones chat signed out, as of December 2026. The sites can change this whenever they like.
const ACCOUNT = ['claude', 'grok', 'copilot', 'deepseek'];
// Each search engine's own AI. Engines without one use Duck.ai, which needs no account.
const BY_ENGINE = { google: 'google', bing: 'bing', brave: 'brave', duckduckgo: 'duck' };
function aiFor(pick, engine) {
  if (pick === 'off') return null;
  const key = Object.hasOwn(AIS, pick) ? pick : BY_ENGINE[engine] || 'duck';
  return { pick: Object.hasOwn(AIS, pick) ? pick : 'auto', key, name: AIS[key][0], url: AIS[key][1], paste: !!AIS[key][2] };
}
const aiList = (engine) => [['auto', `Match my search engine (${aiFor('auto', engine).name})`, 'free'], ...['free', 'account'].flatMap((g) => Object.entries(AIS).filter(([k]) => ACCOUNT.includes(k) === (g === 'account')).map(([k, v]) => [k, v[0], g])), ['off', 'No AI']];

let list = [];
const save = () => store.save('searches', list);
function add(q, at = Date.now()) {
  const t = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!t) return;
  list = [{ q: t, at }, ...list.filter((x) => x.q.toLowerCase() !== t.toLowerCase())].slice(0, 500);
  save();
}
function drop(q) { list = list.filter((x) => x.q !== q); save(); }
function clear(since = 0) { list = since ? list.filter((x) => x.at < since) : []; save(); }
// The words searched for, if an address is a search engine's results page.
function wordsIn(url, engines) {
  let u;
  try { u = new URL(url); } catch { return null; }
  for (const t of engines) {
    let e;
    try { e = new URL(t.replace('%s', 'PANEQUERY')); } catch { continue; }
    const key = [...e.searchParams].find(([, v]) => v === 'PANEQUERY');
    if (key && u.hostname.replace(/^www\./, '') === e.hostname.replace(/^www\./, '') && u.pathname.replace(/\/$/, '') === e.pathname.replace(/\/$/, '')) return u.searchParams.get(key[0]);
  }
  return null;
}
function load(history, engines) {
  const was = store.load('searches', null);
  list = Array.isArray(was) ? was.filter((x) => x && typeof x.q === 'string') : [];
  // The first time, collect the searches already in the history.
  if (!was) for (const h of history.slice(0, 3000).reverse()) { const q = wordsIn(h.url, engines); if (q) add(q, h.at); }
}
function suggest(text, history, engines, max = 8) {
  const t = String(text || '').trim().toLowerCase().slice(0, 200);
  if (!t) return list.slice(0, max).map((x) => ({ t: 'search', q: x.q }));
  const first = list.filter((x) => x.q.toLowerCase().startsWith(t));
  const more = list.filter((x) => !x.q.toLowerCase().startsWith(t) && x.q.toLowerCase().includes(t));
  const seen = new Set();
  const pages = [];
  for (const h of history) {
    const show = h.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    if (seen.has(show) || !(show.toLowerCase().includes(t) || String(h.title).toLowerCase().includes(t)) || wordsIn(h.url, engines) !== null) continue;
    seen.add(show);
    pages.push({ t: 'page', url: h.url, title: String(h.title || show).slice(0, 120), show: show.slice(0, 80), near: show.toLowerCase().startsWith(t) });
    if (pages.length >= 40) break;
  }
  pages.sort((a, b) => b.near - a.near);
  const s = [...first, ...more].filter((x) => x.q.toLowerCase() !== t).map((x) => ({ t: 'search', q: x.q }));
  const p = pages.slice(0, Math.max(3, max - s.length));
  return [...s.slice(0, max - p.length), ...p].slice(0, max);
}
module.exports = { AIS, aiFor, aiList, add, drop, clear, load, suggest, wordsIn, all: () => list };
