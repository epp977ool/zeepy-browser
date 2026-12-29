// Zeepy Browser 1.0, by Zeepy
// What a design is, which values it may hold, and the colours worked out from it.
// Designs come from strangers, so clean() rebuilds each one from values it recognises
// and drops everything else. There is no code or style sheet in a design.
(function (root) {
  const HEX = /^#[0-9a-f]{6}$/i;
  const PARTS = ['back', 'fwd', 'reload', 'address', 'ext', 'media', 'split', 'fold', 'dl', 'more'];
  const FIXED = ['address', 'more'];
  const ICONS = {
    back: 'Back', fwd: 'Forward', reload: 'Reload', tune: 'Site permissions', lang: 'Translate', shield: 'Ad blocker', star: 'Bookmark', puzzle: 'Extensions', note: 'Now playing', split: 'Split screen', up: 'Hide the bar', dl: 'Downloads', more: 'Menu', plus: 'New tab', x: 'Close',
    win: 'New window', incog: 'Incognito', history: 'History', mark: 'Bookmarks', trash: 'Clear data', print: 'Print', zoom: 'Find', gear: 'Settings', out: 'Open elsewhere', code: 'Developer tools', exit: 'Exit',
  };
  const PIC = /^data:image\/(webp|png);base64,([A-Za-z0-9+/]+=*)$/;
  const BASE = { name: 'My design', by: '', mode: 'dark', back: '#14161b', bar: '#1d2027', text: '#eceae4', icon: '#eceae4', accent: '#ffb651', page: ['#14161b', '#14161b'], round: 8, tabs: 'round', order: PARTS, hide: [], icons: {} };
  const make = (name, mode, back, bar, text, icon, accent, page, round, tabs) => ({ ...BASE, name, by: 'Zeepy', mode, back, bar, text, icon, accent, page, round, tabs });
  const PRESETS = [
    make('Midnight', 'dark', '#0c1020', '#151b33', '#e6e9f8', '#93a4e8', '#7c9cff', ['#0c1020', '#26346e'], 10, 'round'),
    make('Paper', 'light', '#e6e0d2', '#faf7f0', '#2b2a27', '#6a5f4b', '#c2562d', ['#f3eee2', '#dccfb4'], 6, 'round'),
    make('Forest', 'dark', '#0f1a14', '#18271e', '#e3efe6', '#8fc7a1', '#6fd08c', ['#0f1a14', '#2c5a3f'], 10, 'round'),
    make('Sakura', 'light', '#f4d9e2', '#fff5f8', '#4a2331', '#b0446a', '#d63f77', ['#ffeaf1', '#f0adc5'], 14, 'pill'),
    make('Arcade', 'dark', '#12061f', '#1f0d33', '#f5e9ff', '#ff6ad5', '#35e0d0', ['#12061f', '#4b1173'], 0, 'square'),
    make('Ocean', 'dark', '#06202b', '#0c3040', '#e0f4f7', '#6fcbd6', '#ff9d6c', ['#06202b', '#17718a'], 14, 'pill'),
    make('Mono', 'dark', '#101010', '#1b1b1b', '#f0f0f0', '#c8c8c8', '#ffffff', ['#101010', '#2a2a2a'], 2, 'square'),
  ];

  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (a) => `#${a.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  const mix = (a, b, share) => { const x = rgb(a); const y = rgb(b); return hex(x.map((v, i) => v * share + y[i] * (1 - share))); };
  const light = (h) => { const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = light(a); const y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // Shift a colour towards black or white until it can be read on every background given.
  function readable(c, on, need) {
    const worst = (v) => Math.min(...on.map((b) => contrast(v, b)));
    if (worst(c) >= need) return c;
    const end = worst('#ffffff') >= worst('#000000') ? '#ffffff' : '#000000';
    for (let k = 0.9; k > 0; k -= 0.1) { const v = mix(c, end, k); if (worst(v) >= need) return v; }
    return end;
  }
  function vars(d) {
    const text = readable(d.text, [d.bar, d.back], 4.5);
    const ink = readable(mix(d.accent, '#000000', 0.2), [d.accent], 4.5);
    return { '--bg': d.back, '--bar': d.bar, '--card': d.bar, '--text': text, '--icon': readable(d.icon, [d.bar], 3), '--raise': mix(text, d.bar, 0.1), '--line': mix(text, d.bar, 0.2),
      '--dim': readable(mix(text, d.bar, 0.68), [d.bar, d.back], 4), '--hot': d.accent, '--hot-ink': ink, '--ink': ink, '--hot-text': readable(d.accent, [d.bar], 3), '--r': `${d.round}px`, '--page1': d.page[0], '--page2': d.page[1], '--on-page': readable(d.text, d.page, 3) };
  }

  const say = (s, max) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069`<>]/g, '').trim().slice(0, max) : '');
  function cleanPic(c) {
    if (!c || typeof c !== 'object' || typeof c.src !== 'string' || c.src.length > 120000) return null;
    const m = PIC.exec(c.src);
    if (!m) return null;
    // The first bytes have to be those of the picture type it says it is.
    let head;
    try { head = atob(m[2].slice(0, 16)); } catch { return null; }
    if (m[1] === 'webp' ? !(head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') : !head.startsWith('\x89PNG')) return null;
    // Drawings keep their own shape. Other pictures are square.
    const w = num(c.w, 4, 4000, 0); const h = num(c.h, 4, 4000, 0);
    if (w && h) return { src: c.src, w, h };
    const n = Math.min(24, Math.max(1, Math.round(Number(c.n)) || 1));
    return n > 1 ? { src: c.src, n, ms: Math.min(20000, Math.max(200, Math.round(Number(c.ms)) || 1000)) } : { src: c.src };
  }
  // ---- the new tab page: where things sit, and how they move. Only numbers, words and small pictures.
  const num = (v, min, max, or) => { const n = Number(v); return v === null || v === '' || !Number.isFinite(n) ? or : Math.round(Math.min(max, Math.max(min, n)) * 100) / 100; };
  const PIECES = ['clock', 'date', 'search', 'mail', 'links'];
  // Fonts that come with Windows. Any other font on the PC can be typed in by name.
  const FONTS = ['Segoe UI', 'Bahnschrift', 'Arial Black', 'Impact', 'Trebuchet MS', 'Verdana', 'Georgia', 'Times New Roman', 'Consolas', 'Courier New', 'Comic Sans MS', 'Ink Free', 'Segoe Print', 'Segoe Script', 'Gabriola', 'Yu Gothic UI'];
  const WALLS = ['none', 'aurora', 'stars', 'waves', 'dusk'];
  const STILL = { x: 0, y: 0, size: 1, turn: 0, see: 1, hue: 0, blur: 0, secs: 3, how: 'back' };
  const move = (o) => ({ ...STILL, ...o });
  const MOVES = {
    Float: move({ y: -4, secs: 3 }), Sway: move({ turn: 8, secs: 2 }), Pulse: move({ size: 1.12, secs: 1 }), Bounce: move({ y: -7, secs: 0.45 }), Drift: move({ x: 14, secs: 9 }), Spin: move({ turn: 360, secs: 8, how: 'loop' }),
    Rainbow: move({ hue: 360, secs: 8, how: 'loop' }), Blink: move({ see: 0.15, secs: 0.8 }), 'Drop in': move({ y: -45, see: 0, secs: 1, how: 'once' }), 'Fade in': move({ see: 0, blur: 12, secs: 1.4, how: 'once' }), 'Zoom in': move({ size: 0.2, see: 0, secs: 0.7, how: 'once' }),
  };
  function cleanMove(a) {
    if (!a || typeof a !== 'object') return null;
    const m = { x: num(a.x, -100, 100, 0), y: num(a.y, -100, 100, 0), size: num(a.size, 0.1, 4, 1), turn: num(a.turn, -1440, 1440, 0), see: num(a.see, 0, 1, 1), hue: num(a.hue, 0, 720, 0), blur: num(a.blur, 0, 30, 0), secs: num(a.secs, 0.2, 60, 3), how: ['back', 'loop', 'once'].includes(a.how) ? a.how : 'back' };
    if (Array.isArray(a.path) && a.path.length > 1) m.path = a.path.slice(0, 40).map((p) => [num(p && p[0], -100, 100, 0), num(p && p[1], -100, 100, 0)]);
    return m.path || ['x', 'y', 'size', 'turn', 'see', 'hue', 'blur'].some((k) => m[k] !== STILL[k]) ? m : null;
  }
  function cleanPiece(p, x, y) {
    p = p && typeof p === 'object' ? p : {};
    const o = { x: num(p.x, 0, 100, x), y: num(p.y, 0, 100, y), s: num(p.s, 0.3, 5, 1) };
    if (HEX.test(p.c)) o.c = p.c.toLowerCase();
    if (typeof p.f === 'string' && /^[\p{L}\d][\p{L}\d _-]{0,39}$/u.test(p.f)) o.f = p.f;
    if (p.bold === true) o.bold = true;
    if (p.it === true) o.it = true;
    if (HEX.test(p.b)) o.b = p.b.toLowerCase();
    const bo = num(p.bo, 0, 1, -1); if (bo >= 0) o.bo = bo;
    const br = num(p.br, 0, 2, 1); if (br !== 1) o.br = br;
    const rr = num(p.rr, 0, 30, -1); if (rr >= 0) o.rr = rr;
    const wd = num(p.wd, 240, 1200, 0); if (wd) o.wd = wd;
    const t = say(p.t, 60); if (t) o.t = t;
    if (p.nn === true) o.nn = true;
    if (p.hide === true) o.hide = true;
    const r = num(p.r, -180, 180, 0); if (r) o.r = r;
    const z = num(p.z, -60, 60, 0); if (z) o.z = Math.round(z);
    const see = num(p.o, 0.05, 1, 1); if (see < 1) o.o = see;
    const a = cleanMove(p.a);
    if (a) o.a = a;
    return o;
  }
  const CURSORS = ['trail', 'glow', 'ring', 'sparkles', 'bubbles', 'fire', 'hearts', 'snow'];
  function cleanCursor(u) {
    if (!u || typeof u !== 'object' || !CURSORS.includes(u.kind)) return null;
    return { kind: u.kind, c1: HEX.test(u.c1) ? u.c1.toLowerCase() : '#ffb651', c2: HEX.test(u.c2) ? u.c2.toLowerCase() : '#ff5fa2', rainbow: u.rainbow === true, size: num(u.size, 0.4, 3, 1), click: u.click !== false };
  }
  const SPOTS = { clock: [50, 40], date: [50, 49], search: [50, 58], mail: [90, 5], links: [50, 72] };
  function cleanHome(h) {
    if (!h || typeof h !== 'object') return null;
    const out = { free: h.free === true, items: {}, extra: [], wall: { kind: 'none', dim: 0 } };
    for (const k of PIECES) out.items[k] = cleanPiece(h.items && Object.hasOwn(h.items, k) ? h.items[k] : null, ...SPOTS[k]);
    for (const e of (Array.isArray(h.extra) ? h.extra : []).slice(0, 24)) {
      const base = cleanPiece(e, 50, 25);
      const text = say(e && e.text, 80);
      const pic = !text && cleanPic(e && e.pic);
      if (['box', 'round', 'heart', 'star'].includes(e && e.shape)) { out.extra.push({ ...base, shape: e.shape, w: num(e.w, 6, 3000, 200), h: num(e.h, 4, 3000, 120) }); continue; }
      if (text) out.extra.push({ ...base, text }); else if (pic) out.extra.push({ ...base, pic });
    }
    const w = h.wall && typeof h.wall === 'object' ? h.wall : {};
    out.wall = { kind: [...WALLS, 'own'].includes(w.kind) ? w.kind : 'none', dim: num(w.dim, 0, 80, 0) };
    const a = cleanMove(w.a);
    if (a) out.wall.a = a;
    const u = cleanCursor(h.cursor);
    if (u) out.cursor = u;
    const m = typeof h.thumb === 'string' && h.thumb.length < 90000 && /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(h.thumb);
    if (m && m[1].startsWith('/9j/')) out.thumb = h.thumb;
    return out;
  }
  function clean(d) {
    if (!d || typeof d !== 'object') return null;
    const colour = (k) => (HEX.test(d[k]) ? d[k].toLowerCase() : BASE[k]);
    const out = { name: say(d.name, 40) || BASE.name, by: say(d.by, 40), mode: 'dark' };
    for (const k of ['back', 'bar', 'text', 'icon', 'accent']) out[k] = colour(k);
    out.mode = light(out.bar) > 0.35 ? 'light' : 'dark';
    out.page = [0, 1].map((i) => (Array.isArray(d.page) && HEX.test(d.page[i]) ? d.page[i].toLowerCase() : out.back));
    out.round = Math.min(17, Math.max(0, Math.round(Number(d.round)))) || 0;
    out.tabs = ['round', 'square', 'pill'].includes(d.tabs) ? d.tabs : 'round';
    const order = Array.isArray(d.order) ? [...new Set(d.order)].filter((x) => PARTS.includes(x)) : [];
    out.order = [...order, ...PARTS.filter((x) => !order.includes(x))];
    out.hide = Array.isArray(d.hide) ? [...new Set(d.hide)].filter((x) => PARTS.includes(x) && !FIXED.includes(x)) : [];
    out.icons = {};
    for (const k of Object.keys(ICONS)) { const c = d.icons && Object.hasOwn(d.icons, k) && cleanPic(d.icons[k]); if (c) out.icons[k] = c; }
    const home = cleanHome(d.home);
    if (home) out.home = home;
    return out;
  }
  // The text people copy and post. One line, so it survives forums and chat apps.
  const encode = (d) => `PANE1 ${JSON.stringify(clean(d))}`;
  function decode(text) {
    const m = /PANE1 (\{.*\})/.exec(String(text || '').slice(0, 2e6));
    if (!m) return null;
    try { return clean(JSON.parse(m[1])); } catch { return null; }
  }
  const accent = (h, bar) => [h, readable(mix(h, '#000000', 0.2), [h], 4.5), readable(h, [bar], 3)];
  const api = { mix, FONTS, CURSORS, cleanCursor, HEX, accent, PIECES, WALLS, STILL, MOVES, SPOTS, cleanMove, cleanHome, PARTS, FIXED, ICONS, BASE, PRESETS, vars, clean, encode, decode, contrast };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LOOKS = api;
})(typeof window === 'undefined' ? globalThis : window);
