// Zeepy Browser 1.0, by Zeepy
'use strict';
// Drawing straight onto the new tab page, with a mouse, a finger or a pen tablet.
// A finished drawing becomes a piece like any other: move it, turn it, animate it.
const Draw = (() => {
  let base = null; let live = null; let b = null; let l = null; let d = 1;
  let strokes = []; let undone = []; let now = null; let finish = null; let penSeen = 0;
  const T = { brush: 'pen', colour: '#ffffff', size: 8, alpha: 1, mirror: false };
  const BRUSHES = { pen: 'Pen', marker: 'Marker', glow: 'Glow', erase: 'Eraser' };
  const on = () => !!base;
  // Pressing harder makes a thicker line. A mouse has no pressure, so its line stays even.
  const wide = (s, p) => Math.max(0.6, s.size * (s.brush === 'marker' ? 2.4 : 1) * (s.pen ? 0.15 + 1.6 * p ** 1.3 : 1));
  function piece(g, s, i, flip) {
    const q = s.pts; const X = (x) => (flip ? innerWidth - x : x);
    const a = q[Math.max(0, i - 1)]; const c = q[i]; const z = q[Math.max(0, i - 2)];
    g.lineCap = g.lineJoin = 'round';
    g.globalCompositeOperation = s.brush === 'erase' ? 'destination-out' : 'source-over';
    g.strokeStyle = g.fillStyle = s.colour;
    g.shadowColor = s.brush === 'glow' ? s.colour : 'transparent'; g.shadowBlur = s.brush === 'glow' ? s.size * 2.2 * d : 0;
    g.lineWidth = wide(s, (a[2] + c[2]) / 2);
    g.beginPath();
    // Curves through the middle of each step, so quick strokes stay smooth.
    g.moveTo((X(z[0]) + X(a[0])) / 2, (z[1] + a[1]) / 2);
    g.quadraticCurveTo(X(a[0]), a[1], (X(a[0]) + X(c[0])) / 2, (a[1] + c[1]) / 2);
    if (i === q.length - 1 && s.done) g.lineTo(X(c[0]), c[1]);
    if (q.length === 1) { g.arc(X(c[0]), c[1], wide(s, c[2]) / 2, 0, 7); g.fill(); } else g.stroke();
  }
  function whole(g, s) { for (let i = q0(s); i < s.pts.length; i++) { piece(g, s, i, false); if (s.mirror) piece(g, s, i, true); } g.globalCompositeOperation = 'source-over'; g.shadowBlur = 0; }
  const q0 = (s) => (s.pts.length === 1 ? 0 : 1);
  const clear = (c, g) => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.restore(); };
  function settle(s) {
    if (s.brush === 'erase') { whole(b, s); return; }
    clear(live, l); whole(l, s);
    b.save(); b.setTransform(1, 0, 0, 1, 0, 0); b.globalAlpha = s.alpha; b.drawImage(live, 0, 0); b.restore();
    clear(live, l);
  }
  function redo() { clear(base, b); for (const s of strokes) settle(s); }
  function fit() { d = Math.min(2, devicePixelRatio || 1); for (const [c, g] of [[base, b], [live, l]]) { c.width = innerWidth * d; c.height = innerHeight * d; g.setTransform(d, 0, 0, d, 0, 0); } redo(); }
  const spot = (e) => [e.clientX, e.clientY, e.pointerType === 'pen' ? e.pressure || 0.02 : 0.5];
  function down(e) {
    if (now || (e.pointerType === 'mouse' && e.button)) return;
    // While a pen is in use, a hand resting on the screen draws nothing.
    if (e.pointerType === 'pen') penSeen = Date.now(); else if (e.pointerType === 'touch' && Date.now() - penSeen < 8000) return;
    e.preventDefault();
    live.setPointerCapture(e.pointerId);
    // The other end of a pen, or its side button, rubs out.
    const rub = e.pointerType === 'pen' && (e.button === 5 || e.buttons & 32 || e.button === 2);
    now = { ...T, brush: rub ? 'erase' : T.brush, pen: e.pointerType === 'pen', id: e.pointerId, pts: [spot(e)] };
    live.style.opacity = now.alpha;
    whole(now.brush === 'erase' ? b : l, now);
  }
  function move(e) {
    if (!now || e.pointerId !== now.id) return;
    if (now.pen) penSeen = Date.now();
    const g = now.brush === 'erase' ? b : l;
    const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const x of all.length ? all : [e]) {
      const p = spot(x); const o = now.pts[now.pts.length - 1];
      if (Math.hypot(p[0] - o[0], p[1] - o[1]) < 0.8) continue;
      p[2] = o[2] + (p[2] - o[2]) * 0.45;
      now.pts.push(p);
      piece(g, now, now.pts.length - 1, false); if (now.mirror) piece(g, now, now.pts.length - 1, true);
    }
    g.globalCompositeOperation = 'source-over';
  }
  function up(e) { if (!now || e.pointerId !== now.id) return; const s = now; now = null; s.done = true; strokes.push(s); undone = []; if (s.brush === 'erase') redo(); else settle(s); bar(); }
  const back = () => { if (strokes.length) { undone.push(strokes.pop()); redo(); bar(); } };
  const again = () => { if (undone.length) { const s = undone.pop(); strokes.push(s); settle(s); bar(); } };
  function keys(e) {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'color') return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) again(); else back(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); again(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const pick = { b: 'pen', m: 'marker', g: 'glow', e: 'erase' }[k];
    if (pick) { T.brush = pick; bar(); }
    if (k === '[' || k === ']') { T.size = Math.min(80, Math.max(1, T.size + (k === ']' ? 2 : -2))); bar(); }
    if (k === 'enter') { e.preventDefault(); close(true); }
    if (k === 'escape') { e.preventDefault(); e.stopPropagation(); close(false); }
  }
  function bar() {
    const chip = (t, fn, o = {}) => el('button', { type: 'button', onclick: fn, ...o }, t);
    $('drawbar').replaceChildren(...Object.entries(BRUSHES).map(([k, t]) => chip(t, () => { T.brush = k; bar(); }, { 'aria-pressed': String(T.brush === k) })),
      el('input', { type: 'color', title: 'Colour', 'aria-label': 'Colour', value: T.colour, oninput: (e) => { T.colour = e.target.value; if (T.brush === 'erase') { T.brush = 'pen'; } } }),
      el('label', {}, 'Size', el('input', { type: 'range', min: 1, max: 80, value: T.size, oninput: (e) => { T.size = +e.target.value; } })),
      el('label', {}, 'Solid', el('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value: T.alpha, oninput: (e) => { T.alpha = +e.target.value; } })),
      chip('Mirror', () => { T.mirror = !T.mirror; bar(); }, { 'aria-pressed': String(T.mirror) }),
      chip('Undo', back, { disabled: !strokes.length }), chip('Redo', again, { disabled: !undone.length }), chip('Clear', () => { undone = []; strokes = []; redo(); bar(); }, { disabled: !strokes.length }),
      chip('Cancel', () => close(false)), chip('Done', () => close(true), { class: 'main' }));
  }
  // Cut out the part that was drawn on, and shrink it until it is small enough to share.
  function cut() {
    const w = base.width; const h = base.height; const px = b.getImageData(0, 0, w, h).data;
    let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (px[(y * w + x) * 4 + 3] > 4) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    x0 = Math.max(0, x0 - 4); y0 = Math.max(0, y0 - 4); x1 = Math.min(w, x1 + 6); y1 = Math.min(h, y1 + 6);
    const W = x1 - x0; const H = y1 - y0; let src = '';
    for (const k of [1, 0.75, 0.55, 0.4, 0.28]) { const f = Math.min(k, 1400 / Math.max(W, H)); const c = el('canvas', { width: Math.max(1, Math.round(W * f)), height: Math.max(1, Math.round(H * f)) }); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(base, x0, y0, W, H, 0, 0, c.width, c.height); for (const q of [0.88, 0.65]) { src = c.toDataURL('image/webp', q); if (src.length < 42000) break; } if (src.length < 42000) break; }
    return { pic: { src, w: Math.round(W / d), h: Math.round(H / d) }, x: (x0 + W / 2) / w * 100, y: (y0 + H / 2) / h * 100 };
  }
  function close(use) {
    if (!base) return;
    const got = use ? cut() : null;
    base.remove(); live.remove(); base = live = b = l = null; now = null; strokes = []; undone = [];
    $('drawbar').hidden = true;
    document.body.classList.remove('drawing');
    removeEventListener('keydown', keys, true); removeEventListener('resize', fit);
    const f = finish; finish = null;
    f(got);
  }
  function open(done) {
    if (base) return;
    finish = done;
    base = el('canvas', { class: 'pad' }); live = el('canvas', { class: 'pad', id: 'drawlive' });
    b = base.getContext('2d', { willReadFrequently: false }); l = live.getContext('2d', { desynchronized: false });
    document.body.append(base, live);
    fit();
    live.addEventListener('pointerdown', down); live.addEventListener('pointermove', move); live.addEventListener('pointerup', up); live.addEventListener('pointercancel', up); live.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', keys, true); addEventListener('resize', fit);
    document.body.classList.add('drawing');
    $('drawbar').hidden = false;
    bar();
  }
  return { open, close, on };
})();
