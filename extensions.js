// Zeepy Browser 1.0, by Zeepy
// Install, pin, switch off and remove Chrome extensions, plus the user's own scripts.
const fs = require('fs');
const path = require('path');
const { app, net, dialog, session } = require('electron');
const { unpack } = require('./crx');
const store = require('./store');

let ask = async () => false;
const onAsk = (fn) => { ask = fn; };
let list = []; // { path, id, name, version, icon, popup, options, enabled, pinned, error }
let changed = () => {};
const ses = () => session.defaultSession;
const persist = () => {
  store.save('extensions', list.map(({ path: p, enabled, pinned }) => ({ path: p, enabled, pinned })));
  changed();
};

function readInfo(dir) {
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8').replace(/^\uFEFF/, ''));
  const text = (s) => {
    const k = /^__MSG_(.+)__$/.exec(s || '');
    if (!k) return s || '';
    for (const loc of [m.default_locale, 'en', 'en_US']) {
      try {
        const msgs = JSON.parse(fs.readFileSync(path.join(dir, '_locales', loc, 'messages.json'), 'utf8').replace(/^\uFEFF/, ''));
        const hit = Object.keys(msgs).find((x) => x.toLowerCase() === k[1].toLowerCase());
        if (hit) return msgs[hit].message;
      } catch { /* try the next language */ }
    }
    return k[1];
  };
  const action = m.action || m.browser_action || m.page_action || {};
  const icons = { ...(typeof action.default_icon === 'object' ? action.default_icon : {}), ...m.icons };
  const best = Object.keys(icons).sort((a, b) => Math.abs(a - 48) - Math.abs(b - 48))[0];
  const iconFile = best ? icons[best] : typeof action.default_icon === 'string' ? action.default_icon : null;
  let icon = null;
  try {
    const f = path.resolve(dir, `.${path.sep}${iconFile}`);
    const type = { '.svg': 'svg+xml', '.jpg': 'jpeg', '.webp': 'webp' }[path.extname(f)] || 'png';
    if (iconFile && f.startsWith(path.resolve(dir))) icon = `data:image/${type};base64,${fs.readFileSync(f).toString('base64')}`;
  } catch { /* letter icon instead */ }
  return {
    name: text(m.name) || 'Unnamed extension', version: m.version || '', icon,
    popup: action.default_popup || null, worker: !!(m.background && m.background.service_worker),
    options: (m.options_ui && m.options_ui.page) || m.options_page || null,
    permissions: [...new Set([...(m.permissions || []), ...(m.host_permissions || []),
      ...(m.content_scripts || []).flatMap((c) => c.matches || [])])].filter((x) => typeof x === 'string'),
  };
}

const ownDir = () => path.join(app.getPath('userData'), 'extensions') + path.sep;
const SHIM = path.join(__dirname, 'shim.js');
// Put shim.js in front of the background script. Only for copies Zeepy downloaded, never the user's own folder.
function patch(dir) {
  if (!path.resolve(dir).startsWith(ownDir())) return;
  const file = path.join(dir, 'manifest.json');
  const m = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const bg = m.background;
  if (!bg || !bg.service_worker) return;
  // Chromium keeps a cached copy of the worker, so the names change whenever shim.js does.
  const code = fs.readFileSync(SHIM);
  const tag = require('crypto').createHash('sha256').update(code).digest('hex').slice(0, 10);
  const worker = `pane-worker-${tag}.js`;
  if (bg.service_worker === worker) return;
  // Already patched by an earlier version: its worker file names the real one.
  const own = /^pane-worker(-\w+)?\.js$/.test(bg.service_worker);
  const main = own ? (/["'](\/(?!pane-shim)[^"']+)["']/.exec(fs.readFileSync(path.join(dir, bg.service_worker), 'utf8')) || [])[1] : `/${bg.service_worker.replace(/^\.?\//, '')}`;
  if (!main) return;
  for (const f of fs.readdirSync(dir)) if (/^pane-(worker|shim)(-\w+)?\.js$/.test(f)) fs.rmSync(path.join(dir, f));
  fs.writeFileSync(path.join(dir, `pane-shim-${tag}.js`), code);
  fs.writeFileSync(path.join(dir, worker), bg.type === 'module'
    ? `import '/pane-shim-${tag}.js';\nimport ${JSON.stringify(main)};\n` : `importScripts('/pane-shim-${tag}.js', ${JSON.stringify(main)});\n`);
  bg.service_worker = worker;
  fs.writeFileSync(file, JSON.stringify(m));
}

async function turnOn(e) {
  try {
    patch(e.path);
    const ext = await ses().extensions.loadExtension(e.path, { allowFileAccess: false });
    e.id = ext.id;
    e.error = null;
    if (e.worker) checkWorker(e);
  } catch (err) { e.error = err.message.split('\n')[0]; }
}

// An extension can load fine and still crash in the background. Say so instead of showing it as working.
async function checkWorker(e) {
  const { id } = e;
  for (let i = 0; i < 4; i++) {
    await new Promise((r) => { setTimeout(r, 1500); });
    if (!e.enabled || e.id !== id) return;
    try { await ses().serviceWorkers.startWorkerForScope(`chrome-extension://${id}/`); e.running = true; e.error = null; changed(); tellYouTube(e); return; } catch { /* still starting, or broken */ }
  }
  e.error = 'This extension needs Chrome features that Zeepy does not have';
  e.running = false;
  changed();
}
// Zeepy looks after YouTube itself, so uBlock is asked to stand down there, through the same
// message its own slider sends. It shows in uBlock's popup, and the user can change it back.
let ytLevel = null;
async function tellYouTube(e, quiet) {
  if (ytLevel === null || !e.running || !/ublock/i.test(e.name) || store.load('ublock-youtube', null) === `${e.id} ${ytLevel}`) return;
  // Only undo what Zeepy did. A level the user picked for YouTube stays.
  if (ytLevel === 2 && store.load('ublock-youtube', null) !== `${e.id} 0`) return;
  const { BrowserWindow } = require('electron');
  const page = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await page.loadURL(`chrome-extension://${e.id}/${e.options || e.popup}`);
    const got = await Promise.race([page.webContents.executeJavaScript(`chrome.runtime.sendMessage({what:'setFilteringMode',hostname:'youtube.com',level:${ytLevel}})`), new Promise((r) => { setTimeout(r, 8000); })]);
    if (got === ytLevel) { store.save('ublock-youtube', `${e.id} ${ytLevel}`); if (!quiet) onLevel(); }
  } catch (err) { console.warn('uBlock did not answer', err.message); } finally { if (!page.isDestroyed()) page.destroy(); }
}
// Resolves once uBlock has put its page scripts in place, so restored tabs don't load without it.
async function ready() {
  const e = ublock();
  if (!e || !e.enabled || !e.id || e.error) return;
  const { BrowserWindow } = require('electron');
  const page = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await page.loadURL(`chrome-extension://${e.id}/${e.options || e.popup}`);
    for (let i = 0; i < 40 && !page.isDestroyed(); i++) {
      if (await page.webContents.executeJavaScript('chrome.scripting.getRegisteredContentScripts().then((a) => a.length)')) return;
      await new Promise((r) => { setTimeout(r, 150); });
    }
  } catch { /* carry on without waiting */ } finally { if (!page.isDestroyed()) page.destroy(); }
}
function youtubeLevel(level, quiet) { ytLevel = level; return Promise.all(list.filter((e) => e.enabled).map((e) => tellYouTube(e, quiet))); }
const hasBlocker = () => list.some((e) => e.enabled && e.running && /ublock/i.test(e.name));
const ublock = () => list.find((e) => /ublock/i.test(e.name)) || null;
let onLevel = () => {};
const onYouTube = (fn) => { onLevel = fn; };

async function start(onChange) {
  changed = onChange;
  for (const saved of store.load('extensions', [])) {
    const e = { ...saved };
    try { Object.assign(e, readInfo(e.path)); } catch { continue; }
    list.push(e);
    if (e.enabled) await turnOn(e);
  }
  changed();
}

// Permissions in words anyone can follow.
function plain(perms) {
  const out = [];
  const sites = perms.filter((p) => p.includes('://') || p === '<all_urls>');
  if (sites.some((p) => p === '<all_urls>' || /^(\*|https?):\/\/\*\//.test(p))) out.push('Read and change every website you visit');
  else if (sites.length) out.push(`Read and change these sites: ${[...new Set(sites.map((s) => s.split('/')[2].replace(/^\*\./, '')))].slice(0, 5).join(', ')}`);
  const words = { tabs: 'See your open tabs', history: 'See your history', bookmarks: 'See and change bookmarks', cookies: 'Read cookies', downloads: 'Manage downloads',
    clipboardRead: 'Read what you copy', clipboardWrite: 'Change what you copy', declarativeNetRequest: 'Block content on pages', webRequest: 'See the requests pages make',
    geolocation: 'Know your location', nativeMessaging: 'Talk to programs on this computer', proxy: 'Change your proxy', management: 'Manage your other extensions', debugger: 'Take full control of pages' };
  for (const p of perms) if (Object.hasOwn(words, p)) out.push(words[p]);
  return out;
}

async function add(dir, parent) {
  const info = readInfo(dir);
  const asks = plain(info.permissions);
  const ok = await ask(parent, { at: 'menu', title: `Add ${info.name}?`, name: info.name, icon: info.icon, lines: asks, note: asks.length ? 'It gets this access as soon as you add it.' : 'It does not ask for any special access.', yes: 'Add extension', no: 'Cancel' });
  if (!ok) return false;
  const old = list.find((x) => x.path === dir);
  const pinned = old ? old.pinned : true;
  if (old) await remove(old.path, true);
  const e = { path: dir, enabled: true, pinned, ...info };
  await turnOn(e);
  list.push(e);
  persist();
  return true;
}

async function addFolder(parent) {
  const r = await dialog.showOpenDialog(parent, { title: 'Pick the extension folder (the one with manifest.json)', properties: ['openDirectory'] });
  if (!r.canceled) await add(r.filePaths[0], parent);
}

const storeId = (s) => (/(?:^|\/)([a-p]{32})(?:[/?#]|$)/.exec(s || '') || [])[1] || null;

async function addFromStore(link, parent) {
  const id = storeId(link.trim());
  if (!id) throw new Error('Paste a Chrome Web Store link or the 32-letter extension ID');
  const url = `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=${process.versions.chrome}`
    + `&acceptformat=crx2,crx3&x=id%3D${id}%26uc`;
  const res = await net.fetch(url);
  if (!res.ok || res.status === 204) throw new Error(`The Chrome Web Store did not send that extension (${res.status})`);
  await addPackage(Buffer.from(await res.arrayBuffer()), id, parent);
}
async function addPackage(buf, id, parent) {
  const base = path.join(app.getPath('userData'), 'extensions');
  const dir = path.join(base, id);
  const tmp = `${dir}.new`;
  fs.rmSync(tmp, { recursive: true, force: true });
  try {
    unpack(buf, tmp);
    readInfo(tmp);
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
  const old = list.find((x) => x.path === dir);
  if (old && old.id && old.enabled) ses().extensions.removeExtension(old.id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.renameSync(tmp, dir);
  const ok = await add(dir, parent);
  if (!ok) { list = list.filter((x) => x.path !== dir); fs.rmSync(dir, { recursive: true, force: true }); persist(); }
}

async function toggle(p) {
  const e = list.find((x) => x.path === p);
  if (!e) return;
  e.enabled = !e.enabled;
  if (e.enabled) await turnOn(e);
  else if (e.id) ses().extensions.removeExtension(e.id);
  persist();
}
function pin(p) {
  const e = list.find((x) => x.path === p);
  if (e) { e.pinned = !e.pinned; persist(); }
}
async function remove(p, quiet) {
  const e = list.find((x) => x.path === p);
  if (!e) return;
  if (e.id && e.enabled) ses().extensions.removeExtension(e.id);
  list = list.filter((x) => x !== e);
  // Only delete files that Zeepy downloaded. A folder the user picked is theirs.
  if (!quiet && path.resolve(p).startsWith(ownDir())) fs.rmSync(p, { recursive: true, force: true });
  if (!quiet) persist();
}

// ---- the user's own scripts ----
let scripts = null;
const allScripts = () => (scripts = scripts || store.load('scripts', []));
function saveScript(s) {
  const clean = { id: s.id || `s${Date.now()}`, name: String(s.name || 'My script'), match: String(s.match || '*'),
    js: String(s.js || ''), css: String(s.css || ''), enabled: s.enabled !== false };
  const i = allScripts().findIndex((x) => x.id === clean.id);
  if (i >= 0) scripts[i] = clean; else scripts.push(clean);
  store.save('scripts', scripts);
  changed();
}
function removeScript(id) {
  scripts = allScripts().filter((s) => s.id !== id);
  store.save('scripts', scripts);
  changed();
}
function matches(pattern, url) {
  return pattern.split(',').some((p) => {
    p = p.trim();
    if (!p) return false;
    const body = p.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    return new RegExp(p.includes('/') || p.includes('*') ? `^${body}$` : `^https?://([^/]+\\.)?${body}(/|:|$)`, 'i').test(url);
  });
}
function runScripts(wc) {
  const url = wc.getURL();
  if (!/^https?:/.test(url)) return;
  for (const s of allScripts()) {
    if (!s.enabled || !matches(s.match, url)) continue;
    if (s.css) wc.insertCSS(s.css).catch(() => {});
    if (s.js) wc.executeJavaScript(`(()=>{try{${s.js}\n}catch(e){console.error('[Zeepy script]',e)}})()`, true).catch(() => {});
  }
}

// Clearing site data also wipes extensions' background workers, so start them again.
async function restart() {
  for (const e of list) if (e.enabled && e.id) { ses().extensions.removeExtension(e.id); await turnOn(e); }
  changed();
}
const installed = (id) => list.some((e) => path.basename(e.path) === id);

module.exports = { start, hasBlocker, ublock, onYouTube, onAsk, ready, installed, restart, youtubeLevel, add, addFolder, addFromStore, addPackage, storeId, toggle, pin, remove, runScripts, matches,
  saveScript, removeScript, scripts: allScripts,
  list: () => list.map((e) => ({ path: e.path, id: e.id, name: e.name, version: e.version, icon: e.icon, popup: e.popup, options: e.options, enabled: e.enabled, pinned: e.pinned, error: e.error })) };
