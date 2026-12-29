// Zeepy Browser 1.0, by Zeepy
// Warns about scam sites. A free list (Phishing.Database, MIT licence) is downloaded once a day and
// checked on this PC, so the sites you open are never sent to anyone. Only short fingerprints are
// kept, sorted, which makes a lookup instant and keeps the memory small.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const BASE = 'https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/';
const LISTS = ['phishing-domains-ACTIVE', 'phishing-links-ACTIVE'];
const DAY = 24 * 3600e3;
const BIG = 60e6;
// Honest places where anyone can put a page. One bad page there must not block the whole place, so
// only its exact address counts.
const SHARED = new Set(['google.com', 'sites.google.com', 'docs.google.com', 'drive.google.com', 'forms.gle', 'accounts.google.com', 'youtube.com', 'youtu.be', 'gmail.com', 'mail.google.com', 'github.com', 'github.io', 'raw.githubusercontent.com', 'gitlab.com', 'web.app', 'firebaseapp.com',
  'pages.dev', 'workers.dev', 'r2.dev', 'vercel.app', 'netlify.app', 'onrender.com', 'herokuapp.com', 'replit.app', 'glitch.me', 'weebly.com', 'wixsite.com', 'wix.com', 'wordpress.com', 'blogspot.com', 'blogger.com', 'webflow.io', 'myshopify.com', 'shopify.com', 'square.site', 'notion.so', 'notion.site',
  'graph.org', 'telegra.ph', 't.me', 'telegram.org', 'bit.ly', 'tinyurl.com', 'linktr.ee', 't.co', 'x.com', 'twitter.com', 'facebook.com', 'instagram.com', 'whatsapp.com', 'linkedin.com', 'reddit.com', 'discord.com', 'discord.gg', 'tiktok.com', 'twitch.tv', 'netflix.com', 'spotify.com', 'open.spotify.com',
  'microsoft.com', 'live.com', 'login.live.com', 'outlook.com', 'office.com', 'sharepoint.com', 'login.microsoftonline.com', 'apple.com', 'icloud.com', 'amazon.com', 'amazonaws.com', 'cloudfront.net', 'paypal.com', 'dropbox.com', 'mediafire.com', 'mega.nz', 'canva.com', 'figma.com', 'steamcommunity.com',
  'steampowered.com', 'store.steampowered.com', 'roblox.com', 'epicgames.com', 'wikipedia.org', 'duckduckgo.com', 'bing.com', 'yahoo.com', 'cloudflare.com', 'ipfs.io', 'dbs.com.sg', 'ocbc.com', 'uob.com.sg', 'singpass.gov.sg', 'shopee.sg', 'lazada.sg']);

const bare = (h) => String(h || '').toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
// 48 bits of SHA-256. With 400,000 entries, the chance of an honest site matching by accident is about 1 in 600 million.
const print = (s) => crypto.createHash('sha256').update(s).digest().readUIntBE(0, 6);
// The same address written in different ways gives the same fingerprint.
function linkKey(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? `${bare(u.hostname)}${u.port ? `:${u.port}` : ''}${u.pathname}${u.search}` : null; } catch { return null; }
}

let list = new Float64Array(0);
let at = 0;
function has(n) {
  let lo = 0; let hi = list.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m] === n) return true; if (list[m] < n) lo = m + 1; else hi = m - 1; }
  return false;
}
// 'site' for a scam site, 'page' for one bad page on an honest site, or null.
function check(url) {
  const key = list.length ? linkKey(url) : null;
  if (!key) return null;
  const h = bare(new URL(url).hostname);
  // Google's harmless pages for trying out a browser's warnings.
  if (h === 'testsafebrowsing.appspot.com' && /^\/s\/(phishing|malware|malware_in_iframe|unwanted)\.html$/.test(new URL(url).pathname)) return 'test';
  if (!SHARED.has(h) && has(print(`d ${h}`))) return 'site';
  return key.length > h.length + 1 && has(print(`l ${key}`)) ? 'page' : null;
}

// Works in slices, so Zeepy does not stutter while it takes in a new list.
async function digest(domains, links) {
  const seen = new Set();
  let n = 0;
  const rest = async () => { if (++n % 4000 === 0) await new Promise((r) => { setImmediate(r); }); };
  for (const l of domains.split('\n')) { const d = bare(l.trim()); if (/^[^\s/]+\.[^\s/]+$/.test(d) && !SHARED.has(d)) seen.add(print(`d ${d}`)); await rest(); }
  for (const l of links.split('\n')) { const k = linkKey(l.trim()); if (k && !/^[^/]*\/$/.test(k)) seen.add(print(`l ${k}`)); await rest(); }
  return Float64Array.from(seen).sort();
}

async function text(get, url) {
  const r = await get(url);
  if (!r.ok) throw new Error(`the list answered ${r.status}`);
  if (Number(r.headers.get('content-length')) > BIG) throw new Error('the list is too big');
  const t = await r.text();
  if (t.length > BIG) throw new Error('the list is too big');
  return t;
}
// Each list comes in numbered parts, named in a small file beside them.
async function fetchList(get, name) {
  const parts = [...new Set((await text(get, `${BASE}${name}/${name}.manifest.txt`)).split('\n').map((s) => s.trim()).filter((s) => new RegExp(`^${name}\\d{1,2}\\.txt$`).test(s)))];
  if (!parts.length || parts.length > 20) throw new Error('the list has changed shape');
  const out = [];
  for (const p of parts) out.push(await text(get, `${BASE}${name}/${p}`));
  return out.join('\n');
}

let file = null;
function open(dir) {
  file = path.join(dir, 'scam-sites.bin');
  try {
    const b = fs.readFileSync(file);
    if (b.length < 16 || b.length % 8) return;
    const all = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    at = all[0]; list = all.subarray(1);
  } catch { /* none yet */ }
}
let busy = false;
async function update(get, now = Date.now(), least = 50000) {
  if (busy || (list.length && now - at < DAY && now >= at)) return false;
  busy = true;
  try {
    const [d, l] = [await fetchList(get, LISTS[0]), await fetchList(get, LISTS[1])];
    const next = await digest(d, l);
    // An empty or broken list never replaces a good one.
    if (next.length < least) throw new Error('the list is too short');
    list = next; at = now;
    if (file) { const all = new Float64Array(next.length + 1); all[0] = at; all.set(next, 1); fs.writeFileSync(`${file}.tmp`, Buffer.from(all.buffer)); fs.renameSync(`${file}.tmp`, file); }
    return true;
  } finally { busy = false; }
}

module.exports = { check, update, open, digest, state: () => ({ count: list.length, at }), use: (l, when = Date.now()) => { list = l; at = when; } };
