// Zeepy Browser 1.0, by Zeepy
// Added in front of an extension's background script. Electron has no keyboard-command,
// context-menu, notification, window or navigation API, and many extensions (uBlock Origin
// Lite too) stop at start-up when one is missing. These stand-ins do nothing, but let the rest run.
(() => {
  const event = () => ({ addListener() {}, removeListener() {}, hasListener: () => false });
  const quiet = (answers) => new Proxy({}, { get: (t, k) => {
    if (typeof k !== 'string') return undefined;
    if (!(k in t)) {
      if (/^on[A-Z]/.test(k)) t[k] = event();
      else if (/^[A-Z]/.test(k)) t[k] = {};
      else {
        t[k] = (...args) => {
          const cb = typeof args[args.length - 1] === 'function' ? args.pop() : null;
          const v = answers[k];
          if (cb) setTimeout(() => cb(v));
          return Promise.resolve(v);
        };
      }
    }
    return t[k];
  } });
  const missing = { commands: { getAll: [] }, contextMenus: {}, notifications: { getAll: {} }, webNavigation: { getAllFrames: [] },
    windows: { getAll: [], getCurrent: { id: 1, focused: true }, getLastFocused: { id: 1, focused: true } } };
  for (const api of new Set([globalThis.chrome, globalThis.browser])) {
    if (!api) continue;
    // Constants Electron leaves out. uBlock Origin Lite cannot save any setting without the first.
    for (const [name, key] of [['tabs', 'TAB_ID_NONE'], ['windows', 'WINDOW_ID_NONE']]) {
      try { if (api[name] && api[name][key] === undefined) Object.defineProperty(api[name], key, { configurable: true, value: -1 }); } catch { /* fixed object */ }
    }
    for (const [name, answers] of Object.entries(missing)) {
      try { if (!api[name]) Object.defineProperty(api, name, { configurable: true, value: quiet(answers) }); } catch { /* leave it missing */ }
    }
  }
})();
