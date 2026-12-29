// Zeepy Browser 1.0, by Zeepy
// Ad and tracker blocking with the open source Ghostery engine (EasyList + EasyPrivacy).
// A prebuilt engine ships in assets/, so it works offline. It refreshes daily.
const fs = require('fs');
const path = require('path');
const { app, net } = require('electron');
const { FiltersEngine, Request } = require('@ghostery/adblocker');

const BUNDLED = path.join(__dirname, '..', 'assets', 'adblock-engine.bin');
const cached = () => path.join(app.getPath('userData'), 'adblock-engine.bin');
const DAY = 24 * 3600 * 1000; // YouTube changes often, so the lists are refreshed daily
let engine = null;

function start() {
  for (const f of [cached(), BUNDLED]) {
    try { engine = FiltersEngine.deserialize(new Uint8Array(fs.readFileSync(f))); break; } catch { /* try the next one */ }
  }
  let age = Infinity;
  try { age = Date.now() - fs.statSync(cached()).mtimeMs; } catch { /* never refreshed */ }
  if (!engine || age > DAY) refresh();
}
async function refresh() {
  try {
    const fresh = await FiltersEngine.fromPrebuiltAdsAndTracking((u, o) => net.fetch(u, o));
    engine = fresh;
    fs.writeFileSync(cached(), fresh.serialize());
  } catch (e) { console.warn('ad list refresh failed, keeping the old one:', e.message); }
}

function blocks(details, pageUrl) {
  if (!engine || details.resourceType === 'mainFrame') return null;
  // YouTube's player stops midway when its own reports get blocked. The page scripts below
  // take the ads out instead, so YouTube's first-party requests are left alone.
  if (youtube(pageUrl) && youtube(details.url)) return null;
  const r = Request.fromRawDetails({ url: details.url, sourceUrl: pageUrl, type: details.resourceType.toLowerCase() });
  const hit = engine.match(r);
  if (!hit.match) return null;
  // Some filters swap a script for a harmless copy, because pages break when it is just missing.
  if (hit.redirect) return { redirectURL: stand(hit.redirect) };
  // YouTube watches for failed ad requests. Give it an empty, successful answer from this
  // computer instead. Nothing is sent to the ad server, and nobody is told an ad was seen.
  const type = youtube(pageUrl) && EMPTY[details.resourceType];
  if (type) return { redirectURL: `pane-blank://empty/${type}` };
  return { cancel: true };
}
const EMPTY = { script: 'js', stylesheet: 'css', xhr: 'json', ping: 'txt', image: 'gif', subFrame: 'html' };
const TYPES = { js: 'application/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', gif: 'image/gif', html: 'text/html' };
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const copies = new Map();
function stand({ contentType, dataUrl }) {
  let id = [...copies].find(([, v]) => v.dataUrl === dataUrl);
  id = id ? id[0] : `c${copies.size}`;
  copies.set(id, { contentType, dataUrl });
  return `pane-blank://copy/${id}`;
}
// Answers those swapped requests without touching the network.
function answer(request) {
  const u = new URL(request.url);
  const id = u.pathname.slice(1);
  const headers = { 'access-control-allow-origin': request.headers.get('origin') || '*', 'access-control-allow-credentials': 'true', 'cross-origin-resource-policy': 'cross-origin', 'cache-control': 'no-store' };
  if (u.hostname === 'copy' && copies.has(id)) {
    const { contentType, dataUrl } = copies.get(id);
    const cut = dataUrl.indexOf(',');
    const raw = dataUrl.slice(cut + 1);
    return new Response(/;base64$/.test(dataUrl.slice(0, cut)) ? Buffer.from(raw, 'base64') : decodeURIComponent(raw), { headers: { ...headers, 'content-type': contentType } });
  }
  const type = Object.hasOwn(TYPES, id) ? id : 'txt';
  return new Response(type === 'gif' ? GIF : type === 'json' ? '{}' : '', { headers: { ...headers, 'content-type': TYPES[type] } });
}
const youtube = (url) => { try { return /(^|\.)(youtube(-nocookie|kids)?|googlevideo|ytimg)\.com$/.test(new URL(url).hostname); } catch { return false; } };

// What to run and hide inside a page. The scripts are what remove YouTube's video ads.
function page(url) {
  if (!engine) return {};
  try {
    const u = new URL(url);
    const domain = u.hostname.split('.').slice(-2).join('.');
    const { styles, scripts } = engine.getCosmeticsFilters({ url, hostname: u.hostname, domain });
    return { css: styles || '', js: scripts.map((s) => `try{${s}\n}catch(e){}`).join('\n') };
  } catch { return {}; }
}
module.exports = { start, blocks, page, answer, youtube };
