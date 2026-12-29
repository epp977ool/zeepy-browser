// Zeepy Browser 1.0, by Zeepy
// Runs in every tab before the page does.
const { contextBridge, ipcRenderer, webFrame, webUtils } = require('electron');
// A file dropped on one of Zeepy's own pages, handed over by its place on the PC.
const dropped = (file) => ipcRenderer.invoke('wall-drop', webUtils.getPathForFile(file));
const top = window === window.top;

// The page shown when a site did not open. Websites cannot make or click this one.
if (top && location.protocol === 'chrome-error:') {
  let drawn = '';
  const paint = (f) => {
    if (!f || !document.documentElement || drawn === JSON.stringify(f)) return;
    drawn = JSON.stringify(f);
    const css = { bg: f.bg, text: f.dark ? '#eceae4' : '#23252b', dim: f.dark ? '#a3a7b1' : '#5f636e', line: f.dark ? '#4a505d' : '#bdb9b0', red: f.dark ? '#ff6b5e' : '#c62f22' };
    const make = (tag, style, ...kids) => { const n = document.createElement(tag); n.style.cssText = style; n.append(...kids); return n; };
    const svg = (d, w) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.style.cssText = `width:${w}px;height:${w}px;display:block`; const p = (dd, fill, stroke) => { const q = document.createElementNS('http://www.w3.org/2000/svg', 'path'); q.setAttribute('d', dd); q.style.cssText = `fill:${fill};stroke:${stroke};stroke-width:2;stroke-linecap:round;stroke-linejoin:round`; s.append(q); }; for (const x of d) p(...x); return s; };
    const btn = (text, style, act) => { const b = make('button', `font:600 15px "Segoe UI",system-ui,sans-serif;padding:10px 22px;border-radius:22px;cursor:pointer;${style}`, text); b.addEventListener('click', (e) => { if (e.isTrusted) act(b); }); return b; };
    const ghost = `background:transparent;color:${css.text};border:1px solid ${css.line};`;
    const more = make('div', `display:none;margin-top:28px;border-top:1px solid ${css.line};padding-top:20px`, ...f.more.map((t) => make('p', `margin:0 0 12px;color:${css.dim}`, t)), ...(f.by ? [make('p', `margin:0 0 12px;color:${css.dim}`, `Certificate made by: ${f.by}`)] : []), make('p', `margin:0;color:${css.dim};font-size:13px`, f.desc));
    if (f.canGo) more.append(make('div', 'margin-top:20px', btn(`Proceed to ${f.host} (${f.near ? 'not verified' : 'unsafe'})`, `background:transparent;color:${css.red};border:1px solid ${css.red};max-width:100%;overflow-wrap:anywhere;`, () => ipcRenderer.send('fail-act', 'proceed'))));
    const details = btn('Details', ghost, (b) => { const open = more.style.display === 'none'; more.style.display = open ? 'block' : 'none'; b.textContent = open ? 'Hide details' : 'Details'; b.setAttribute('aria-expanded', String(open)); });
    const reload = btn('Reload', `background:${f.hot[0]};color:${f.hot[1]};border:0;`, () => ipcRenderer.send('fail-act', 'reload'));
    const box = make('main', 'width:min(600px,calc(100vw - 48px));margin:12vh auto 40px;font:16px/1.6 "Segoe UI",system-ui,sans-serif', svg([['M12 3L1.800 20.500h20.400z', css.red, css.red], ['M12 9.500v5M12 17.500v.01', 'none', f.bg]], 72),
      make('h1', 'font-size:27px;font-weight:600;line-height:1.3;margin:22px 0 10px', f.title), make('p', `margin:0;color:${css.dim};overflow-wrap:anywhere`, f.text),
      make('div', 'display:flex;gap:10px;margin-top:30px', reload, btn('Go back', ghost, () => ipcRenderer.send('fail-act', 'back')), make('span', 'flex:1'), details), more);
    document.documentElement.style.cssText = `background:${css.bg};color-scheme:${f.dark ? 'dark' : 'light'}`;
    const body = make('body', `margin:0;min-height:100vh;background:${css.bg};color:${css.text}`, box);
    if (document.body) document.body.replaceWith(body); else document.documentElement.append(body);
    document.title = f.title;
  };
  const ask = () => ipcRenderer.invoke('fail-info').then(paint).catch(() => {});
  ipcRenderer.on('fail-page', (_e, f) => { if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => paint(f)); else paint(f); });
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', ask); else ask();
}

// The built-in New Tab page is the only page that can talk to the app.
if (top && location.protocol === 'file:' && location.pathname.endsWith('/ui/newtab.html')) {
  contextBridge.exposeInMainWorld('pane', { send: (cmd, arg) => ipcRenderer.send('newtab', cmd, arg), on: (fn) => ipcRenderer.on('newtab', (_e, c) => fn(c)), picks: (fn) => ipcRenderer.on('newtab-picks', (_e, c) => fn(c)), rest: (fn) => ipcRenderer.on('newtab-rest', (_e, c) => fn(c)),
    askFiles: async (files, text, how) => ipcRenderer.invoke('ask-files', await Promise.all(files.map(async (f) => { const p = webUtils.getPathForFile(f); return p ? { path: p } : { name: f.name || 'picture.png', bytes: new Uint8Array(await f.arrayBuffer()) }; })), text, how),
    share: (what, arg) => ipcRenderer.invoke('share', what, arg), suggest: (what, arg) => ipcRenderer.invoke('suggest', what, arg), drop: dropped, community: (fresh) => ipcRenderer.invoke('design-community', fresh), use: (n, parts) => ipcRenderer.invoke('shared-use', n, parts), check: (name, bytes) => ipcRenderer.invoke('design-check', name, bytes) });
}

// The page shown in place of a scam site.
if (top && location.protocol === 'file:' && location.pathname.endsWith('/ui/warn.html')) {
  contextBridge.exposeInMainWorld('pane', { info: () => ipcRenderer.invoke('warn-info'), act: (what) => ipcRenderer.send('warn-act', what) });
}

// Saved passwords. The page's own scripts cannot see or use any of this. A login is only filled in
// after you press the button in Zeepy's window, and only what you typed yourself is offered for saving.
if (top && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))) {
  const shown = (n) => n.isConnected && !n.disabled && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
  const secrets = () => [...document.querySelectorAll('input[type="password"]')].filter(shown);
  const names = (near) => { const box = near.form || document; const all = [...box.querySelectorAll('input:not([type]),input[type="text"],input[type="email"],input[type="tel"]')].filter(shown).filter((n) => near.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_PRECEDING); return all.find((n) => /username|email/.test(n.autocomplete)) || all[all.length - 1]; };
  let told = false; let typed = null; let name = null;
  const look = () => { if (told) return; const p = secrets(); if (p.length === 1 && p[0].autocomplete !== 'new-password') { told = true; ipcRenderer.send('pw-form'); } };
  const soon = () => { look(); setTimeout(look, 900); setTimeout(look, 2500); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', soon); else soon();
  addEventListener('focusin', () => setTimeout(look, 50), true);
  addEventListener('input', (e) => {
    const n = e.target;
    if (!e.isTrusted || !(n instanceof HTMLInputElement)) return;
    // Showing a password turns its box into a text box, so remember that it was one.
    if (n.type === 'password' || n === (typed && typed.box)) { const u = names(n); typed = { box: n, pass: n.value, user: u ? u.value.trim() : '' }; } else if (n.type === 'email' || /username|email/.test(n.autocomplete)) name = n;
  }, true);
  const sent = () => {
    if (typed && typed.pass) { const u = typed.box.isConnected ? names(typed.box) : null; ipcRenderer.send('pw-used', { user: u ? u.value.trim() : typed.user, pass: typed.pass }); typed = null; } else if (name && name.value.trim()) ipcRenderer.send('pw-user', name.value.trim());
  };
  addEventListener('submit', sent, true);
  addEventListener('keydown', (e) => { if (e.isTrusted && e.key === 'Enter' && e.target instanceof HTMLInputElement) sent(); }, true);
  addEventListener('click', (e) => { if (e.isTrusted && e.target.closest && e.target.closest('button,input[type="submit"],input[type="button"],[role="button"]') && !/show|hide|reveal|eye/i.test(`${e.target.closest('button,input,[role="button"]').getAttribute('aria-label') || ''} ${e.target.closest('button,input,[role="button"]').textContent}`)) sent(); }, true);
  ipcRenderer.on('pw-fill', (_e, d, site) => {
    if (location.origin !== site) return;
    const p = secrets()[0];
    const put = (n, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(n, v); n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); };
    const u = p ? names(p) : [...document.querySelectorAll('input[type="email"],input[autocomplete*="username"],input[autocomplete*="email"]')].find(shown);
    if (u && d.user) put(u, d.user);
    if (p) { put(p, d.pass); p.focus(); }
  });
}

if (top && location.protocol === 'file:' && location.pathname.endsWith('/ui/design.html')) {
  contextBridge.exposeInMainWorld('pane', { send: (cmd, arg) => ipcRenderer.send('design', cmd, arg), on: (fn) => ipcRenderer.on('design', (_e, d) => fn(d)), drop: dropped, share: (what, arg) => ipcRenderer.invoke('share', what, arg),
    community: (fresh) => ipcRenderer.invoke('design-community', fresh), check: (name, bytes) => ipcRenderer.invoke('design-check', name, bytes),
    use: (n, parts) => ipcRenderer.invoke('shared-use', n, parts), take: (d) => ipcRenderer.invoke('design-take', d), full: (d) => ipcRenderer.invoke('design-full', d) });
}

// An extension's popup or settings page.
if (top && location.protocol === 'chrome-extension:') {
  contextBridge.exposeInMainWorld('paneExt', { open: (url) => ipcRenderer.invoke('ext-page', 'open', url), settings: () => ipcRenderer.invoke('ext-page', 'settings'), active: () => ipcRenderer.invoke('ext-page', 'active') });
  const { code, popup } = ipcRenderer.sendSync('ext-page-code') || {};
  if (code) webFrame.executeJavaScript(code).catch(() => {});
  if (popup) {
    // Keep the popup window as big as what is in it, also when it changes.
    webFrame.insertCSS('html{width:max-content!important;max-width:800px;height:max-content!important}');
    addEventListener('DOMContentLoaded', () => {
      const h = document.documentElement;
      new ResizeObserver(() => ipcRenderer.send('ext-size', { w: Math.ceil(h.offsetWidth), h: Math.ceil(h.offsetHeight) })).observe(h);
    });
  }
}

// Effects around the mouse, in a world of their own that the page's scripts cannot see into.
if (top && /^(https?|file):$/.test(location.protocol)) {
  ipcRenderer.on('cursor', (_e, code) => { webFrame.executeJavaScriptInIsolatedWorld(1207, [{ code }]).catch(() => {}); });
  addEventListener('DOMContentLoaded', () => ipcRenderer.send('cursor-ask'));
}

// Tell the app about a page that relies on the browser's own white background.
if (top && /^https?:$/.test(location.protocol)) {
  const look = () => {
    const clear = (n) => !n || (/^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(n).backgroundColor) && getComputedStyle(n).backgroundImage === 'none');
    if (clear(document.documentElement) && clear(document.body) && !/dark/.test(getComputedStyle(document.documentElement).colorScheme)) ipcRenderer.send('plain-page');
  };
  addEventListener('DOMContentLoaded', look);
  addEventListener('load', () => setTimeout(look, 300));
}

// Many sites have a dark mode behind a switch of their own and ignore what the browser asks for.
// Most keep it as a word on the page's root, so the usual ones are tried. One only stays if the page
// really turns dark with light text. Nothing is clicked or sent. What worked is remembered for that
// site until Zeepy closes, so its next page starts dark. If a page turns light again by itself it is
// put back, but a click on the site's own switch is left alone.
if (top && /^https?:$/.test(location.protocol) && !/(^|\.)youtube(-nocookie|kids)?\.com$/.test(location.hostname)) {
  // Zeepy says what the theme is. The browser's own answer to the page can be missing or late.
  let state = ipcRenderer.sendSync('dark-state') || {};
  let undo = null; let used = -1; let chosen = false; let clicked = 0; let redone = 0; let last = 0;
  const lum = (c) => { const m = /rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:[,/ ]+([\d.]+))?/.exec(c); return !m || (m[4] !== undefined && +m[4] < 0.5) ? null : (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) / 255; };
  // How light the page is behind a few spots spread over the window, and how light its text is.
  const shade = () => {
    const root = document.documentElement;
    const empty = /dark/.test(getComputedStyle(root).colorScheme) ? 0.07 : 1;
    const at = [[0.5, 0.5], [0.5, 0.25], [0.5, 0.8], [0.2, 0.6], [0.8, 0.6], [0.04, 0.9], [0.96, 0.4]].map(([x, y]) => {
      for (let n = document.elementFromPoint(innerWidth * x, innerHeight * y); n; n = n.parentElement) { if (/^(IMG|VIDEO|CANVAS|IFRAME)$/.test(n.tagName)) return null; const l = lum(getComputedStyle(n).backgroundColor); if (l !== null) return l; }
      return empty;
    }).filter((l) => l !== null).sort((a, b) => a - b);
    return { back: at.length ? at[at.length >> 1] : null, text: lum(getComputedStyle(document.body).color) ?? 0 };
  };
  const both = () => [document.documentElement, document.body].filter(Boolean);
  const set = (k, v) => () => both()[0].setAttribute(k, v);
  const cls = (...names) => () => both().forEach((n) => n.classList.add(...names));
  // "theme-light" becomes "theme-dark", data-theme="light" becomes "dark", and so on.
  const swap = () => both().forEach((n) => { for (const a of [...n.attributes]) if ((a.name === 'class' || (a.name.startsWith('data-') && !/light|dark/.test(a.name))) && a.value.length < 2000 && !/^[[{]/.test(a.value)) { const v = a.value.replace(/(^|[\s_-])(light|day)(?=$|[\s_-]|mode|theme)/gi, (_m, s, w) => s + (/^d/i.test(w) ? 'night' : w[0] === 'L' ? 'Dark' : 'dark')).replace(/(^|[\s_-])(theme|color-scheme|clientpref)-(auto|os|system)(?=$|\s)/g, '$1$2-dark'); if (v !== a.value) n.setAttribute(a.name, v); } });
  const TRIES = [swap, set('data-theme', 'dark'), () => { set('data-color-mode', 'dark')(); if (!both()[0].dataset.darkTheme) both()[0].dataset.darkTheme = 'dark'; }, () => both()[0].classList.add('dark'), set('data-bs-theme', 'dark'), () => both().forEach((n) => n.setAttribute('data-md-color-scheme', 'slate')), set('data-mode', 'dark'), set('data-color-scheme', 'dark'), set('theme', 'dark'), set('dark', ''), () => document.body && document.body.setAttribute('data-theme', 'dark'), cls('dark-mode'), cls('theme-dark'), cls('dark-theme'), cls('darkmode', 'dark'), cls('night-mode'), cls('skin-theme-clientpref-night')];
  const attempt = (t) => {
    const was = both().map((n) => [n, [...n.attributes].map((a) => [a.name, a.value])]);
    t();
    return () => { for (const [n, list] of was) { for (const a of [...n.attributes]) if (!list.some(([k]) => k === a.name)) n.removeAttribute(a.name); for (const [k, v] of list) if (n.getAttribute(k) !== v) n.setAttribute(k, v); } };
  };
  const good = () => { const now = shade(); return now.back !== null && now.back < 0.3 && now.text > 0.45; };
  const go = () => {
    if (!document.body) return;
    if (!state.dark) { if (undo) { undo(); undo = null; } return; }
    if (chosen) return;
    // Told "dark" by Zeepy but not by the browser: have Zeepy correct that first.
    if (!matchMedia('(prefers-color-scheme: dark)').matches && !state.fixed) { state.fixed = true; ipcRenderer.send('dark-unheard'); setTimeout(go, 200); }
    const first = shade();
    if (first.back === null || first.back < 0.5) return;
    // Colours that fade over would still read as light, so fades wait while this is worked out.
    const still = new CSSStyleSheet();
    still.replaceSync('*,*::before,*::after{transition:none!important}');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, still];
    try {
      const order = TRIES.map((_t, n) => n);
      if (state.known >= 0) order.unshift(state.known);
      for (const n of order) {
        const back = attempt(TRIES[n]);
        if (good()) { if (!undo) undo = back; used = n; ipcRenderer.send('dark-worked', n); break; }
        back();
      }
    } finally { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== still); }
  };
  // What worked on this site before goes on as soon as the page has a root, so it does not flash white.
  let early = null;
  if (state.dark && state.known >= 0) {
    const put = () => { early = attempt(TRIES[state.known]); };
    if (document.documentElement) put(); else { const o = new MutationObserver(() => { if (document.documentElement) { o.disconnect(); put(); } }); o.observe(document, { childList: true }); }
  }
  // Once the page is there: keep that if it really made this page dark, and take it off if not.
  const settle = () => {
    if (!early) return;
    const back = early; early = null;
    const more = attempt(TRIES[state.known]);
    const undoBoth = () => { more(); back(); };
    if (good()) { undo = undoBoth; used = state.known; } else undoBoth();
  };
  // Pages that swap their content without loading, and scripts that set the theme late.
  let soon = null;
  const watch = () => {
    const look = () => {
      clearTimeout(soon);
      soon = setTimeout(() => {
        if (!state.dark || chosen || !document.body) return;
        const s = shade();
        if (s.back === null || s.back < 0.5) return;
        if (used >= 0 && Date.now() - clicked < 1500) { chosen = true; return; }
        // Never argue with a page for long.
        if (Date.now() - last > 60000) redone = 0;
        last = Date.now(); redone += 1;
        if (redone <= 6) go();
      }, 60);
    };
    new MutationObserver(look).observe(document.documentElement, { attributes: true });
    new MutationObserver(look).observe(document.body, { attributes: true });
    // Some pages replace the body whole.
    new MutationObserver((l) => { if (l.some((m) => [...m.addedNodes].includes(document.body))) { new MutationObserver(look).observe(document.body, { attributes: true }); look(); } }).observe(document.documentElement, { childList: true });
  };
  addEventListener('click', (e) => { if (e.isTrusted && !(e.target.closest && e.target.closest('a[href]:not([href^="#"])'))) clicked = Date.now(); }, true);
  addEventListener('DOMContentLoaded', () => { settle(); go(); watch(); });
  // Again once styles and scripts are in.
  addEventListener('load', () => { go(); setTimeout(go, 400); setTimeout(go, 1500); setTimeout(go, 4000); });
  ipcRenderer.on('dark-again', (_e, now) => { state = { ...state, ...now }; chosen = false; setTimeout(go, 50); });
}

// Someone may have posted a design here. Look for its code once, and let the app offer it.
if (top && location.protocol === 'https:' && !/(^|\.)youtube\.com$/.test(location.hostname)) {
  addEventListener('load', () => setTimeout(() => {
    const text = document.body ? document.body.textContent : '';
    if (text.length > 4e6) return;
    const m = /(?:ZEEPY|PANE)2\.[\w-]{40,}/.exec(text) || /PANE1 \{.*\}/.exec(text);
    if (m) ipcRenderer.send('page-design', m[0]);
  }, 1200));
}

// Get a link's site ready while the mouse rests on it, and remember that something was typed,
// so a half-written message never goes to sleep.
if (/^https?:$/.test(location.protocol)) {
  let wait = null;
  let over = null;
  addEventListener('pointerover', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a === over) return;
    over = a;
    clearTimeout(wait);
    if (a && a.origin !== location.origin && a.protocol === 'https:') wait = setTimeout(() => ipcRenderer.send('near', a.origin), 65);
  }, { capture: true, passive: true });
  let typed = false;
  addEventListener('input', (e) => { if (!typed && e.isTrusted) { typed = true; ipcRenderer.send('typed', true); } }, true);
  addEventListener('submit', () => { typed = false; ipcRenderer.send('typed', false); }, true);
}

// Ad blocking inside the page. This has to finish before the page's own scripts start.
if (/^https?:$/.test(location.protocol)) {
  const { css, js, skip, twitch } = ipcRenderer.sendSync('page-rules', location.href, top) || {};
  if (skip) skipAds();
  if (twitch) hideTwitchAds();
  if (js) webFrame.executeJavaScript(js).catch(() => {});
  if (css) webFrame.insertCSS(css, { cssOrigin: 'user' });
}

// Passkeys and security keys. Many sites ask for one as soon as their sign-in page opens, and here
// that would bring up a Windows Security window. Zeepy lets a request through only after the person
// picked a passkey button. YouTube has no use for this, and is left untouched.
if (/^https?:$/.test(location.protocol) && !/(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname)) {
  const PICK = /pass-?\s?key|(security|hardware|access|usb)[\s-]+key|windows hello|yubi-?key|\bfido|webauthn|fingerprint|biometric|\bface id|(face|touch)[\s-]+(id|recognition)|try again|retry|通行密[钥鑰]|安全密[钥鑰]|パスキー|패스키|kunci (laluan|keselamatan|sandi)/i;
  const MAKE = /creat|\badd\b|regist|set[\s-]?up|enable|turn on/i;
  addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    const hit = e.composedPath().find((n) => n.matches && n.matches('button,a,label,li,input,summary,[role=button],[role=link],[role=option],[role=menuitem],[role=radio],[tabindex]'));
    if (!hit) return;
    const text = [hit.getAttribute('aria-label'), hit.title, hit.tagName === 'INPUT' && /^(button|submit)$/.test(hit.type) ? hit.value : hit.textContent].filter(Boolean).join(' ').slice(0, 300);
    ipcRenderer.send('passkey-click', { pick: PICK.test(text), make: MAKE.test(text) });
  }, true);
  contextBridge.executeInMainWorld({ args: [(make) => ipcRenderer.invoke('passkey', make)], func: (allowed) => {
    const C = window.CredentialsContainer;
    if (!C || !window.PublicKeyCredential) return;
    const no = () => new DOMException('The operation either timed out or was not allowed.', 'NotAllowedError');
    const gate = (make) => ({ apply(real, self, args) {
      const o = args[0];
      if (!o || !o.publicKey) return Reflect.apply(real, self, args);
      const quit = o.signal;
      if (quit && quit.aborted) return Promise.reject(quit.reason);
      // The silent kind waits in the background and shows nothing until it is cancelled.
      if (o.mediation === 'conditional') return make ? Promise.reject(no()) : new Promise((_, fail) => { if (quit) quit.addEventListener('abort', () => fail(quit.reason), { once: true }); });
      return allowed(make).then((ok) => { if (!ok) throw no(); return Reflect.apply(real, self, args); });
    } });
    C.prototype.get = new Proxy(C.prototype.get, gate(false));
    C.prototype.create = new Proxy(C.prototype.create, gate(true));
    const P = window.PublicKeyCredential;
    if (P.isConditionalMediationAvailable) P.isConditionalMediationAvailable = new Proxy(P.isConditionalMediationAvailable, { apply: () => Promise.resolve(false) });
  } });
}

// Let a YouTube ad start, then run it to its end at once. The page, its scripts and its
// requests are left exactly as YouTube sent them. The style sheet hides the picture meanwhile.
function skipAds() {
  let on = false;
  let rate = 1;
  const step = () => {
    const player = document.querySelector('.html5-video-player.ad-showing, .html5-video-player.ad-interrupting');
    const v = player && player.querySelector('video');
    if (!v) {
      if (on) {
        on = false;
        const main = document.querySelector('.html5-video-player video');
        if (main) main.playbackRate = rate;
        ipcRenderer.send('ad', false);
      }
      return;
    }
    if (!on) { on = true; rate = v.playbackRate > 4 ? 1 : v.playbackRate; ipcRenderer.send('ad', true); }
    if (Number.isFinite(v.duration) && v.duration > 0 && v.currentTime < v.duration - 0.3) {
      v.playbackRate = 16;
      v.currentTime = v.duration - 0.1;
    }
    const button = player.querySelector('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern');
    if (button) button.click();
  };
  const watch = new MutationObserver(step);
  const find = () => { const p = document.querySelector('.html5-video-player'); if (p && p !== find.seen) { find.seen = p; watch.disconnect(); watch.observe(p, { attributes: true, attributeFilter: ['class'] }); } step(); };
  setInterval(find, 300);
}

// Twitch sends the ad in place of the stream, so there is nothing to jump to. It plays out
// covered and silent instead, and the stream comes back when Twitch sends it again.
function hideTwitchAds() {
  let box = null;
  setInterval(() => {
    const mark = document.querySelector('[data-a-target="video-ad-label"], [data-a-target="video-ad-countdown"], [data-test-selector="ad-banner-default-text"]');
    const now = mark && mark.getClientRects().length ? (mark.closest('.video-player__container, .video-player') || document.querySelector('.video-player__container, .video-player')) : null;
    if (now === box) return;
    if (box) box.classList.remove('pane-ad');
    if (now) now.classList.add('pane-ad');
    if (!!now !== !!box) ipcRenderer.send('ad', !!now);
    box = now;
  }, 400);
}

// Notice when YouTube's player gives up or stops loading, so the app can pick the video up again.
if (top && /^(www|m)\.youtube\.com$/.test(location.hostname)) {
  let v = '';
  let at = 0;
  let start = 0;
  let stuck = 0;
  let told = false;
  let fine = false;
  setInterval(() => {
    const now = new URLSearchParams(location.search).get('v') || '';
    if (now !== v) { v = now; at = 0; start = 0; stuck = 0; told = false; fine = false; }
    if (!v || told) return;
    const player = document.querySelector('#movie_player, .html5-video-player');
    const m = player && player.querySelector('video');
    if (!player || player.classList.contains('ad-showing')) return;
    const box = player.querySelector('.ytp-error');
    const broken = player.classList.contains('ytp-error') || (box && box.offsetHeight > 0);
    if (m && !broken && m.currentTime > 0) { if (!start) start = Date.now(); if (m.currentTime !== at) stuck = 0; at = m.currentTime; if (!fine && !m.paused && Date.now() - start > 180000) { fine = true; ipcRenderer.send('player-ok'); } }
    if (m && !broken && !m.paused && m.readyState < 3 && navigator.onLine) stuck++; else if (!broken) stuck = 0;
    // An error before anything played is usually a private or removed video. Leave that alone.
    if ((broken && start) || stuck >= 20) { told = true; ipcRenderer.send('player-error', { live: !!player.querySelector('.ytp-live'), signedOut: !!document.querySelector('a[href*="accounts.google.com/ServiceLogin"]'), failed: performance.getEntriesByType('resource').filter((r) => r.responseStatus >= 400).map((r) => { const u = new URL(r.name); return `${r.responseStatus}  ${u.hostname.replace(/^rr?\d+---[^.]+/, 'video')}${u.pathname.slice(0, 50)}`; }), v, at, why: broken ? 'error' : 'stall', played: start ? (Date.now() - start) / 1000 : 0 }); }
  }, 1000);
}

// Chrome Web Store: swap the greyed-out "Add to Chrome" for a button that works here.
if (top && location.hostname === 'chromewebstore.google.com') {
  const idNow = () => (/\/detail\/(?:[^/]+\/)?([a-p]{32})(?:[/?#]|$)/.exec(location.pathname) || [])[1];
  const btn = document.createElement('button');
  let shownFor = null;
  let misses = 0;
  const label = (state) => {
    btn.dataset.state = state;
    btn.textContent = { add: 'Add to Zeepy', busy: 'Adding…', added: 'Added to Zeepy ✓' }[state];
    btn.disabled = state !== 'add';
    btn.style.background = state === 'added' ? '#188038' : '#0b57d0';
    btn.style.opacity = state === 'busy' ? '.7' : '1';
  };
  btn.id = 'pane-add';
  btn.style.cssText = 'font:500 15px/1 "Google Sans",Roboto,"Segoe UI",sans-serif;color:#fff;border:0;border-radius:100px;padding:13px 26px;cursor:pointer;white-space:nowrap';
  // isTrusted: only a real click by the person counts, never one the page makes.
  btn.addEventListener('click', (e) => { if (!e.isTrusted) return; e.stopPropagation(); label('busy'); ipcRenderer.send('store-add', idNow()); });
  ipcRenderer.on('store-state', (_e, id, added) => { if (id === idNow()) label(added ? 'added' : 'add'); });
  setInterval(() => {
    const id = idNow();
    if (!id) { btn.remove(); shownFor = null; return; }
    if (shownFor !== id) { shownFor = id; misses = 0; label('add'); ipcRenderer.send('store-ask', id); }
    for (const n of document.querySelectorAll('[data-pane-hidden]')) if (n.isConnected && n.style.display !== 'none') n.style.display = 'none';
    if (btn.isConnected) return;
    const theirs = [...document.querySelectorAll('button')].find((b) => b !== btn && b.disabled && /chrome/i.test(b.textContent));
    if (theirs) { theirs.dataset.paneHidden = ''; theirs.style.display = 'none'; theirs.after(btn); }
    else if (++misses > 4) { const h = document.querySelector('h1'); if (h) h.after(btn); }
    // "Switch to Chrome to install extensions" is not true here.
    const link = [...document.querySelectorAll('a,button')].find((a) => /^\s*Install Chrome\s*$/i.test(a.textContent));
    let bar = link;
    while (bar && bar.parentElement && !/Switch to Chrome/i.test(bar.textContent)) bar = bar.parentElement;
    if (bar && !bar.contains(btn) && !bar.querySelector('h1')) { bar.dataset.paneHidden = ''; bar.style.display = 'none'; }
  }, 500);
}

// Report the main thing playing in this frame, for the Now Playing panel.
if (/^https?:$/.test(location.protocol)) {
  let last = '';
  let shown = null;
  const heard = new WeakSet();
  const MUSIC = /(^|\.)(music\.youtube|open\.spotify|soundcloud|music\.apple|deezer|tidal|bandcamp|music\.amazon)\.com$/;
  const MOVIE = /(^|\.)(netflix|disneyplus|primevideo|max|hulu|crunchyroll|viu|mewatch|iq)\.(com|sg)$/;
  const live = (m) => { try { return m.srcObject instanceof MediaStream; } catch { return false; } };
  const look = () => {
    const all = [...document.querySelectorAll('video,audio')];
    for (const m of all) if (!m.paused && !m.muted && m.volume > 0) heard.add(m);
    // Silent looping clips and short sound effects are not worth listing.
    const m = all.filter((x) => heard.has(x) && x.isConnected && !x.ended && (live(x) || x.duration > 8))
      .sort((a, b) => a.paused - b.paused || b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight)[0];
    shown = m || null;
    let d = null;
    if (m) {
      const info = navigator.mediaSession && navigator.mediaSession.metadata;
      const h = location.hostname;
      const forever = m.duration === Infinity;
      const art = info && info.artwork && info.artwork.length ? info.artwork[info.artwork.length - 1].src : null;
      d = { kind: live(m) ? 'Call' : MUSIC.test(h) || m.tagName === 'AUDIO' ? 'Music' : forever ? 'Live stream' : MOVIE.test(h) || m.duration > 4200 ? 'Movie' : 'Video',
        playing: !m.paused, video: m.tagName === 'VIDEO' && !live(m), title: (info && info.title) || (top ? document.title : ''), by: (info && info.artist) || '',
        art: art && /^(https|data):/.test(art) ? art : null, at: Math.floor(m.currentTime), of: forever || !m.duration ? 0 : Math.floor(m.duration) };
    }
    const sig = JSON.stringify(d);
    if (sig !== last) { last = sig; ipcRenderer.send('media', d); }
  };
  setInterval(look, 1000);
  for (const ev of ['play', 'pause', 'ended']) document.addEventListener(ev, () => setTimeout(look, 50), true);
  ipcRenderer.on('media-act', (_e, { act, to }) => {
    if (!shown) return;
    if (act === 'toggle') { if (shown.paused) shown.play().catch(() => {}); else shown.pause(); }
    if (act === 'seek' && Number.isFinite(shown.duration)) shown.currentTime = Math.min(Math.max(0, to), shown.duration - 0.1);
  });
}

// Translate the page in place: swap each piece of text, and remember the original.
if (top && /^https?:$/.test(location.protocol)) {
  const SKIP = 'script,style,noscript,code,pre,textarea,input,svg,[contenteditable=""],[contenteditable=true],[translate=no],.notranslate';
  const before = new Map();
  const ours = new WeakMap();
  let on = false;
  let run = 0;
  let timer = null;
  const work = async () => {
    const mine = run;
    const walk = document.createTreeWalker(document.body || document, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (/\p{L}{2}|[\u3040-\u9fff\uac00-\ud7af]/u.test(n.data) && ours.get(n) !== n.data && n.parentElement && !n.parentElement.closest(SKIP)) nodes.push(n);
    }
    // What is on screen goes first.
    const seen = (n) => { const r = n.parentElement.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0; };
    const order = nodes.map((n) => [n, seen(n)]).sort((a, b) => b[1] - a[1]).map(([n]) => n);
    for (let i = 0; i < order.length; i += 150) {
      const part = order.slice(i, i + 150);
      const text = part.map((n) => n.data);
      const out = await ipcRenderer.invoke('translate', text.map((t) => t.trim().slice(0, 3000)));
      if (mine !== run || !out) return;
      part.forEach((n, k) => {
        if (n.data !== text[k] || !out[k]) return;
        before.set(n, text[k]);
        const v = text[k].match(/^\s*/)[0] + out[k] + text[k].match(/\s*$/)[0];
        ours.set(n, v);
        n.data = v;
      });
    }
    for (const n of before.keys()) if (!n.isConnected) before.delete(n);
  };
  const soon = () => { if (on && !timer) timer = setTimeout(async () => { try { await work(); } finally { timer = null; } }, 600); };
  const watch = new MutationObserver((list) => { if (list.some((m) => m.type === 'childList' ? m.addedNodes.length : ours.get(m.target) !== m.target.data)) soon(); });
  ipcRenderer.on('translate', (_e, to) => {
    run++;
    watch.disconnect();
    for (const [n, t] of before) if (ours.get(n) === n.data) n.data = t;
    for (const n of before.keys()) ours.delete(n);
    before.clear();
    on = !!to;
    if (on) { watch.observe(document.documentElement, { childList: true, subtree: true, characterData: true }); work(); }
  });
  const guess = () => {
    const text = (document.body ? document.body.innerText : '').slice(0, 3000);
    const share = (re) => (text.match(re) || []).length / Math.max(1, text.replace(/\s/g, '').length);
    for (const [l, re] of [['ja', /[\u3040-\u30ff]/g], ['ko', /[\uac00-\ud7af]/g], ['zh', /[\u4e00-\u9fff]/g], ['ru', /[\u0400-\u04ff]/g], ['th', /[\u0e00-\u0e7f]/g], ['ar', /[\u0600-\u06ff]/g], ['hi', /[\u0900-\u097f]/g], ['ta', /[\u0b80-\u0bff]/g]]) if (share(re) > 0.2) return l;
    return document.documentElement.lang || '';
  };
  addEventListener('DOMContentLoaded', () => setTimeout(() => ipcRenderer.send('page-lang', guess()), 400));
}

// After a click or a copy, the app looks for a harmful command on the clipboard.
if (/^https?:$/.test(location.protocol)) {
  let last = 0;
  const tell = () => { if (Date.now() - last > 300) { last = Date.now(); ipcRenderer.send('clicked'); } };
  for (const ev of ['click', 'copy', 'keyup']) addEventListener(ev, (e) => { if (ev !== 'keyup' || e.key === 'Enter') tell(); }, true);
}
