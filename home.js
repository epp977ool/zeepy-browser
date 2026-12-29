// Zeepy Browser 1.0, by Zeepy
'use strict';
// The new tab page's own designer: drag things around, resize them, make them move, and share it.
const { FONTS, MOVES, STILL, SPOTS, PIECES, cleanHome, cleanMove } = window.LOOKS;
const NAMES = { clock: 'Clock', date: 'Date', search: 'Search box', mail: 'Email button', links: 'Shortcuts' };
const NODE = { clock: document.querySelector('time'), date: $('date'), search: $('go'), mail: $('mail'), links: $('links') };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let H = cleanHome({});
let state = {};
let chosen = 'clock';
let edit = false;
let extraNodes = [];
let runs = new Map();
let wantPath = false;
let undo = [];
let step = '';

// ------------------------------------------------ movement
// Each piece gets one animation, worked out from the numbers in its design.
function run(node, a, key, solid) {
  const sig = JSON.stringify([a || null, solid]);
  const old = runs.get(key);
  if (old && old.sig === sig && old.node === node) return old.play;
  if (old && old.play) old.play.cancel();
  let play = null;
  if (a && !calm.matches) {
    const steps = a.path ? a.path.length - 1 : 1;
    const frames = [];
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const [px, py] = a.path ? a.path[i] : [0, 0];
      frames.push({ transform: `translate(${px + a.x * k}vw,${py + a.y * k}vh) rotate(${a.turn * k}deg) scale(${1 + (a.size - 1) * k})`, ...(a.see < 1 ? { opacity: (solid || 1) * (1 + (a.see - 1) * k) } : {}), ...(a.hue || a.blur ? { filter: `hue-rotate(${a.hue * k}deg) blur(${a.blur * k}px)` } : {}) });
    }
    const o = { duration: a.secs * 1000, easing: a.how === 'loop' || a.path ? 'linear' : a.how === 'once' ? 'ease-in' : 'ease-in-out' };
    // "Once" plays backwards, so the piece arrives at its place.
    if (a.how === 'once') Object.assign(o, { iterations: 1, direction: 'reverse', fill: 'backwards' }); else Object.assign(o, { iterations: Infinity, direction: a.how === 'back' ? 'alternate' : 'normal' });
    play = node.animate(frames, o);
  }
  runs.set(key, { sig, node, play });
  return play;
}
// Hold still while arranging or typing, so nothing slides away under the pointer.
let preview = 0;
function hold() {
  if (resting) { for (const r of runs.values()) if (r.play && r.play.playState === 'running') r.play.pause(); return; }
  const w = runs.get('wall');
  if (w && w.play && w.play.playState === 'paused') w.play.play();
  for (const [k, r] of runs) if (r.play && k !== 'wall') { if ((edit && !(k === chosen && Date.now() < preview)) || (k === 'search' && NODE.search.contains(document.activeElement) && $('q').value)) { r.play.pause(); r.play.currentTime = r.play.effect.getTiming().direction === 'reverse' ? r.play.effect.getTiming().duration : 0; } else if (r.play.playState === 'paused') r.play.play(); }
}
let previewTimer = null;
function show() { const r = runs.get(chosen); if (!r || !r.play) return; const ms = Math.max(2600, r.play.effect.getTiming().duration * 2); preview = Date.now() + ms; r.play.currentTime = 0; r.play.play(); $('frame').hidden = true; clearTimeout(previewTimer); previewTimer = setTimeout(() => { hold(); frame(); }, ms + 40); }
$('q').addEventListener('input', hold);
$('q').addEventListener('blur', () => setTimeout(hold));

// ------------------------------------------------ putting the pieces in place
const all = () => [...PIECES.map((k) => [k, H.items[k], NODE[k]]), ...H.extra.map((x, i) => [`x${i}`, x, extraNodes[i]])];
const get = (k) => (k[0] === 'x' ? H.extra[+k.slice(1)] : H.items[k]);
let made = '';
const SHAPES = { box: 'Rectangle', round: 'Oval', star: 'Star', heart: 'Heart' };
function shapeOf(x) { const n = el('div', { class: `shape ${x.shape}` }); n.style.width = `${x.w}px`; n.style.height = `${x.h}px`; return n; }
const K = () => Math.max(0.4, Math.min(1, innerWidth / 1000, innerHeight / 620));
function place() {
  document.body.classList.toggle('free', H.free);
  const sig = JSON.stringify(H.extra.map((x) => [x.text, x.pic && x.pic.src, x.shape, x.w, x.h]));
  if (sig !== made) { made = sig; extraNodes = H.extra.map((x) => { const n = el('div', { class: x.text ? 'note' : 'sticker' }); if (x.shape) n.append(shapeOf(x)); else n.append(x.text || picture(x.pic)); return n; }); $('extras').replaceChildren(...extraNodes); }
  // Everything shrinks together in a small window or half of a split.
  const k = K();
  for (const [key, p, n] of all()) {
    const on = H.free || key[0] === 'x';
    n.classList.toggle('piece', on);
    n.dataset.piece = key;
    n.classList.toggle('gonep', !!p.hide);
    n.style.left = on ? `${p.x}%` : ''; n.style.top = on ? `${p.y}%` : ''; n.style.scale = on ? p.s * k : '';
    n.style.color = p.c || '';
    n.classList.toggle('picked', picked && key === chosen && document.body.classList.contains('words'));
    // Letters, and for the search box, shortcuts and email button also what is behind them.
    n.style.fontFamily = p.f ? `"${p.f}",system-ui,sans-serif` : ''; n.style.fontWeight = p.bold ? '700' : ''; n.style.fontStyle = p.it ? 'italic' : '';
    // Brightness moves the box colour towards black or white, whichever colour it is.
    const box0 = p.b || boxColour(); const box = p.br === undefined ? p.b : p.br < 1 ? window.LOOKS.mix(box0, '#000000', p.br) : window.LOOKS.mix(box0, '#ffffff', 2 - p.br);
    for (const [k, v] of [['--pb', box], ['--pbo', p.bo === undefined ? null : `${Math.round(p.bo * 100)}%`], ['--prr', p.rr === undefined ? null : `${p.rr}px`]]) { if (v) n.style.setProperty(k, v); else n.style.removeProperty(k); }
    if (box) n.style.setProperty('--pbt', window.LOOKS.contrast(box, '#ffffff') > 4 ? '#ffffff' : '#1b1d22'); else n.style.removeProperty('--pbt');
    if (key === 'search') n.style.width = p.wd ? `${p.wd}px` : '';
    if (key === 'links') { n.style.width = p.wd ? `${p.wd}px` : ''; n.classList.toggle('nn', !!p.nn); }
    n.style.rotate = on && p.r ? `${p.r}deg` : ''; n.style.zIndex = on ? 100 + (p.z || 0) : ''; n.style.opacity = p.o || '';
    run(n, p.a, key, p.o);
  }
  ownWords();
  if (typeof showDate !== 'undefined') $('date').hidden = !showDate && !H.free;
  if (H.free && !showDate) $('date').classList.add('gonep');
  hold();
  frame();
}
addEventListener('resize', place);
function frame() {
  const p = edit && get(chosen);
  const n = p && all().find(([k]) => k === chosen)[2];
  $('frame').hidden = !n || (Date.now() < preview);
  if ($('frame').hidden) return;
  // The box around the piece turns with it.
  const r = n.getBoundingClientRect();
  const k = p.s * K(); const w = n.offsetWidth * k + 12; const h = n.offsetHeight * k + 12;
  Object.assign($('frame').style, { left: `${r.x + r.width / 2 - w / 2}px`, top: `${r.y + r.height / 2 - h / 2}px`, width: `${w}px`, height: `${h}px`, rotate: `${p.r || 0}deg` });
}
// Turn the ordinary centred page into free pieces, starting exactly where they are now.
function loosen() {
  if (H.free) return;
  const spots = PIECES.map((k) => { const r = NODE[k].getBoundingClientRect(); return [k, r]; });
  for (const [k, r] of spots) if (r.width) { H.items[k].x = (r.x + r.width / 2) / innerWidth * 100; H.items[k].y = (r.y + r.height / 2) / innerHeight * 100; }
  if (!showDate) H.items.date.hide = true;
  H.free = true;
}
let later = null;
const save = () => { clearTimeout(later); later = setTimeout(() => { later = null; send('set', { home: H }); }, 200); };
function change(fn, name) {
  const was = JSON.stringify(H);
  fn();
  H = cleanHome({ ...H, wall: null });
  if (JSON.stringify(H) === was) return;
  if (!name || name !== step) { undo.push(was); if (undo.length > 60) undo.shift(); }
  step = name || '';
  place(); save();
}
function dateShown(on) { send('set', { showDate: on }); showDate = on; if (H.free) change(() => { H.items.date.hide = !on; }); else tick(); }

// ------------------------------------------------ dragging
function editing(on) {
  if (edit === on) return;
  edit = on;
  wantPath = false;
  document.body.classList.remove('path');
  document.body.classList.toggle('edit', on);
  if (on) { undo = []; loosen(); if (state.mailAsk || state.mail || on) NODE.mail.hidden = false; save(); } else NODE.mail.hidden = !state.mail && !state.mailAsk;
  engines(false);
  $('pbar').hidden = true;
  document.body.classList.remove('moving');
  place();
  if (on) layoutPage();
}
// Leaving layout mode closes the panel too, so the page is ready to use straight away.
function finish() { panel(false); layoutPage(); }
// While arranging, the panel can shrink to a small bar so that it does not cover anything.
function fold(on) {
  if (!edit) return;
  $('panel').hidden = on;
  $('pbar').hidden = !on;
  if (on) { $('pbar').style.cssText = ''; pbarSpot(); } else layoutPage();
}
const nameOf = (k) => { const x = get(k); return NAMES[k] || (x.text ? `“${x.text.slice(0, 14)}”` : SHAPES[x.shape] || (x.pic && x.pic.w ? 'Drawing' : 'Picture')); };
// How much of the chosen piece something covers, from 0 to 1.
function covered(n) {
  const a = $('frame').getBoundingClientRect(); const b = n.getBoundingClientRect();
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left); const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 && a.width && a.height ? w * h / (a.width * a.height) : 0;
}
function pbarSpot() {
  if ($('pbar').hidden) return;
  $('pbarname').textContent = nameOf(chosen);
  if (covered($('pbar')) > 0) { const r = $('pbar').getBoundingClientRect(); $('pbar').style.cssText = r.top > innerHeight / 2 ? 'top:16px;bottom:auto' : ''; }
}
let grab = null;
addEventListener('pointerdown', (e) => {
  if (!edit || e.button) return;
  if (Draw.on()) return;
  if (e.target.closest('#frame u')) { const r = $('frame').getBoundingClientRect(); grab = { turn: true, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; step = ''; e.preventDefault(); return; }
  if (e.target.closest('#frame i')) { const r = $('frame').getBoundingClientRect(); const cx = r.x + r.width / 2; const cy = r.y + r.height / 2; grab = { size: get(chosen).s, cx, cy, far: Math.hypot(e.clientX - cx, e.clientY - cy) }; step = ''; e.preventDefault(); return; }
  const n = e.target.closest('.piece');
  if (!n) return;
  e.preventDefault(); e.stopPropagation();
  preview = 0;
  const key = n.dataset.piece;
  if (chosen !== key) { chosen = key; wantPath = false; document.body.classList.remove('path'); layoutPage(); }
  const p = get(key);
  grab = { x: e.clientX, y: e.clientY, px: p.x, py: p.y, ...(wantPath ? { path: [[0, 0]], at: performance.now(), n } : {}) };
  step = '';
  hold(); frame(); pbarSpot();
}, true);
addEventListener('dblclick', (e) => { if (edit && !$('pbar').hidden && e.target.closest('.piece')) fold(false); });
addEventListener('pointermove', (e) => {
  if (!grab) return;
  if (e.movementX || e.movementY) { grab.moved = true; document.body.classList.add('moving'); }
  if (grab.turn) {
    let r = Math.round(Math.atan2(e.clientY - grab.cy, e.clientX - grab.cx) * 180 / Math.PI + 90);
    if (r > 180) r -= 360;
    const near = Math.round(r / 45) * 45;
    if (!e.altKey && Math.abs(r - near) < 5) r = near === -180 ? 180 : near;
    change(() => { get(chosen).r = r; }, 'turn'); return;
  }
  // Shapes stretch either way. Everything else keeps its proportions.
  if (grab.size && get(chosen).shape && !e.shiftKey) { const p = get(chosen); const k = p.s * K(); const a = -(p.r || 0) * Math.PI / 180; const dx = e.clientX - grab.cx; const dy = e.clientY - grab.cy; change(() => { p.w = Math.max(6, Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) * 2 / k); p.h = Math.max(4, Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) * 2 / k); }, 'size'); return; }
  if (grab.size) { change(() => { get(chosen).s = grab.size * Math.hypot(e.clientX - grab.cx, e.clientY - grab.cy) / Math.max(8, grab.far); }, 'size'); return; }
  const dx = (e.clientX - grab.x) / innerWidth * 100; const dy = (e.clientY - grab.y) / innerHeight * 100;
  if (grab.path) { const l = grab.path[grab.path.length - 1]; if (Math.hypot(dx - l[0], dy - l[1]) > 0.6) { grab.path.push([dx, dy]); grab.n.style.left = `${grab.px + dx}%`; grab.n.style.top = `${grab.py + dy}%`; frame(); } return; }
  let x = Math.min(98, Math.max(2, grab.px + dx)); let y = Math.min(97, Math.max(3, grab.py + dy));
  // Snap to the middle of the page. Hold Alt to place freely.
  const mx = !e.altKey && Math.abs(x - 50) < 1.2; const my = !e.altKey && Math.abs(y - 50) < 1.6;
  if (mx) x = 50; if (my) y = 50;
  $('gx').hidden = !mx; $('gy').hidden = !my;
  change(() => { Object.assign(get(chosen), { x, y }); }, 'drag');
});
const letGo = () => {
  if (!grab) return;
  const g = grab;
  grab = null;
  document.body.classList.remove('moving');
  $('gx').hidden = $('gy').hidden = true;
  if (g.path) {
    wantPath = false; document.body.classList.remove('path');
    const pts = g.path.filter((_p, i) => i % Math.ceil(g.path.length / 40) === 0 || i === g.path.length - 1).slice(-40);
    if (pts.length > 2) { change(() => { get(chosen).a = { ...STILL, ...(get(chosen).a || {}), how: 'back', path: pts, secs: Math.min(60, Math.max(0.4, (performance.now() - g.at) / 1000)) }; }); show(); } else place();
    layoutPage();
  } else if (g.size || g.turn) layoutPage();
  // Dropped where the panel is: shrink the panel instead of hiding the piece under it.
  if (g.moved && !$('panel').hidden && covered($('panel')) > 0.2) fold(true); else pbarSpot();
};
addEventListener('pointerup', letGo);
addEventListener('pointercancel', letGo);
// While arranging, a click on a piece chooses it and does nothing else.
addEventListener('click', (e) => { if (edit && e.target.closest('.piece')) { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('keydown', (e) => {
  if (!edit || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  const by = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[e.key];
  if (by) { e.preventDefault(); change(() => { get(chosen).x += by[0]; get(chosen).y += by[1]; }, 'keys'); }
  if (e.key === 'Delete' && chosen[0] === 'x') remove();
  if ((e.ctrlKey || e.metaKey) && e.key === 'd' && chosen[0] === 'x') { e.preventDefault(); copy(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); back(); }
});
const redraw = () => (edit || pageOf('wall').hidden ? layoutPage() : wordsPage());
function back() { const b = undo.pop(); if (!b) return; H = cleanHome(JSON.parse(b)); step = ''; if (!get(chosen)) chosen = 'clock'; place(); save(); redraw(); }
function copy() { const x = structuredClone(get(chosen)); add({ ...x, x: Math.min(95, x.x + 3), y: Math.min(94, x.y + 4) }); }
function layer(by) { const zs = all().map(([, p]) => p.z || 0); change(() => { get(chosen).z = by > 0 ? Math.max(...zs) + 1 : Math.min(...zs) - 1; }); }
function draw() { $('panel').hidden = true; $('frame').hidden = true; preview = 0; Draw.open((got) => { $('panel').hidden = false; if (got) add({ pic: got.pic, x: got.x, y: got.y, s: 1 / K() }); else { layoutPage(); frame(); } }); }
function remove() { const i = +chosen.slice(1); change(() => { H.extra.splice(i, 1); }); chosen = 'clock'; runs.clear(); made = ''; place(); layoutPage(); }

// ------------------------------------------------ the Layout page of the panel
const fill = (box, ...kids) => box.replaceChildren(...kids.filter((x) => x != null && x !== false));
const chip = (text, on, fn, more = {}) => el('button', { type: 'button', 'aria-pressed': on == null ? null : String(on), onclick: fn, ...more }, text);
const pageOf = (k) => document.querySelector(`[data-page=${k}]`);
let picNote = null;
function slider(label, key, min, max, by, unit = '') {
  const a = () => ({ ...STILL, ...(get(chosen).a || {}) });
  const out = el('output', {}, `${a()[key]}${unit}`);
  return el('label', { class: 'sl' }, label, el('input', { type: 'range', min, max, step: by, value: a()[key], oninput: (e) => { out.textContent = `${e.target.value}${unit}`; change(() => { get(chosen).a = { ...a(), [key]: +e.target.value }; }, `a-${key}`); clearTimeout(slider.t); slider.t = setTimeout(show, 150); } }), out);
}
let tuned = false;
function layoutPage() {
  const box = pageOf('move');
  if (!edit) {
    fill(box, el('p', {}, 'Drag the clock, search box and everything else to any spot, make them bigger, and set them moving.'), el('button', { class: 'main', onclick: () => editing(true) }, 'Move things around'),
      H.free ? el('button', { class: 'wide', onclick: reset }, 'Put everything back to normal') : null);
    return;
  }
  const p = get(chosen);
  const a = p.a;
  const extra = chosen[0] === 'x';
  const same = (m) => a && JSON.stringify(cleanMove(a)) === JSON.stringify(cleanMove(m));
  const own = a && !Object.values(MOVES).some(same);
  fill(box,
    el('p', {}, 'Drag anything on the page. Pull the corner to resize and the top dot to turn. Hold Alt to stop snapping.'),
    el('div', { class: 'chips' }, ...all().map(([k]) => chip(nameOf(k), k === chosen, () => { chosen = k; preview = 0; hold(); layoutPage(); frame(); }))),
    el('div', { class: 'chips' }, chip('✎ Draw', null, draw), chip('+ Text', null, () => add({ text: 'Your text' })), chip('+ Shape', null, () => add({ shape: 'box', w: 220, h: 130, c: state.accent[0] })), chip('+ Picture or GIF', null, () => $('pic').click()), chip('Undo', null, back)),
    picNote ? el('p', { class: picNote.bad ? 'warnbad' : '', role: 'status' }, picNote.text) : null,
    wordBox(p),
    ...lettering(p),
    !p.pic ? el('label', {}, p.shape ? 'Colour' : 'Text colour', el('input', { type: 'color', value: p.c || '#ffffff', oninput: (e) => change(() => { get(chosen).c = e.target.value; }, 'c') })) : null,
    p.shape ? el('div', { class: 'chips', style: 'margin-top:10px' }, ...Object.entries(SHAPES).map(([k, t]) => chip(t, p.shape === k, () => { change(() => { get(chosen).shape = k; }); layoutPage(); }))) : null,
    el('label', { class: 'sl' }, 'Solid', el('input', { type: 'range', min: 0.05, max: 1, step: 0.05, value: p.o || 1, oninput: (e) => { e.target.nextSibling.textContent = `${Math.round(e.target.value * 100)}%`; change(() => { get(chosen).o = +e.target.value; }, 'o'); } }), el('output', {}, `${Math.round((p.o || 1) * 100)}%`)),
    el('div', { class: 'chips', style: 'margin-top:10px' }, chip('Bring to front', null, () => layer(1)), chip('Send to back', null, () => layer(-1)), ...(extra ? [chip('Copy', null, copy)] : []), chip(p.hide ? 'Show' : 'Hide', null, () => { if (chosen === 'date') { dateShown(!!p.hide); } else change(() => { get(chosen).hide = !p.hide; }); layoutPage(); }), ...(extra ? [chip('Delete', null, remove)] : [])),
    el('h2', {}, 'Animation'),
    calm.matches ? el('p', {}, 'Windows has animations turned off, so nothing will move. Turn on Animation effects in Windows settings.') : null,
    el('div', { class: 'chips' }, chip('None', !a, () => { change(() => { delete get(chosen).a; }); tuned = false; layoutPage(); }), ...Object.entries(MOVES).map(([k, m]) => chip(k, !!same(m), () => { change(() => { get(chosen).a = { ...m }; }); show(); layoutPage(); })),
      chip(wantPath ? 'Now drag it…' : a && a.path ? 'Draw a new path' : 'Draw a path', wantPath || (a && a.path ? true : false), () => { wantPath = !wantPath; document.body.classList.toggle('path', wantPath); layoutPage(); }), chip(tuned ? 'Hide controls' : 'Make my own', !!own && !(a && a.path), () => { tuned = !tuned; layoutPage(); })),
    ...(tuned || own ? [slider('Sideways', 'x', -60, 60, 1), slider('Up and down', 'y', -60, 60, 1), slider('Grow', 'size', 0.1, 3, 0.05, '×'), slider('Turn', 'turn', -720, 720, 5, '°'), slider('Fade to', 'see', 0, 1, 0.05), slider('Colour shift', 'hue', 0, 720, 10, '°'), slider('Blur', 'blur', 0, 30, 1), slider('Seconds', 'secs', 0.2, 30, 0.1),
      el('label', {}, 'Repeat', el('select', { onchange: (e) => { change(() => { get(chosen).a = { ...STILL, ...(get(chosen).a || {}), how: e.target.value }; }); show(); } }, ...[['back', 'There and back'], ['loop', 'Round and round'], ['once', 'Once, when a tab opens']].map(([k, t]) => el('option', { value: k, selected: ((a && a.how) || 'back') === k }, t))))] : []),
    a ? el('div', { class: 'chips', style: 'margin-top:10px' }, chip('▶ Play', null, show)) : null,
    el('button', { class: 'wide', onclick: reset }, 'Put everything back to normal'),
    el('div', { class: 'stick' }, el('button', { class: 'main', onclick: finish }, 'Done'), el('button', { onclick: () => fold(true) }, 'Minimise')));
}
const boxColour = () => (state.vars && state.vars['--card']) || (matchMedia('(prefers-color-scheme: light)').matches ? '#fbfaf8' : '#1d2027');
function lettering(p) {
  if (p.pic || p.shape) return [];
  const boxy = ['search', 'links', 'mail'].includes(chosen);
  const slide = (label, key, min, max, by, now, show) => el('label', { class: 'sl' }, label, el('input', { type: 'range', min, max, step: by, value: now, oninput: (e) => { e.target.nextSibling.textContent = show(+e.target.value); change(() => { if (key === 's') loosen(); get(chosen)[key] = +e.target.value; }, `s-${key}`); } }), el('output', {}, show(now)));
  const flip = (label, key) => chip(label, !!p[key], () => { change(() => { get(chosen)[key] = !get(chosen)[key]; }); redraw(); });
  const own = p.f && !FONTS.includes(p.f);
  const list = el('select', { 'aria-label': 'Font', onchange: (e) => { if (e.target.value === '*') { typing = true; } else { typing = false; change(() => { get(chosen).f = e.target.value; }); } redraw(); } }, el('option', { value: '', selected: !p.f }, 'Normal'), ...FONTS.map((f) => { const o = el('option', { value: f, selected: p.f === f }, f); o.style.fontFamily = `"${f}"`; return o; }), el('option', { value: '*', selected: own || typing }, 'Another font…'));
  return [el('h2', {}, 'Look'), el('label', {}, 'Font', list),
    own || typing ? el('label', {}, 'Font name', el('input', { type: 'text', maxLength: 40, placeholder: 'Any font on this PC', value: own ? p.f : '', oninput: (e) => change(() => { get(chosen).f = e.target.value; }, 'font') })) : null,
    slide('Size', 's', 0.3, 5, 0.05, p.s, (v) => `${Math.round(v * 100)}%`),
    el('div', { class: 'chips', style: 'margin-top:8px' }, flip('Bold', 'bold'), flip('Italic', 'it'), chosen === 'links' ? flip('No names', 'nn') : ''),
    ...(boxy ? [el('label', {}, 'Box colour', el('input', { type: 'color', value: p.b || boxColour(), oninput: (e) => change(() => { get(chosen).b = e.target.value; }, 'b') })),
      slide('Brightness', 'br', 0, 2, 0.05, p.br === undefined ? 1 : p.br, (v) => `${Math.round(v * 100)}%`), slide('Solid box', 'bo', 0, 1, 0.05, p.bo === undefined ? 0.92 : p.bo, (v) => `${Math.round(v * 100)}%`), slide('Corners', 'rr', 0, 30, 1, p.rr === undefined ? 12 : p.rr, (v) => v)] : []),
    chosen === 'search' || chosen === 'links' ? slide('Width', 'wd', 240, 1200, 10, p.wd || (chosen === 'search' ? 580 : 620), (v) => v) : null];
}
let typing = false;

// ------------------------------------------------ Wallpaper page: click any text to change it
let picked = false;
let sub = null; // the one shortcut, folder or email that was clicked
// Words of the person's own in the search box and on the email list button.
function ownWords() {
  $('q').placeholder = H.items.search.t || $('q').dataset.ph || '';
  const b = document.querySelector('#mailgo [data-was]');
  if (b) b.textContent = H.items.mail.t || b.dataset.was;
}
// The box to type new words in, or why there is none.
function wordBox(p) {
  const box = (label, value, max, fn, hint) => el('label', {}, label, el('input', { type: 'text', maxLength: max, value, placeholder: hint || '', oninput: (e) => fn(e.target.value) }));
  const own = (hint) => box('Text', p.t || '', 60, (v) => change(() => { get(chosen).t = v; }, 'words'), hint);
  if (p.text !== undefined) return box('Text', p.text, 80, (v) => { if (v.trim()) change(() => { get(chosen).text = v; }, 'text'); });
  if (chosen === 'search') return own($('q').dataset.ph);
  if (chosen === 'mail' && document.querySelector('#mailgo [data-was]')) return own(document.querySelector('#mailgo [data-was]').dataset.was);
  if (edit) return null;
  let wait = null;
  const later2 = (fn) => (v) => { clearTimeout(wait); wait = setTimeout(() => fn(v), 350); };
  if (chosen === 'mail' && sub && Mail.names()[sub.i] !== undefined) return box('Text', Mail.names()[sub.i], 30, later2((v) => Mail.rename(sub.i, v)));
  if (chosen === 'links' && sub && sub.g !== undefined) { const s = sub; return box('Text', s.g, 24, later2((v) => Links.rename(s, v))); }
  if (chosen === 'links' && sub && Links.name(sub.i) !== undefined) { const s = sub; return box('Text', Links.name(s.i), 30, later2((v) => Links.rename(s, v))); }
  if (chosen === 'links') return el('p', {}, 'Click one of your shortcuts to change its name.');
  if (chosen === 'clock' || chosen === 'date') return el('p', {}, 'This shows the real time, so you can change how it looks but not what it says.');
  return null;
}
function wording() {
  const on = !$('panel').hidden && !pageOf('wall').hidden && !edit;
  if (document.body.classList.contains('words') === on && !on) return;
  document.body.classList.toggle('words', on);
  if (!on) { picked = false; sub = null; }
  place();
  if (on) wordsPage();
}
function choose(key, part) { chosen = key; sub = part || null; picked = true; typing = false; place(); wordsPage(); $('words').scrollIntoView({ block: 'nearest' }); }
function wordsPage() {
  const texts = all().filter(([, x]) => !x.pic && !x.shape && !x.hide);
  if (picked && !texts.some(([k]) => k === chosen)) picked = false;
  const p = picked && get(chosen);
  fill($('words'), el('h2', {}, 'Text'), el('p', {}, 'Click any text on the page to change its words, font, size or colour.'),
    el('div', { class: 'chips' }, ...texts.map(([k]) => chip(nameOf(k), picked && k === chosen, () => choose(k))), chip('+ Text', null, () => add({ text: 'Your text' })), undo.length ? chip('Undo', null, back) : null),
    ...(p ? [wordBox(p), ...lettering(p).slice(1), el('label', {}, 'Text colour', el('input', { type: 'color', value: p.c || '#ffffff', oninput: (e) => change(() => { get(chosen).c = e.target.value; }, 'c') })), chosen[0] === 'x' ? el('div', { class: 'chips', style: 'margin-top:10px' }, chip('Delete', null, () => { remove(); picked = false; place(); wordsPage(); })) : null] : []));
}
const wordAt = (e) => {
  if (!document.body.classList.contains('words') || e.button || e.target.closest('#panel,#custom,#pbar,dialog,.pick,#mailno,.tile.add,#engine,#engines,#clip')) return null;
  const hit = all().find(([, x, n]) => n && !x.pic && !x.shape && !n.hidden && n.contains(e.target));
  if (!hit) return null;
  const tile = e.target.closest('.tile'); const m = e.target.closest('#mailgo button');
  return [hit[0], tile ? (tile.dataset.g !== undefined ? { g: tile.dataset.g } : { i: +tile.dataset.i }) : m ? { i: [...m.parentNode.children].indexOf(m) } : null];
};
// The click only chooses the text. It does not search, open a shortcut or close the panel.
addEventListener('pointerdown', (e) => { const w = wordAt(e); if (!w) return; e.preventDefault(); e.stopPropagation(); choose(...w); }, true);
for (const k of ['mousedown', 'click']) addEventListener(k, (e) => { if (wordAt(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
function add(x) { if (H.extra.length >= 24) { picNote = { text: '24 extra pieces is the most.', bad: true }; layoutPage(); return; } change(() => { H.extra.push({ x: 50, y: 22, s: 1, ...x }); }); chosen = `x${H.extra.length - 1}`; if (!edit) picked = true; place(); redraw(); frame(); }
function reset() { undo.push(JSON.stringify(H)); editing(false); H = cleanHome({}); chosen = 'clock'; runs.forEach((r) => r.play && r.play.cancel()); runs.clear(); place(); clearTimeout(later); later = null; send('set', { home: null, showDate: true }); layoutPage(); }
$('pic').onchange = () => { const f = $('pic').files[0]; $('pic').value = ''; addPicture(f); };
async function addPicture(f) {
  const say = (text, bad) => { picNote = { text, bad }; if (bad && !$('pbar').hidden) fold(false); layoutPage(); };
  if (!f) return;
  if (f.size > 25e6) { say('That file is over 25 MB. Pick a smaller one.', true); return; }
  say('Checking the file…');
  const bytes = new Uint8Array(await f.arrayBuffer());
  const type = kind(bytes);
  const r = await window.pane.check(f.name, bytes);
  if (!r || !r.ok) { say(`Not used: ${r ? r.why : 'it could not be checked'}`, true); return; }
  if (!type) { say('That is not a picture Zeepy can use.', true); return; }
  try { const pic = await toPicture(bytes, type, 200); picNote = { text: `${r.note}.` }; add({ pic }); } catch { say('That picture is damaged or in a form Zeepy cannot read.', true); }
}
// Drop a file anywhere: a wallpaper, or a movable piece while arranging.
const isFile = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
let hideDrop = null;
const dropNote = (title, text, ms) => { clearTimeout(hideDrop); $('droph').hidden = !title; $('droph').firstChild.textContent = title || ''; $('droph').lastChild.textContent = text || ''; if (ms) hideDrop = setTimeout(() => { $('droph').hidden = true; }, ms); };
addEventListener('dragover', (e) => {
  if (!isFile(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  // On the search box, a file goes with the question instead.
  const ask = !edit && e.target.closest && !!e.target.closest('#go');
  $('go').classList.toggle('dropping', ask);
  if (ask) { dropNote(); return; }
  const it = [...e.dataTransfer.items].find((i) => i.kind === 'file');
  const film = it && it.type.startsWith('video/');
  if (it && it.type && !/^(image|video)\//.test(it.type) && it.type !== 'application/json') { if (edit) dropNote('That file will not work here', 'Pictures and GIFs do'); else dropNote('Drop to ask about this file', 'It goes in the search box'); }
  else if (edit && !film) dropNote('Drop to add it to the page', 'You can move, resize and animate it'); else dropNote('Drop to make it your wallpaper', 'It is checked for viruses first');
});
addEventListener('dragleave', (e) => { if (!e.relatedTarget) dropNote(); });
addEventListener('drop', async (e) => {
  if (!isFile(e)) return;
  e.preventDefault();
  $('go').classList.remove('dropping');
  if (!edit && e.target.closest && e.target.closest('#go')) { dropNote(); Ask.add([...e.dataTransfer.files]); return; }
  const f = e.dataTransfer.files[0];
  dropNote();
  if (!f) return;
  // Documents have only one use here, so they go to the search box wherever they land.
  if (!edit && (/^(text|application)\//.test(f.type) || /\.(pdf|docx?|xlsx?|pptx?|csv|md|txt|rtf|py|js|java|c|cpp|sql)$/i.test(f.name)) && !/\.(json|zeepy|panedesign)$/i.test(f.name)) { Ask.add([...e.dataTransfer.files]); return; }
  if (edit && !f.type.startsWith('video/') && !/\.(zeepy|panedesign)$/i.test(f.name)) { addPicture(f); return; }
  dropNote('Checking the file…', f.name);
  const r = await window.pane.drop(f);
  dropNote(r && r.ok ? (r.design ? `${r.name} is on` : 'Wallpaper set') : 'Not used', r && r.ok ? (r.note ? `${r.note}.` : '') : r ? r.why.replace(/^Not used: /, '') : 'It could not be checked', r && r.ok ? 1800 : 5000);
});

// ------------------------------------------------ cursor
const CURSOR_NAMES = { trail: 'Trail', glow: 'Glow', ring: 'Ring', sparkles: 'Sparkles', bubbles: 'Bubbles', fire: 'Fire', hearts: 'Hearts', snow: 'Snow' };
let U = { kind: 'none', c1: '#ffb651', c2: '#ff5fa2', rainbow: false, size: 1, click: true, web: true };
let cursorWait = null;
function cursorSet(more, redraw) { U = { ...U, ...more }; clearTimeout(cursorWait); cursorWait = setTimeout(() => { cursorWait = null; send('set', { cursor: U.kind === 'none' ? null : U }); }, 90); if (redraw) cursorPage(); }
function cursorPage() {
  const on = U.kind !== 'none';
  const tick = (label, key) => el('label', { class: 'tickbox' }, label, el('input', { type: 'checkbox', checked: U[key], onchange: (e) => cursorSet({ [key]: e.target.checked }, key === 'rainbow') }));
  const col = (label, key) => el('label', {}, label, el('input', { type: 'color', value: U[key], oninput: (e) => cursorSet({ [key]: e.target.value }) }));
  fill(pageOf('cursor'), el('p', {}, 'An effect that follows the mouse. Move it to try each one.'),
    el('div', { class: 'chips' }, chip('None', !on, () => cursorSet({ kind: 'none' }, true)), ...Object.entries(CURSOR_NAMES).map(([k, t]) => chip(t, U.kind === k, () => cursorSet({ kind: k }, true)))),
    ...(on ? [U.rainbow ? null : col('First colour', 'c1'), U.rainbow ? null : col('Second colour', 'c2'), tick('Rainbow colours', 'rainbow'),
      el('label', {}, 'Size', el('input', { type: 'range', min: 0.4, max: 3, step: 0.1, value: U.size, oninput: (e) => cursorSet({ size: +e.target.value }) })),
      tick('Burst when I click', 'click'), tick('On websites too', 'web'), el('small', {}, 'YouTube is left out, so its player keeps working. It also stays off in full screen.')] : []));
}

// ------------------------------------------------ community
const BACK = { aurora: 'linear-gradient(120deg,#0d1f2b,#1f8a70,#5b4bb5)', stars: 'radial-gradient(circle at 30% 40%,#fff 0 1px,transparent 2px),radial-gradient(circle at 70% 65%,#fff 0 1px,transparent 2px),#080b16', waves: 'linear-gradient(#10243a 45%,#1d5a7d 45% 68%,#2b86a6 68%)', dusk: 'linear-gradient(#1b2340,#5a3b63 55%,#d9785a)' };
let parts = 'all';
let shareName = '';
let withPics = false;
async function sharedPage(fresh) {
  const box = pageOf('all');
  const note = el('p', { id: 'shareNote', role: 'status' });
  const say = (text, bad) => { note.textContent = text; note.className = bad ? 'warnbad' : ''; };
  const mine = () => ({ name: shareName.trim(), pictures: withPics });
  const run = async (what, arg, busy, done) => { editing(false); say(busy); const r = await window.pane.share(what, arg); if (!r) say(''); else if (r.why) say(r.why, true); else say(done(r)); return r; };
  const name = el('input', { type: 'text', placeholder: 'Name your design', maxLength: 40, value: shareName, 'aria-label': 'Name', oninput: (e) => { shareName = e.target.value; } });
  const paste = el('textarea', { id: 'pastebox', placeholder: 'Paste a code or a link here', 'aria-label': 'Code or link', spellcheck: false });
  const use = async () => { const r = await run('paste', { text: paste.value }, 'Getting it…', (x) => (x.ok ? `${x.name} is on. ${x.note ? `${x.note}.` : ''}` : x.note)); if (r && r.ok) paste.value = ''; };
  // Pasting is enough. Typing by hand needs the button.
  paste.addEventListener('paste', () => setTimeout(use));
  const top = [el('h2', {}, 'Share everything you made'), el('div', { class: 'line' }, name, el('button', { title: 'Keep it in My designs', onclick: () => send('keep', shareName.trim()) }, 'Save')),
    el('button', { class: 'main', onclick: () => run('code', mine(), 'Copying…', (r) => `Copied, ${r.size.toLocaleString('en')} characters. ${r.size < 1990 ? 'It fits in a Discord message.' : 'Too long for one chat message. Discord sends it as a text file, which is fine.'}`) }, 'Copy my code'),
    el('label', { class: 'tickbox' }, 'Include my pictures', el('input', { type: 'checkbox', checked: withPics, onchange: (e) => { withPics = e.target.checked; } })),
    el('div', { class: 'chips', style: 'margin-top:10px' }, chip('Make a link', null, () => run('link', mine(), 'Opening…', () => 'Copied. Paste it on the page that opened.')), chip('Save as a file', null, () => run('save', mine(), 'Saving…', (r) => `Saved ${r.saved}, with the full wallpaper.`))),
    el('h2', {}, 'Use someone else\'s'), paste, el('div', { class: 'chips', style: 'margin-top:6px' }, chip('Use it', null, use), chip('Open a file', null, () => run('open', {}, '', (r) => `${r.name} is on. ${r.note ? `${r.note}.` : ''}`))), note, el('h2', {}, 'Community')];
  if (!state.repo) {
    const field = el('input', { placeholder: 'yourname/pane-designs', 'aria-label': 'GitHub repository' });
    box.replaceChildren(...top, el('p', {}, 'Community designs live in a free public GitHub repository. Make one, leave Issues on, and type its name here once.'), el('form', { class: 'line', onsubmit: (e) => { e.preventDefault(); if (field.value.trim()) send('repo', field.value); } }, field, el('button', {}, 'Connect')));
    return;
  }
  const list = el('div', {}, el('p', {}, 'Loading…'));
  box.replaceChildren(...top, el('button', { class: 'wide', style: 'margin-top:0', onclick: () => { editing(false); send('post', shareName.trim()); } }, 'Post mine to the community'),
    el('label', { style: 'margin-bottom:10px' }, 'Take', el('select', { onchange: (e) => { parts = e.target.value; } }, ...[['all', 'Everything'], ['home', 'Just the wallpaper and layout'], ['look', 'Just the colours and icons']].map(([k, t]) => el('option', { value: k, selected: k === parts }, t)))), list);
  const r = await window.pane.community(fresh);
  if (!r || r.state !== 'ok') { list.replaceChildren(el('p', {}, r ? r.why : 'That did not work')); return; }
  list.replaceChildren(...(r.items.length ? r.items.map(({ design: d, likes, n }) => {
    const h = d.home;
    const see = el('div', { class: 'see' }, '12:30');
    see.style.background = h && h.wall.kind === 'own' && h.thumb ? `url("${h.thumb}") center/cover` : (h && BACK[h.wall.kind]) || `linear-gradient(160deg,${d.page[0]},${d.page[1]})`;
    if (!h || (h.wall.kind === 'none')) see.style.color = d.text;
    see.style.borderBottom = `5px solid ${d.accent}`;
    const line = el('small', {}, `By ${d.by}${likes ? `, ${likes} like${likes > 1 ? 's' : ''}` : ''}`);
    const use = el('button', { class: 'main', onclick: async () => { use.disabled = true; use.textContent = 'Checking…'; const x = await window.pane.use(n, parts); use.disabled = false; use.textContent = 'Use'; line.className = x && x.ok ? '' : 'warnbad'; line.textContent = x && x.ok ? `In use. ${x.note || ''}` : x ? x.why : 'That did not work'; } }, 'Use');
    return el('div', { class: 'shared' }, see, el('div', {}, el('b', { title: d.name }, d.name), line), use);
  }) : [el('p', {}, 'Nothing posted yet. Yours can be the first.')]), el('div', { class: 'chips', style: 'margin-top:10px' }, chip('Refresh', null, () => sharedPage(true)), chip('Open on GitHub', null, () => send('see'))));
}

// ------------------------------------------------ the panel
function page(k) {
  for (const b of document.querySelectorAll('#panel nav [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === k));
  for (const s of document.querySelectorAll('[data-page]')) s.hidden = s.dataset.page !== k;
  if (k !== 'move') editing(false);
  wording();
  if (k === 'move') layoutPage();
  if (k === 'cursor') cursorPage();
  if (k === 'ai') aiPage();
  if (k === 'all') sharedPage();
}
// Whether to have AI at all, and which one gets the questions.
function aiPage() {
  const on = state.ai !== 'off';
  const pick = (g) => el('div', { class: 'chips' }, ...state.ais.filter((x) => x[2] === g).map(([k, t]) => chip(t, state.ai === k, () => window.pane.suggest('ai', k))));
  fill(pageOf('ai'), el('label', { class: 'tickbox' }, 'Use AI', el('input', { type: 'checkbox', checked: on, onchange: (e) => window.pane.suggest('ai-on', e.target.checked) })),
    el('p', {}, on ? 'Type in the search box and pick Ask AI, or press Ctrl+Enter.' : 'The Ask AI button and asking about files are off.'),
    ...(on ? [el('h2', {}, 'No account needed'), pick('free'), el('small', {}, 'They answer signed out, with a daily limit. Gemini takes files only when you are signed in.'), el('h2', {}, 'Needs an account'), pick('account'), el('small', {}, "Sign in on its own site once and Zeepy stays signed in. For Claude without an account, use Claude on Duck.ai.")] : []));
}
for (const b of document.querySelectorAll('#panel nav [data-tab]')) b.onclick = () => page(b.dataset.tab);
$('foldit').onclick = () => fold(true);
$('pbaropen').onclick = () => fold(false);
$('pbarundo').onclick = () => { back(); pbarSpot(); };
$('pbardone').onclick = finish;
// The panel itself can be dragged out of the way by its tabs.
let panelAt = null;
for (const [grip, box] of [[document.querySelector('#panel nav'), $('panel')], [$('pbar'), $('pbar')]]) grip.addEventListener('pointerdown', (e) => { const r = box.getBoundingClientRect(); panelAt = { box, x: e.clientX - r.x, y: e.clientY - r.y, sx: e.clientX, sy: e.clientY }; });
addEventListener('pointermove', (e) => { if (!panelAt || Math.hypot(e.clientX - panelAt.sx, e.clientY - panelAt.sy) < 6 && !panelAt.on) return; panelAt.on = true; const p = panelAt.box; Object.assign(p.style, { translate: 'none', right: 'auto', bottom: 'auto', left: `${Math.min(innerWidth - 60, Math.max(-300, e.clientX - panelAt.x))}px`, top: `${Math.min(innerHeight - 40, Math.max(0, e.clientY - panelAt.y))}px` }); });
addEventListener('pointerup', () => { panelAt = null; });
$('todesign').onclick = () => send('design');
$('wallmove').onchange = () => { const v = $('wallmove').value; send('set', { wallMove: WALLMOVE[v] || null }); };
const WALLMOVE = { Zoom: { ...STILL, size: 1.25, secs: 20 }, Drift: { ...STILL, x: 5, secs: 16 }, Sway: { ...STILL, turn: 3, secs: 8 }, Rainbow: { ...STILL, hue: 360, secs: 20, how: 'loop' } };

function home(s) {
  const first = !state.accent;
  const repoWas = state.repo;
  state = s;
  // Colours: the ready-made ones, or any at all.
  const any = $('accents').querySelector('input');
  if (!any || document.activeElement !== any) {
    let wait = null;
    const pick = el('input', { type: 'color', class: `any${Object.values(s.accents).includes(s.accent[0]) ? '' : ' on'}`, title: 'Any colour', 'aria-label': 'Any colour', value: s.accent[0], oninput: () => { clearTimeout(wait); wait = setTimeout(() => send('set', { accent: pick.value }), 100); } });
    $('accents').replaceChildren(...Object.entries(s.accents).map(([k, c]) => { const b = el('button', { type: 'button', title: k, 'aria-label': k, 'aria-pressed': String(c === s.accent[0]), onclick: () => send('set', { accent: k }) }); b.style.setProperty('--c', c); return b; }), pick);
  }
  if (!cursorWait) { const was = JSON.stringify(U); U = s.cursor ? { ...U, ...s.cursor } : { ...U, kind: 'none' }; if (was !== JSON.stringify(U) && !pageOf('cursor').hidden && !pageOf('cursor').contains(document.activeElement)) cursorPage(); }
  const w = s.wall.a;
  $('wallmove').value = Object.keys(WALLMOVE).find((k) => w && JSON.stringify(cleanMove(WALLMOVE[k])) === JSON.stringify(cleanMove(w))) || '';
  $('wall').style.scale = w && (w.x || w.y || w.turn) ? 1.2 : '';
  run($('wall'), w, 'wall');
  // Do not pull a piece back while it is being moved here.
  if (!grab && !later && !edit) { H = cleanHome({ ...s.home, wall: null }) || cleanHome({}); if (!get(chosen)) chosen = 'clock'; place(); if (!$('panel').hidden && !pageOf('move').hidden) layoutPage(); }
  if (s.repo !== repoWas && !first && !pageOf('all').hidden) sharedPage();
  if (document.body.classList.contains('words') && !$('words').contains(document.activeElement)) wordsPage();
  if (!pageOf('ai').hidden && !$('panel').hidden) aiPage();
  if (first) page('wall');
}
send('ready');
