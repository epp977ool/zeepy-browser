// Zeepy Browser 1.0, by Zeepy
// Runs at the start of an extension's own pages (popup and settings). Fills in the calls
// Electron does not have: opening tabs, opening settings, and "which tab is the user on".
(() => {
  const bridge = globalThis.paneExt;
  if (!bridge) return;
  const set = (o, k, v) => { try { o[k] = v; } catch { /* fixed property */ } if (o[k] !== v) try { Object.defineProperty(o, k, { configurable: true, value: v }); } catch { /* leave it */ } };
  const both = (fn) => (...args) => { const cb = typeof args[args.length - 1] === 'function' ? args.pop() : null; const p = Promise.resolve(fn(...args)); if (cb) p.then(cb); return p; };
  for (const api of new Set([globalThis.chrome, globalThis.browser])) {
    if (!api || !api.runtime) continue;
    set(api.runtime, 'openOptionsPage', both(() => bridge.settings()));
    const open = both((o) => bridge.open(new URL((o && [].concat(o.url)[0]) || 'about:blank', location.href).href).then(() => ({ id: -1 })));
    if (api.windows) set(api.windows, 'create', open);
    if (!api.tabs) continue;
    set(api.tabs, 'create', open);
    const real = api.tabs.query && api.tabs.query.bind(api.tabs);
    const get = api.tabs.get && api.tabs.get.bind(api.tabs);
    if (real && get) {
      set(api.tabs, 'query', both(async (q) => {
        if (!q || !q.active) return new Promise((r) => { real(q || {}, r); });
        const id = await bridge.active();
        const t = id && await new Promise((r) => { get(id, r); });
        return t ? [{ ...t, active: true }] : [];
      }));
    }
  }
})();
