// Zeepy Browser 1.0, by Zeepy
const path = require('path');
const { pathToFileURL } = require('url');
const { app, BaseWindow, BrowserWindow, WebContentsView, Menu, clipboard, protocol, desktopCapturer, dialog, ipcMain, nativeImage, nativeTheme, net, powerMonitor, safeStorage, screen, session, shell, webContents, components } = require('electron');
const OWN = require('../package.json');
// The version people download runs on castLabs' Electron, which can play protected music and video.
// The Store version and START.bat run on the ordinary one, which has no `components`.
const MEDIA = !!components;
const fsx = require('fs');

// The browser used to be called Pane. Its data stays in the folder it has always been in, so the
// new name does not cost anyone their history, designs or logins.
// The installed one encrypts its cookies, which START.bat's engine cannot read. So with both on one
// PC, START.bat keeps its own data and does not sign the person out.
const BESIDE = process.platform === 'win32' && process.defaultApp && process.env.LOCALAPPDATA && fsx.existsSync(path.join(process.env.LOCALAPPDATA, 'Programs', 'Zeepy', 'Zeepy.exe'));
app.setPath('userData', process.env.PANE_USER_DATA || path.join(app.getPath('appData'), BESIDE ? 'Zeepy From Code' : 'Pane Browser 2'));
// Started from its own icon after being installed, not from START.bat. Windows then groups its
// windows, notifications and shortcuts under this name.
const INSTALLED = process.platform === 'win32' && !process.defaultApp;
// From the Microsoft Store, Windows handles the shortcuts and the name.
const STORE = INSTALLED && !!process.windowsStore;
const WIN_ID = 'Zeepy.Browser';
if (INSTALLED && !STORE) app.setAppUserModelId(WIN_ID);
if (!app.requestSingleInstanceLock()) app.exit(0);

const L = require('./layout');
const store = require('./store');
const scam = require('./scam');
const vaults = require('./vault');
const adblock = require('./adblock');
const ext = require('./extensions');
const tr = require('./translate');
const perms = require('./perms');
const guard = require('./guard');
const look = require('./look');
const LOOKS = require('./ui/looks');
const speed = require('./speed');
const search = require('./search');
const dark = require('./dark');
const update = require('./update');
const share = require('./share');
const askfile = require('./askfile');
const steady = require('./steady');
const local = require('./local');

const STRIP = 42;
const BAR = 46;
const FIND = 44;
const HEAD = 30;
const MARKS = 34;  // bookmarks bar
const SLIM = 34;   // title row when the tabs are elsewhere and the address bar is hidden
const TABS_W = 210; // tabs on the left or right
const MINI_BASE = 340; // Now Playing popup: designed at this width, then scaled to the size the user picks
const MINI_MAX = 520;
const NEWTAB = pathToFileURL(path.join(__dirname, 'ui', 'newtab.html')).href;
const DESIGN = pathToFileURL(path.join(__dirname, 'ui', 'design.html')).href;
const isDesign = (url) => !!url && url.split(/[?#]/)[0] === DESIGN;
const WARN = pathToFileURL(path.join(__dirname, 'ui', 'warn.html')).href;
const isWarn = (url) => !!url && url.split(/[?#]/)[0] === WARN;
const isOwn = (url) => isNewTab(url) || isDesign(url);
const bg = () => (look.now() ? look.now().back : nativeTheme.shouldUseDarkColors ? '#14161b' : '#e9e8e4');
const barColour = () => (look.now() ? look.now().bar : nativeTheme.shouldUseDarkColors ? '#1d2027' : '#fbfaf8');
const accentNow = () => { const v = look.vars(); return v ? [v['--hot'], v['--hot-ink']] : LOOKS.HEX.test(settings.accent) ? LOOKS.accent(settings.accent, barColour()) : ACCENTS[settings.accent] || ACCENTS.Amber; };
// With a design on, a new colour becomes its highlight. Otherwise it is the browser's own.
function setAccent(value) {
  const hex = LOOKS.HEX.test(value) ? value : Object.hasOwn(ACCENTS, value) ? ACCENTS[value][0] : null;
  if (!hex) return;
  settings.accent = value;
  store.save('settings', settings);
  wear(look.now() ? { ...look.now(), accent: hex } : null);
}
const ACCENTS = { Amber: ['#ffb651', '#2a1a00'], Blue: ['#7ab8ff', '#06213f'], Green: ['#7fd99a', '#06290f'], Pink: ['#ff9ecb', '#3d0a24'], Purple: ['#c3a6ff', '#210a4a'], Red: ['#ff8f80', '#3d0b05'] };

const windows = []; // most recently focused first
const tabs = new Map();
const closed = []; // recently closed tabs, for Ctrl+Shift+T
let nextId = 1;
let quitting = false;
let settings;
let history;
let bookmarks;
let blockedTotal = 0;
let gate = null;
let extVersion = 1;
const downloads = [];

app.userAgentFallback = app.userAgentFallback.replace(/ (Electron|zeepy-browser|ZeepyBrowser)\/\S+/gi, '').replace(/ Zeepy Browser\/\S+/, '');
// Say which browser this is, as Edge and Opera do, instead of passing for plain Chrome.
app.userAgentFallback += ` Zeepy/${require('../package.json').version}`;

// Widevine, the lock that Spotify, Netflix and others use. Google's own updater downloads it the
// first time, checks its signature and keeps it up to date.
let mediaState = 'Getting ready';
let mediaGot = null;
function getMedia() {
  mediaGot = mediaGot || components.whenReady([components.WIDEVINE_CDM_ID]).then(() => {
    const c = components.status()[components.WIDEVINE_CDM_ID];
    mediaState = `Ready, Widevine ${(c && c.version) || ''}`.trim();
    return true;
  }, (e) => { mediaState = `Could not get Widevine: ${String([e && e.message, ...((e && e.errors) || []).map((x) => (x.detail && typeof x.detail === 'object' ? JSON.stringify(x.detail) : x.detail) || x.message || '')].join(' ')).slice(0, 200)}`; return false; }).then((ok) => { pushAll(); return ok; });
  return mediaGot;
}
function mediaLate() { getMedia().then((ok) => updateToast(ok ? { text: 'Protected music and video is ready after a restart.', button: 'Restart now', cmd: 'media-restart' } : { text: 'Protected music and video could not be set up. The reason is in Settings.', button: 'OK', cmd: 'nothing' })); }

// ---------------------------------------------------------------- helpers
const isNewTab = (url) => !url || url.split(/[?#]/)[0] === NEWTAB;
const winOf = (tab) => windows.find((w) => w.groups.some((g) => L.leaves(g.root).includes(tab.id)));
const groupOf = (w, id) => w.groups.find((g) => L.leaves(g.root).includes(id));
const activeGroup = (w) => w.groups.find((g) => g.id === w.active);
const activeTab = (w) => { const g = activeGroup(w); return g && tabs.get(g.focus); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const live = (wc) => wc && !wc.isDestroyed();

const ENGINES = {
  google: ['Google', 'https://www.google.com/search?q=%s'], bing: ['Bing', 'https://www.bing.com/search?q=%s'],
  duckduckgo: ['DuckDuckGo', 'https://duckduckgo.com/?q=%s'], brave: ['Brave Search', 'https://search.brave.com/search?q=%s'],
  yahoo: ['Yahoo', 'https://search.yahoo.com/search?p=%s'], startpage: ['Startpage', 'https://www.startpage.com/sp/search?query=%s'],
  ecosia: ['Ecosia', 'https://www.ecosia.org/search?q=%s'],
};
const MAIL = { gmail: ['Gmail', 'https://mail.google.com/mail/'], outlook: ['Outlook', 'https://outlook.live.com/mail/'], yahoo: ['Yahoo Mail', 'https://mail.yahoo.com/'],
  icloud: ['iCloud Mail', 'https://www.icloud.com/mail'], proton: ['Proton Mail', 'https://mail.proton.me/'] };
const searchUrl = (t) => (Object.hasOwn(ENGINES, settings.engine) ? ENGINES[settings.engine][1] : settings.ownEngine || ENGINES.duckduckgo[1]).replace('%s', () => encodeURIComponent(t));
const webLink = (s) => { try { const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); return u.hostname.includes('.') ? u.href : null; } catch { return null; } };

function toUrl(text) {
  const t = String(text || '').trim();
  if (!t) return NEWTAB;
  // Devices on your own network rarely have HTTPS, so their names start with plain HTTP.
  const near = /^([a-z0-9][a-z0-9.-]*)(:\d{1,5})?(\/\S*)?$/i.exec(t);
  if (near && local.isLocal(near[1]) && (near[1].includes('.') || near[2] || near[3] || near[1].toLowerCase() === 'localhost')) return `http://${t}`;
  if (/^(https?|file|chrome-extension|view-source|about|data):/i.test(t)) return t;
  if (!/\s/.test(t)) {
    if (/^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[\da-f:]+\])(:\d+)?([/?#]|$)/i.test(t)) return `http://${t}`;
    if (/^[^/?#@:]+\.[a-z\u00a1-\uffff]{2,}(:\d+)?([/?#]|$)/i.test(t)) return `https://${t}`;
  }
  return searchUrl(t);
}

// ---------------------------------------------------------------- tabs
function makeTab(url, incognito) {
  const tab = { id: nextId++, url: url || NEWTAB, title: 'New Tab', icon: null, loading: false, audible: false,
    muted: false, view: null, saved: null, used: Date.now(), incognito, blocked: 0 };
  tabs.set(tab.id, tab);
  return tab;
}

function wake(tab) {
  if (tab.view) return tab.view;
  const view = new WebContentsView({ webPreferences: {
    preload: path.join(__dirname, 'preload-tab.js'), sandbox: true, contextIsolation: true, nodeIntegrationInSubFrames: true,
    // Zeepy decides itself whether a full-screen video takes the window or only its part of a split.
    disableHtmlFullscreenWindowResize: true,
    ...(tab.incognito ? { partition: 'incognito' } : {}),
  } });
  tab.view = view;
  view.setBackgroundColor(isOwn(tab.url) ? bg() : '#ffffff');
  const wc = view.webContents;
  tab.wcId = wc.id;
  const changed = () => { const w = winOf(tab); if (w) push(w); };
  const navigated = () => {
    tab.url = wc.getURL() || tab.url;
    // With a dark theme, stay dark until the page has drawn, so it does not flash white. Pages that
    // set no background of their own say so, and get their white back.
    view.setBackgroundColor(isOwn(tab.url) || (nativeTheme.shouldUseDarkColors && /^https?:/.test(tab.url)) ? bg() : '#ffffff');
    changed();
    saveSession();
  };
  wc.on('did-start-loading', () => { tab.loading = true; changed(); });
  wc.on('did-stop-loading', () => { tab.loading = false; tab.title = wc.getTitle() || tab.title; changed(); });
  // Scam sites. Links and redirects are stopped before they start, anything else as it starts.
  wc.on('will-redirect', (e) => { if (e.isMainFrame !== false && scamStop(tab, e.url)) e.preventDefault(); });
  wc.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument) { if (!isWarn(d.url) && tab.scam && tab.scam.url !== d.url) tab.scam = null; scamStop(tab, d.url); } });
  wc.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument) dark.visit(wc, d.url); if (d.isMainFrame && !d.isSameDocument) tab.fail = tab.fail && tab.fail.url === d.url && tab.fail.fresh ? tab.fail : null; });
  wc.on('did-navigate', () => { offerTwitch(tab); });
  wc.on('did-navigate', () => { tab.typed = false; tab.want = null; tab.leaving = false; if (tab.adPlaying) { tab.adPlaying = false; wc.setAudioMuted(tab.muted); } tab.title = hostOf(wc.getURL()) || wc.getURL(); tab.icon = null; tab.blocked = 0; tab.media = null; tab.mediaFrames = null; tab.translated = null; tab.foreign = false; navigated(); remember(tab); });
  wc.on('did-navigate-in-page', (_e, _u, main) => { if (main) navigated(); });
  wc.on('page-title-updated', (_e, title) => {
    tab.title = title; changed();
    const seen = !tab.incognito && history.slice(0, 50).find((h) => h.url === tab.url);
    if (seen) { seen.title = title; store.save('history', history); }
  });
  wc.on('page-favicon-updated', (_e, icons) => { tab.icon = icons.find((i) => /^(https?|data):/.test(i)) || null; changed(); });
  wc.on('audio-state-changed', (e) => { tab.audible = e.audible; changed(); });
  wc.on('dom-ready', () => {
    ext.runScripts(wc);
  });
  wc.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && isNewTab(tab.url) && !reverting) { const n = Date.now(); const twice = n - (tab.fell || 0) < 60000; tab.fell = n; if (onTrial() || twice) designFailed('That design made the new tab page crash'); else if (live(wc)) wc.reload(); } });
  wc.on('found-in-page', (_e, r) => { const w = winOf(tab); if (w) toUi(w, 'found', { n: r.activeMatchOrdinal, of: r.matches }); });
  wc.on('input-event', (_e, i) => { if (i.type === 'mouseDown') clickedOff(winOf(tab)); });
  wc.on('focus', () => {
    const w = winOf(tab);
    const g = w && groupOf(w, tab.id);
    if (g && g.id === w.active && g.focus !== tab.id) { g.focus = tab.id; push(w); }
  });
  // Zeepy's own page for a site that did not open. The preload draws it, and only there can it be clicked.
  wc.on('did-fail-load', (_e, code, desc, url, main) => {
    if (!main || code === -3) return;
    const h = hostOf(url) || url;
    const cert = code <= -200 && code > -220;
    tab.fail = { ...(tab.fail && tab.fail.url === url ? tab.fail : {}), fresh: false, url, host: h, code, desc, cert, near: local.isLocal(h), bg: bg(), dark: look.now() ? look.now().mode === 'dark' : nativeTheme.shouldUseDarkColors, hot: accentNow() };
    wc.send('fail-page', failInfo(tab));
    const w = winOf(tab); if (w) push(w);
  });
  wc.on('enter-html-full-screen', () => {
    const w = winOf(tab);
    if (!w) return;
    // In a split, a video fills its own part, so the other pages stay in view and in use.
    if (L.leaves(groupOf(w, tab.id).root).length > 1) { tab.fills = true; layout(w); toUi(w, 'toast', { text: 'Filling its own part. Esc to leave.', button: 'Whole screen', cmd: 'whole' }); return; }
    w.htmlFull = tab.id; w.win.setFullScreen(true); layout(w);
  });
  wc.on('leave-html-full-screen', () => { const w = winOf(tab); tab.fills = false; if (w) { if (w.htmlFull === tab.id) { w.htmlFull = null; w.win.setFullScreen(false); } layout(w); } });
  wc.on('before-input-event', (e, input) => { const w = winOf(tab); if (w && shortcut(w, input)) e.preventDefault(); });
  wc.on('context-menu', (_e, p) => contextMenu(tab, p));
  wc.on('will-navigate', (e) => {
    const w = winOf(tab);
    if (scamStop(tab, e.url)) { e.preventDefault(); return; }
    if (w && goesOut(e.url) && !adblock.youtube(tab.url)) { e.preventDefault(); openOut(w, e.url); return; }
    tab.want = e.url;
  });
  wc.on('will-prevent-unload', (e) => {
    const w = winOf(tab);
    const { want } = tab;
    if (!w || !want || tab.leaving) { e.preventDefault(); return; }
    ask(w, { title: 'Leave this page?', note: 'Changes you made may not be saved.', yes: 'Leave', no: 'Stay', safe: true }).then((ok) => {
      tab.want = null;
      if (!ok || !live(wc)) return;
      tab.leaving = true;
      if (want === 'reload') wc.reload(); else wc.loadURL(want).catch(() => {});
    });
  });
  wc.on('did-navigate', () => pwLater(tab));
  wc.on('did-create-window', (win) => {
    // Sign-in boxes that pages open for themselves get the same scam check.
    const look = (e) => { if (!scamKind(e.url)) return; if (e.preventDefault) e.preventDefault(); setImmediate(() => { if (!win.isDestroyed()) win.destroy(); }); const w = winOf(tab); if (w) toUi(w, 'toast', `Zeepy stopped a pop-up from a scam site: ${hostOf(e.url)}`); };
    win.webContents.on('will-navigate', look);
    win.webContents.on('will-redirect', look);
    win.webContents.on('did-start-navigation', (d) => { if (d.isMainFrame) look({ url: d.url }); });
  });
  // A page that closes itself takes its tab with it.
  wc.on('destroyed', () => { if (tab.view === view) { tab.view = null; if (!quitting && tabs.has(tab.id)) closeTab(tab.id); } });
  wc.setWindowOpenHandler(({ url, disposition }) => {
    // Real popups (sign-in boxes) need a link back to the page that opened them.
    if (disposition === 'new-window' && perms.get(tab.url, 'popups', tab.incognito) === 'block') { const pw = winOf(tab); if (pw) toUi(pw, 'toast', 'Stopped a pop-up window'); return { action: 'deny' }; }
    if (disposition === 'new-window') return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: '#ffffff' } };
    const w = winOf(tab);
    if (w && /^(https?|blob|data|about):/.test(url)) openTab(w, url, disposition === 'background-tab');
    return { action: 'deny' };
  });
  if (tab.muted) wc.setAudioMuted(true);
  const saved = tab.saved;
  tab.saved = null;
  const load = () => {
    if (!live(wc)) return;
    if (scamStop(tab, tab.url)) return;
    dark.visit(wc, tab.url);
    if (saved && saved.entries.length) wc.navigationHistory.restore(saved).catch(() => {});
    else wc.loadURL(tab.url, withTheme(tab)).catch(() => {});
  };
  // Right after start-up, websites wait until uBlock is ready.
  if (gate && !tab.incognito && /^https?:/.test(tab.url)) { tab.loading = true; gate.then(load); } else load();
  return view;
}

function sleep(tab) {
  const wc = tab.view && tab.view.webContents;
  if (!live(wc)) return;
  tab.saved = { entries: wc.navigationHistory.getAllEntries(), index: wc.navigationHistory.getActiveIndex() };
  const view = tab.view;
  tab.view = null;
  const w = winOf(tab);
  if (w) w.win.contentView.removeChildView(view);
  view.webContents.close();
}

function closeTab(id) {
  const tab = tabs.get(id);
  if (!tab) return;
  const w = winOf(tab);
  if (!tab.incognito && !isOwn(tab.url) && !isWarn(tab.url)) { closed.push(tab.url); if (closed.length > 30) closed.shift(); }
  if (w && w.groups.length === 1 && L.leaves(w.groups[0].root).length === 1) { w.win.close(); return; }
  if (w) detach(w, id);
  destroyTab(tab);
  if (w) { layout(w); focusPage(w); }
}
function destroyTab(tab) {
  tabs.delete(tab.id);
  const view = tab.view;
  tab.view = null;
  if (view && live(view.webContents)) view.webContents.close();
}

// Take a tab out of its window's model and views. The page itself keeps running.
function detach(w, id) {
  const g = groupOf(w, id);
  if (!g) return;
  const i = w.groups.indexOf(g);
  const order = L.leaves(g.root);
  g.root = L.remove(g.root, id);
  if (!g.root) {
    w.groups.splice(i, 1);
    if (w.active === g.id && w.groups.length) w.active = w.groups[Math.min(i, w.groups.length - 1)].id;
  } else if (g.focus === id) g.focus = L.leaves(g.root)[Math.max(0, order.indexOf(id) - 1)];
  const tab = tabs.get(id);
  if (tab && tab.view) w.win.contentView.removeChildView(tab.view);
  if (tab) tab.placed = null;
}

// Send a page to the browser Windows uses by default, from the second it is at now.
let lastOut = 0;
function openOut(w, url, t) {
  if (!/^https?:/.test(url) || Date.now() - lastOut < 1200) return;
  lastOut = Date.now();
  // Zeepy is the usual browser itself, so sending the link out would only bring it back here.
  if (/zeepy/i.test(app.getApplicationNameForProtocol('https://'))) { stay = true; try { openTab(w, url); } finally { stay = false; } return; }
  let to = url;
  const m = t && t.media;
  if (adblock.youtube(url) && m && m.at > 5 && m.of) { try { const u = new URL(url); u.searchParams.set('t', `${m.at}s`); to = u.href; } catch { /* send it as it is */ } }
  if (m && m.playing && m.frame && !m.frame.isDestroyed()) m.frame.send('media-act', { act: 'toggle' });
  shell.openExternal(to).then(() => toUi(w, 'toast', 'Opened in your usual browser'), () => toUi(w, 'toast', 'Your usual browser could not be opened'));
}
// The user can have YouTube always open there.
let stay = false;
const goesOut = (url) => !stay && settings.ytOut && !/zeepy/i.test(app.getApplicationNameForProtocol('https://')) && /^https?:\/\/([a-z0-9-]+\.)*(youtube\.com|youtu\.be)(\/|$)/i.test(url || '');

function openTab(w, url, background, after) {
  if (goesOut(url)) { openOut(w, url); return null; }
  const tab = makeTab(url, w.incognito);
  const g = { id: nextId++, root: L.leaf(tab.id), focus: tab.id };
  const i = after === undefined ? w.groups.length : after;
  // Opened beside a grouped tab, it joins that group.
  if (after > 0 && w.groups[after - 1] && w.groups[after - 1].set) g.set = w.groups[after - 1].set;
  w.groups.splice(i, 0, g);
  if (!background) w.active = g.id;
  else wake(tab);
  layout(w);
  if (!background) { if (isNewTab(url) && !settings.compact) focusAddress(w); else focusPage(w); }
  return tab;
}
function activate(w, id) {
  const g = groupOf(w, id);
  if (!g) return;
  w.active = g.id;
  g.focus = id;
  if (setOf(w, g)) setOf(w, g).shut = false;
  layout(w);
  focusPage(w);
}
const withTheme = (tab) => (!tab.incognito && /^https:/.test(tab.url) ? { extraHeaders: `Sec-CH-Prefers-Color-Scheme: ${schemeHint()}\n` } : {});
function navigate(w, text) {
  const tab = activeTab(w);
  if (!tab) return;
  if (goesOut(toUrl(text))) { openOut(w, toUrl(text)); return; }
  tab.url = toUrl(text);
  tab.want = tab.url;
  if (tab.view && scamStop(tab, tab.url)) { focusPage(w); return; }
  if (tab.view) dark.visit(tab.view.webContents, tab.url);
  if (tab.view) tab.view.webContents.loadURL(tab.url, withTheme(tab)).catch(() => {});
  else { tab.saved = null; layout(w); }
  focusPage(w);
}
function focusPage(w) { const t = activeTab(w); if (t && t.view) t.view.webContents.focus(); }
function focusAddress(w) {
  if (settings.compact) { w.typing = true; peek(w, true); }
  w.ui.webContents.focus(); toUi(w, 'focus-address'); }

// ---------------------------------------------------------------- questions, shown inside the window
const questions = new Map();
const prompts = {
  ask: (w, q) => new Promise((done) => {
    const id = nextId++;
    questions.set(id, { w, q: { ...q, id }, done });
    if ([...questions.values()].filter((x) => x.w === w).length === 1) showQuestion(w);
    if (w.win.isMinimized()) w.win.restore();
  }),
};
const ask = (w, q) => prompts.ask(w, q);
function showQuestion(w) {
  const next = [...questions.values()].find((x) => x.w === w);
  if (w.win.isDestroyed()) return;
  raise(w, 'ask', !!next);
  if (next) { w.ui.webContents.focus(); toUi(w, 'ask', next.q); } else { toUi(w, 'ask', null); focusPage(w); }
}
function answered(w, id, ok, more) {
  const x = questions.get(id);
  if (!x || x.w !== w) return;
  questions.delete(id);
  x.done(ok === null ? null : ok && x.q.pick ? { pick: more.pick, sound: !!more.sound } : !!ok);
  showQuestion(w);
}

// ---------------------------------------------------------------- windows
function makeWindow({ bounds, incognito = false, show = true, inactive = false, maximized = false } = {}) {
  const win = new BaseWindow({
    width: 1280, height: 820, ...bounds, minWidth: 420, minHeight: 320, show: false, frame: false,
    backgroundColor: bg(), title: 'Zeepy 1.0', icon: path.join(__dirname, '..', 'assets', 'icon.png'),
  });
  // Windows is signing out or shutting down.
  win.on('session-end', () => { shutdown = true; });
  const ui = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload-ui.js'), sandbox: true, contextIsolation: true, partition: 'pane-ui' } });
  ui.setBackgroundColor('#00000000');
  const w = { win, ui, incognito, groups: [], active: null, over: new Set(), find: false, htmlFull: null, tabRects: [], ready: false, sets: [] };
  windows.unshift(w);
  win.contentView.addChildView(ui);
  ui.webContents.loadFile(path.join(__dirname, 'ui', 'index.html'));
  ui.webContents.on('did-finish-load', () => { w.ready = true; toUi(w, 'look', lookNow()); toUi(w, 'cursor', cursorNow()); push(w); if (w.wantAddress) focusAddress(w); });
  ui.webContents.on('before-input-event', (e, input) => { if (shortcut(w, input)) e.preventDefault(); });
  ui.webContents.on('render-process-gone', (_e, d) => { if (d.reason === 'clean-exit' || quitting) return; w.ready = false; if (onTrial()) designFailed('That design made Zeepy crash'); if (live(ui.webContents)) ui.webContents.reload(); });
  ui.webContents.on('will-navigate', (e) => e.preventDefault());
  ui.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.on('resize', () => layout(w));
  for (const ev of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'restore']) win.on(ev, () => layout(w));
  win.on('blur', rest);
  win.on('focus', rest);
  win.on('focus', () => { const i = windows.indexOf(w); if (i > 0) { windows.splice(i, 1); windows.unshift(w); } });

  // Moving the whole window by its title bar uses Windows' own drag, so Win+Arrow and Snap still work.
  // 'will-move' only fires for a move made by the user.
  win.on('will-move', () => {
    if (drag) return;
    w.moving = true;
    setHint(dropAt(w, true));
  });
  win.on('moved', () => {
    if (!w.moving || drag) return;
    w.moving = false;
    const hit = dropAt(w, true);
    setHint(null);
    if (hit) setTimeout(() => dock(w, hit), 0);
  });
  win.on('close', () => { if (windows.length === 1) store.flush(); });
  win.on('closed', () => {
    windows.splice(windows.indexOf(w), 1);
    for (const [id, x] of questions) if (x.w === w) { questions.delete(id); x.done(null); }
    if (hint && hint.w === w) hint = null;
    for (const g of w.groups) for (const id of L.leaves(g.root)) destroyTab(tabs.get(id));
    if (live(ui.webContents)) ui.webContents.close();
    if (w.mini && live(w.mini.webContents)) w.mini.webContents.close();
    if (incognito && !windows.some((x) => x.incognito)) session.fromPartition('incognito').clearStorageData();
    saveSession();
  });
  if (maximized) win.maximize();
  if (show) { if (inactive) win.showInactive(); else win.show(); }
  return w;
}

function newWindow(incognito) {
  const from = windows[0];
  let bounds;
  if (from) { const b = from.win.getNormalBounds(); bounds = fit({ x: b.x + 32, y: b.y + 32, width: b.width, height: b.height }); }
  const w = makeWindow({ bounds, incognito });
  openTab(w, NEWTAB);
  return w;
}
function fit(b) {
  const a = screen.getDisplayMatching(b).workArea;
  const width = Math.min(b.width, a.width);
  const height = Math.min(b.height, a.height);
  return { width, height, x: clamp(b.x, a.x, a.x + a.width - width), y: clamp(b.y, a.y, a.y + a.height - height) };
}

// Where pages go inside a window.
function contentRect(w) {
  const { width, height } = w.win.getContentBounds();
  const side = settings.tabsAt;
  // With the tabs at the bottom, the address bar and everything around it goes there too.
  const low = side === 'bottom';
  const chrome = bar() + (w.find ? FIND : 0);
  const top = rowH() + (low ? 0 : chrome);
  const left = side === 'left' ? TABS_W : 0;
  const right = side === 'right' ? TABS_W : 0;
  const bottom = low ? STRIP + chrome : 0;
  return { x: left, y: top, w: Math.max(0, width - left - right), h: Math.max(0, height - top - bottom), W: width, H: height };
}
// Where the tabs are, in window coordinates.
function stripRect(w) {
  const { width, height } = w.win.getContentBounds();
  const y = rowH() + bar();
  return { top: { x: 0, y: 0, w: width, h: STRIP }, bottom: { x: 0, y: height - STRIP, w: width, h: STRIP },
    left: { x: 0, y, w: TABS_W, h: height - y, tall: true }, right: { x: width - TABS_W, y, w: TABS_W, h: height - y, tall: true } }[settings.tabsAt];
}
const within = (r, x, y, pad = 0) => x >= r.x - pad && x < r.x + r.w + pad && y >= r.y - pad && y < r.y + r.h + pad;
// The middle of each tab group along the tab bar, for working out where a dragged tab goes.
// Tab groups: a name and a colour over tabs that sit together. A closed group shows only its name.
const HUES = ['#8ab4f8', '#6fd08c', '#ffb651', '#ff8a7c', '#ff8fc7', '#c39bff', '#5fd6d6', '#b9bdc7'];
const setOf = (w, g) => (g && g.set ? w.sets.find((s) => s.id === g.set) : null);
function tidySets(w) {
  for (const g of w.groups) if (g.set && !setOf(w, g)) delete g.set;
  w.sets = w.sets.filter((s) => w.groups.some((g) => g.set === s.id));
  if (!w.sets.length) return;
  // Members always sit side by side.
  const seen = new Set(); const out = [];
  for (const g of w.groups) { if (!g.set) out.push(g); else if (!seen.has(g.set)) { seen.add(g.set); out.push(...w.groups.filter((x) => x.set === g.set)); } }
  if (out.some((g, i) => g !== w.groups[i])) w.groups = out;
}
function makeSet(w, name, members) {
  const s = { id: `s${nextId++}-${Date.now().toString(36)}`, name: String(name || '').slice(0, 24), colour: HUES.find((h) => !w.sets.some((x) => x.colour === h)) || HUES[w.sets.length % HUES.length], shut: false };
  w.sets.push(s);
  for (const g of members) g.set = s.id;
  layout(w);
  return s;
}
function shutSet(w, s, on) {
  s.shut = on;
  if (on && activeGroup(w).set === s.id) {
    const next = w.groups.find((g) => { const x = setOf(w, g); return !x || !x.shut; });
    if (next) activate(w, next.focus); else openTab(w, NEWTAB);
  }
  layout(w);
}
function setMenu(w, id) {
  const s = w.sets.find((x) => x.id === id);
  if (!s) return;
  const mine = () => w.groups.filter((g) => g.set === id);
  Menu.buildFromTemplate([
    { label: 'Rename', click: () => toUi(w, 'set-name', s) },
    { label: 'Colour', submenu: ['Blue', 'Green', 'Orange', 'Red', 'Pink', 'Purple', 'Teal', 'Grey'].map((label, i) => ({ label, type: 'radio', checked: s.colour === HUES[i], click: () => { s.colour = HUES[i]; push(w); saveSession(); } })) },
    { label: 'New tab in this group', click: () => { s.shut = false; openTab(w, NEWTAB, false, w.groups.indexOf(mine().at(-1)) + 1); } },
    { label: s.shut ? 'Open group' : 'Fold group', click: () => shutSet(w, s, !s.shut) },
    { type: 'separator' },
    { label: 'Ungroup', click: () => { for (const g of mine()) delete g.set; layout(w); } },
    { label: 'Close all its tabs', click: () => { for (const g of mine()) L.leaves(g.root).forEach(closeTab); } },
  ]).popup({ window: w.win });
}
function middles(w, groups) {
  const tall = ['left', 'right'].includes(settings.tabsAt);
  return groups.map((g) => {
    const q = w.tabRects.filter((t) => L.leaves(g.root).includes(t.id));
    if (!q.length) return Infinity;
    const z = q[q.length - 1];
    return tall ? (q[0].y + z.y + z.h) / 2 : (q[0].x + z.x + z.w) / 2;
  });
}

function layout(w) {
  if (w.win.isDestroyed()) return;
  const g = activeGroup(w);
  if (!g) return;
  tidySplits(w);
  tidySets(w);
  const area = contentRect(w);
  w.ui.setBounds({ x: 0, y: 0, width: area.W, height: area.H });
  const several = L.leaves(g.root).length > 1;
  const inner = several ? { x: area.x + L.GAP, y: area.y, w: area.w - L.GAP * 2, h: area.h - L.GAP } : area;
  w.inner = inner;
  const { panes, dividers } = L.compute(g.root, inner);
  w.panes = panes;
  w.dividers = dividers;
  const shown = new Set(panes.map((p) => p.tab));
  // A video that filled its part of a split takes the whole screen once it is alone.
  if (w.htmlFull && !shown.has(w.htmlFull)) { w.htmlFull = null; if (w.win.isFullScreen()) w.win.setFullScreen(false); }
  // Take away every page that is not part of this layout, however it got there.
  const wanted = new Set([w.ui, w.mini, ...panes.map((p) => wake(tabs.get(p.tab)))]);
  for (const v of [...w.win.contentView.children]) if (!wanted.has(v)) w.win.contentView.removeChildView(v);
  for (const other of w.groups) for (const id of L.leaves(other.root)) { const t = tabs.get(id); if (!shown.has(id) && t.placed === w) t.placed = null; }
  for (const p of panes) {
    const t = tabs.get(p.tab);
    const view = t.view;
    t.used = Date.now();
    if (t.placed !== w || !w.win.contentView.children.includes(view)) { w.win.contentView.addChildView(view); t.placed = w; }
    const head = several && !t.fills ? HEAD : 0;
    const full = w.htmlFull === t.id;
    view.setBorderRadius(several && !full ? 6 : 0);
    view.setBounds(full ? { x: 0, y: 0, width: area.W, height: area.H }
      : { x: p.x, y: p.y + head, width: Math.max(1, p.w), height: Math.max(1, p.h - head) });
    if (full) w.win.contentView.addChildView(view);
  }
  stack(w);
  placeMini(w);
  push(w);
  saveSession();
}

// The window's own interface sits under the pages. While a menu, a drop hint or a divider
// drag is active it moves to the top, see-through, so it can draw and catch the mouse there.
function stack(w) {
  const view = w.win.contentView;
  const want = (on, v) => { const k = view.children; if (k[on ? k.length - 1 : 0] !== v) { if (on) view.addChildView(v); else view.addChildView(v, 0); } };
  if (w.over.size) { want(true, w.ui); return; }
  want(false, w.ui);
  if (w.mini && !w.htmlFull) want(true, w.mini);
}
function raise(w, why, on) {
  if (w.win.isDestroyed()) return;
  if (on) w.over.add(why); else w.over.delete(why);
  stack(w);
}

// ---------------------------------------------------------------- state for the interface
// A newer Zeepy. With updates on it is downloaded quietly and installed when Zeepy closes.
let fresh = null; // the newer release
let ready = null; // its installer, downloaded and checked
let looking = false;
let reopen = false;
let shutdown = false;
const updateDir = () => path.join(app.getPath('userData'), 'updates');
const webGet = (ms, accept) => (url) => net.fetch(url, { headers: accept ? { accept } : {}, credentials: 'omit', signal: AbortSignal.timeout(ms) });
const updateToast = (data) => { if (windows[0]) toUi(windows[0], 'toast', data); };
// What the Updates row in Settings says, so a check that fails is never silent.
let updateNote = '';
let again = null;
const sayUpdate = (text) => { if (updateNote !== text) { updateNote = text; pushAll(); } };
const tryLater = () => { clearTimeout(again); again = setTimeout(lookForUpdate, 3600e3); };
async function lookForUpdate(asked) {
  if (settings.updates === 'off' || looking) return;
  looking = true;
  sayUpdate('Checking...');
  if (asked === true) delete settings.updateTry;
  try {
    let got;
    try { got = await update.look(webGet(15000, 'application/vnd.github+json'), OWN.version, OWN.repo); } catch (e) { sayUpdate(`${e.message} Zeepy tries again in an hour`); tryLater(); return; }
    if (settings.updates === 'off') return;
    if (!got) { sayUpdate('You have the newest version'); return; }
    const seen = fresh && fresh.name === got.name;
    fresh = got;
    // After two tries that did not take, stop trying that version and let the person do it.
    const stuck = settings.updateTry && settings.updateTry.v === got.name && settings.updateTry.n >= 2;
    if (settings.updates === 'auto' && got.file && !stuck) {
      if (ready && ready.name === got.name) return;
      const file = await update.download(webGet(30 * 60e3), got, updateDir(), (part) => sayUpdate(`Downloading version ${got.name}, ${part}%`));
      if (!file) { sayUpdate(`Version ${got.name} did not download. Zeepy tries again in an hour`); tryLater(); return; }
      if (file && settings.updates === 'auto') {
        ready = { name: got.name, file, sha: got.file.sha };
        updateNote = '';
        pushAll();
        updateToast({ text: `Zeepy ${got.name} is ready. It installs when you close Zeepy.`, button: 'Restart now', cmd: 'update-now' });
      }
      return;
    }
    sayUpdate('');
    if (!seen) { pushAll(); updateToast({ text: `Zeepy ${got.name} is out, with the latest security fixes.`, button: 'Get it', cmd: 'get-update' }); }
  } finally { looking = false; }
}
// Runs as Zeepy closes. The installer waits for that, swaps the program in one go, and leaves the
// person's data alone. Not while Windows is shutting down, since it could be cut off.
function installUpdate() {
  if (!ready || settings.updates !== 'auto' || shutdown || !update.right(ready.file, ready.sha)) return false;
  const was = settings.updateTry && settings.updateTry.v === ready.name ? settings.updateTry.n : 0;
  settings.updateTry = { v: ready.name, n: was + 1 };
  store.save('settings', settings);
  try {
    // Started from the temp folder, because a program standing in Zeepy's folder would lock it.
    require('child_process').spawn(ready.file, ['/S', '/AUTO', ...(reopen ? ['/OPEN'] : [])], { detached: true, stdio: 'ignore', cwd: app.getPath('temp') }).on('error', () => {}).unref();
    return true;
  } catch { return false; }
}
// After an update: say so once, and clear the installer away.
function afterUpdate() {
  if (settings.lastVersion && settings.lastVersion !== OWN.version) setTimeout(() => updateToast({ text: `Zeepy is now version ${OWN.version}.`, button: "What's new", cmd: 'whats-new' }), 6000);
  if (settings.lastVersion !== OWN.version) { settings.lastVersion = OWN.version; delete settings.updateTry; store.save('settings', settings); fsx.rm(updateDir(), { recursive: true, force: true }, () => {}); }
}
function toUi(w, type, data) { if (w.ready && live(w.ui.webContents)) w.ui.webContents.send('ui', type, data); else if (type === 'focus-address') w.wantAddress = true; }
function push(w) {
  if (w.queued) return;
  w.queued = true;
  setTimeout(() => { w.queued = false; if (w.win.isDestroyed()) return; toUi(w, 'state', snapshot(w)); pushMini(w); pushPicks(w); }, 8);
}
const pushAll = () => windows.forEach(push);

function snapshot(w) {
  const t = activeTab(w);
  const wc = t && t.view && t.view.webContents;
  const host = t && hostOf(t.url);
  return {
    tabs: w.groups.flatMap((g) => L.leaves(g.root).map((id, i, all) => {
      const x = tabs.get(id);
      return { id, title: isNewTab(x.url) ? 'New Tab' : isDesign(x.url) ? 'Design' : isWarn(x.url) ? 'Dangerous site' : x.title, url: isOwn(x.url) ? '' : isWarn(x.url) ? (x.scam ? x.scam.url : '') : x.url, icon: isOwn(x.url) ? null : x.icon, loading: x.loading, audible: x.audible, muted: x.muted, asleep: !x.view, ...(x.hid ? { hid: true, title: 'Hidden tab', url: '', icon: null } : {}),
        set: g.set || null, tuck: !!(setOf(w, g) && setOf(w, g).shut), on: g.id === w.active, focus: g.id === w.active && g.focus === id, joined: all.length > 1, first: i === 0, last: i === all.length - 1 };
    })),
    panes: w.panes && w.panes.length > 1 ? w.panes : [],
    dividers: w.dividers || [],
    head: HEAD,
    sets: w.sets,
    dock: w.mini && w.docked ? w.dockH || 0 : 0,
    page: t && { id: t.id, url: isOwn(t.url) ? '' : isWarn(t.url) ? (t.scam ? t.scam.url : '') : t.url, loading: t.loading, blocked: t.blocked,
      back: live(wc) && wc.navigationHistory.canGoBack(), forward: live(wc) && wc.navigationHistory.canGoForward(),
      zoom: live(wc) ? Math.round(wc.getZoomFactor() * 100) : 100, starred: bookmarks.some((b) => b.url === t.url),
      storeId: /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)\//.test(t.url) ? ext.storeId(t.url) : null, storeHas: ext.installed(ext.storeId(t.url)),
      host, adblock: adOn(t), engine: engineOf(t), perms: /^https?:/.test(t.url) ? perms.site(t.url, t.incognito) : null, permSet: perms.changed(t.url, t.incognito), secure: t.url.startsWith('https:'), ownCert: !!certOf(t.url), unsafe: /^http:/.test(t.url) || !!certOf(t.url) || !!(t.fail && t.fail.cert), near: local.isLocal(host) },
    ais: search.aiList(settings.engine), scamList: scam.state(), twitchExt: (twitchExt() || {}).name || null, installed: INSTALLED, drm: MEDIA ? mediaState : null, ownUpdates: INSTALLED && !STORE, updateNote, updateReady: ready && ready.name, updateSeen: fresh && fresh.name, version: OWN.version, accents: ACCENTS, accent: accentNow(), design: look.now() ? look.now().name : null, langs: tr.LANGS, translated: t ? t.translated || null : null, foreign: !!(t && t.foreign), marks: marks() ? bookmarks : [], tabsAt: settings.tabsAt, row: rowH(), media: !!w.media, mediaFollow: settings.mediaAt === 'follow', playing: playing(), engines: Object.entries(ENGINES).map(([k, v]) => [k, v[0]]),
    compact: !!settings.compact, peek: !!w.peek, find: w.find, incognito: w.incognito, max: w.win.isMaximized() || w.win.isFullScreen(),
    // Icons are bulky, so the extension list is only sent when it changed.
    ...(w.extSeen !== extVersion && w.ready ? (w.extSeen = extVersion, { extensions: ext.list(), scripts: ext.scripts() }) : {}), settings, blockedTotal,
    downloads: downloads.map(({ item, temp, ...d }) => d), vtKey: guard.hasKey(), permNames: Object.fromEntries(Object.entries(perms.LIST).map(([k, v]) => [k, v[0]])),
  };
}
const hostOf = (url) => { try { const u = new URL(url); return /^http/.test(u.protocol) ? u.hostname : null; } catch { return null; } };
// One blocker at a time: 'ublock' (the extension), 'pane' (built in) or 'off'.
// Extensions don't run in Incognito, so Zeepy's own one covers that.
const engineOf = (t) => (t.incognito && settings.adEngine === 'ublock' ? 'pane' : settings.adEngine);
const adOn = (t, url = t.url) => engineOf(t) === 'pane' && !settings.allowAds.includes(hostOf(url));

// ---------------------------------------------------------------- dragging tabs and windows together
let drag = null; // { w, tabId, torn, dx, dy, width, height }
let hint = null; // { w, ... } what would happen if the user let go now

function startDrag(w, { tab, from }) {
  if (drag || !tabs.has(tab) || !groupOf(w, tab)) return;
  const c = screen.getCursorScreenPoint();
  peek(w, false);
  raise(w, 'ghost', true); // so the see-through copy can be drawn over the page too
  drag = { source: w, w, tab, torn: false, from, start: c };
  if (from !== 'pane' && !groupOf(w, tab).root.kids && groupOf(w, tab).id !== w.active) activate(w, tab);
}

function moveDrag() {
  if (!drag) return;
  const c = screen.getCursorScreenPoint();
  if (!drag.torn) {
    const b = drag.w.win.getContentBounds();
    const x = c.x - b.x;
    const y = c.y - b.y;
    const alone = drag.w.groups.length === 1 && !drag.w.groups[0].root.kids;
    const inStrip = within(stripRect(drag.w), x, y, 16);
    if (drag.from === 'pane' ? Math.hypot(c.x - drag.start.x, c.y - drag.start.y) < 24 : inStrip && !alone) {
      if (drag.from !== 'pane') reorder(drag.w, drag.tab, stripRect(drag.w).tall ? y : x);
      return;
    }
    tear(c, alone);
  }
  const { win } = drag.w;
  if (win.isDestroyed()) { drag = null; setHint(null); return; }
  // Width and height are passed every time: on scaled Windows displays setPosition slowly grows the window.
  win.setBounds({ x: Math.round(c.x - drag.dx), y: Math.round(c.y - drag.dy), width: drag.width, height: drag.height });
  setHint(dropAt(drag.w, false));
}

// Blend a window between see-through and solid. (Linux ignores window opacity.)
const fades = new WeakMap();
function fade(win, from, to) {
  clearInterval(fades.get(win));
  let i = 0;
  if (!win.isDestroyed()) win.setOpacity(from);
  const id = setInterval(() => {
    i++;
    if (win.isDestroyed()) { clearInterval(id); return; }
    const k = 1 - (1 - i / 9) ** 2;
    win.setOpacity(i >= 9 ? to : from + (to - from) * k);
    if (i >= 9) clearInterval(id);
  }, 16);
  fades.set(win, id);
}
function tear(c, alone) {
  const from = drag.w;
  drag.torn = true;
  if (alone) {
    // The only tab: the window itself follows the mouse.
    const was = from.win.getBounds();
    if (from.win.isMaximized()) from.win.unmaximize();
    const now = from.win.getNormalBounds();
    drag.width = now.width;
    drag.height = now.height;
    drag.dx = clamp(Math.round(((drag.start.x - was.x) / was.width) * now.width), 20, now.width - 20);
    if (settings.tabsAt === 'right') drag.dx = now.width - (was.x + was.width - drag.start.x);
    drag.dy = settings.tabsAt === 'bottom' ? now.height - (was.y + was.height - drag.start.y) : clamp(drag.start.y - was.y, 8, now.height - 20);
  } else {
    const b = from.win.getBounds();
    drag.width = clamp(Math.round(b.width * 0.6), 560, 1100);
    drag.height = clamp(Math.round(b.height * 0.7), 420, 800);
    drag.dx = 110;
    drag.dy = 22;
    const tab = tabs.get(drag.tab);
    const w = makeWindow({ bounds: { x: c.x - drag.dx, y: c.y - drag.dy, width: drag.width, height: drag.height }, incognito: from.incognito, show: false });
    detach(from, drag.tab);
    w.groups = [{ id: nextId++, root: L.leaf(tab.id), focus: tab.id }];
    w.active = w.groups[0].id;
    layout(w);
    layout(from);
    drag.w = w;
    w.win.showInactive(); // the mouse still belongs to the first window
    w.win.moveTop();
  }
  toUi(from, 'torn');
  raise(from, 'ghost', false);
  fade(drag.w.win, alone ? 1 : 0.2, 0.68);
}

function endDrag() {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (!d.source.win.isDestroyed()) raise(d.source, 'ghost', false);
  const hit = d.torn ? dropAt(d.w, false) : null;
  setHint(null);
  if (!d.torn || d.w.win.isDestroyed()) return;
  fade(d.w.win, 0.68, 1);
  if (hit) dock(d.w, hit);
  else { d.w.win.focus(); focusPage(d.w); saveSession(); }
}

function reorder(w, id, x) {
  const g = groupOf(w, id);
  const mids = middles(w, w.groups.filter((o) => o !== g));
  const to = mids.filter((m) => m < x).length;
  if (w.groups.indexOf(g) === to) return;
  w.groups.splice(w.groups.indexOf(g), 1);
  w.groups.splice(to, 0, g);
  push(w);
  saveSession();
}

// What is under the mouse for the window `d` being dragged. `native` means the title bar was
// used, where the target areas are smaller so that ordinary moves don't join by accident.
function dropAt(d, native) {
  const c = screen.getCursorScreenPoint();
  const area = screen.getDisplayNearestPoint(c).workArea;
  // At the very edge of the screen, Windows Snap wins.
  if (native && (c.x <= area.x + 2 || c.x >= area.x + area.width - 3 || c.y <= area.y + 2)) return null;
  const others = windows.filter((w) => w !== d && w.incognito === d.incognito && !w.win.isDestroyed() && w.win.isVisible() && !w.win.isMinimized());
  for (const w of others) {
    const b = w.win.getContentBounds();
    const x = c.x - b.x;
    const y = c.y - b.y;
    if (x < 0 || y < 0 || x >= b.width || y >= b.height) continue;
    const strip = stripRect(w);
    if (within(strip, x, y)) {
      const index = middles(w, w.groups).filter((v) => v < (strip.tall ? y : x)).length;
      const before = w.groups[index] && w.tabRects.find((t) => t.id === L.leaves(w.groups[index].root)[0]);
      const end = w.tabRects[w.tabRects.length - 1] || { x: 8, y: strip.y, w: 0, h: 0 };
      return { w, kind: 'strip', index, rect: strip.tall ? { x: strip.x + 6, y: before ? before.y - 2 : end.y + end.h, w: strip.w - 12, h: 3 }
        : { x: before ? before.x - 2 : end.x + end.w, y: strip.y + 6, w: 3, h: STRIP - 10 } };
    }
    const all = contentRect(w);
    if (!within(all, x, y)) return null;
    const many = w.panes.length > 1;
    let box = all;
    let target = null;
    // Where the panes meet: the tab goes in the middle of them.
    if (many && Math.abs(x - all.x - all.w / 2) < Math.max(60, all.w * 0.08) && Math.abs(y - all.y - all.h / 2) < Math.max(60, all.h * 0.12)) {
      const ghost = L.insertCentre(activeGroup(w).root, L.leaf(-1));
      const p = L.compute(ghost, w.inner).panes.find((q) => q.tab === -1);
      return { w, kind: 'inside', side: 'centre', target: null, rect: { x: p.x, y: p.y, w: p.w, h: p.h } };
    }
    const nearEdge = Math.min(x - all.x, all.x + all.w - x, all.y + all.h - y) < 36;
    if (many && !nearEdge) {
      const p = w.panes.find((q) => x >= q.x && x < q.x + q.w + L.GAP && y >= q.y && y < q.y + q.h + L.GAP);
      if (p) { box = p; target = p.tab; }
    }
    const dist = { left: (x - box.x) / box.w, right: (box.x + box.w - x) / box.w, top: (y - box.y) / box.h, bottom: (box.y + box.h - y) / box.h };
    const side = Object.keys(dist).sort((p, q) => dist[p] - dist[q])[0];
    if (dist[side] > (native ? 0.14 : 0.32)) return null;
    return { w, kind: 'inside', side, target, rect: half(box, side) };
  }
  // Put beside another window: mouse just outside its edge, or the two edges touching.
  const db = d.win.getBounds();
  const near = native ? 24 : 48;
  for (const w of others) {
    if (w.win.isMaximized() || w.win.isFullScreen()) continue;
    const b = w.win.getBounds();
    const mouseY = c.y > b.y && c.y < b.y + b.height;
    const overlap = Math.min(b.y + b.height, db.y + db.height) - Math.max(b.y, db.y) > Math.min(b.height, db.height) * 0.4;
    let side = null;
    if ((mouseY && c.x >= b.x + b.width && c.x < b.x + b.width + 60) || (overlap && Math.abs(db.x - (b.x + b.width)) < near)) side = 'right';
    else if ((mouseY && c.x < b.x && c.x > b.x - 60) || (overlap && Math.abs(db.x + db.width - b.x) < near)) side = 'left';
    if (side) return { w, kind: 'beside', side, target: null, rect: half(contentRect(w), side) };
  }
  return null;
}
function half(r, side) {
  const o = { x: r.x, y: r.y, w: r.w, h: r.h };
  if (side === 'left' || side === 'right') { o.w = r.w / 2; if (side === 'right') o.x += r.w / 2; }
  else { o.h = r.h / 2; if (side === 'bottom') o.y += r.h / 2; }
  return o;
}
function setHint(h) {
  if (hint && (!h || h.w !== hint.w)) { toUi(hint.w, 'hint', null); raise(hint.w, 'hint', false); }
  if (h) { raise(h.w, 'hint', true); toUi(h.w, 'hint', { rect: h.rect, kind: h.kind }); }
  hint = h;
}

// Join window `d` into another one.
function dock(d, hit) {
  const w = hit.w;
  if (d.win.isDestroyed() || w.win.isDestroyed() || d === w) return;
  const lead = activeGroup(d);
  const rest = d.groups.filter((g) => g !== lead);
  const mine = d.groups;
  for (const g of mine) for (const id of L.leaves(g.root)) {
    const t = tabs.get(id);
    if (t.view) d.win.contentView.removeChildView(t.view);
    t.placed = null;
  }
  d.groups = [];
  if (hit.kind === 'strip') {
    // Dropped between two tabs of one group, it joins them.
    const [p, n] = [w.groups[hit.index - 1], w.groups[hit.index]];
    for (const g of mine) { delete g.set; if (p && n && p.set && p.set === n.set) g.set = p.set; }
    w.groups.splice(hit.index, 0, ...mine);
    w.active = lead.id;
  } else {
    if (hit.kind === 'beside') {
      const b = w.win.getBounds();
      const extra = d.win.getBounds().width;
      w.win.setBounds(fit({ x: hit.side === 'left' ? b.x - extra : b.x, y: b.y, width: b.width + extra, height: b.height }));
    }
    const g = activeGroup(w);
    g.root = hit.side === 'centre' ? L.insertCentre(g.root, lead.root) : L.insert(g.root, hit.target, hit.side, lead.root);
    g.focus = lead.focus;
    w.groups.push(...rest);
  }
  layout(w);
  d.win.destroy();
  w.win.focus();
  focusPage(w);
}

// A split with an empty side: put the picked tab there instead of leaving the split.
function fill(w, id) {
  const g = activeGroup(w);
  const from = groupOf(w, id);
  const blanks = L.leaves(g.root).filter((x) => isNewTab(tabs.get(x).url));
  if (!g.root.kids || !blanks.length || from === g || from.root.kids) { activate(w, id); return; }
  const blank = blanks.includes(g.focus) ? g.focus : blanks[0];
  detach(w, id);
  w.active = g.id;
  const swap = (n) => (L.isLeaf(n) ? L.leaf(n.tab === blank ? id : n.tab) : { ...n, kids: n.kids.map(swap) });
  g.root = swap(g.root);
  g.focus = id;
  const old = tabs.get(blank);
  if (old.view) w.win.contentView.removeChildView(old.view);
  destroyTab(old);
  layout(w);
  focusPage(w);
}
// Leaving a split that still has empty sides closes those sides, so half splits don't pile up.
function tidySplits(w) {
  for (const g of w.groups) {
    if (g.id === w.active || !g.root.kids) continue;
    const ids = L.leaves(g.root);
    const blanks = ids.filter((x) => isNewTab(tabs.get(x).url));
    for (const id of blanks.length === ids.length ? blanks.slice(1) : blanks) { const t = tabs.get(id); g.root = L.remove(g.root, id); if (t.view) w.win.contentView.removeChildView(t.view); destroyTab(t); }
    if (!L.leaves(g.root).includes(g.focus)) g.focus = L.leaves(g.root)[0];
  }
}
function popOut(w, id) {
  const g = groupOf(w, id);
  if (!g || (w.groups.length === 1 && !g.root.kids)) return;
  const b = w.win.getBounds();
  const n = makeWindow({ incognito: w.incognito, show: false, bounds: fit({ x: b.x + 60, y: b.y + 60, width: clamp(Math.round(b.width * 0.7), 560, 1200), height: clamp(Math.round(b.height * 0.8), 420, 900) }) });
  detach(w, id);
  n.groups = [{ id: nextId++, root: L.leaf(id), focus: id }];
  n.active = n.groups[0].id;
  layout(w);
  layout(n);
  n.win.show();
}

function preset(w, name) {
  const p = Object.hasOwn(L.PRESETS, name) && L.PRESETS[name];
  if (!p) return;
  const g = activeGroup(w);
  // Only this tab's own pages. Empty sides show a list of tabs to pick from, so another
  // split screen never loses a page to this one.
  const order = [g.focus, ...L.leaves(g.root).filter((i) => i !== g.focus)];
  const use = order.slice(0, p.slots);
  while (use.length < p.slots) use.push(makeTab(NEWTAB, w.incognito).id);
  const spare = L.leaves(g.root).filter((i) => !use.includes(i));
  g.root = p.make(use);
  g.focus = use[0];
  w.groups.splice(w.groups.indexOf(g) + 1, 0, ...spare.map((id) => ({ id: nextId++, root: L.leaf(id), focus: id })));
  layout(w);
}
function unsplit(w) {
  const g = activeGroup(w);
  const others = L.leaves(g.root).filter((i) => i !== g.focus);
  g.root = L.leaf(g.focus);
  w.groups.splice(w.groups.indexOf(g) + 1, 0, ...others.map((id) => ({ id: nextId++, root: L.leaf(id), focus: id })));
  layout(w);
}

let sizing = null;
function sizeStart(w, i) {
  const d = w.dividers[i];
  if (!d) return;
  const c = screen.getCursorScreenPoint();
  sizing = { w, dir: d.dir, set: L.coupled(w.dividers, d), off: (d.dir === 'row' ? c.x : c.y) - d.pos, group: activeGroup(w) };
  raise(w, 'size', true);
}
function sizeMove() {
  if (!sizing || sizing.w.win.isDestroyed()) return;
  const { w, dir, set, off, group } = sizing;
  const c = screen.getCursorScreenPoint();
  for (const s of set) L.moveDivider(group.root, w.inner, s.path, s.index, (dir === 'row' ? c.x : c.y) - off);
  layout(w);
}
function sizeEnd() { if (sizing) { const { w } = sizing; sizing = null; raise(w, 'size', false); } }

// ---------------------------------------------------------------- keyboard and menus
function shortcut(w, i) {
  if (i.type !== 'keyDown') return false;
  const k = i.key.toLowerCase();
  const mod = i.control || i.meta;
  const t = activeTab(w);
  const wc = t && t.view && t.view.webContents;
  const go = (fn) => { fn(); return true; };
  if (mod && i.shift) {
    if (k === 'a') return go(() => { w.ui.webContents.focus(); toUi(w, 'find-tabs'); });
    if (k === 't') return go(() => closed.length && openTab(w, closed.pop()));
    if (k === 'n') return go(() => newWindow(true));
    if (k === 'l') return go(() => toUi(w, 'menu', 'layouts'));
    if (k === 'b') return go(() => commands.setting(w, { key: 'compact', value: !settings.compact }));
    if (k === 'e') return go(() => toUi(w, 'menu', 'extensions'));
    if (k === 'delete') return go(() => toUi(w, 'menu', 'clear'));
    if (k === 'tab') return go(() => step(w, -1));
    if (k === 'i') return go(() => wc && wc.toggleDevTools());
    if (k === 'r') return go(() => wc && wc.reloadIgnoringCache());
    if (k === '+') return go(() => zoom(w, 1));
    return false;
  }
  if (mod && !i.alt) {
    if (k === 't') return go(() => openTab(w, NEWTAB));
    if (k === 'w') return go(() => t && closeTab(t.id));
    if (k === 'n') return go(() => newWindow(false));
    if (k === 'l') return go(() => focusAddress(w));
    if (k === 'r') return go(() => wc && wc.reload());
    if (k === 'f') return go(() => showFind(w, true));
    if (k === 'h') return go(() => toUi(w, 'menu', 'history'));
    if (k === 'm') return go(() => commands.media(w));
    if (k === 'j') return go(() => toUi(w, 'menu', 'downloads'));
    if (k === 'd') return go(() => star(w));
    if (k === 'p') return go(() => wc && wc.print());
    if (k === 'tab') return go(() => step(w, 1));
    if (k === '=' || k === '+') return go(() => zoom(w, 1));
    if (k === '-') return go(() => zoom(w, -1));
    if (k === '0') return go(() => zoom(w, 0));
    if (/^[1-9]$/.test(k)) return go(() => { const all = w.groups; const g = k === '9' ? all[all.length - 1] : all[k - 1]; if (g) activate(w, g.focus); });
  }
  if (i.alt && !mod) {
    if (k === 'arrowleft') return go(() => wc && wc.navigationHistory.goBack());
    if (k === 'arrowright') return go(() => wc && wc.navigationHistory.goForward());
  }
  if (k === 'f5') return go(() => wc && wc.reload());
  if (k === 'f11') return go(() => { const t = activeTab(w); if (t && t.fills && !w.htmlFull) commands.whole(w); else w.win.setFullScreen(!w.win.isFullScreen()); });
  if (k === 'escape') { const t = activeTab(w); if (t && t.view && (t.fills || w.htmlFull === t.id)) { t.view.webContents.executeJavaScript('document.exitFullscreen&&document.exitFullscreen().catch(()=>{})', true).catch(() => {}); return true; } }
  if (k === 'f12') return go(() => wc && wc.toggleDevTools());
  if (k === 'escape' && w.find) return go(() => showFind(w, false));
  return false;
}
function step(w, by) {
  const i = w.groups.indexOf(activeGroup(w));
  activate(w, w.groups[(i + by + w.groups.length) % w.groups.length].focus);
}
function zoom(w, dir) {
  const t = activeTab(w);
  if (!t || !t.view) return;
  const wc = t.view.webContents;
  wc.setZoomLevel(dir === 0 ? 0 : clamp(wc.getZoomLevel() + dir * 0.5, -5, 6));
  push(w);
}
function showFind(w, on) {
  w.find = on;
  const t = activeTab(w);
  if (!on && t && t.view) t.view.webContents.stopFindInPage('clearSelection');
  layout(w);
  if (on) { w.ui.webContents.focus(); setTimeout(() => toUi(w, 'focus-find'), 30); } else focusPage(w);
}
function star(w) {
  const t = activeTab(w);
  if (!t || isNewTab(t.url)) return;
  const i = bookmarks.findIndex((b) => b.url === t.url);
  if (i >= 0) bookmarks.splice(i, 1); else bookmarks.push({ url: t.url, title: t.title, icon: t.icon });
  store.save('bookmarks', bookmarks);
  windows.forEach(layout);
}

function markMenu(w, url) {
  const b = bookmarks.find((x) => x.url === url);
  const i = bookmarks.indexOf(b);
  const save = () => { store.save('bookmarks', bookmarks); windows.forEach(layout); };
  Menu.buildFromTemplate([
    ...(b ? [{ label: 'Open', click: () => navigate(w, url) }, { label: 'Open in new tab', click: () => openTab(w, url) },
      { label: 'Open in split screen', click: () => splitWith(w, activeTab(w).id, url) }, { type: 'separator' },
      { label: 'Move left', enabled: i > 0, click: () => { bookmarks.splice(i - 1, 0, ...bookmarks.splice(i, 1)); save(); } },
      { label: 'Move right', enabled: i < bookmarks.length - 1, click: () => { bookmarks.splice(i + 1, 0, ...bookmarks.splice(i, 1)); save(); } },
      { label: 'Remove', click: () => { bookmarks.splice(i, 1); save(); } }, { type: 'separator' }] : []),
    { label: 'Hide bookmarks bar', click: () => commands.setting(w, { key: 'marks', value: false }) },
  ]).popup({ window: w.win });
}
function contextMenu(tab, p) {
  const w = winOf(tab);
  const wc = tab.view.webContents;
  if (!w) return;
  const m = [];
  const web = /^https?:/.test(p.linkURL);
  if (web) {
    m.push({ label: 'Open link in new tab', click: () => openTab(w, p.linkURL, true, w.groups.indexOf(groupOf(w, tab.id)) + 1) },
      { label: 'Open link in split screen', click: () => splitWith(w, tab.id, p.linkURL) },
      { label: 'Open link in my usual browser', click: () => openOut(w, p.linkURL) },
      { label: 'Open link in new window', click: () => { if (goesOut(p.linkURL)) openOut(w, p.linkURL); else openTab(makeWindow({ incognito: w.incognito }), p.linkURL); } },
      { label: 'Copy link', click: () => clipboard.writeText(p.linkURL) }, { type: 'separator' });
  }
  if (p.mediaType === 'image') m.push({ label: 'Save image', click: () => { tab.ownDownload = p.srcURL; wc.downloadURL(p.srcURL); } }, { label: 'Copy image', click: () => wc.copyImageAt(p.x, p.y) }, { type: 'separator' });
  if (p.isEditable) m.push({ role: 'undo' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }, { type: 'separator' });
  else if (p.selectionText) m.push({ role: 'copy' }, { label: `Search for "${p.selectionText.trim().slice(0, 24)}"`, click: () => openTab(w, searchUrl(p.selectionText.trim())) }, { type: 'separator' });
  if (/^https?:/.test(tab.url)) m.push({ label: tab.translated ? 'Show original page' : `Translate page to ${tr.LANGS[settings.lang]}`, click: () => (tab.translated ? showOriginal : startTranslate)(tab) }, { type: 'separator' });
  m.push({ label: 'Back', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
    { label: 'Forward', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
    { label: 'Reload', click: () => wc.reload() }, { type: 'separator' },
    ...(settings.darkSites === 'force' && nativeTheme.shouldUseDarkColors && /^https?:/.test(tab.url) && !adblock.youtube(tab.url) && !dark.searchSite(tab.url) ? [{ label: 'Force dark on this site', type: 'checkbox', checked: !spared(tab.url), click: () => { const h = hostOf(tab.url); const at = settings.lightSites.indexOf(h); if (at >= 0) settings.lightSites.splice(at, 1); else settings.lightSites.push(h); store.save('settings', settings); redoDark(); } }, { type: 'separator' }] : []),
    { label: 'Inspect', click: () => wc.inspectElement(p.x, p.y) });
  Menu.buildFromTemplate(m).popup({ window: w.win });
}
function splitWith(w, id, url) {
  if (goesOut(url)) { openOut(w, url); return; }
  const t = makeTab(url, w.incognito);
  const g = groupOf(w, id);
  g.root = L.insert(g.root, id, 'right', L.leaf(t.id));
  g.focus = t.id;
  layout(w);
  focusPage(w);
}
function tabMenu(w, id) {
  const t = tabs.get(id);
  const g = groupOf(w, id);
  if (!t || !g) return;
  const at = activeTab(w);
  Menu.buildFromTemplate([
    { label: 'New tab to the right', click: () => openTab(w, NEWTAB, false, w.groups.indexOf(g) + 1) },
    { label: 'Move to new window', enabled: w.groups.length > 1 || !!g.root.kids, click: () => popOut(w, id) },
    { label: 'Split with current tab', enabled: g.id !== w.active, click: () => {
      detach(w, id); t.placed = null;
      const a = activeGroup(w); a.root = L.insert(a.root, at.id, 'right', L.leaf(id)); a.focus = id; layout(w);
    } },
    { label: 'Undo split', visible: !!g.root.kids, click: () => { w.active = g.id; unsplit(w); } },
    { label: 'Add to group', submenu: [{ label: 'New group', click: () => { const s = makeSet(w, '', [g]); toUi(w, 'set-name', s); } }, ...w.sets.filter((s) => s.id !== g.set).map((s) => ({ label: s.name || 'Unnamed group', click: () => { w.groups = w.groups.filter((x) => x !== g); g.set = s.id; const last = w.groups.findLastIndex((x) => x.set === s.id); w.groups.splice(last + 1, 0, g); layout(w); } }))] },
    ...(g.set ? [{ label: 'Take out of group', click: () => { const last = w.groups.findLastIndex((x) => x.set === g.set); w.groups = w.groups.filter((x) => x !== g); delete g.set; w.groups.splice(last, 0, g); layout(w); } }] : []),
    { type: 'separator' },
    { label: 'Reload', click: () => t.view && t.view.webContents.reload() },
    { label: 'Duplicate', click: () => openTab(w, t.url, false, w.groups.indexOf(g) + 1) },
    ...(groupOf(w, t.id) !== activeGroup(w) && activeGroup(w).root.kids && !groupOf(w, t.id).root.kids ? [{ label: 'Put in the centre of this split', click: () => commands['to-centre'](w, t.id) }] : []),
    ...(/^https?:/.test(t.url) && !settings.links.some((x) => x.url === t.url) ? [{ label: 'Add to shortcuts', click: () => { settings.links = cleanLinks([...settings.links, { url: t.url, name: t.title }]); store.save('settings', settings); getIcons(); tellNewTabs(); toUi(w, 'toast', 'Added to your new tab page'); } }] : []),
    { label: t.hid ? 'Show tab' : 'Hide tab', click: () => commands['hide-tab'](w, t.id) },
    { label: t.muted ? 'Unmute tab' : 'Mute tab', click: () => mute(w, t) },
    { type: 'separator' },
    { label: 'Close', click: () => closeTab(id) },
    { label: 'Close other tabs', enabled: w.groups.length > 1, click: () => {
      for (const o of [...w.groups]) if (o !== g) L.leaves(o.root).forEach(closeTab);
    } },
  ]).popup({ window: w.win });
}
function mute(w, t) { t.muted = !t.muted; if (t.view) t.view.webContents.setAudioMuted(t.muted || !!t.adPlaying); push(w); }

const popups = new Map(); // webContents id -> { pop, w, size }
const readExtCode = () => ['shim.js', 'ext-page.js'].map((f) => require('fs').readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
let extCode = null;
function openSettings(w, e) {
  if (!e || !e.enabled || !e.id) return;
  if (!e.options) { toUi(w, 'toast', `${e.name} has no settings page`); return; }
  const url = `chrome-extension://${e.id}/${e.options.replace(/^\//, '')}`;
  const already = [...tabs.values()].find((t) => t.url.split('#')[0] === url && winOf(t) === w);
  if (already) activate(w, already.id); else openTab(w, url);
}
function openPopup(w, p, x) {
  const e = ext.list().find((q) => q.path === p);
  if (!e || !e.id || !e.enabled) return;
  if (!e.popup) { openSettings(w, e); return; }
  const b = w.win.getContentBounds();
  const pop = new BrowserWindow({ parent: w.win, frame: false, resizable: false, skipTaskbar: true, show: false, backgroundColor: '#ffffff', width: 800, height: 600,
    webPreferences: { sandbox: true, contextIsolation: true, preload: path.join(__dirname, 'preload-tab.js') } });
  const { id } = pop.webContents;
  popups.set(id, { pop, w, size: ({ w: pw, h: ph }) => {
    if (pop.isDestroyed()) return;
    const width = clamp(pw, 160, 800);
    const height = clamp(ph, 60, 600);
    const y = settings.tabsAt === 'bottom' ? b.y + b.height - STRIP - (bar() ? BAR : 0) - height : b.y + rowH() + (bar() ? BAR : 0);
    pop.setBounds(fit({ x: Math.round(b.x + x - width), y, width, height }));
    if (!pop.isVisible()) pop.show();
  } });
  pop.on('closed', () => popups.delete(id));
  pop.on('blur', () => { if (!pop.isDestroyed() && !pop.webContents.isDevToolsOpened()) pop.close(); });
  pop.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?|chrome-extension):/.test(url)) openTab(w, url); return { action: 'deny' }; });
  pop.loadURL(`chrome-extension://${e.id}/${e.popup.replace(/^\//, '')}`).catch(() => { if (!pop.isDestroyed()) pop.close(); toUi(w, 'toast', `${e.name} could not open its menu`); });
  // Some popups stay empty for a moment. Show the window anyway.
  setTimeout(() => { const q = popups.get(id); if (q && !pop.isDestroyed() && !pop.isVisible()) q.size({ w: 320, h: 400 }); }, 1500);
}
const extOf = (e) => { try { const u = new URL(e.senderFrame.url); return u.protocol === 'chrome-extension:' ? ext.list().find((x) => x.id === u.hostname) : null; } catch { return null; } };
ipcMain.on('ext-page-code', (e) => { extCode = extCode || readExtCode(); e.returnValue = { code: extCode, popup: popups.has(e.sender.id) }; });
ipcMain.on('ext-size', (e, s) => { const q = popups.get(e.sender.id); if (q && s && s.w > 0 && s.h > 0) q.size({ w: Number(s.w), h: Number(s.h) }); });
ipcMain.handle('ext-page', (e, cmd, arg) => {
  const from = extOf(e);
  const q = popups.get(e.sender.id);
  const t = q ? null : tabOf(e);
  const w = q ? q.w : t && winOf(t);
  if (!from || !w || w.win.isDestroyed()) return null;
  if (cmd === 'active') { const a = activeTab(w); return a && a.view ? a.view.webContents.id : null; }
  if (cmd === 'settings') openSettings(w, from);
  if (cmd === 'open' && /^(https?|chrome-extension):/.test(String(arg))) openTab(w, String(arg));
  if (q && !q.pop.isDestroyed()) setTimeout(() => { if (!q.pop.isDestroyed()) q.pop.close(); }, 50);
  return true;
});
function extMenu(w, p) {
  const e = ext.list().find((x) => x.path === p);
  if (!e) return;
  Menu.buildFromTemplate([
    { label: e.name, enabled: false }, { type: 'separator' },
    { label: 'Settings', enabled: !!e.options, click: () => openSettings(w, e) },
    { label: 'Hide from toolbar', click: () => ext.pin(p) },
    { label: 'Turn off', click: () => tell(w, ext.toggle(p)) }, { type: 'separator' },
    { label: 'All extensions', click: () => toUi(w, 'menu', 'extensions') },
  ]).popup({ window: w.win });
}

// ---------------------------------------------------------------- messages from the interface
const commands = {
  design: (w) => {
    const g = w.groups.find((x) => L.leaves(x.root).some((id) => isDesign(tabs.get(id).url)));
    if (g) activate(w, L.leaves(g.root).find((id) => isDesign(tabs.get(id).url))); else openTab(w, DESIGN);
  },
  nothing: () => {},
  'set-fold': (w, id) => { const s = w.sets.find((x) => x.id === id); if (s) shutSet(w, s, !s.shut); },
  'set-menu': (w, id) => setMenu(w, id),
  'set-name': (w, { id, name }) => { const s = w.sets.find((x) => x.id === id); if (s) { s.name = String(name).replace(/\s+/g, ' ').trim().slice(0, 24); push(w); saveSession(); } },
  // Every open tab in every window of the same kind, for the search list.
  'tab-list': (w) => toUi(w, 'tab-list', windows.filter((x) => x.incognito === w.incognito).flatMap((x) => x.groups.flatMap((g) => L.leaves(g.root).map((id) => { const t = tabs.get(id); const s = setOf(x, g); return { id, here: x === w, on: x === w && g.id === x.active, title: t.hid ? 'Hidden tab' : isNewTab(t.url) ? 'New Tab' : isDesign(t.url) ? 'Design' : t.title, site: t.hid || isOwn(t.url) ? '' : (hostOf(t.url) || '').replace(/^www\./, ''), url: t.hid || isOwn(t.url) ? '' : t.url, icon: t.hid || isOwn(t.url) ? null : t.icon, set: s ? { name: s.name || 'Unnamed group', colour: s.colour } : null, audible: t.audible }; })))),
  'go-tab': (w, id) => { const x = tabs.get(id) && winOf(tabs.get(id)); if (!x) return; if (x.win.isMinimized()) x.win.restore(); x.win.focus(); activate(x, id); },
  'close-blank': (w) => { const g = w.groups.filter((x) => x.id !== w.active && !x.root.kids && isNewTab(tabs.get(x.focus).url)); for (const x of g) closeTab(x.focus); commands['tab-list'](w); },
  'group-sites': (w) => {
    const by = new Map();
    for (const g of w.groups) { const t = tabs.get(g.focus); const h = !g.set && !g.root.kids && !isOwn(t.url) && !t.hid && hostOf(t.url); if (h) { const k = h.replace(/^(www|m)\./, ''); by.set(k, [...(by.get(k) || []), g]); } }
    let n = 0;
    for (const [k, list] of by) if (list.length > 1) { makeSet(w, (k.split('.').slice(0, -1).filter((x) => !['com', 'co', 'edu', 'gov', 'org', 'net', 'ac'].includes(x)).at(-1) || k).replace(/^./, (c) => c.toUpperCase()), list); n++; }
    toUi(w, 'toast', n ? `Made ${n} group${n > 1 ? 's' : ''}` : 'No two loose tabs are from the same site');
    commands['tab-list'](w);
  },
  broken: () => { if (onTrial()) designFailed('That design did not work'); },
  'design-back': (w) => {
    if (!steady.last(designNow())) { toUi(w, 'toast', 'There is no earlier design'); return; }
    if (!steady.onTrial()) steady.passed(designNow());
    putDesign(steady.back(designNow()));
    steadyOn = false; wear(look.now()); steadyOn = true; sendCursor(); tellNewTabs();
    steady.passed(designNow());
    toUi(w, 'toast', 'Your earlier design is back');
  },
  'design-normal': (w) => { putDesign(null); wear(null); sendCursor(); tellNewTabs(); toUi(w, 'toast', { text: 'Back to the normal look', button: 'Undo', cmd: 'design-back' }); },
  'use-offered': async (w) => {
    const t = activeTab(w);
    const src = t && share.source(t.url.split('#')[0]);
    try { await takeText(w, src && src.kind !== 'page' ? t.url.split('#')[0] : w.offered); } catch { try { await takeText(w, w.offered); } catch (x) { toUi(w, 'toast', x.message); } }
  },
  'look-undo': (w) => {
    if (!before) return;
    const b = before; before = null;
    Object.assign(settings, { home: b.home, wall: b.wall, cursor: b.cursor });
    store.save('settings', settings); wear(b.look); sendCursor(); tidyWalls();
    toUi(w, 'toast', 'Your own design is back');
  },
  // The same from a tab's menu, without dragging.
  'to-centre': (w, id) => {
    const g = activeGroup(w);
    const from = groupOf(w, id);
    if (!from || from === g || from.root.kids) return;
    w.groups = w.groups.filter((x) => x !== from);
    g.root = L.insertCentre(g.root, from.root); g.focus = id;
    layout(w); saveSession();
  },
  'twitch-ext': (w) => tell(w, ext.addFromStore(TTV, w.win).then((r) => { for (const t of tabs.values()) if (t.view && /(^|\.)twitch\.tv$/.test(hostOf(t.url) || '')) t.view.webContents.reload(); return r; })),
  'media-off': (w) => clickedOff(w),
  // The button under side tabs brings the list back in its place there.
  'media-dock': (w) => { settings.mediaAt = 'follow'; showMini(w, true); placeMini(w); store.save('settings', settings); },
  // A hidden tab stays open but shows no name or icon. Hiding the one in use moves on to another.
  'hide-tab': (w, id) => {
    const t = tabs.get(id);
    const g = t && groupOf(w, id);
    if (!g) return;
    t.hid = !t.hid;
    if (t.hid && g.id === w.active) {
      const i = w.groups.indexOf(g);
      const next = [...w.groups.slice(i + 1), ...w.groups.slice(0, i).reverse()].find((x) => !L.leaves(x.root).some((n) => tabs.get(n).hid));
      if (next) activate(w, next.focus); else openTab(w, NEWTAB);
      if (!settings.hidTold) { settings.hidTold = true; store.save('settings', settings); toUi(w, 'toast', { text: 'Tab hidden. Double-click it to show it again.', button: 'OK', cmd: 'nothing' }); }
    }
    push(w); saveSession();
  },
  whole: (w) => { const t = (w.panes || []).map((p) => tabs.get(p.tab)).find((x) => x && x.fills); if (!t) return; w.htmlFull = t.id; w.win.setFullScreen(true); layout(w); },
  sug: (w, on) => raise(w, 'sug', !!on),
  'ask-ai': (w, text) => askAi(w, text),
  'cert-forget': (w) => { const t = activeTab(w); const k = t && certKey(t.url); if (!k) return; delete settings.certs[k]; passing.delete(k); store.save('settings', settings); toUi(w, 'toast', 'Forgotten. Zeepy asks again after you restart it.'); pushAll(); },
  // What Zeepy is using right now, asked for every two seconds while its page is open.
  usage: (w) => {
    const owners = new Map();
    const add = (wc, o) => { if (!live(wc)) return; const pid = wc.getOSProcessId(); if (!pid) return; const was = owners.get(pid); if (was && was.tab) { was.name = `${was.name}, ${o.name}`; } else owners.set(pid, o); };
    for (const x of windows) { add(x.ui.webContents, { key: 'pane', name: 'Zeepy itself' }); if (x.mini) add(x.mini.webContents, { key: 'mini', name: 'Now playing' }); }
    for (const t of tabs.values()) if (t.view) add(t.view.webContents, { key: `t${t.id}`, tab: t.id, name: isNewTab(t.url) ? 'New Tab' : isDesign(t.url) ? 'Design' : t.title });
    const shown = new Set(windows.flatMap((x) => (x.panes || []).map((q) => q.tab)));
    const u = speed.usage(owners);
    for (const x of u.list) if (x.tab) x.can = !shown.has(x.tab) && !isPlaying(tabs.get(x.tab));
    toUi(w, 'usage', { ...u, asleep: [...tabs.values()].filter((t) => !t.view).length });
  },
  'sleep-tab': (w, id) => { const t = tabs.get(id); const x = t && t.view && winOf(t); if (x && !(x.panes || []).some((q) => q.tab === id)) { sleep(t); push(x); } commands.usage(w); },
  'sleep-all': (w) => { const shown = new Set(windows.flatMap((x) => (x.panes || []).map((q) => q.tab))); for (const t of tabs.values()) if (t.view && !shown.has(t.id) && !isPlaying(t) && !t.typed) sleep(t); pushAll(); commands.usage(w); },
  'design-off': () => wear(null),
  'new-tab': (w) => openTab(w, NEWTAB),
  'new-window': () => newWindow(false),
  incognito: () => newWindow(true),
  activate: (w, id) => activate(w, id),
  fill: (w, id) => { if (groupOf(w, id)) fill(w, id); },
  close: (w, id) => closeTab(id),
  mute: (w, id) => tabs.has(id) && mute(w, tabs.get(id)),
  'tab-menu': (w, id) => tabMenu(w, id),
  go: (w, text) => navigate(w, text),
  open: (w, url) => openTab(w, toUrl(url)),
  back: (w) => { const t = activeTab(w); if (t.view) t.view.webContents.navigationHistory.goBack(); },
  forward: (w) => { const t = activeTab(w); if (t.view) t.view.webContents.navigationHistory.goForward(); },
  reload: (w) => { const t = activeTab(w); if (t.view) { if (t.loading) t.view.webContents.stop(); else { t.want = 'reload'; t.view.webContents.reload(); } } },
  star: (w) => star(w),
  answer: (w, { id, ok, ...more }) => answered(w, id, ok, more),
  'site-perm': (w, { what, value }) => { const t = activeTab(w); if (t) { perms.set(t.url, what, value, t.incognito); pushAll(); } },
  // Check any file on the PC. Its SHA-256 is worked out here, and the answer comes back in plain words.
  'check-file': async (w, file) => {
    if (!file) { const r = await dialog.showOpenDialog(w.win, { title: 'Pick a file to check', properties: ['openFile'] }); file = !r.canceled && r.filePaths[0]; }
    if (!file || !path.isAbsolute(String(file))) return;
    const name = path.basename(file);
    toUi(w, 'checked', { name, busy: true });
    try {
      if (fsx.statSync(file).isDirectory()) throw new Error('folder');
      const about = await guard.inspect(file);
      const v = await guard.verify(file, about.sha);
      if (guard.faking(name, about.type)) { v.state = 'bad'; v.bad.unshift(`It calls itself a ${path.extname(name).slice(1).toUpperCase()} file, but it is a ${about.type}`); }
      toUi(w, 'checked', { name, sha: about.sha, answer: guard.plain(v, name), bad: v.bad, good: v.good, failed: v.failed, vt: guard.hasKey() });
    } catch (e) { toUi(w, 'checked', { name, answer: { level: 'care', title: 'Could not be checked', text: e.message === 'folder' ? 'That is a folder. Pick one file.' : 'Zeepy could not read that file.' }, bad: [], good: [], failed: [] }); }
  },
  copy: (w, text) => { clipboard.writeText(String(text).slice(0, 5000)); toUi(w, 'toast', 'Copied'); },
  'vt-key': (w, key) => { try { toUi(w, 'toast', key === null ? (guard.forgetKey(), 'VirusTotal key removed') : guard.setKey(key) ? 'VirusTotal key saved' : 'That does not look like a VirusTotal key (64 letters and numbers)'); } catch (e) { toUi(w, 'toast', e.message); } pushAll(); },
  'passkey-allow': (w) => { if (keyTab) { keyTab.keyUntil = Date.now() + 60000; toUi(w, 'toast', 'Allowed for a minute. Try again on the site.'); } },
  'clip-clear': (w) => { clipboard.clear(); toUi(w, 'toast', 'Clipboard cleared'); },
  media: (w, on) => showMini(w, on === undefined ? !w.media : !!on),
  'mini-size': (w, h) => { w.miniH = clamp(Math.ceil(Number(h) || 60), 50, MINI_MAX); placeMini(w); },
  'mini-scale': (w, on) => {
    if (!w.mini) return;
    const c = screen.getCursorScreenPoint();
    if (on === 'start') { const b = w.mini.getBounds(); w.scale = { x: c.x, b, left: w.grip === 'left' }; return; }
    if (!w.scale) return;
    const { x, b, left } = w.scale;
    settings.mini = clamp(Math.round(b.width + (left ? x - c.x : c.x - x)), 300, 640);
    if (settings.mediaAt !== 'follow') {
      // Keep the far edge where it is.
      const r = miniRoom(w);
      const px = left ? b.x + b.width - r.width : b.x;
      settings.mediaAt = { fx: r.w ? clamp((px - r.x) / r.w, 0, 1) : 0, fy: r.h ? clamp((b.y - r.y) / r.h, 0, 1) : 0 };
    }
    placeMini(w);
    if (on === 'end') { w.scale = null; store.save('settings', settings); }
  },
  'mini-grab': (w) => { if (w.mini) { const c = screen.getCursorScreenPoint(); const b = w.mini.getBounds(); w.grab = { dx: c.x - b.x, dy: c.y - b.y }; } },
  'mini-let': (w) => { w.grab = null; },
  'mini-move': (w) => moveMini(w),
  'mini-drop': (w) => {
    moveMini(w); w.grab = null;
    // Dropped on the tab column: back under the tabs.
    const c = screen.getCursorScreenPoint(); const b = w.win.getContentBounds(); const x = c.x - b.x;
    if ((settings.tabsAt === 'left' && x >= 0 && x < TABS_W) || (settings.tabsAt === 'right' && x <= b.width && x > b.width - TABS_W)) { settings.mediaAt = 'follow'; placeMini(w); } store.save('settings', settings); pushAll(); },
  'media-act': (w, a) => mediaAct(w, a),
  moving: (w, on) => raise(w, 'tabbar', !!on),
  typing: (w, on) => { w.typing = !!on; },
  'reload-tab': (w, id) => { const t = tabs.get(id); if (t && t.view) t.view.webContents.reload(); },
  'open-out': (w) => { const t = activeTab(w); if (t) openOut(w, t.url, t); },
  'get-ublock': (w) => tell(w, setEngine(w, 'ublock')),
  'yt-report': (w) => { report(); toUi(w, 'toast', 'Report copied'); },
  'ads-off': (w, id) => { if (groupOf(w, id) && adOn(tabs.get(id))) { activate(w, id); commands['site-ads'](w); } },
  'ext-find': (w, text) => { if (ext.storeId(text.trim())) return tell(w, ext.addFromStore(text, w.win)); openTab(w, `https://chromewebstore.google.com/search/${encodeURIComponent(text.trim())}`); },
  rects: (w, r) => { w.tabRects = r; },
  menu: (w, open) => { raise(w, 'menu', !!open); if (open) w.ui.webContents.focus(); else focusPage(w); },
  'drag-start': (w, a) => startDrag(w, a),
  'drag-move': () => moveDrag(),
  'drag-end': () => endDrag(),
  'size-start': (w, i) => sizeStart(w, i),
  'size-move': () => sizeMove(),
  'size-end': () => sizeEnd(),
  'size-even': (w, i) => { const d = w.dividers[i]; if (d) { L.equalise(activeGroup(w).root, d.path); layout(w); } },
  'pop-out': (w, id) => popOut(w, id),
  preset: (w, name) => preset(w, name),
  unsplit: (w) => unsplit(w),
  zoom: (w, d) => zoom(w, d),
  fullscreen: (w) => w.win.setFullScreen(!w.win.isFullScreen()),
  print: (w) => { const t = activeTab(w); if (t.view) t.view.webContents.print(); },
  'update-now': () => { if (!ready) return; reopen = true; app.quit(); },
  'check-update': () => { if (INSTALLED && !STORE) lookForUpdate(true); },
  'media-restart': () => { app.relaunch(); app.quit(); },
  'whats-new': (w) => openTab(w, `https://github.com/${OWN.repo}/releases`),
  'get-update': (w) => { if (fresh) openTab(w, fresh.url); },
  'default-browser': () => { if (INSTALLED) shell.openExternal(STORE ? 'ms-settings:defaultapps' : 'ms-settings:defaultapps?registeredAppUser=Zeepy').catch(() => {}); },
  devtools: (w) => { const t = activeTab(w); if (t.view) t.view.webContents.toggleDevTools(); },
  'show-find': (w, on) => showFind(w, on),
  find: (w, { text, back, next }) => {
    const t = activeTab(w);
    if (!t.view) return;
    if (text) t.view.webContents.findInPage(text, { forward: !back, findNext: !next });
    else t.view.webContents.stopFindInPage('clearSelection');
  },
  min: (w) => w.win.minimize(),
  max: (w) => { if (w.win.isFullScreen()) w.win.setFullScreen(false); else if (w.win.isMaximized()) w.win.unmaximize(); else w.win.maximize(); },
  'close-window': (w) => w.win.close(),
  exit: () => app.quit(),
  history: (w, q) => {
    const s = String(q || '').toLowerCase();
    toUi(w, 'list', { kind: 'history', items: history.filter((h) => !s || h.url.toLowerCase().includes(s) || h.title.toLowerCase().includes(s)).slice(0, 200) });
  },
  translate: (w) => { const t = activeTab(w); if (t && t.view) (t.translated ? showOriginal : startTranslate)(t); },
  'clear-info': async (w) => toUi(w, 'clear-info', await clearInfo()),
  'site-list': async (w) => toUi(w, 'list', { kind: 'sites', items: await siteList() }),
  'site-remove': async (w, site) => {
    const s = session.defaultSession;
    for (const c of await s.cookies.get({})) if (siteOf(c.domain) === site) await s.cookies.remove(`http${c.secure ? 's' : ''}://${c.domain.replace(/^\./, '')}${c.path}`, c.name).catch(() => {});
    for (const h of new Set([site, `www.${site}`, ...history.map((x) => hostOf(x.url)).filter((x) => x && siteOf(x) === site)])) await s.clearStorageData({ origin: `https://${h}` });
    toUi(w, 'list', { kind: 'sites', items: await siteList() });
  },
  'history-remove': (w, { url, at }) => { history = history.filter((h) => !(h.url === url && h.at === at)); store.save('history', history); },
  'history-clear': (w) => { history = []; search.clear(); closed.length = 0; store.save('history', history); commands.history(w, ''); toUi(w, 'toast', 'History cleared'); },
  'downloads-clear': async (w, { id, files }) => {
    // Files only ever go to the Recycle Bin, so a wrong click can be undone.
    for (const d of downloads) if (d.state === 'held' && (id === undefined || d.id === id)) drop(d);
    const go = downloads.filter((d) => !['progressing', 'checking'].includes(d.state) && (id === undefined || d.id === id));
    let stuck = 0;
    for (const d of go) {
      if (files && d.state === 'completed') { try { await shell.trashItem(d.path); } catch { if (require('fs').existsSync(d.path)) { stuck++; continue; } } }
      downloads.splice(downloads.indexOf(d), 1);
    }
    if (stuck) toUi(w, 'toast', `${stuck} file${stuck > 1 ? 's are' : ' is'} in use and could not be moved`);
    pushAll();
  },
  bookmarks: (w) => toUi(w, 'list', { kind: 'bookmarks', items: bookmarks }),
  'bookmark-remove': (w, url) => { bookmarks = bookmarks.filter((b) => b.url !== url); store.save('bookmarks', bookmarks); toUi(w, 'list', { kind: 'bookmarks', items: bookmarks }); windows.forEach(layout); },
  'mark-menu': (w, url) => markMenu(w, url),
  clear: async (w, what) => {
    const s = session.defaultSession;
    const since = what.hours ? Date.now() - what.hours * 3600000 : 0;
    try {
      if (what.history) { search.clear(since); history = since ? history.filter((h) => h.at < since) : []; store.save('history', history); }
      if (what.closed) closed.length = 0;
      if (what.downloads) for (let i = downloads.length - 1; i >= 0; i--) if (!['progressing', 'checking', 'held'].includes(downloads[i].state) && downloads[i].at >= since) downloads.splice(i, 1);
      if (what.cache) { await s.clearCache(); await s.clearCodeCaches({}); tr.forget(); }
      if (what.cookies) { await s.clearStorageData(); await s.clearAuthCache(); await ext.restart(); }
      if (what.settings) { perms.clear(); settings.allowAds = []; store.save('settings', settings); }
      store.flush();
      toUi(w, 'toast', 'Browsing data deleted');
    } catch (e) { toUi(w, 'toast', `Some data could not be deleted: ${e.message}`); }
    pushAll();
  },
  setting: (w, { key, value }) => {
    if (key === 'adEngine' && ['ublock', 'pane', 'off'].includes(value)) { tell(w, setEngine(w, value)); return; }
    if (key === 'compact') setCompact(!!value);
    if (key === 'tabsAt' && ['top', 'left', 'right', 'bottom'].includes(value)) { settings.tabsAt = value; windows.forEach(layout); }
    if (key === 'theme' && ['dark', 'light', 'system'].includes(value)) { settings.theme = value; wear(null); }
    if (key === 'accent') setAccent(value);
    if (key === 'yt' && ['skip', 'strip', 'leave'].includes(value)) setYouTube(value);
    if (key === 'darkSites' && ['own', 'force', 'off'].includes(value)) { settings.darkSites = value; redoDark(); }
    if (key === 'updates' && ['auto', 'tell', 'off'].includes(value)) { settings.updates = value; if (value !== 'auto') { ready = null; fsx.rm(updateDir(), { recursive: true, force: true }, () => {}); } if (value !== 'off' && INSTALLED && !STORE) lookForUpdate(); }
    if (key === 'ytOut') settings.ytOut = !!value;
    if (key === 'keyAsk') settings.keyAsk = !!value;
    if (key === 'scams') { settings.scams = !!value; if (value) freshList(); }
    if (key === 'pwSave') settings.pwSave = !!value;
    if (key === 'pwHide') settings.pwHide = !!value;
    if (key === 'twitch') { settings.twitch = ['leave', 'ext'].includes(value) ? value : 'hide'; if (value === 'ext' && !twitchExt()) commands['twitch-ext'](w); for (const t of tabs.values()) if (t.view && /(^|\.)twitch\.tv$/.test(hostOf(t.url) || '')) t.view.webContents.reload(); }
    if (key === 'dns' && ['pc', 'cloudflare', 'google', 'quad9'].includes(value)) { settings.dns = value; setDns(); toUi(w, 'toast', 'DNS changed. Reload the page to use it.'); }
    if (key === 'lang' && Object.hasOwn(tr.LANGS, value)) settings.lang = value;
    if (key === 'autoTranslate') settings.autoTranslate = !!value;
    if (key === 'mediaFollow') setMiniFollow(w, !!value);
    if (key === 'marks') { settings.marks = !!value; windows.forEach(layout); }
    if (key === 'engine' && Object.hasOwn(ENGINES, value)) { settings.engine = value; tellNewTabs(); }
    if (key === 'restWhen' && ['away', 'monitor', 'never'].includes(value)) { settings.restWhen = value; rest(); }
    if (key === 'suggest') settings.suggest = !!value;
    if (key === 'ai' && (['auto', 'off'].includes(value) || Object.hasOwn(search.AIS, value))) { if (value === 'off' && settings.ai !== 'off') settings.aiWas = settings.ai; settings.ai = value; tellNewTabs(); }
    if (key === 'aiOn') { if (value) settings.ai = Object.hasOwn(search.AIS, settings.aiWas) ? settings.aiWas : 'auto'; else if (settings.ai !== 'off') { settings.aiWas = settings.ai; settings.ai = 'off'; } tellNewTabs(); }
    if (key === 'mode' && speed.MODES.includes(value)) { settings.mode = value; tellNewTabs(); sendCursor(); nap(); }
    if (key === 'sleep') settings.sleep = clamp(Number(value) || 0, 0, 120);
    if (key === 'restore') settings.restore = !!value;
    store.save('settings', settings);
    pushAll();
  },
  'site-ads': (w) => {
    const t = activeTab(w);
    const h = hostOf(t.url);
    if (!h) return;
    settings.allowAds = settings.allowAds.includes(h) ? settings.allowAds.filter((x) => x !== h) : [...settings.allowAds, h];
    store.save('settings', settings);
    t.view.webContents.reload();
    pushAll();
  },
  'ext-folder': (w) => tell(w, ext.addFolder(w.win)),
  'ext-store': (w, link) => tell(w, ext.addFromStore(link, w.win)),
  'ext-toggle': (w, p) => tell(w, ext.toggle(p)),
  'ext-pin': (w, p) => ext.pin(p),
  'ext-remove': (w, p) => tell(w, ext.remove(p)),
  'ext-settings': (w, p) => openSettings(w, ext.list().find((x) => x.path === p)),
  'ext-menu': (w, p) => extMenu(w, p),
  'ext-open': (w, { path: p, x }) => openPopup(w, p, x),
  'script-save': (w, s) => { ext.saveScript(s); toUi(w, 'toast', 'Script saved. Reload the page to run it.'); },
  'script-remove': (w, id) => ext.removeScript(id),
  'download-act': (w, { id, act }) => {
    const d = downloads.find((x) => x.id === id);
    if (!d) return;
    if (act === 'keep' && d.state === 'held') keep(d);
    if (act === 'discard' && d.state === 'held') { drop(d); d.state = 'discarded'; }
    if (act === 'lookup' && d.sha) openTab(w, `https://www.virustotal.com/gui/file/${d.sha}`);
    if (act === 'show' && d.path) shell.showItemInFolder(d.path);
    if (act === 'open' && d.state === 'completed') openFile(w, d);
    if (act === 'cancel' && d.item) d.item.cancel();
    if (act === 'pause' && d.item) { if (d.item.isPaused()) d.item.resume(); else d.item.pause(); d.paused = d.item.isPaused(); }
    pushAll();
  },
};
async function tell(w, promise) {
  try { await promise; } catch (e) { toUi(w, 'toast', e.message); }
}
ipcMain.on('ui', (e, cmd, arg) => {
  const w = windows.find((x) => x.ui.webContents === e.sender || (x.mini && x.mini.webContents === e.sender));
  if (w && Object.hasOwn(commands, cmd)) commands[cmd](w, arg);
});
// The design in use, for the browser window.
const lookNow = () => { const d = look.now(); return d ? { vars: look.vars(), order: d.order, hide: d.hide, icons: d.icons, tabs: d.tabs } : null; };
// ---- A design that breaks Zeepy never stays. See steady.js.
const homeOf = (h) => (h ? { free: h.free, items: h.items, extra: h.extra } : null);
const designNow = () => ({ look: look.now(), home: homeOf(settings.home), wall: settings.wall, cursor: settings.cursor, accent: settings.accent });
function watchDesign() { if (steadyOn) steady.changed(designNow()); }
const onTrial = () => { watchDesign(); return steady.onTrial(); };
let steadyOn = false;
function putDesign(x) {
  const b = x || {};
  const has = b.wall && b.wall.file && !fsx.existsSync(path.join(wallDir(), b.wall.file));
  Object.assign(settings, { home: b.home ? homeOf(LOOKS.cleanHome({ ...b.home, wall: null })) : null, wall: b.wall && !has ? b.wall : { kind: 'none', dim: 25 }, cursor: b.cursor || null, accent: b.accent || 'Amber' });
  store.save('settings', settings);
  look.use(b.look || null);
}
let reverting = false;
// Something stopped answering. Put the last good design back and start the page that broke afresh.
function designFailed(why, wc) {
  if (reverting || quitting) return;
  reverting = true;
  const good = steady.back(designNow());
  putDesign(good);
  steadyOn = false;
  wear(look.now());
  steadyOn = true;
  sendCursor();
  for (const t of tabs.values()) if (t.view && isOwn(t.url)) { const c = t.view.webContents; if (!live(c)) continue; 
    // A page that hangs cannot be reloaded, so its process is ended first.
    if (c === wc && !c.isCrashed()) { c.once('render-process-gone', () => setTimeout(() => { if (live(c)) c.reload(); }, 150)); c.forcefullyCrashRenderer(); } else c.reload(); }
  tellNewTabs();
  setTimeout(() => { reverting = false; for (const w of windows) toUi(w, 'toast', { text: `${why}, so ${good ? 'your last working design' : 'the normal look'} is back.`, button: 'OK', cmd: 'nothing' }); }, 1500);
}
// Ask the pages that show the design whether they still answer.
const asleep = new Map();
async function feelPulse() {
  if (settings.restWhen === 'monitor') rest();
  const now = designNow();
  steady.changed(now);
  const pages = windows.filter((w) => !w.win.isDestroyed() && w.win.isVisible() && !w.win.isMinimized()).flatMap((w) => [w.ready && w.ui.webContents, ...(w.panes || []).map((p) => tabs.get(p.tab)).filter((t) => t && t.view && isNewTab(t.url) && !t.loading).map((t) => t.view.webContents)]).filter((c) => c && live(c));
  const quiet = [];
  await Promise.all(pages.map(async (c) => { const ok = await Promise.race([c.executeJavaScript('1').then(() => true, () => true), new Promise((r) => { setTimeout(() => r(false), 4000); })]); if (!ok) quiet.push(c); }));
  for (const c of pages) asleep.set(c, quiet.includes(c) ? (asleep.get(c) || 0) + 1 : 0);
  const stuck = pages.find((c) => asleep.get(c) >= 2);
  if (stuck) { asleep.clear(); designFailed('That design made Zeepy freeze', stuck); return; }
  if (!quiet.length) steady.fine(designNow());
}
function wear(d) {
  look.use(d);
  nativeTheme.themeSource = look.now() ? look.now().mode : settings.theme;
  for (const w of windows) { w.win.setBackgroundColor(bg()); if (w.mini) w.mini.setBackgroundColor(barColour()); toUi(w, 'look', lookNow()); }
  for (const t of tabs.values()) if (t.view && isOwn(t.url)) t.view.setBackgroundColor(bg());
  tellNewTabs();
  pushAll();
  watchDesign();
}
const designState = () => ({ now: look.now(), mine: look.load().mine, repo: look.repo(), accent: ACCENTS[settings.accent] || ACCENTS.Amber, light: !nativeTheme.shouldUseDarkColors });
ipcMain.on('design', async (e, cmd, arg) => {
  if (!e.senderFrame || !isDesign(e.senderFrame.url)) return;
  const t = tabOf(e);
  const w = t && winOf(t);
  if (!w) return;
  if (cmd === 'ready') e.sender.send('design', designState());
  if (cmd === 'use') wear(arg);
  if (cmd === 'mine') useMine(arg);
  if (cmd === 'keep') { look.keep(await full(arg), settings.wall); e.sender.send('design', { mine: look.load().mine }); toUi(w, 'toast', 'Saved to My designs'); }
  if (cmd === 'drop') { look.drop(String(arg)); e.sender.send('design', { mine: look.load().mine }); }
  if (cmd === 'copy') { clipboard.writeText(String(arg).slice(0, 3e6)); toUi(w, 'toast', 'Copied'); }
  if (cmd === 'repo') { if (look.setRepo(arg)) e.sender.send('design', { repo: look.repo() }); else toUi(w, 'toast', 'Write it as name/repository'); }
  if (cmd === 'see' && look.repo()) openTab(w, `https://github.com/${look.repo()}/issues${Number(arg) ? `/${Number(arg)}` : ''}`);
  if (cmd === 'post') {
    postDesign(w, arg);
  }
});
// A design with the new tab page added: layout, movement and wallpaper.
async function full(d, room = 0) {
  const c = LOOKS.clean(d) || LOOKS.clean({ ...LOOKS.BASE, name: 'My wallpaper', accent: accentNow()[0], mode: 'dark', ...(nativeTheme.shouldUseDarkColors ? {} : { back: '#e9e8e4', bar: '#fbfaf8', text: '#23252b', icon: '#23252b', page: ['#e9e8e4', '#e9e8e4'] }) });
  const own = !LOOKS.WALLS.includes(settings.wall.kind);
  c.home = LOOKS.cleanHome({ ...settings.home, cursor: settings.cursor, wall: { ...settings.wall, kind: own ? 'own' : settings.wall.kind } });
  if (own) { const left = (room || 60000) - JSON.stringify(c).length - 200; c.home.thumb = await snap(left); }
  return LOOKS.clean(c);
}
// A picture of the wallpaper alone, small enough to fit in a post.
async function snap(room) {
  const t = [...tabs.values()].find((x) => x.view && isNewTab(x.view.webContents.getURL()) && x.view.getVisible()) || [...tabs.values()].find((x) => x.view && isNewTab(x.view.webContents.getURL()));
  if (!t && settings.wall.file && room >= 3000) return squeeze(nativeImage.createFromPath(path.join(wallDir(), settings.wall.file)), room);
  if (!t || room < 3000) return null;
  const wc = t.view.webContents;
  const shoot = (on) => wc.executeJavaScript(`document.body.classList.toggle('shoot',${on});new Promise(r=>setTimeout(r,${on ? 150 : 0}))`).catch(() => {});
  try {
    await shoot(true);
    // A page that is not on screen may never answer, so a still wallpaper can stand in for its own picture.
    let img = t.view.getVisible() ? await Promise.race([wc.capturePage(), new Promise((r) => { setTimeout(() => r(null), 2500); })]) : null;
    if ((!img || img.isEmpty()) && settings.wall.file) img = nativeImage.createFromPath(path.join(wallDir(), settings.wall.file));
    if (!img || img.isEmpty()) return null;
    return squeeze(img, room);
  } catch { return null; } finally { shoot(false); }
}
function squeeze(img, room) {
  if (img.isEmpty()) return null;
  for (const width of [1280, 960, 720, 480, 320]) for (const q of [70, 50, 35]) {
    const j = (img.getSize().width > width ? img.resize({ width, quality: 'best' }) : img).toJPEG(q);
    if (j.length * 1.34 + 30 < Math.min(room, 88000)) return `data:image/jpeg;base64,${j.toString('base64')}`;
  }
  return null;
}
async function postDesign(w, d) {
  if (!look.repo()) { toUi(w, 'toast', 'Connect a community first'); return; }
  const file = settings.wall.file ? path.join(wallDir(), settings.wall.file) : null;
  const small = file && fsx.existsSync(file) && fsx.statSync(file).size <= 10e6;
  const p = look.post(await full(d, look.MAX_POST), !!small);
  if (!p) return;
  if (p.big) { toUi(w, 'toast', `Too big to post by ${p.big} KB. Use fewer moving pictures, or save it as a file.`); return; }
  if (p.copy) clipboard.writeText(p.copy);
  openTab(w, p.url);
  if (small) shell.showItemInFolder(file);
  toUi(w, 'toast', small ? { text: 'Copied. Paste it in the box, then drag in the wallpaper file from the folder that opened.', button: 'OK', cmd: 'nothing' } : file ? { text: 'Copied. Paste it in the box. Your wallpaper is over 10 MB, so people get a still picture of it.', button: 'OK', cmd: 'nothing' } : p.copy ? 'Your design is copied. Paste it in the box, then submit.' : 'Check it, then submit it on GitHub.');
}
// Put on a design's new tab page. Its own wallpaper file comes along if there is one.
function wearHome(h, wall) {
  if (!h) return;
  settings.home = { free: h.free, items: h.items, extra: h.extra };
  if (h.cursor) { settings.cursor = { ...h.cursor, web: !settings.cursor || settings.cursor.web !== false }; sendCursor(); }
  settings.wall = { ...h.wall, ...(wall || (h.wall.kind === 'own' ? { kind: 'none' } : {})) };
  watchDesign();
  store.save('settings', settings);
}
function useMine(name) {
  const d = look.load().mine.find((m) => m.name === name);
  if (!d) return;
  const f = look.fileOf(d.name);
  wearHome(d.home, f && fsx.existsSync(path.join(wallDir(), f.file)) ? f : null);
  wear(d);
}
// Someone else's wallpaper is fetched, checked like a download, and only then used.
async function useShared(d, link, parts, own) {
  before = { look: look.now(), home: settings.home, wall: settings.wall, cursor: settings.cursor };
  let wall = null;
  let note = '';
  if (d.home && d.home.wall.kind === 'own') {
    await fsx.promises.mkdir(wallDir(), { recursive: true });
    const tmp = path.join(wallDir(), `check-${Date.now()}.tmp`);
    try {
      if (own) await fsx.promises.copyFile(own, tmp); else if (link) await look.fetchFull(link, tmp); else if (d.home.thumb) await fsx.promises.writeFile(tmp, Buffer.from(d.home.thumb.split(',')[1], 'base64'), { flag: 'wx' });
      if (own || link || d.home.thumb) ({ wall, note } = await takeWall(tmp));
    } finally { fsx.rmSync(tmp, { force: true }); }
  }
  if (parts !== 'look') wearHome(d.home, wall);
  if (parts !== 'home') { wear(d); for (const t of tabs.values()) if (t.view && isDesign(t.view.webContents.getURL())) t.view.webContents.send('design', { put: look.now() }); } else tellNewTabs();
  tidyWalls();
  if (windows[0]) toUi(windows[0], 'toast', { text: `${d.name}${d.by ? ` by ${d.by}` : ''} is on`, button: 'Undo', cmd: 'look-undo' });
  return note;
}
// What was there before someone else's design went on, so one click brings it back.
let before = null;
// Pasted text can be a code, a link to a post or a gist, or a page address.
async function takeText(w, text) {
  let t = String(text || '').trim();
  let by = '';
  if (!t) throw new Error('Paste a code or a link first');
  let d = share.unpack(t);
  let link = null;
  if (!d) {
    const src = share.source(t);
    if (!src) throw new Error(/(PANE|ZEEPY)[12]/.test(t) ? 'That code is cut off or damaged. Ask for it again' : 'There is no Zeepy design in that');
    if (src.kind === 'page') { openTab(w, src.url); return { note: 'Opened the page. If it holds a design, Zeepy offers to use it.' }; }
    ({ text: t, by } = await share.read(src, look.web.get));
    d = share.unpack(t);
    if (!d) throw new Error('That page has no Zeepy design in it');
    link = look.fullIn(t);
  }
  return { ok: true, name: d.name, note: await useShared({ ...d, by: by.slice(0, 40) }, link, 'all') };
}
async function takeFile(file) {
  await fsx.promises.mkdir(wallDir(), { recursive: true });
  const tmp = path.join(wallDir(), `file-${Date.now()}.tmp`);
  try {
    const { design, wall } = await share.readFile(file, tmp);
    if (!design) throw new Error('That is not a Zeepy design');
    return { ok: true, name: design.name, note: await useShared(design, null, 'all', wall ? tmp : null) };
  } finally { fsx.rmSync(tmp, { force: true }); }
}
ipcMain.handle('share', async (e, what, arg = {}) => {
  if (!mayAsk(e)) return null;
  const w = winOf(tabOf(e));
  if (!w) return null;
  const mine = async () => { const d = await full(arg.design || look.now()); if (arg.name) d.name = String(arg.name); return LOOKS.clean(d); };
  try {
    if (what === 'code') { const code = share.pack(arg.pictures ? await mine() : share.light(await mine())); clipboard.writeText(code); return { ok: true, size: code.length }; }
    if (what === 'link') {
      if (look.repo()) { await postDesign(w, await mine()); return { ok: true, repo: true }; }
      clipboard.writeText(share.pack(await mine()));
      openTab(w, 'https://gist.github.com/');
      toUi(w, 'toast', { text: 'Copied. Paste it in the big box, press Create, then share that page\'s address.', button: 'OK', cmd: 'nothing' });
      return { ok: true };
    }
    if (what === 'save') {
      const d = await mine();
      const r = await dialog.showSaveDialog(w.win, { title: 'Save your design', defaultPath: `${guard.cleanName(d.name)}.zeepy`, filters: [{ name: 'Zeepy design', extensions: ['zeepy'] }] });
      if (r.canceled || !r.filePath) return null;
      const wall = settings.wall.file && path.join(wallDir(), settings.wall.file);
      await share.writeFile(r.filePath, d, wall && fsx.existsSync(wall) ? wall : null);
      return { ok: true, saved: path.basename(r.filePath) };
    }
    if (what === 'open') { const r = await dialog.showOpenDialog(w.win, { title: 'Open a design', properties: ['openFile'], filters: [{ name: 'Zeepy design', extensions: ['zeepy', 'panedesign', 'txt'] }] }); return r.canceled || !r.filePaths[0] ? null : await takeFile(r.filePaths[0]); }
    if (what === 'paste') return await takeText(w, arg.text);
  } catch (x) { return { why: x.message }; }
  return null;
});
// A web page with a code on it. The page cannot do anything: the person has to press the button.
ipcMain.on('page-design', (e, text) => {
  const t = tabOf(e);
  const w = t && winOf(t);
  if (!w || typeof text !== 'string' || e.senderFrame !== t.view.webContents.mainFrame) return;
  const d = share.unpack(text);
  if (!d || w.offered === text) return;
  w.offered = text;
  toUi(w, 'toast', { text: `This page has a Zeepy design: ${d.name}`, button: 'Use it', cmd: 'use-offered' });
});
const mayAsk = (e) => !!e.senderFrame && (isNewTab(e.senderFrame.url) || isDesign(e.senderFrame.url));
// The theme or its setting changed: tell every open page, and fetch search results again.
const spared = (url) => adblock.youtube(url) || settings.lightSites.includes(hostOf(url));
const redoDark = () => { for (const t of tabs.values()) { if (!t.view || !live(t.view.webContents) || !/^https?:/.test(t.url)) continue; const wc = t.view.webContents; dark.visit(wc, t.url); wc.send('dark-again', darkFor(t.url)); if (dark.searchSite(t.url) && search.wordsIn(t.url, engineUrls()) && !/udm=50|ia=chat/.test(t.url)) wc.loadURL(t.url, withTheme(t)).catch(() => {}); } };
// What a page needs to know to switch on its own dark mode. YouTube is never touched.
const darkWorks = new Map();
const darkFor = (url) => ({ dark: nativeTheme.shouldUseDarkColors && settings.darkSites !== 'off' && !adblock.youtube(url), known: darkWorks.get(hostOf(url)) ?? -1 });
const mainOf = (e) => { const t = tabOf(e); return t && t.view && e.senderFrame === t.view.webContents.mainFrame ? t : null; };
ipcMain.on('dark-state', (e) => { const t = mainOf(e); e.returnValue = t ? darkFor(e.senderFrame.url) : {}; });
ipcMain.on('dark-worked', (e, n) => { const t = mainOf(e); if (t && !t.incognito && Number.isInteger(n) && n >= 0 && n < 40) { if (darkWorks.size > 300) darkWorks.clear(); darkWorks.set(hostOf(e.senderFrame.url), n); } });
ipcMain.on('dark-unheard', (e) => { const t = mainOf(e); if (t && nativeTheme.shouldUseDarkColors) dark.insist(t.view.webContents); });
const engineUrls = () => [...Object.values(ENGINES).map((e) => e[1]), ...(settings.ownEngine ? [settings.ownEngine] : [])];
// Zeepy's own bar and New Tab page ask what to list. Incognito windows never show past searches.
ipcMain.handle('suggest', (e, what, arg) => {
  const w = windows.find((x) => x.ui.webContents === e.sender) || (mayAsk(e) && winOf(tabOf(e)));
  if (!w) return null;
  if (what === 'forget') { search.drop(String(arg)); return true; }
  if (what === 'ai') { commands.setting(w, { key: 'ai', value: arg }); return true; }
  if (what === 'ai-on') { commands.setting(w, { key: 'aiOn', value: !!arg }); return true; }
  if (what === 'hide') { commands.setting(w, { key: 'suggest', value: false }); toUi(w, 'toast', 'Hidden. Turn it back on in Settings.'); return true; }
  return { items: settings.suggest && !w.incognito ? search.suggest(arg, history, engineUrls()) : [], ai: search.aiFor(settings.ai, settings.engine), ais: search.aiList(settings.engine) };
});
function askAi(w, text) {
  const q = String(text || '').trim().slice(0, 4000);
  const ai = search.aiFor(settings.ai, settings.engine);
  if (!q || !ai) return;
  if (!w.incognito) search.add(q);
  if (ai.key === 'duckclaude') toUi(w, 'toast', { text: 'Pick Claude in the model list there. No account needed.', button: 'OK', cmd: 'nothing' });
  navigate(w, ai.url.replace('%s', () => encodeURIComponent(q)));
  if (!ai.paste) return;
  const t = activeTab(w);
  if (t && t.view) askfile.ask(t.view.webContents, ai.url, q).then((r) => { if (r !== 'no') return; clipboard.writeText(q); const at = winOf(t); if (at) toUi(at, 'toast', { text: `Could not type it into ${ai.name}. You may have to sign in there. Your question is copied, so paste it with Ctrl+V.`, button: 'OK', cmd: 'nothing' }); });
}

// ---------------------------------------------------------------- scam sites
const scamPassed = new Set(); // sites opened anyway, until Zeepy closes
const scamKind = (url) => (settings.scams === false || scamPassed.has(hostOf(url)) ? null : scam.check(url));
function scamStop(tab, url) {
  const kind = scamKind(url);
  if (!kind) return false;
  tab.scam = { url, host: hostOf(url), kind };
  setImmediate(() => { const wc = tab.view && tab.view.webContents; if (live(wc) && tab.scam && tab.scam.url === url) wc.loadURL(WARN).catch(() => {}); });
  return true;
}
const warned = (e) => { const t = mainOf(e); return t && isWarn(e.senderFrame.url) ? t : null; };
ipcMain.handle('warn-info', (e) => { const t = warned(e); return t && t.scam ? { host: t.scam.host, kind: t.scam.kind } : null; });
ipcMain.on('warn-act', (e, act) => {
  const t = warned(e);
  if (!t) return;
  const wc = t.view.webContents;
  if (act === 'go' && t.scam) { scamPassed.add(t.scam.host); wc.loadURL(t.scam.url).catch(() => {}); return; }
  if (act !== 'back') return;
  const all = wc.navigationHistory;
  let i = all.getActiveIndex() - 1;
  while (i >= 0 && isWarn(all.getEntryAtIndex(i).url)) i--;
  if (i >= 0) all.goToIndex(i); else wc.loadURL(NEWTAB).catch(() => {});
});
const freshList = () => { if (settings.scams !== false) scam.update((u) => net.fetch(u, { credentials: 'omit', signal: AbortSignal.timeout(120000) })).then((n) => { if (n) pushAll(); }, (x) => console.warn('scam list', x.message)); };

// ---------------------------------------------------------------- saved passwords
// The browser window lists sites and names. A password goes to the page it belongs to, or to the
// window when you press Show, and nowhere else.
const vault = vaults.make({ store, safe: safeStorage });
const pwTell = (w) => {
  const locked = vault.isLocked();
  let list = [];
  let why = null;
  try { if (!locked) list = vault.list(); } catch (x) { why = x.message; }
  toUi(w, 'passwords', { locked, master: vault.hasMaster(), can: vault.can(), why, list, hide: !!settings.pwHide, off: settings.pwSave === false, never: Object.keys(settings.pwNever).filter((k) => settings.pwNever[k] > 1).length });
};
// While a password is readable, Windows leaves Zeepy out of screen recordings, streams and screenshots.
function shield(w, on) {
  clearTimeout(w.shieldTimer);
  if (w.win.isDestroyed()) return;
  w.win.setContentProtection(on);
  if (on) w.shieldTimer = setTimeout(() => { shield(w, false); toUi(w, 'pw-hidden'); }, 10000);
}
let wiped = null;
function copySecret(text) {
  clipboard.writeText(text);
  clearTimeout(wiped);
  wiped = setTimeout(() => { if (clipboard.readText() === text) clipboard.clear(); }, 30000);
}
ipcMain.on('pw-form', (e) => {
  const t = mainOf(e);
  const w = t && winOf(t);
  const site = w && vaults.originOf(e.senderFrame.url);
  if (!site || settings.pwSave === false || t.pwAsked === site) return;
  if (vault.isLocked()) { t.pwAsked = site; toUi(w, 'toast', { text: 'Your saved passwords are locked.', button: 'Unlock', cmd: 'pw-open' }); return; }
  let all = [];
  try { all = vault.forSite(site); } catch { return; }
  if (!all.length) return;
  t.pwAsked = site;
  toUi(w, 'toast', all.length === 1 ? { text: `You have a saved login for ${hostOf(site)}.`, button: 'Fill it in', cmd: 'pw-fill', arg: { tab: t.id, id: all[0].id } } : { text: `You have ${all.length} saved logins for ${hostOf(site)}.`, button: 'Choose', cmd: 'pw-open' });
});
// A name typed on the page before the password, as many sites do in two steps.
ipcMain.on('pw-user', (e, user) => { const t = mainOf(e); const site = t && vaults.originOf(e.senderFrame.url); if (site && typeof user === 'string') t.pwUser = { site, user: user.slice(0, 300), at: Date.now() }; });
ipcMain.on('pw-used', (e, d) => {
  const t = mainOf(e);
  const site = t && vaults.originOf(e.senderFrame.url);
  if (!site || t.incognito || settings.pwSave === false || !d || typeof d.pass !== 'string' || !d.pass || d.pass.length > 1000) return;
  const before = t.pwUser && t.pwUser.site === site && Date.now() - t.pwUser.at < 300000 ? t.pwUser.user : '';
  t.pwNew = { site, user: String(d.user || before).slice(0, 300), pass: d.pass };
  clearTimeout(t.pwTimer);
  t.pwTimer = setTimeout(() => pwOffer(t), 4000);
});
// Asked once the page has moved on, which is when most sign-ins have worked.
function pwLater(t) { t.pwAsked = null; if (t.pwNew) { clearTimeout(t.pwTimer); t.pwTimer = setTimeout(() => pwOffer(t), 900); } }
async function pwOffer(t) {
  const n = t.pwNew;
  t.pwNew = null;
  const w = winOf(t);
  if (!n || !w || !vault.can() || (settings.pwNever[n.site] || 0) > 1) return;
  if (vault.isLocked()) return;
  try {
    const is = vault.state(n.site, n.user, n.pass);
    if (is === 'same') return;
    const ok = await ask(w, { at: 'site', title: is === 'changed' ? 'Change the saved password?' : 'Save this password?', note: `For ${hostOf(n.site)}${n.user && !settings.pwHide ? `, ${n.user}` : ''}. It is locked on this PC and never sent anywhere.`, yes: is === 'changed' ? 'Change it' : 'Save', no: 'Not now', safe: true });
    if (ok) { vault.save(n.site, n.user, n.pass); toUi(w, 'toast', 'Password saved'); delete settings.pwNever[n.site]; } else if (ok === false) settings.pwNever[n.site] = (settings.pwNever[n.site] || 0) + 1;
    store.save('settings', settings);
  } catch (x) { toUi(w, 'toast', x.message); }
}
Object.assign(commands, {
  passwords: (w) => pwTell(w),
  'pw-open': (w) => toUi(w, 'menu', 'passwords'),
  'pw-fill': (w, d) => {
    const t = d && tabs.get(d.tab || (activeTab(w) || {}).id);
    const f = t && t.view && winOf(t) === w && t.view.webContents.mainFrame;
    const site = f && vaults.originOf(f.url);
    try {
      const s = site && vault.secret(d.id, site);
      if (!s) { toUi(w, 'toast', 'That login is for another site'); return; }
      f.send('pw-fill', s, site);
    } catch (x) { toUi(w, 'toast', x.message); }
  },
  'pw-show': (w, id) => { try { const s = vault.secret(id); if (s) { shield(w, true); toUi(w, 'pw-shown', { id, pass: s.pass }); } } catch (x) { toUi(w, 'toast', x.message); } },
  'pw-hide': (w) => shield(w, false),
  'pw-copy': (w, id) => { try { const s = vault.secret(id); if (s) { copySecret(s.pass); toUi(w, 'toast', 'Copied. Zeepy clears it in 30 seconds.'); } } catch (x) { toUi(w, 'toast', x.message); } },
  'pw-remove': async (w, id) => { try { const x = vault.list().find((y) => y.id === id); if (x && await ask(w, { title: 'Delete this login?', note: `${hostOf(x.site)}${settings.pwHide ? '' : `, ${x.user || 'no name'}`}. This cannot be undone.`, yes: 'Delete', no: 'Keep', safe: true })) vault.remove(id); } catch (x) { toUi(w, 'toast', x.message); } pwTell(w); },
  'pw-add': (w, d) => { try { const site = vaults.originOf(toUrl(String((d && d.site) || ''))); if (!site) throw new Error('Type a site, such as example.com'); if (!d.pass) throw new Error('Type a password'); vault.save(site, d.user, d.pass); toUi(w, 'toast', 'Password saved'); } catch (x) { toUi(w, 'toast', x.message); } pwTell(w); },
  'pw-unlock': async (w, word) => { try { const ok = await vault.unlock(String(word || '')); if (!ok) { await new Promise((r) => { setTimeout(r, 1000); }); toUi(w, 'toast', 'That is not the master password'); } } catch (x) { toUi(w, 'toast', x.message); } pwTell(w); },
  'pw-lock': (w) => { vault.lock(); pwTell(w); },
  'pw-master': async (w, word) => { try { await vault.setMaster(word); toUi(w, 'toast', 'Master password set. If you forget it, nobody can get your passwords back.'); } catch (x) { toUi(w, 'toast', x.message); } pwTell(w); },
  'pw-master-off': async (w) => { try { if (await ask(w, { title: 'Turn off the master password?', note: 'Anyone using your Windows account could then see your saved passwords.', yes: 'Turn off', no: 'Keep it', safe: true })) vault.dropMaster(); } catch (x) { toUi(w, 'toast', x.message); } pwTell(w); },
  'pw-reset': async (w) => { if (await ask(w, { title: 'Delete every saved password?', note: 'This is the only way out if you forgot the master password. It cannot be undone.', yes: 'Delete all', no: 'Cancel', safe: true, bad: true })) vault.wipe(); pwTell(w); },
  'pw-again': (w) => { settings.pwNever = {}; store.save('settings', settings); pwTell(w); },
  'pw-import': async (w) => {
    try {
      if (vault.isLocked()) throw new Error('Unlock your passwords first');
      const r = await dialog.showOpenDialog(w.win, { title: 'Pick the exported passwords file', properties: ['openFile'], filters: [{ name: 'Passwords file', extensions: ['csv'] }] });
      if (r.canceled || !r.filePaths[0]) return;
      const from = r.filePaths[0];
      if (fsx.statSync(from).size > 20e6) throw new Error('That file is too big to be a passwords file');
      const rows = vaults.fromCsv(fsx.readFileSync(from, 'utf8'));
      if (!rows) throw new Error('That is not a passwords file from a browser');
      const n = vault.addAll(rows);
      pwTell(w);
      if (await ask(w, { title: `Added ${n} ${n === 1 ? 'login' : 'logins'}. Delete the file?`, note: `${path.basename(from)} holds your passwords as plain text, so anyone who opens it can read them.`, yes: 'Delete the file', no: 'Keep it' })) fsx.rmSync(from, { force: true });
    } catch (x) { toUi(w, 'toast', x.message); }
  },
});

// Certificates. One made by a device on your own network can be allowed by hand, and Zeepy then
// remembers that exact certificate. If a different one turns up later, it asks again.
const certKey = (url) => { try { const u = new URL(url); return u.protocol === 'https:' ? u.host : null; } catch { return null; } };
const passing = new Map();
const certOf = (url) => { const k = certKey(url); return k ? passing.get(k) || (Object.hasOwn(settings.certs, k) ? settings.certs[k] : null) : null; };
app.on('certificate-error', (e, wc, url, error, cert, done, main) => {
  e.preventDefault();
  const key = certKey(url.replace(/^wss:/, 'https:'));
  const host = hostOf(url);
  const known = certOf(url.replace(/^wss:/, 'https:'));
  if (key && known === cert.fingerprint) { done(true); return; }
  // Everything else stops here. The page that shows instead has Details, and Proceed under it.
  const t = [...tabs.values()].find((x) => x.view && x.view.webContents === wc);
  if (t && key && main !== false) t.fail = { url, fresh: true, key, print: cert.fingerprint, by: String((cert.issuer && cert.issuer.commonName) || cert.issuerName || '').slice(0, 60), changed: !!known, stop: /REVOKED|PINNED|KNOWN_INTERCEPTION/.test(error) };
  done(false);
});
function failInfo(t) {
  const f = t && t.fail;
  if (!f || f.code === undefined) return null;
  const { print, key, ...show } = f;
  return { ...show, ...local.explain(f), canGo: !!(f.cert && key && print && !f.stop) };
}
ipcMain.handle('fail-info', (e) => { const t = tabOf(e); return t && t.view && e.senderFrame === t.view.webContents.mainFrame ? failInfo(t) : null; });
ipcMain.on('fail-act', (e, act) => {
  const t = tabOf(e);
  // Only the preload can send this, and only while the page did not open: any new navigation clears it.
  if (!t || !t.fail || t.fail.code === undefined || !t.view || e.senderFrame !== t.view.webContents.mainFrame) return;
  const f = t.fail;
  const wc = t.view.webContents;
  if (act === 'back') { if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); else wc.loadURL(NEWTAB).catch(() => {}); return; }
  if (act === 'proceed') {
    if (!f.cert || !f.key || !f.print || f.stop) return;
    // Your own devices are remembered. A website is only allowed until Zeepy closes.
    if (f.near && !t.incognito) { settings.certs[f.key] = f.print; store.save('settings', settings); } else passing.set(f.key, f.print);
  }
  wc.loadURL(f.url, withTheme({ incognito: t.incognito, url: f.url })).catch(() => {});
});
ipcMain.handle('wall-drop', async (e, file) => {
  if (!mayAsk(e) || typeof file !== 'string' || !path.isAbsolute(file)) return { why: 'Drop a file from your PC. Pictures from a web page have to be saved first.' };
  if (/\.(zeepy|panedesign)$/i.test(file)) { try { return { ...await takeFile(file), design: true }; } catch (x) { return { why: x.message }; } }
  try { return { ok: true, note: await useWallpaper(file) }; } catch (x) { return { why: x.message }; }
});
ipcMain.handle('shared-use', async (e, n, parts) => {
  if (!mayAsk(e)) return null;
  const i = look.item(Number(n));
  if (!i) return { why: 'Refresh the list and try again' };
  try { return { ok: true, note: await useShared(i.design, i.full, parts) }; } catch (x) { return { why: x.message }; }
});
// A design from pasted text or a file.
ipcMain.handle('design-take', async (e, d) => { const c = mayAsk(e) && LOOKS.clean(d); if (!c) return { why: 'That is not a design' }; try { return { ok: true, note: await useShared(c, null, 'all') }; } catch (x) { return { why: x.message }; } });
ipcMain.handle('design-full', async (e, d) => (mayAsk(e) ? full(d) : null));
ipcMain.handle('design-community', (e, fresh) => (mayAsk(e) ? look.community(!!fresh) : null));
ipcMain.handle('design-check', (e, name, bytes) => {
  if (!mayAsk(e) || !(bytes instanceof Uint8Array) || bytes.length > 25e6) return { ok: false, why: 'It is over 25 MB' };
  return look.check(String(name), bytes);
});
ipcMain.on('newtab', async (e, cmd, arg) => {
  if (cmd === 'broken' && onTrial() && e.senderFrame && isNewTab(e.senderFrame.url)) { designFailed('That design did not work'); return; }
  if (!e.senderFrame || !isNewTab(e.senderFrame.url)) return;
  const t = [...tabs.values()].find((x) => x.view && x.view.webContents === e.sender);
  const w = t && winOf(t);
  if (!w) return;
  if (cmd === 'go') { activate(w, t.id); navigate(w, arg); }
  if (cmd === 'open-new' && webLink(arg)) openTab(w, webLink(arg), true);
  if (cmd === 'open' && webLink(arg)) { activate(w, t.id); navigate(w, webLink(arg)); }
  if (cmd === 'fill' && groupOf(w, arg)) { const g = groupOf(w, t.id); w.active = g.id; g.focus = t.id; fill(w, arg); return; }
  if (cmd === 'ready') {
    t.picksSent = null; push(w); e.sender.send('newtab', newTabConfig()); getIcons(); }
  if (cmd === 'set') { setNewTab(w, arg || {}); watchDesign(); }
  if (cmd === 'wall-file') pickWallpaper(w);
  if (cmd === 'design') commands.design(w);
  if (cmd === 'ask-ai') { activate(w, t.id); askAi(w, arg); }
  if (cmd === 'post') postDesign(w, { ...(look.now() || await full(null)), name: String(arg || 'My wallpaper') });
  if (cmd === 'keep') { look.keep({ ...await full(look.now()), name: String(arg || 'My wallpaper') }, settings.wall); toUi(w, 'toast', 'Saved to My designs'); }
  if (cmd === 'repo') { if (look.setRepo(arg)) tellNewTabs(); else toUi(w, 'toast', 'Write it as name/repository'); }
  if (cmd === 'see' && look.repo()) openTab(w, `https://github.com/${look.repo()}/issues${Number(arg) ? `/${Number(arg)}` : ''}`);
});

// Each search engine's and mail service's own icon, fetched from its site once and kept.
let siteIcons = null;
let iconJob = null;
function getIcons() {
  if (iconJob) return;
  const want = [...Object.entries(ENGINES).map(([k, v]) => [k, v[1]]), ...Object.entries(MAIL).map(([k, v]) => [`mail-${k}`, v[1]]), ...(settings.ownEngine ? [['own', settings.ownEngine]] : []), ...[...settings.links, ...settings.mailList].map((x) => [`link-${new URL(x.url).origin}`, x.url])]
    .map(([k, u]) => [k, new URL(u).origin]).filter(([k, o]) => !siteIcons[k] || siteIcons[k].from !== o);
  if (!want.length) return;
  iconJob = Promise.all(want.map(async ([k, origin]) => {
    try {
      const r = await session.fromPartition('pane-ui').fetch(`${origin}/favicon.ico`, { credentials: 'omit', signal: AbortSignal.timeout(8000) });
      const type = (r.headers.get('content-type') || '').split(';')[0];
      const buf = Buffer.from(await r.arrayBuffer());
      const looks = buf.length > 40 && buf.length < 200000 && (buf.readUInt32LE(0) === 0x00010000 || buf.readUInt32BE(0) === 0x89504e47 || buf.toString('latin1', 0, 3) === 'GIF' || /svg/.test(type));
      if (r.ok && looks) siteIcons[k] = { from: origin, src: `data:${type.startsWith('image/') ? type : 'image/x-icon'};base64,${buf.toString('base64')}` };
    } catch { /* a letter shows instead, and it tries again next time */ }
  })).then(() => { iconJob = null; store.save('icons', siteIcons); tellNewTabs(); });
}

// An empty side of a split screen lists the other open tabs to pick from.
function picks(w) {
  return w.groups.filter((g) => g.id !== w.active && !g.root.kids).map((g) => tabs.get(g.focus)).filter((t) => t && !isNewTab(t.url)).map((t) => ({ id: t.id, title: t.title, icon: t.icon }));
}
function pushPicks(w) {
  const g = activeGroup(w);
  if (!g) return;
  for (const id of L.leaves(g.root)) {
    const t = tabs.get(id);
    if (!t || !t.view || !isNewTab(t.url)) continue;
    const list = g.root.kids ? picks(w) : [];
    const sig = JSON.stringify(list);
    if (t.picksSent !== sig) { t.picksSent = sig; t.view.webContents.send('newtab-picks', list); }
  }
}

// Shortcuts under the search box.
const cleanLinks = (l) => l.map((x) => ({ url: webLink(String((x && x.url) || '').trim()), name: String((x && x.name) || '').replace(/\s+/g, ' ').trim().slice(0, 30), ...(x && x.g && String(x.g).trim() ? { g: String(x.g).replace(/\s+/g, ' ').trim().slice(0, 24) } : {}) })).filter((x) => x.url).slice(0, 120).map((x) => ({ ...x, name: x.name || hostOf(x.url).replace(/^www\./, '') }));
// The sites opened most lately, offered when adding one.
function topSites() {
  const n = new Map();
  const have = new Set(settings.links.map((x) => hostOf(x.url)));
  for (const h of history.slice(0, 1500)) { const host = hostOf(h.url); if (!host || have.has(host) || local.isLocal(host)) continue; const x = n.get(host) || { n: 0, url: `https://${host}/`, name: host.replace(/^www\./, '').replace(/\.(com|org|net|tv|sg|com\.sg)$/, '') }; x.n++; n.set(host, x); }
  return [...n.values()].filter((x) => x.n > 1).sort((a, b) => b.n - a.n).slice(0, 8).map(({ url, name }) => ({ url, name }));
}
const askAiOf = () => search.aiFor(settings.ai, settings.engine) || search.aiFor('auto', settings.engine);
// A question with files, from the search box on the New Tab page.
ipcMain.handle('ask-files', async (e, files, text, how) => {
  const t = tabOf(e);
  const w = t && winOf(t);
  if (!w || !mayAsk(e) || !Array.isArray(files) || !files.length || files.length > 6) return { why: 'Add up to 6 files' };
  const q = String(text || '').trim().slice(0, 4000);
  try {
    const paths = files.map((f) => (f && f.path ? String(f.path) : f && f.bytes instanceof Uint8Array ? askfile.keep(f.name, f.bytes) : ''));
    for (const p of paths) { if (!path.isAbsolute(p) || !fsx.statSync(p).isFile()) return { why: 'One of the files could not be read' }; if (fsx.statSync(p).size > 200e6) return { why: 'Files over 200 MB are too big' }; }
    if (how === 'picture') {
      const r = askfile.picture(settings.engine, paths[0]);
      tabGo(t, r.url, r.options);
      return { ok: true };
    }
    if (settings.ai === 'off') return { why: 'AI is off. Turn it on in Customise, AI.' };
    const ai = askAiOf();
    const home = askfile.HOME[ai.key];
    tabGo(t, home, withTheme({ incognito: t.incognito, url: home }));
    if (q && !t.incognito) search.add(q);
    // The New Tab page is gone by now, so the rest is told through the window.
    askfile.attach(t.view.webContents, home, paths, q).then((r) => {
      const at = winOf(t);
      if (!at || r === 'gone') return;
      if (r === 'ok') { toUi(at, 'toast', `Added to ${ai.name}. Check it, then send it there.`); return; }
      if (r === 'type') { toUi(at, 'toast', { text: `${ai.name} does not take ${[...new Set(paths.map((p) => path.extname(p).toLowerCase() || 'that kind of'))].join(' or ')} files. Save it as a PDF and try again.`, button: 'OK', cmd: 'nothing' }); return; }
      const img = paths.length === 1 && nativeImage.createFromPath(paths[0]);
      if (img && !img.isEmpty()) { clipboard.writeImage(img); toUi(at, 'toast', { text: `Could not add it to ${ai.name}. The picture is copied, so press Ctrl+V in its box. You may have to sign in first.`, button: 'OK', cmd: 'nothing' }); } else toUi(at, 'toast', { text: `Could not add it to ${ai.name}. You may have to sign in there first, or drag the file in.`, button: 'OK', cmd: 'nothing' });
    });
    return { ok: true };
  } catch (x) { return { why: x.message }; }
});
function tabGo(t, url, options) { t.url = url; t.want = url; t.view.webContents.loadURL(url, options || {}).catch(() => {}); }
function newTabConfig() {
  const { wall, engine, ownEngine, mail, mailAsk, hour12, showDate } = settings;
  return { mailList: settings.mailList, mailMenu: settings.mailMenu, links: settings.links, linksOff: settings.linksOff, top: topSites(), picWith: askfile.picEngine(settings.engine), aiName: settings.ai === 'off' ? null : askAiOf().name, ai: settings.ai, ais: search.aiList(settings.engine), cursor: settings.cursor, mode: settings.mode, accent: accentNow(), accents: Object.fromEntries(Object.entries(ACCENTS).map(([k, v]) => [k, v[0]])), home: LOOKS.cleanHome({ ...settings.home, wall: null }), repo: look.repo(), design: look.now() ? look.now().name : null, vars: look.vars(), wall: { ...wall, src: wall.file ? pathToFileURL(path.join(wallDir(), wall.file)).href : null }, engine, ownEngine, mail, mailAsk, hour12, showDate, icons: siteIcons,
    engines: Object.entries(ENGINES).map(([k, v]) => [k, v[0]]), mails: Object.entries(MAIL).map(([k, v]) => [k, v[0]]) };
}
function tellNewTabs() {
  for (const t of tabs.values()) if (t.view && isNewTab(t.view.webContents.getURL())) t.view.webContents.send('newtab', newTabConfig());
}
function setNewTab(w, a) {
  if (['none', 'aurora', 'stars', 'waves', 'dusk'].includes(a.wall)) settings.wall = { ...settings.wall, kind: a.wall, file: undefined };
  if (a.accent) setAccent(a.accent);
  if (Array.isArray(a.links)) { settings.links = cleanLinks(a.links); getIcons(); }
  if (a.linksOff !== undefined) settings.linksOff = !!a.linksOff;
  if (a.home) { const h = LOOKS.cleanHome(a.home); settings.home = { free: h.free, items: h.items, extra: h.extra }; }
  if (a.home === null) settings.home = null;
  if (a.cursor !== undefined) { const u = LOOKS.cleanCursor(a.cursor); settings.cursor = u ? { ...u, web: a.cursor.web !== false } : null; sendCursor(); }
  if (a.wallMove !== undefined) { const m = LOOKS.cleanMove(a.wallMove); if (m) settings.wall.a = m; else delete settings.wall.a; }
  if (a.dim !== undefined) settings.wall.dim = clamp(Number(a.dim) || 0, 0, 80);
  if (Object.hasOwn(ENGINES, String(a.engine))) settings.engine = a.engine;
  if (a.ownEngine) {
    const u = webLink(String(a.ownEngine).replace('%s', 'PANEQUERY'));
    if (u && u.includes('PANEQUERY')) { settings.ownEngine = u.replace('PANEQUERY', '%s'); settings.engine = 'own'; getIcons(); }
    else toUi(w, 'toast', 'Put %s where the search words go');
  }
  if (Array.isArray(a.mailList)) { settings.mailList = cleanLinks(a.mailList).map(({ url, name }) => ({ url, name })); settings.mail = settings.mailList[0] || null; getIcons(); }
  if (a.mailAdd) {
    // A second Gmail opens the second account signed in there, and so on.
    const k = String(a.mailAdd);
    const n = settings.mailList.filter((x) => /^https:\/\/mail\.google\.com\//.test(x.url)).length;
    const url = Object.hasOwn(MAIL, k) ? (k === 'gmail' && n ? `https://mail.google.com/mail/u/${n}/` : MAIL[k][1]) : webLink(k);
    if (!url) toUi(w, 'toast', 'That is not a web address');
    else { settings.mailList = cleanLinks([...settings.mailList, { url, name: String(a.mailName || '').trim() || (Object.hasOwn(MAIL, k) ? `${MAIL[k][0]}${k === 'gmail' && n ? ` ${n + 1}` : ''}` : '') }]).map(({ url: u, name }) => ({ url: u, name })); settings.mail = settings.mailList[0]; getIcons(); }
  }
  if (a.mailMenu !== undefined) settings.mailMenu = !!a.mailMenu;
  if (a.mail !== undefined) {
    if (a.mail === null) settings.mail = null;
    else if (Object.hasOwn(MAIL, a.mail)) settings.mail = { name: MAIL[a.mail][0], url: MAIL[a.mail][1] };
    else { const u = webLink(String(a.mail)); if (u) settings.mail = { name: new URL(u).hostname.replace(/^(www|mail)\./, ''), url: u }; else toUi(w, 'toast', 'That is not a web address'); }
  }
  if (typeof a.hour12 === 'boolean') settings.hour12 = a.hour12;
  if (typeof a.showDate === 'boolean') settings.showDate = a.showDate;
  if (a.mailAsk === false) settings.mailAsk = false;
  store.save('settings', settings);
  tellNewTabs();
  pushAll();
}
const wallDir = () => path.join(app.getPath('userData'), 'wallpaper');
const VIDEO = ['.mp4', '.webm', '.m4v', '.mov'];
const IMAGE = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.bmp'];
async function pickWallpaper(w) {
  const r = await dialog.showOpenDialog(w.win, { title: 'Pick a wallpaper', properties: ['openFile'],
    filters: [{ name: 'Pictures, GIFs, videos and Wallpaper Engine projects', extensions: [...IMAGE, ...VIDEO, '.json'].map((x) => x.slice(1)) }] });
  if (r.canceled || !r.filePaths[0]) return;
  toUi(w, 'toast', 'Checking the file…');
  try { toUi(w, 'toast', `Wallpaper set. ${await useWallpaper(r.filePaths[0])}.`); } catch (e) { toUi(w, 'toast', e.message); }
}
async function useWallpaper(file) {
  const fs = fsx.promises;
  if (path.extname(file).toLowerCase() === '.json') {
    // A Wallpaper Engine folder describes itself in project.json. Only its video type is an ordinary file.
    let p = {};
    try { p = JSON.parse(await fs.readFile(file, 'utf8')); } catch { /* handled below */ }
    if (String(p.type).toLowerCase() !== 'video' || !p.file) throw new Error('Only the video type of Wallpaper Engine wallpaper works here');
    file = path.join(path.dirname(file), path.basename(p.file));
  }
  if (!VIDEO.includes(path.extname(file).toLowerCase()) && !IMAGE.includes(path.extname(file).toLowerCase())) throw new Error('Pick a picture, GIF or video');
  const { wall, note } = await takeWall(file);
  settings.wall = { ...settings.wall, ...wall };
  store.save('settings', settings);
  watchDesign();
  tellNewTabs();
  tidyWalls();
  return note;
}
// Copy a wallpaper in, but only if it really is a picture or video and nothing flags it.
async function takeWall(from) {
  const fs = fsx.promises;
  await fs.mkdir(wallDir(), { recursive: true });
  const tmp = path.join(wallDir(), `new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.tmp`);
  try {
    await fs.copyFile(from, tmp);
    const about = await guard.inspect(tmp);
    if (/program/.test(about.type || '')) throw new Error('Not used: that is a program pretending to be a wallpaper');
    if (about.program) throw new Error('Not used: there is a Windows program hidden inside it');
    const kind = guard.PICTURE.includes(about.type) ? 'image' : guard.FILM.includes(about.type) ? 'video' : null;
    if (!kind) throw new Error('Not used: that is not really a picture, GIF or video');
    const v = await guard.verify(tmp, about.sha);
    if (v.state === 'bad') throw new Error(`Not used: ${v.bad[0]}`);
    if (!fsx.existsSync(tmp)) throw new Error('Not used: your antivirus removed it');
    const name = `wall-${Date.now()}.${about.type}`;
    // Still pictures are drawn again, which leaves behind anything tucked into the original file.
    let fresh = null;
    if (about.type === 'png' || about.type === 'jpg') { const img = nativeImage.createFromPath(tmp); if (img.isEmpty()) { const b = nativeImage.createFromBuffer(await fs.readFile(tmp)); if (!b.isEmpty()) fresh = b.toJPEG(93); } else fresh = img.toJPEG(93); if (!fresh) throw new Error('Not used: that picture is damaged'); }
    const last = fresh ? name.replace(/png$/, 'jpg') : name;
    if (fresh) await fs.writeFile(path.join(wallDir(), last), fresh, { flag: 'wx' }); else await fs.copyFile(tmp, path.join(wallDir(), last));
    return { wall: { kind, file: last }, note: v.good[0] || 'It could not be checked for viruses' };
  } finally { fsx.rmSync(tmp, { force: true }); }
}
// Remove copies nothing uses any more. A video still open on Windows is caught next time.
function tidyWalls() {
  const used = [settings.wall.file, ...steady.list().map((x) => x.wall && x.wall.file), before && before.wall.file, ...look.files()];
  try { for (const f of fsx.readdirSync(wallDir())) if (!used.includes(f)) fsx.promises.unlink(path.join(wallDir(), f)).catch(() => {}); } catch { /* no folder yet */ }
}

// ---------------------------------------------------------------- what is playing
ipcMain.on('media', (e, d) => {
  const t = tabOf(e);
  if (!t) return;
  t.mediaFrames = t.mediaFrames || new Map();
  const key = `${e.processId}.${e.frameId}`;
  if (d) t.mediaFrames.set(key, { ...d, frame: e.senderFrame }); else t.mediaFrames.delete(key);
  t.media = [...t.mediaFrames.values()].sort((a, b) => b.playing - a.playing)[0] || null;
  pushAll();
});
function playing() {
  const out = [];
  for (const w of windows) for (const g of w.groups) for (const id of L.leaves(g.root)) {
    const t = tabs.get(id);
    if (!t || !t.view || !(t.media || t.audible)) continue;
    const { frame, ...d } = t.media || { kind: 'Sound', playing: true, title: t.title, still: true };
    out.push({ ...d, id, title: String(d.title || t.title).slice(0, 200), site: (hostOf(t.url) || '').replace(/^www\./, ''), icon: t.icon, muted: t.muted });
  }
  return out;
}
// The Now Playing popup is its own small view, so the page around it stays clickable.
// With the tabs at the top or bottom, Now Playing closes like a menu when you click elsewhere.
function clickedOff(w) { if (w && w.mini && !w.docked && !w.grab && ['top', 'bottom'].includes(settings.tabsAt)) showMini(w, false); }
function showMini(w, on) {
  if (!!w.media === on) return;
  w.media = on;
  if (!on) {
    const v = w.mini;
    w.mini = null; w.dockH = 0; w.docked = undefined;
    if (v) { w.win.contentView.removeChildView(v); if (live(v.webContents)) v.webContents.close(); }
    push(w);
    return;
  }
  const v = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload-ui.js'), sandbox: true, contextIsolation: true, partition: 'pane-mini' } });
  w.mini = v;
  w.miniH = 90;
  v.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#1d2027' : '#fbfaf8');
  v.setBorderRadius(14);
  v.webContents.loadFile(path.join(__dirname, 'ui', 'media.html'));
  v.webContents.on('did-finish-load', () => pushMini(w));
  v.webContents.on('will-navigate', (e) => e.preventDefault());
  v.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  v.webContents.on('before-input-event', (e, input) => { if (shortcut(w, input)) e.preventDefault(); });
  placeMini(w);
  stack(w);
  push(w);
}
function pushMini(w) { if (w.mini && live(w.mini.webContents)) w.mini.webContents.send('ui', 'state', { playing: playing(), follow: settings.mediaAt === 'follow', slim: !!w.docked, grip: w.grip, accent: accentNow(), vars: look.vars() }); }
// How far the popup can travel inside the page area.
function miniRoom(w) {
  const a = contentRect(w);
  const width = Math.min(settings.mini, Math.max(200, a.w - 20));
  const height = Math.min(Math.ceil((w.miniH || 90) * (width / MINI_BASE)), Math.max(50, a.h - 20));
  return { x: a.x + 10, y: a.y + 10, w: Math.max(0, a.w - 20 - width), h: Math.max(0, a.h - 20 - height), width, height };
}
function placeMini(w) {
  if (!w.mini || w.win.isDestroyed()) return;
  // With the tabs on a side, it sits in the empty space under them.
  const dock = settings.mediaAt === 'follow' && ['left', 'right'].includes(settings.tabsAt) && !w.htmlFull;
  if (w.docked !== dock) { w.docked = dock; w.miniH = 90; pushMini(w); }
  if (dock) {
    const b = w.win.getContentBounds();
    const height = Math.min(w.miniH, Math.max(90, Math.round((b.height - rowH()) * 0.6)));
    if (live(w.mini.webContents)) w.mini.webContents.setZoomFactor(1);
    w.mini.setBounds({ x: settings.tabsAt === 'left' ? 6 : b.width - TABS_W + 6, y: b.height - height - 6, width: TABS_W - 12, height });
    if (w.dockH !== height) { w.dockH = height; push(w); }
    return;
  }
  if (w.dockH) { w.dockH = 0; push(w); }
  const r = miniRoom(w);
  // Following the tabs means the corner of the page nearest to them.
  const at = settings.mediaAt === 'follow' ? { fx: settings.tabsAt === 'left' ? 0 : 1, fy: settings.tabsAt === 'bottom' ? 1 : 0 } : settings.mediaAt;
  if (live(w.mini.webContents)) w.mini.webContents.setZoomFactor(r.width / MINI_BASE);
  const grip = at.fx > 0.5 ? 'left' : 'right';
  if (w.grip !== grip) { w.grip = grip; pushMini(w); }
  w.mini.setBounds({ x: Math.round(r.x + r.w * at.fx), y: Math.round(r.y + r.h * at.fy), width: r.width, height: r.height });
}
function moveMini(w) {
  if (!w.grab || !w.mini) return;
  const c = screen.getCursorScreenPoint();
  const r = miniRoom(w);
  settings.mediaAt = { fx: r.w ? clamp((c.x - w.grab.dx - r.x) / r.w, 0, 1) : 0, fy: r.h ? clamp((c.y - w.grab.dy - r.y) / r.h, 0, 1) : 0 };
  placeMini(w);
}
function setMiniFollow(w, on) {
  if (on) settings.mediaAt = 'follow';
  else if (settings.mediaAt === 'follow') settings.mediaAt = { fx: settings.tabsAt === 'left' ? 0 : 1, fy: settings.tabsAt === 'bottom' ? 1 : 0 };
  windows.forEach(placeMini);
}
function mediaAct(w, { id, act, to }) {
  const t = tabs.get(id);
  const owner = t && winOf(t);
  if (!owner) return;
  if (act === 'show') { activate(owner, id); if (owner.win.isMinimized()) owner.win.restore(); owner.win.focus(); return; }
  const f = t.media && t.media.frame;
  if (!f || f.isDestroyed()) return;
  if (act === 'pip') f.executeJavaScript("(()=>{if(document.pictureInPictureElement)return document.exitPictureInPicture();const v=[...document.querySelectorAll('video')].sort((a,b)=>b.offsetWidth*b.offsetHeight-a.offsetWidth*a.offsetHeight)[0];return v&&v.requestPictureInPicture().then(()=>1)})()", true).catch(() => toUi(w, 'toast', 'This site does not allow a floating video'));
  else f.send('media-act', act === 'seek' ? { act, to: Number(to) || 0 } : { act });
}

const tabOf = (e) => [...tabs.values()].find((x) => x.view && x.view.webContents === e.sender);
// Asked by every page before its own scripts run.
const isPlaying = (t) => !!t && (t.audible || !!(t.media && t.media.playing) || !!(t.media && t.media.kind === 'Call'));
// Let go of tabs nobody is using, as far as the speed setting allows.
function nap() {
  const shown = new Set(windows.flatMap((w) => (w.panes || []).map((p) => p.tab)));
  const list = [...tabs.values()].filter((t) => t.view).map((t) => ({ id: t.id, used: t.used, busy: shown.has(t.id) || isPlaying(t) || t.loading || t.typed || t.view.webContents.isDevToolsOpened() }));
  for (const x of speed.toSleep(settings.mode, settings.sleep, list, Date.now(), speed.room())) { const t = tabs.get(x.id); const w = winOf(t); sleep(t); if (w) push(w); }
}
ipcMain.on('plain-page', (e) => { const t = tabOf(e); if (t && t.view) t.view.setBackgroundColor('#ffffff'); });
ipcMain.on('typed', (e, on) => { const t = tabOf(e); if (t) t.typed = !!on; });
// Open the connection while the mouse rests on a link, so the click that follows is quicker.
const warmed = new Map();
ipcMain.on('near', (e, href) => {
  const t = tabOf(e);
  if (!t || t.incognito || settings.mode === 'light') return;
  let u;
  try { u = new URL(href); } catch { return; }
  if (u.protocol !== 'https:' || Date.now() - (warmed.get(u.origin) || 0) < 20000) return;
  if (warmed.size > 200) warmed.clear();
  warmed.set(u.origin, Date.now());
  e.sender.session.preconnect({ url: u.origin, numSockets: 1 });
});
// Cursor effects. The code only goes to pages while an effect is on. YouTube pages stay untouched.
const cursorCode = fsx.readFileSync(path.join(__dirname, 'ui', 'cursor.js'), 'utf8');
const cursorNow = () => (settings.cursor ? { ...settings.cursor, lite: settings.mode === 'light' } : null);
function cursorTo(wc, off) {
  const own = isOwn(wc.getURL());
  const u = cursorNow();
  if (u && (own || (u.web !== false && /^https?:/.test(wc.getURL()) && !adblock.youtube(wc.getURL())))) wc.send('cursor', `${cursorCode};window.paneCursor(${JSON.stringify(u)})`);
  else if (off) wc.send('cursor', 'window.paneCursorOff&&window.paneCursorOff()');
}
function sendCursor() { for (const t of tabs.values()) if (t.view && live(t.view.webContents)) cursorTo(t.view.webContents, true); for (const w of windows) toUi(w, 'cursor', cursorNow()); }
ipcMain.on('cursor-ask', (e) => { if (tabOf(e)) cursorTo(e.sender); });
// Wallpapers and animations rest while another program is in front.
let restJob = null;
// Moving wallpapers rest while another program is in use. Someone with two monitors can have them
// carry on while the mouse is on the other one.
function resting() {
  const open = windows.filter((w) => !w.win.isDestroyed());
  if (settings.restWhen === 'never' || open.some((w) => w.win.isFocused())) return false;
  if (settings.restWhen !== 'monitor') return true;
  const here = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id;
  return open.some((w) => w.win.isVisible() && screen.getDisplayMatching(w.win.getBounds()).id === here);
}
function rest() { clearTimeout(restJob); restJob = setTimeout(() => { const away = resting(); for (const t of tabs.values()) if (t.view && isNewTab(t.url) && live(t.view.webContents)) t.view.webContents.send('newtab-rest', away); }, 400); }
ipcMain.on('page-rules', (e, href, top) => {
  const t = tabOf(e);
  if (!t || engineOf(t) === 'off') { e.returnValue = {}; return; }
  // With uBlock in charge, Zeepy leaves every page alone, unless the user picked skipping for YouTube.
  if (engineOf(t) === 'ublock') { e.returnValue = twitch(href) ? TWITCH : ytMode() === 'skip' && adblock.youtube(href) ? { skip: true, css: YT_CSS } : {}; return; }
  if (!adOn(t, top ? href : t.url)) { e.returnValue = {}; return; }
  if (twitch(href)) { const r = adblock.page(href); e.returnValue = { ...r, twitch: true, css: `${r.css || ''}\n${TWITCH.css}` }; return; }
  if (ytMode() !== 'strip' && adblock.youtube(href)) {
    e.returnValue = ytMode() === 'skip' ? { skip: true, css: YT_CSS } : {};
    return;
  }
  const rules = adblock.page(href);
  e.returnValue = rules;
});
// Ad boxes in lists, and a cover over a video ad while it is being skipped.
// What YouTube gets right now: the user's setting, or a milder one after it refused to play.
let ytAuto = null;
const ytMode = () => ytAuto || settings.yt;
// A Twitch ad blocker from the store does the work when there is one. Zeepy's cover stands in until then.
const TTV = 'hmaahgcbijnfogbgmnnjmlbfjoncneff'; // Twitch Adblock, the one picked for Zeepy
let twitchAsked = false;
function offerTwitch(t) { if (twitchAsked || settings.twitch !== 'ext' || settings.ttvNo || twitchExt() || !/(^|\.)twitch\.tv$/.test(hostOf(t.view ? t.view.webContents.getURL() : '') || '')) return; twitchAsked = true; const w = winOf(t); if (w) toUi(w, 'toast', { text: 'Block Twitch ads with the Twitch Adblock extension?', button: 'Add it', cmd: 'twitch-ext' }); }
const twitchExt = () => ext.list().find((x) => x.enabled && /twitch|\bttv\b/i.test(x.name) && /ad|ttv|block/i.test(x.name));
const twitch = (href) => { try { return (settings.twitch === 'hide' || (settings.twitch === 'ext' && !twitchExt())) && /(^|\.)twitch\.tv$/.test(new URL(href).hostname); } catch { return false; } };
const TWITCH = { twitch: true, css: `.pane-ad video{filter:blur(46px) brightness(.22)!important}
.pane-ad::after{content:"Ad break. The stream comes back by itself.";position:absolute;inset:0;display:grid;place-items:center;font:600 20px Inter,"Segoe UI",sans-serif;color:#efeff1;z-index:5;pointer-events:none}` };
const YT_CSS = `ytd-rich-item-renderer:has(ytd-ad-slot-renderer),ytd-search ytd-ad-slot-renderer,#masthead-ad,#player-ads,ytd-companion-slot-renderer{display:none!important}
.html5-video-player.ad-showing video{opacity:0!important}
.html5-video-player.ad-showing .ytp-ad-module,.html5-video-player.ad-showing .ytp-ad-player-overlay-layout{opacity:0!important}
.html5-video-player.ad-showing::after{content:"Skipping ad";position:absolute;inset:0;display:grid;place-items:center;font:500 18px Roboto,"Segoe UI",sans-serif;color:#aaa;z-index:9;pointer-events:none}`;
const netLog = [];
const UBLOCK = 'ddkjiahejlhfcafbddmgiahcphecmpfh';
const reloadYouTube = () => { for (const t of tabs.values()) if (t.view && adblock.youtube(t.url)) t.view.webContents.reload(); };
function setYouTube(v) {
  settings.yt = v;
  ytAuto = null;
  ext.youtubeLevel(v === 'strip' ? 2 : 0);
  reloadYouTube();
}
// Switching blocker turns the other one off, so two never work on the same page.
async function setEngine(w, v) {
  if (v === 'ublock' && !ext.ublock()) {
    toUi(w, 'toast', 'Getting uBlock Origin Lite…');
    await ext.addFromStore(UBLOCK, w.win);
    if (!ext.ublock()) { pushAll(); return; }
  }
  settings.adEngine = v;
  store.save('settings', settings);
  const u = ext.ublock();
  if (u && u.enabled !== (v === 'ublock')) await ext.toggle(u.path);
  for (const s of [session.defaultSession, session.fromPartition('incognito')]) s.applyAds();
  for (const t of tabs.values()) if (t.view && /^https?:/.test(t.url)) t.view.webContents.reload();
  toUi(w, 'toast', { ublock: 'uBlock is now your ad blocker', pane: "Zeepy's own blocker is on", off: 'Ad blocking is off' }[v]);
  pushAll();
}
// Silence the tab for the moment an ad is on screen.
// A passkey button often opens another page that makes the request, so the choice stays with the tab for a moment.
ipcMain.on('passkey-click', (e, c) => {
  const t = tabOf(e);
  if (!t || !c) return;
  if (c.pick) t.keyPick = Date.now();
  if (c.make) t.keyMake = Date.now();
});
let keyTab = null;
ipcMain.handle('passkey', (e, make) => {
  if (!settings.keyAsk) return true;
  const t = tabOf(e);
  if (!t) return true;
  const now = Date.now();
  if (now < (t.keyUntil || 0) || now - (t.keyPick || 0) < 20000 || (make && now - (t.keyMake || 0) < 20000)) return true;
  const w = winOf(t);
  if (w && now - (t.keyTold || 0) > 30000) {
    t.keyTold = now;
    keyTab = t;
    toUi(w, 'toast', { text: 'Security key pop-up stopped. Want to use one?', button: 'Allow', cmd: 'passkey-allow' });
  }
  return false;
});
ipcMain.on('ad', (e, on) => {
  const t = tabOf(e);
  if (!t || !t.view) return;
  t.adPlaying = !!on;
  t.view.webContents.setAudioMuted(t.muted || t.adPlaying);
  if (on) { t.blocked++; blockedTotal++; const w = winOf(t); if (w) push(w); }
});
const DNS = { cloudflare: 'https://cloudflare-dns.com/dns-query', google: 'https://dns.google/dns-query', quad9: 'https://dns.quad9.net/dns-query' };
function setDns() { app.configureHostResolver(DNS[settings.dns] ? { secureDnsMode: 'secure', secureDnsServers: [DNS[settings.dns]] } : { secureDnsMode: 'automatic', secureDnsServers: [] }); }
// Repeated lines are counted instead of listed.
function squash(lines) {
  const out = [];
  for (const l of lines) { const [time, ...rest] = l.split('  '); const what = rest.join('  '); const last = out[out.length - 1]; if (last && last.what === what) last.n++; else out.push({ time, what, n: 1 }); }
  return out.map((o) => `${o.time}  ${o.what}${o.n > 1 ? `  (${o.n} times)` : ''}`);
}
function report() {
  const info = [`Zeepy ${require('../package.json').version}, Electron ${process.versions.electron}, Chrome ${process.versions.chrome}, ${process.platform} ${require('os').release()}`,
    `Ad blocker: ${settings.adEngine}. YouTube ads: ${settings.yt}${ytAuto ? `, now ${ytAuto}` : ''}. DNS: ${settings.dns}. YouTube allowed: ${settings.allowAds.some((h) => /youtube/.test(h))}`,
    `Extensions: ${ext.list().map((x) => `${x.name} ${x.version} ${x.enabled ? 'on' : 'off'}${x.error ? ' (error)' : ''}`).join(', ') || 'none'}`,
    `Browser says: ${app.userAgentFallback}`, '', 'Player stops:', ...(stops.length ? stops : ['none']), '', 'Failed YouTube requests:', ...(netLog.length ? squash(netLog) : [settings.adEngine === 'pane' ? 'none' : 'none seen (only partly visible while uBlock is the blocker)'])];
  clipboard.writeText(info.join('\n'));
}
const stops = [];
// Fake "prove you are human" pages copy a command and tell people to paste it into Windows.
let lastClip = '';
ipcMain.on('clicked', (e) => {
  const t = tabOf(e);
  if (t) clickedOff(winOf(t));
  setTimeout(async () => {
    const w = t && winOf(t);
    const text = await clipboard.readText().catch(() => '');
    if (!w || text === lastClip) return;
    lastClip = text;
    if (guard.isTrap(text)) toUi(w, 'toast', { text: 'Careful: this site copied a command that runs on your PC. Do not paste it anywhere.', button: 'Clear it', cmd: 'clip-clear' });
  }, 500);
});
const storePage = (e) => { try { return new URL(e.senderFrame.url).origin === 'https://chromewebstore.google.com'; } catch { return false; } };
const goodId = (id) => typeof id === 'string' && /^[a-p]{32}$/.test(id);
ipcMain.on('store-ask', (e, id) => { if (storePage(e) && goodId(id)) e.sender.send('store-state', id, ext.installed(id)); });
ipcMain.on('store-add', async (e, id) => {
  const t = tabOf(e);
  const w = t && winOf(t);
  if (!w || !storePage(e) || !goodId(id)) return;
  await tell(w, ext.addFromStore(id, w.win));
  if (live(e.sender)) e.sender.send('store-state', id, ext.installed(id));
});
// YouTube gave up on a video. Pick it up at the same second, each time touching the page less:
// blocking, then only skipping ads, then nothing at all. That also shows what the cause is.
ipcMain.on('player-error', async (e, d) => {
  const t = tabOf(e);
  const w = t && winOf(t);
  if (!w || !d || !adblock.youtube(t.url)) return;
  const at = Math.floor(Number(d.at) || 0);
  const mins = `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`;
  const mode = ytMode();
  if (Array.isArray(d.failed)) netLog.push(...d.failed.slice(0, 15).map((x) => String(x).slice(0, 120)));
  stops.push(`${new Date().toLocaleTimeString()}  ${d.why === 'stall' ? 'stopped loading' : 'error screen'} at ${mins}, ${Math.round(Number(d.played) || 0)}s after it started, ads: ${mode}, ${d.live ? 'live' : 'video'}, ${d.signedOut ? 'signed out' : 'signed in'}`);
  if (stops.length > 20) stops.shift();
  let url;
  try { const u = new URL(t.url); if (at > 5 && !d.live) u.searchParams.set('t', `${at}s`); url = u.href; } catch { return; }
  const next = { strip: 'skip', skip: 'leave' }[mode];
  if (!next) {
    // It fails with nothing touched, so no ad setting can fix it.
    t.media = { ...(t.media || {}), at: d.live ? 0 : at, of: d.live ? 0 : 1, playing: false };
    toUi(w, 'toast', { text: 'YouTube will not play this in Zeepy.', button: 'Open in my usual browser', cmd: 'open-out' });
    return;
  }
  ytAuto = next;
  if (mode === 'strip') await ext.youtubeLevel(0, true);
  if (!t.view || !live(t.view.webContents)) return;
  t.view.webContents.loadURL(url).catch(() => {});
  toUi(w, 'toast', { text: `YouTube stopped, so Zeepy is carrying on from ${mins}`, button: 'Open in my usual browser', cmd: 'open-out' });
});
// Well past the point where it used to stop: keep what worked.
ipcMain.on('player-ok', (e) => {
  const t = tabOf(e);
  if (!t || !ytAuto) return;
  stops.push(`${new Date().toLocaleTimeString()}  played 3 minutes fine with ads: ${ytAuto}`);
  settings.yt = ytAuto;
  ytAuto = null;
  store.save('settings', settings);
  pushAll();
});

// ---------------------------------------------------------------- translating pages
function startTranslate(t) {
  if (!t.view || !/^https?:/.test(t.url)) return;
  t.translated = 'busy';
  t.keep = hostOf(t.url);
  t.view.webContents.send('translate', settings.lang);
  const w = winOf(t);
  if (w) push(w);
}
function showOriginal(t) {
  t.translated = null;
  t.keep = null;
  t.view.webContents.send('translate', null);
  const w = winOf(t);
  if (w) push(w);
}
ipcMain.handle('translate', async (e, texts) => {
  const t = tabOf(e);
  if (!t || !t.translated || !Array.isArray(texts) || texts.length > 2000) return null;
  try {
    const out = await tr.translate(texts.map(String), settings.lang);
    if (t.translated === 'busy') { t.translated = 'done'; const w = winOf(t); if (w) push(w); }
    return out;
  } catch (err) {
    const w = winOf(t);
    if (t.translated === 'busy') {
      t.translated = null;
      t.keep = null;
      if (w) { push(w); toUi(w, 'toast', { text: err.message.startsWith('Google') ? `${err.message}.` : 'Could not reach Google Translate.', button: 'Open in Google Translate', cmd: 'open', arg: `https://translate.google.com/translate?sl=auto&tl=${settings.lang}&u=${encodeURIComponent(t.url)}` }); }
    }
    return null;
  }
});
// The page says which language it is in, once it has loaded.
ipcMain.on('page-lang', (e, lang) => {
  const t = tabOf(e);
  if (!t || e.senderFrame !== e.sender.mainFrame) return;
  t.foreign = !!lang && String(lang).toLowerCase().split('-')[0] !== settings.lang.split('-')[0];
  const w = winOf(t);
  if (w) push(w);
  if (t.translated) return;
  // Keep translating while on the same site, or always if the user asked for that.
  if ((t.keep && t.keep === hostOf(t.url)) || (settings.autoTranslate && t.foreign && !t.incognito)) startTranslate(t);
});

// ---------------------------------------------------------------- clearing data
const siteOf = (domain) => { const p = domain.replace(/^\./, '').split('.'); return p.slice(/^(com?|org|net|gov|edu|ac)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2 ? -3 : -2).join('.'); };
async function siteList() {
  const n = new Map();
  for (const c of await session.defaultSession.cookies.get({})) n.set(siteOf(c.domain), (n.get(siteOf(c.domain)) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([site, count]) => ({ site, count }));
}
async function clearInfo() {
  const seen = new Map();
  for (const h of history) { const s = hostOf(h.url); if (s) seen.set(s, (seen.get(s) || 0) + 1); }
  const top = [...seen].sort((a, b) => b[1] - a[1])[0];
  const sites = new Set([...settings.allowAds, ...perms.sites().map((o) => o.replace(/^https?:\/\//, ''))]);
  return { sites: seen.size, top: top ? top[0].replace(/^www\./, '') : null, pages: history.length, cookies: (await siteList()).length,
    cache: await session.defaultSession.getCacheSize(), downloads: downloads.filter((d) => d.state !== 'progressing').length, settings: sites.size, closed: closed.length };
}

// ---------------------------------------------------------------- hidden address bar
// Only the tabs show. Resting the mouse on them slides the bar over the page.
let peekTimer = null;
const marks = () => (bookmarks.length && settings.marks ? MARKS : 0);
const bar = () => (settings.compact ? 0 : BAR + marks());
const rowH = () => (settings.tabsAt === 'top' ? STRIP : settings.compact || settings.tabsAt === 'bottom' ? SLIM : 0);
function setCompact(on) {
  settings.compact = on;
  for (const w of windows) { w.typing = false; peek(w, false); layout(w); }
  watchMouse();
}
function peek(w, on) {
  if (!!w.peek === on) return;
  w.peek = on;
  w.rest = 0;
  raise(w, 'peek', on);
  push(w);
}
function watchMouse() {
  clearInterval(peekTimer);
  peekTimer = settings.compact ? setInterval(() => {
    for (const w of windows) {
      if (w.win.isDestroyed()) continue;
      const usable = w === windows[0] && w.win.isFocused() && !drag && !w.htmlFull && !w.over.has('menu');
      const c = screen.getCursorScreenPoint();
      const b = w.win.getContentBounds();
      const inside = c.x >= b.x && c.x < b.x + b.width && (settings.tabsAt === 'bottom'
        ? c.y < b.y + b.height && c.y >= b.y + b.height - STRIP - (w.peek ? BAR + marks() + 6 : 0)
        : c.y >= b.y && c.y < b.y + rowH() + (w.peek ? BAR + marks() + 6 : 0));
      const want = usable && (inside || !!w.typing);
      w.rest = want === !!w.peek ? 0 : (w.rest || 0) + 1;
      if (w.rest >= 2) peek(w, want);
    }
  }, 80) : null;
}

// ---------------------------------------------------------------- history and restoring tabs
function remember(tab) {
  if (tab.incognito || !/^https?:/.test(tab.url)) return;
  const words = search.wordsIn(tab.url, engineUrls());
  if (words) search.add(words);
  if (history[0] && history[0].url === tab.url) return;
  history.unshift({ url: tab.url, title: tab.title || tab.url, at: Date.now() });
  if (history.length > 5000) history.length = 5000;
  store.save('history', history);
}
let sessionTimer = null;
function saveSession() {
  if (quitting || sessionTimer) return;
  sessionTimer = setTimeout(() => {
    sessionTimer = null;
    const keep = windows.filter((w) => !w.incognito && w.groups.length && !w.win.isDestroyed());
    if (!keep.length || quitting) return;
    const tree = (n) => (L.isLeaf(n) ? { url: isOwn(tabs.get(n.tab).url) || isWarn(tabs.get(n.tab).url) ? '' : tabs.get(n.tab).url, title: tabs.get(n.tab).title, ...(tabs.get(n.tab).hid ? { hid: true } : {}) } : { dir: n.dir, sizes: n.sizes, kids: n.kids.map(tree) });
    store.save('session', keep.map((w) => ({ bounds: w.win.getNormalBounds(), maximized: w.win.isMaximized(), active: w.groups.indexOf(activeGroup(w)), sets: w.sets, groups: w.groups.map((g) => ({ ...tree(g.root), ...(g.set ? { set: g.set } : {}) })) })));
  }, 400);
}
function restore() {
  if (!settings.restore) return false;
  let ok = false;
  for (const s of [...store.load('session', [])].reverse()) {
    try {
      const w = makeWindow({ bounds: fit(s.bounds), maximized: s.maximized });
      const tree = (n) => {
        if (n.kids) return { dir: n.dir, sizes: n.sizes, kids: n.kids.map(tree) };
        const t = makeTab(n.url || NEWTAB, false);
        t.title = n.title || t.title;
        t.hid = n.hid === true;
        return L.leaf(t.id);
      };
      w.groups = s.groups.map((g) => { const root = tree(g); return { id: nextId++, root, focus: L.leaves(root)[0], ...(typeof g.set === 'string' ? { set: g.set } : {}) }; });
      w.sets = (Array.isArray(s.sets) ? s.sets : []).filter((x) => x && typeof x.id === 'string').map((x) => ({ id: x.id, name: String(x.name || '').slice(0, 24), colour: HUES.includes(x.colour) ? x.colour : HUES[0], shut: !!x.shut }));
      w.active = (w.groups[s.active] || w.groups[0]).id;
      layout(w);
      ok = true;
    } catch (e) { console.warn('could not restore a window', e.message); }
  }
  return ok;
}

// ---------------------------------------------------------------- per-session set-up
const ALLOWED = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock', 'window-placement', 'window-management', 'display-capture', ...(MEDIA ? ['mediaKeySystem'] : [])]);
const waiting = new Map(); // one question per site and permission, however often the page asks
const DANGER_LINKS = /^(ms-msdt|search-ms|search|ms-officecmd|ms-cxh|file|javascript|data|vbscript|shell|res|ms-appinstaller|ms-settings):/i;

// Ask about one permission, or use the saved answer.
function permit(wc, url, what, incognito) {
  const now = perms.get(url, what, incognito);
  if (now !== 'ask') return Promise.resolve(now === 'allow');
  const key = `${perms.originOf(url)} ${what} ${incognito}`;
  if (waiting.has(key)) return waiting.get(key);
  const t = [...tabs.values()].find((x) => x.view && x.view.webContents === wc);
  const w = t && winOf(t);
  if (!w || !perms.originOf(url)) return Promise.resolve(false);
  if (activeTab(w) !== t) activate(w, t.id);
  const job = ask(w, { at: 'site', title: `${perms.originOf(url).replace(/^https?:\/\//, '')} wants to ${perms.LIST[what][1]}`, yes: 'Allow', no: 'Block', safe: true, note: 'You can change this with the button beside the address.' }).then((ok) => {
    waiting.delete(key);
    // Closing the question without an answer blocks it this once, and the site may ask again.
    if (ok !== null) perms.set(url, what, ok ? 'allow' : 'block', incognito);
    pushAll();
    return !!ok;
  });
  waiting.set(key, job);
  return job;
}

// Some sites, Google included, pick light or dark on their server, before the page arrives. Without
// cookies they can only guess, so the theme goes along with the request.
const schemeHint = () => `"${nativeTheme.shouldUseDarkColors ? 'dark' : 'light'}"`;
function setUp(ses, incognito) {
  // Only in Incognito: a listener on the ordinary session would switch off uBlock's rules.
  if (incognito) ses.webRequest.onBeforeSendHeaders({ urls: ['https://*/*'], types: ['mainFrame', 'subFrame'] }, (d, done) => { const h = d.requestHeaders; for (const k of Object.keys(h)) if (k.toLowerCase() === 'sec-ch-prefers-color-scheme') delete h[k]; h['Sec-CH-Prefers-Color-Scheme'] = schemeHint(); done({ requestHeaders: h }); });
  ses.protocol.handle('pane-blank', adblock.answer);
  ses.setPermissionCheckHandler((_wc, perm, origin, details) => {
    if (ALLOWED.has(perm)) return true;
    const ok = (what) => perms.get(origin, what, incognito) === 'allow';
    if (perm === 'media') return details.mediaType === 'video' ? ok('camera') : details.mediaType === 'audio' ? ok('mic') : ok('camera') || ok('mic');
    return perms.FROM[perm] ? ok(perms.FROM[perm]) : false;
  });
  ses.setPermissionRequestHandler(async (wc, perm, done, details) => {
    if (ALLOWED.has(perm)) { done(true); return; }
    const url = details.requestingUrl || wc.getURL();
    if (perm === 'openExternal') { done(await openOutside(wc, url, details.externalURL)); return; }
    const need = perm === 'media' ? [...((details.mediaTypes || []).includes('audio') ? ['mic'] : []), ...((details.mediaTypes || []).includes('video') ? ['camera'] : [])] : perms.FROM[perm] ? [perms.FROM[perm]] : [];
    if (!need.length) { done(false); return; }
    for (const what of need) if (!await permit(wc, url, what, incognito)) { done(false); return; }
    done(true);
  });
  // Sharing the screen always shows a picker, also for sites that are allowed to ask.
  ses.setDisplayMediaRequestHandler(async (req, give) => {
    const none = () => { try { give(null); } catch { /* the page is gone */ } };
    try {
      const wc = req.frame && webContents.fromFrame(req.frame);
      const t = wc && [...tabs.values()].find((x) => x.view && x.view.webContents === wc);
      const w = t && winOf(t);
      if (!w || !await permit(wc, req.securityOrigin, 'screen', incognito)) { none(); return; }
      // The list sometimes comes back empty while another capture is starting.
      let found = [];
      for (let i = 0; i < 12 && !found.length; i++) {
        if (i) await new Promise((go) => { setTimeout(go, 150); });
        found = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 200 } });
      }
      const pick = found.slice(0, 30).map((x) => ({ id: x.id, name: x.name, screen: x.id.startsWith('screen'), pic: x.thumbnail.isEmpty() ? null : x.thumbnail.toDataURL() }));
      if (!pick.length) { toUi(w, 'toast', 'Nothing to share was found'); none(); return; }
      const got = await ask(w, { title: `What do you want to share with ${perms.originOf(req.securityOrigin).replace(/^https?:\/\//, '')}?`, pick, sound: req.audioRequested && process.platform === 'win32', yes: 'Share', no: 'Cancel' });
      const source = got && got.pick && found.find((x) => x.id === got.pick);
      if (!source) { none(); return; }
      give({ video: source, ...(got.sound && req.audioRequested && process.platform === 'win32' ? { audio: 'loopback' } : {}) });
    } catch (e) { console.warn('screen share', e.message); none(); }
  });
  const filter = (d, done) => {
    const t = d.webContentsId && [...tabs.values()].find((x) => x.wcId === d.webContentsId);
    // YouTube checks that nothing on its pages was tampered with, embedded players included.
    let from = t ? t.url : '';
    try { if (d.frame && adblock.youtube(d.frame.url)) from = d.frame.url; } catch { /* the frame is gone */ }
    if (t && ytMode() !== 'strip' && adblock.youtube(from)) { done({}); return; }
    const verdict = t && adOn(t) && adblock.blocks(d, t.url);
    if (!verdict) { done({}); return; }
    t.blocked++;
    blockedTotal++;
    const w = winOf(t);
    if (w) push(w);
    done(verdict);
  };
  // While Zeepy listens here, an extension's own blocking rules are skipped. So with Zeepy's
  // blocker off, stop listening and let uBlock do all of it.
  ses.applyAds = () => {
    const on = settings.adEngine === 'pane' || (settings.adEngine === 'ublock' && ses !== session.defaultSession);
    if (!on && !ses.listening) return;
    ses.listening = on;
    const web = { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] };
    ses.webRequest.onBeforeRequest(web, on ? filter : null);
    ses.webRequest.onCompleted(yt, on ? note('done') : null);
    ses.webRequest.onErrorOccurred(yt, on ? note('error') : null);
  };
  // Remembers recent YouTube failures for the problem report. Addresses are cut short: no video ids, no account details.
  const note = (what) => (d) => {
    if (what === 'done' && d.statusCode < 400) return;
    try { const u = new URL(d.url); netLog.push(`${new Date().toLocaleTimeString()}  ${d.error && d.error !== 'net::OK' ? d.error : d.statusCode}  ${u.hostname.replace(/^rr?\d+---/, '')}${u.pathname.slice(0, 50)}`); } catch { return; }
    if (netLog.length > 80) netLog.shift();
  };
  const yt = { urls: ['https://*.youtube.com/*', 'https://*.googlevideo.com/*', 'https://jnn-pa.googleapis.com/*'] };
  ses.applyAds();
  ses.on('will-download', (_e, item, wc) => download(item, wc, incognito));
}

// A site wants to start a program on this PC, such as Zoom.
async function openOutside(wc, from, link) {
  const t = [...tabs.values()].find((x) => x.view && x.view.webContents === wc);
  const w = t && winOf(t);
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(link || '');
  if (!w || !scheme) return false;
  if (DANGER_LINKS.test(link)) { toUi(w, 'toast', `Zeepy stopped this site from running something on your PC (${scheme[1]})`); return false; }
  const name = app.getApplicationNameForProtocol(link);
  const ok = await ask(w, { at: 'site', title: `${(hostOf(from) || 'This site')} wants to open ${name || 'another app'}`, note: `It will run on your PC, outside the browser. Link type: ${scheme[1]}`, yes: 'Open', no: 'Cancel', safe: true });
  if (ok) shell.openExternal(link).catch(() => toUi(w, 'toast', 'That app could not be opened'));
  return false; // Zeepy opens it itself, so the page never does
}

// ---------------------------------------------------------------- downloads
const heldFiles = () => store.save('held', downloads.filter((d) => d.temp).map((d) => d.temp));
function freeName(name) {
  const dir = app.getPath('downloads');
  const { name: base, ext: dot } = path.parse(name);
  let file = path.join(dir, name);
  for (let i = 1; fsx.existsSync(file); i++) file = path.join(dir, `${base} (${i})${dot}`);
  return file;
}
async function download(item, wc, incognito) {
  const t = wc && [...tabs.values()].find((x) => x.view && x.view.webContents === wc);
  const w = (t && winOf(t)) || windows[0];
  const from = (t && t.url) || item.getURL();
  const own = !!(t && t.ownDownload && t.ownDownload === item.getURLChain()[0]);
  if (own) t.ownDownload = null;
  const forced = !own && !item.hasUserGesture();
  const name = guard.cleanName(item.getFilename());
  const id = nextId++;
  // It gets a name that cannot be opened until the checks are done.
  const temp = path.join(app.getPath('downloads'), `Unconfirmed ${Date.now()}${id}.pane`);
  item.setSavePath(temp);
  const d = { id, name, path: '', temp, got: 0, total: item.getTotalBytes(), state: 'progressing', paused: false, at: Date.now(), item, from: hostOf(from) || hostOf(item.getURL()) || '', forced, kind: guard.kindOf(name) };
  downloads.unshift(d);
  heldFiles();
  item.on('updated', () => { d.got = item.getReceivedBytes(); d.total = item.getTotalBytes(); pushAll(); });
  item.once('done', (_ev, state) => {
    d.item = null;
    d.got = item.getReceivedBytes();
    if (state !== 'completed') { d.state = state; drop(d); pushAll(); return; }
    d.state = 'checking';
    pushAll();
    if (!d.asking) check(d, w);
  });
  pushAll();
  if (forced) {
    const rule = perms.get(from, 'downloads', incognito);
    if (rule === 'block') { item.cancel(); if (w) toUi(w, 'toast', `Stopped ${d.from || 'this site'} from downloading a file by itself`); return; }
    if (rule === 'ask' && w) {
      item.pause();
      d.asking = true;
      const ok = await ask(w, { at: 'site', title: `${d.from || 'This site'} started a download you did not click`, lines: [name], note: 'Only allow this if you were expecting the file.', yes: 'Download', no: 'Stop it', safe: true });
      d.asking = false;
      if (!ok) { if (d.item) item.cancel(); else { drop(d); d.state = 'cancelled'; } pushAll(); return; }
      if (d.item) item.resume(); else if (d.state === 'checking') check(d, w);
    }
  }
  if (w && d.state === 'progressing') toUi(w, 'toast', `Downloading ${name}`);
}
function drop(d) { if (d.temp) { fsx.rm(d.temp, { force: true }, () => {}); d.temp = null; heldFiles(); } }
function keep(d) {
  if (!d.temp) return;
  try {
    const file = freeName(d.name);
    fsx.renameSync(d.temp, file);
    guard.markFromWeb(file);
    d.temp = null;
    d.path = file;
    d.name = path.basename(file);
    d.state = 'completed';
    heldFiles();
  } catch (e) { d.state = 'held'; d.why = `Could not save it: ${e.message}`; }
  pushAll();
}
// Opening a file is what runs it, so one that can run something is looked at again first.
async function openFile(w, d) {
  if (guard.kindOf(d.name) && d.sha) {
    const sha = await guard.hash(d.path).catch(() => null);
    if (!sha) { toUi(w, 'toast', 'That file is gone'); return; }
    if (sha !== d.sha) { toUi(w, 'toast', `${d.name} changed after it was checked, so Zeepy did not open it`); return; }
    if ((d.bad || guard.remote(d.name)) && await ask(w, { at: 'menu', title: `Run ${d.name}?`, bad: true, safe: true, lines: [d.bad ? d.why : 'It lets someone else control your PC'], yes: 'Run it', no: 'Cancel' }) !== true) return;
  }
  shell.openPath(d.path);
}
async function check(d, w) {
  const say = (text) => { if (w && !w.win.isDestroyed()) toUi(w, 'toast', text); };
  // An antivirus can delete the file before or during the checks here.
  const lost = () => {
    const gone = !fsx.existsSync(d.temp);
    d.state = gone ? 'removed' : 'interrupted';
    if (gone) say(`${d.name} was removed, most likely by your antivirus`);
    drop(d); pushAll();
  };
  try { d.sha = await guard.hash(d.temp); } catch { lost(); return; }
  const v = await guard.verify(d.temp, d.sha);
  if (!d.temp) return;
  if (!fsx.existsSync(d.temp)) { lost(); return; }
  const about = await guard.inspect(d.temp).catch(() => ({}));
  if (!d.temp) return;
  if (guard.faking(d.name, about.type)) { v.state = 'bad'; v.bad.unshift(`It calls itself a ${path.extname(d.name).slice(1).toUpperCase()} file, but it is a ${about.type}`); }
  const lines = [...v.bad];
  const hides = guard.disguised(d.name);
  if (hides) lines.push(`The name hides what it is: a ${d.kind}`);
  else if (d.kind) lines.push(`It is a ${d.kind}, so it can run things on your PC when opened`);
  if (guard.remote(d.name)) lines.push('It lets someone else control your PC. If a caller or a pop-up told you to get it, it is a scam');
  if (d.forced) lines.push('It started without you clicking');
  d.why = lines[0] || '';
  d.checked = v.state === 'bad' ? '' : v.good[0] || 'Not checked';
  // A known good file, or an ordinary one the user asked for that nothing flagged.
  if (v.state !== 'bad' && !hides && !guard.remote(d.name) && (v.state === 'clean' || (!d.kind && !d.forced))) {
    keep(d);
    say(v.good.length ? `${d.name} downloaded. ${v.good[0]}.` : `${d.name} downloaded`);
    return;
  }
  d.state = 'held';
  d.bad = v.state === 'bad';
  pushAll();
  const at = w && !w.win.isDestroyed() ? w : windows[0];
  if (!at) return;
  const ok = await ask(at, { at: 'menu', title: d.bad ? `${d.name} looks dangerous` : `Keep ${d.name}?`, lead: guard.plain(v, d.name), lines, good: d.bad ? [] : v.good, bad: d.bad,
    note: `${v.failed.length ? `Could not check: ${v.failed.join(', ')}. ` : ''}From ${d.from || 'an unknown site'}. SHA-256: ${d.sha.slice(0, 16)}…`,
    link: { text: 'Look it up on VirusTotal', url: `https://www.virustotal.com/gui/file/${d.sha}` }, yes: d.bad ? 'Keep anyway' : 'Keep', no: 'Discard', safe: d.bad });
  if (d.state !== 'held') return;
  if (ok === true) keep(d);
  else if (ok === false) { drop(d); d.state = 'discarded'; pushAll(); }
}
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A link handed over by another program, or typed after the start command.
const linkIn = (argv) => argv.slice(1).find((a) => /^https?:\/\/[^\s"]+$/i.test(a)) || null;
app.on('second-instance', (_e, argv) => {
  const link = linkIn(argv);
  const w = windows.find((x) => !x.incognito);
  if (!link || !w) { newWindow(false); return; }
  openTab(w, link);
  if (w.win.isMinimized()) w.win.restore();
  w.win.focus();
});
app.on('before-quit', () => { quitting = true; if (steadyOn && steady.onTrial()) steady.passed(designNow()); });
app.on('will-quit', () => { installUpdate(); askfile.tidy(); for (const d of downloads) if (d.temp) { try { fsx.rmSync(d.temp, { force: true }); } catch { /* next start removes it */ } } store.flush(); });
app.on('window-all-closed', () => app.quit());

protocol.registerSchemesAsPrivileged([{ scheme: 'pane-blank', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: true } }]);

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const old = store.load('settings', {});
  if (old.mediaAt && old.mediaAt !== 'follow' && !(old.mediaAt.fx >= 0 && old.mediaAt.fy >= 0)) delete old.mediaAt;
  // Older versions used the built-in blocker. uBlock takes over, YouTube included.
  if (!old.adEngine) delete old.adblock;
  // Reports showed YouTube cutting videos off while uBlock edited its pages.
  // Twitch ads now go to an extension, as asked.
  if (!old.ttvMoved) { if (old.twitch !== 'leave') old.twitch = 'ext'; old.ttvMoved = true; }
  if (!old.ytChecked) { delete old.yt; old.ytChecked = true; }
  settings = { keyAsk: true, sleep: 5, restore: true, allowAds: [], compact: false, tabsAt: 'top', mediaAt: 'follow', marks: true, engine: 'duckduckgo', ownEngine: '', mail: null, mailAsk: true, lang: '', autoTranslate: false, hour12: false, showDate: true, theme: 'dark', accent: 'Amber', mailList: old.mail && old.mail.url ? [old.mail] : [], mailMenu: false, restWhen: old.mode === 'fast' ? 'never' : 'away', links: [], linksOff: false, suggest: true, ai: 'auto', certs: {}, home: null, cursor: null, mode: 'smart', darkSites: 'own', lightSites: [], updates: 'auto', ytOut: false, yt: STORE ? 'leave' : 'skip', twitch: 'ext', ttvMoved: true, dns: 'pc', adEngine: 'ublock', mini: 400, wall: { kind: 'none', dim: 25 }, ...old };
  if (!tr.LANGS[settings.lang]) { const l = app.getLocale(); settings.lang = tr.LANGS[l] ? l : tr.LANGS[l.split('-')[0]] ? l.split('-')[0] : 'en'; }
  dark.start({ isDark: () => nativeTheme.shouldUseDarkColors, engines: engineUrls, how: () => settings.darkSites, spare: spared });
  if (INSTALLED && !STORE) {
    // The installer makes the shortcuts, and this puts Zeepy's name on them for notifications.
    for (const dir of [app.getPath('desktop'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')]) {
      const file = path.join(dir, 'Zeepy Browser.lnk');
      try { if (fsx.existsSync(file) && shell.readShortcutLink(file).appUserModelId !== WIN_ID) shell.writeShortcutLink(file, 'update', { target: process.execPath, appUserModelId: WIN_ID }); } catch { /* only the name on notifications */ }
    }
  }
  nativeTheme.themeSource = look.now() ? look.now().mode : settings.theme;
  let wasDark = nativeTheme.shouldUseDarkColors;
  nativeTheme.on('updated', () => {
    if (wasDark !== nativeTheme.shouldUseDarkColors) { wasDark = nativeTheme.shouldUseDarkColors; redoDark(); }
    for (const w of windows) { w.win.setBackgroundColor(bg()); if (w.mini) w.mini.setBackgroundColor(barColour()); }
    for (const t of tabs.values()) if (t.view && isOwn(t.url)) t.view.setBackgroundColor(bg());
  });
  siteIcons = store.load('icons', {});
  history = store.load('history', []);
  search.load(history, engineUrls());
  bookmarks = store.load('bookmarks', []);
  // Zeepy died while a new design was on trial, so do not start with it again.
  const again = steady.start(designNow());
  if (again) { putDesign(again.look || again.wall ? again : null); nativeTheme.themeSource = look.now() ? look.now().mode : settings.theme; steady.passed(designNow()); setTimeout(() => { if (windows[0]) toUi(windows[0], 'toast', { text: 'Zeepy closed unexpectedly with a new design on, so your last working one is back.', button: 'OK', cmd: 'nothing' }); }, 5000); }
  steadyOn = true;
  let beating = false;
  setInterval(() => { if (beating || reverting) return; beating = true; feelPulse().catch(() => {}).finally(() => { beating = false; }); }, 2000);
  app.on('child-process-gone', (_e, d) => { if (d.type === 'GPU' && d.reason !== 'clean-exit' && onTrial()) designFailed('That design was too much for the graphics card'); });
  scam.open(app.getPath('userData'));
  adblock.start();
  ext.onYouTube(reloadYouTube);
  if (settings.dns !== 'pc') setDns();
  ext.youtubeLevel(settings.yt === 'strip' ? 2 : 0);
  for (const f of store.load('held', [])) if (/Unconfirmed \d+\.pane$/.test(f)) fsx.rm(f, { force: true }, () => {});
  store.save('held', []);
  setUp(session.defaultSession, false);
  setUp(session.fromPartition('incognito'), true);
  // Before any page opens, because a page that is already open cannot start using it.
  const late = MEDIA && await Promise.race([getMedia().then((ok) => !ok), new Promise((go) => { setTimeout(() => go(true), 15000); })]);
  ext.onAsk((win, q) => { const w = windows.find((x) => x.win === win) || windows[0]; return w ? ask(w, q) : false; });
  await ext.start(() => { extVersion++; pushAll(); });
  if (settings.adEngine === 'ublock') gate = Promise.race([ext.ready(), new Promise((go) => { setTimeout(go, 6000); })]).then(() => { gate = null; });
  if (!restore()) newWindow(false);
  if (linkIn(process.argv)) openTab(windows[0], linkIn(process.argv));
  if (late) mediaLate();
  if (settings.adEngine === 'ublock' && !ext.ublock()) setTimeout(() => { if (windows[0]) toUi(windows[0], 'toast', { text: 'Zeepy uses uBlock to block ads.', button: 'Add uBlock', cmd: 'get-ublock' }); }, 2500);
  if (INSTALLED && !STORE) { afterUpdate(); setTimeout(lookForUpdate, 40000); setInterval(lookForUpdate, 6 * 3600e3); }
  settings.pwNever = settings.pwNever && typeof settings.pwNever === 'object' ? settings.pwNever : {};
  if (!process.env.PANE_TEST) setTimeout(freshList, 4000);
  setInterval(freshList, 3600e3);
  powerMonitor.on('lock-screen', () => vault.lock());
  watchMouse();
  setInterval(nap, 15000);
});

if (process.env.PANE_TEST) module.exports = global.__pane = { scam, vault, lookForUpdate, installUpdate, afterUpdate, update, ready: () => ready, guard, look, resting, steady, designNow, askfile, topSites, share, takeFile, search, local, toUrl, speed, nap, prompts, useWallpaper, playing, openPopup, settings: () => settings, windows, tabs, L, ext, dock, dropAt, sleep, openTab, activeGroup, activeTab, downloads, layout };
