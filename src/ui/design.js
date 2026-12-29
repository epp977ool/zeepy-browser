// Zeepy Browser 1.0, by Zeepy
'use strict';
const $ = (id) => document.getElementById(id);
const { PARTS, FIXED, ICONS, BASE, PRESETS, vars, clean, encode, decode } = window.LOOKS;
const send = (cmd, arg) => window.pane.send(cmd, arg);
const PART_ICON = { back: 'back', fwd: 'fwd', reload: 'reload', ext: 'puzzle', media: 'note', split: 'split', fold: 'up', dl: 'dl', more: 'more' };
let d = clean(BASE);
let mine = [];
let repo = '';
let pick = 'puzzle';
let past = [];
let started = false;

// ------------------------------------------------ changing the design
let later = null;
const wear = () => { clearTimeout(later); later = setTimeout(() => send('use', d), 60); };
let lastStep = '';
// Dragging a colour slider makes many small changes. They count as one step for Undo.
function change(fn, step) {
  const before = JSON.stringify(d);
  fn(d);
  d = clean(d);
  delete d.home;
  if (JSON.stringify(d) === before) return;
  if (!step || step !== lastStep) { past.push(before); if (past.length > 60) past.shift(); }
  lastStep = step || '';
  wear();
  draw(step);
}
$('undo').onclick = () => { const b = past.pop(); if (!b) return; d = clean(JSON.parse(b)); lastStep = ''; wear(); draw(); };
const take = (next, note) => { change((x) => { for (const k of Object.keys(x)) delete x[k]; Object.assign(x, structuredClone(next)); }); if (note) go('edit'); };

// ------------------------------------------------ the model browser
function model(x, live) {
  CUSTOM = x.icons;
  const b = (part, name) => el('button', { type: 'button', class: `b${live && name === pick ? ' sel' : ''}`, title: ICONS[name], 'aria-label': ICONS[name], tabIndex: live ? 0 : -1, 'data-part': part, 'data-icon': name }, icon(name));
  const tab = (t, on) => el('div', { class: `tb${on ? ' on' : ''}`, 'data-pick': on ? 'text' : 'back' }, el('span', {}, t), on ? b(null, 'x') : null);
  const m = el('div', { class: `m${live ? ' live' : ''}`, 'data-shape': x.tabs },
    el('div', { class: 'strip', 'data-pick': 'back' }, tab('Your page', true), tab('Another tab'), b(null, 'plus')),
    el('div', { class: 'row', 'data-pick': 'bar' }, ...x.order.filter((p) => !x.hide.includes(p)).map((p) => (p === 'address'
      ? el('div', { class: 'ad', 'data-part': 'address', 'data-pick': 'back' }, b(null, 'tune'), el('span', {}, 'Search or type a web address'), b(null, 'lang'), b(null, 'shield'), b(null, 'star'))
      : b(p, PART_ICON[p])))),
    el('div', { class: 'pg', 'data-pick': 'page' }, el('b', {}, '12:30'), el('div', { 'data-pick': 'bar' }, el('i', { 'data-pick': 'accent' }))));
  for (const [k, v] of Object.entries(vars(x))) m.style.setProperty(k, v);
  if (!live && x.home) backdrop(m.querySelector('.pg'), x.home);
  CUSTOM = {};
  return m;
}

const SCENE = { aurora: 'linear-gradient(120deg,#0d1f2b,#1f8a70,#5b4bb5)', stars: 'radial-gradient(circle at 30% 40%,#fff 0 1px,transparent 2px),radial-gradient(circle at 70% 65%,#fff 0 1px,transparent 2px),#080b16', waves: 'linear-gradient(#10243a 45%,#1d5a7d 45% 68%,#2b86a6 68%)', dusk: 'linear-gradient(#1b2340,#5a3b63 55%,#d9785a)' };
function backdrop(n, h) {
  if (h.wall.kind === 'own' && h.thumb) n.style.background = `url("${h.thumb}") center/cover`; else if (SCENE[h.wall.kind]) n.style.background = SCENE[h.wall.kind]; else return;
  n.style.color = '#fff'; n.querySelector('b').style.color = '#fff';
}

// Click a part to choose it. Drag a button along the bar to move it, or into the tray to hide it.
let grab = null;
$('edit').addEventListener('pointerdown', (e) => {
  if (e.button || !e.target.closest('#stage,#tray')) return;
  const part = e.target.closest('[data-part]:not([data-part=""])');
  grab = { x: e.clientX, y: e.clientY, part: part && part.dataset.part, node: part, on: false, target: e.target };
});
addEventListener('pointermove', (e) => {
  if (!grab || !grab.part) return;
  if (!grab.on) {
    if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 6) return;
    grab.on = true;
    const f = el('div', { id: 'fly' }, grab.node.cloneNode(true));
    f.classList.add('m'); f.style.cssText = 'background:none;border:0;overflow:visible';
    for (const [k, v] of Object.entries(vars(d))) f.style.setProperty(k, v);
    if (grab.part === 'address') f.firstChild.style.width = '260px';
    document.body.append(f);
    grab.node.classList.add('lift');
  }
  $('fly').style.left = `${e.clientX}px`; $('fly').style.top = `${e.clientY}px`;
  for (const n of document.querySelectorAll('.drop')) n.classList.remove('drop', 'end');
  $('tray').classList.remove('hot');
  grab.to = null;
  const tray = $('tray').getBoundingClientRect();
  const row = document.querySelector('#stage .row').getBoundingClientRect();
  if (e.clientY > tray.top - 6 && e.clientY < tray.bottom + 6 && !FIXED.includes(grab.part)) { $('tray').classList.add('hot'); grab.to = 'hide'; return; }
  if (e.clientY < row.top - 40 || e.clientY > row.bottom + 60) return;
  const all = [...document.querySelectorAll('#stage .row>[data-part]')];
  const next = all.find((n) => { const r = n.getBoundingClientRect(); return e.clientX < r.x + r.width / 2; });
  if (next) next.classList.add('drop'); else all[all.length - 1].classList.add('drop', 'end');
  grab.to = { before: next ? next.dataset.part : null };
});
addEventListener('pointerup', () => {
  const g = grab;
  grab = null;
  if (!g) return;
  if ($('fly')) $('fly').remove();
  if (g.on) {
    if (g.to === 'hide') change((x) => { x.hide = [...x.hide, g.part]; });
    else if (g.to && g.to.before !== g.part) change((x) => {
      x.hide = x.hide.filter((p) => p !== g.part);
      const o = x.order.filter((p) => p !== g.part);
      o.splice(g.to.before ? o.indexOf(g.to.before) : o.length, 0, g.part);
      x.order = o;
    });
    draw();
    return;
  }
  const ic = g.target.closest('[data-icon]');
  if (ic) { choose(ic.dataset.icon); return; }
  const c = g.target.closest('[data-pick]');
  if (c) { const i = $(`c-${c.dataset.pick}`); if (i) { i.scrollIntoView({ block: 'nearest' }); i.focus(); try { i.showPicker(); } catch { /* the colour box is focused instead */ } } }
});
addEventListener('pointercancel', () => { if (grab) { grab = null; if ($('fly')) $('fly').remove(); draw(); } });
$('edit').addEventListener('keydown', (e) => { const ic = (e.key === 'Enter' || e.key === ' ') && e.target.closest('#stage [data-icon],#tray [data-icon]'); if (ic) { e.preventDefault(); choose(ic.dataset.icon); } });
const choose = (name) => { pick = name; drawing = false; said = null; draw(); };

function tray() {
  CUSTOM = d.icons;
  const t = $('tray');
  t.replaceChildren(d.hide.length ? 'Hidden. Drag back to show:' : 'Drag a button along the bar to move it, or here to hide it.',
    ...d.hide.map((p) => el('button', { type: 'button', title: ICONS[PART_ICON[p]], 'data-part': p, 'data-icon': PART_ICON[p] }, icon(PART_ICON[p]))));
  CUSTOM = {};
}

// ------------------------------------------------ colours and shape
function colours() {
  const c = (key, label, get, set) => el('label', { class: 'f' }, el('span', {}, label), el('input', { type: 'color', id: `c-${key}`, value: get(), oninput: (e) => change((x) => set(x, e.target.value), key) }));
  const one = (key, label) => c(key, label, () => d[key], (x, v) => { x[key] = v; });
  $('colours').replaceChildren(el('h2', {}, 'Colours and shape'),
    el('label', { class: 'f' }, el('span', {}, 'Name'), el('input', { type: 'text', id: 'name', maxLength: 40, value: d.name, oninput: (e) => change((x) => { x.name = e.target.value; }, 'name') })),
    one('back', 'Behind the tabs'), one('bar', 'Bar'), one('text', 'Text'), one('icon', 'Icons'), one('accent', 'Highlight'),
    c('page', 'New tab, top', () => d.page[0], (x, v) => { x.page = [v, x.page[1]]; }), c('page2', 'New tab, bottom', () => d.page[1], (x, v) => { x.page = [x.page[0], v]; }),
    el('label', { class: 'f' }, el('span', {}, 'Tab shape'), el('select', { onchange: (e) => change((x) => { x.tabs = e.target.value; }) }, ...[['round', 'Rounded'], ['square', 'Square'], ['pill', 'Pill']].map(([k, t]) => el('option', { value: k, selected: d.tabs === k }, t)))),
    el('label', { class: 'f' }, el('span', {}, 'Corners'), el('input', { type: 'range', min: 0, max: 17, value: d.round, oninput: (e) => change((x) => { x.round = +e.target.value; }, 'round') })),
    el('p', { class: 'warn', id: 'warn' }));
  warn();
}
function warn() {
  const v = vars(d);
  const off = [v['--text'] !== d.text && 'text', v['--icon'] !== d.icon && 'icons'].filter(Boolean);
  $('warn').textContent = off.length ? `The ${off.join(' and ')} would be hard to see on that bar, so Zeepy adjusts ${off.length > 1 ? 'them' : off[0] === 'icons' ? 'them' : 'it'}.` : '';
}

// ------------------------------------------------ icons
let drawing = false;
let said = null;
let strokes = [];
let pen = { colour: '#ffffff', size: 10, rub: false };
function icons() {
  CUSTOM = d.icons;
  const own = Object.hasOwn(d.icons, pick);
  const part = Object.keys(PART_ICON).find((p) => PART_ICON[p] === pick);
  const at = part ? d.order.indexOf(part) : -1;
  const shift = (by) => change((x) => { const seen = x.order.filter((p) => !x.hide.includes(p)); const to = seen[seen.indexOf(part) + by]; if (!to) return; const o = x.order.filter((p) => p !== part); o.splice(o.indexOf(to) + (by > 0 ? 1 : 0), 0, part); x.order = o; });
  const hidden = part && d.hide.includes(part);
  $('icons').replaceChildren(el('h2', {}, 'Icons'),
    el('div', { id: 'which' }, ...Object.entries(ICONS).map(([k, t]) => el('button', { type: 'button', title: t, 'aria-label': t, 'aria-pressed': String(k === pick), onclick: () => choose(k) }, icon(k)))),
    el('h2', {}, ICONS[pick]),
    el('div', { class: 'acts' }, el('button', { class: drawing ? '' : 'main', onclick: () => $('pic').click() }, 'Picture or GIF'), el('button', { onclick: () => { drawing = !drawing; strokes = []; icons(); } }, drawing ? 'Stop drawing' : 'Draw it'),
      own ? el('button', { onclick: () => change((x) => { delete x.icons[pick]; }) }, 'Use the normal icon') : null,
      part ? el('button', { title: 'Move left', 'aria-label': 'Move left', disabled: hidden || at < 1, onclick: () => shift(-1) }, '←') : null,
      part ? el('button', { title: 'Move right', 'aria-label': 'Move right', disabled: hidden, onclick: () => shift(1) }, '→') : null,
      part && !FIXED.includes(part) ? el('button', { onclick: () => change((x) => { x.hide = hidden ? x.hide.filter((p) => p !== part) : [...x.hide, part]; }) }, hidden ? 'Show' : 'Hide') : null),
    drawing ? board() : null,
    el('p', { id: 'check', class: said && said.bad ? 'bad' : '', role: 'status' }, said ? said.text : drawing ? '' : 'You can also drop a picture on any button above, or a picture, GIF or video on the page part for a wallpaper. Each file is checked for viruses first.'));
  CUSTOM = {};
  if (drawing) paint();
}
function board() {
  const pad = el('canvas', { id: 'pad', width: 240, height: 240 });
  let line = null;
  const spot = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.x) * 240 / r.width, (e.clientY - r.y) * 240 / r.height, e.pointerType === 'pen' ? 0.15 + 1.6 * (e.pressure || 0.02) : 1]; };
  pad.onpointerdown = (e) => { if (e.button) return; pad.setPointerCapture(e.pointerId); line = { ...pen, pts: [spot(e)] }; strokes.push(line); paint(); };
  pad.onpointermove = (e) => { if (line) { line.pts.push(spot(e)); paint(); } };
  pad.onpointerup = pad.onpointercancel = () => { line = null; };
  return el('div', { id: 'draw' }, pad, el('div', { class: 'side' },
    el('label', { class: 'f' }, 'Colour', el('input', { type: 'color', value: pen.colour, oninput: (e) => { pen.colour = e.target.value; pen.rub = false; } })),
    el('label', { class: 'f' }, 'Size', el('input', { type: 'range', min: 2, max: 60, value: pen.size, oninput: (e) => { pen.size = +e.target.value; } })),
    el('label', { class: 'f' }, el('input', { type: 'checkbox', checked: pen.rub, onchange: (e) => { pen.rub = e.target.checked; } }), 'Eraser'),
    el('div', { class: 'acts' }, el('button', { onclick: () => { strokes.pop(); paint(); } }, 'Undo line'), el('button', { onclick: () => { strokes = []; paint(); } }, 'Clear')),
    el('button', { class: 'main', onclick: () => { if (!strokes.length) return; const src = shrink(1, (g) => g.drawImage($('pad'), 0, 0, 48, 48), 48); drawing = false; said = { text: 'Your drawing is in use.' }; change((x) => { x.icons[pick] = { src }; }); } }, 'Use drawing')));
}
function paint() {
  const g = $('pad').getContext('2d');
  g.clearRect(0, 0, 240, 240);
  g.lineCap = g.lineJoin = 'round';
  for (const s of strokes) {
    g.globalCompositeOperation = s.rub ? 'destination-out' : 'source-over';
    g.strokeStyle = s.colour; g.lineWidth = s.size;
    s.pts.forEach((p, i) => { const q = s.pts[Math.max(0, i - 1)]; g.lineWidth = s.size * (p[2] + q[2]) / 2; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(p[0], p[1]); g.stroke(); });
  }
  g.globalCompositeOperation = 'source-over';
}

// ------------------------------------------------ pictures and GIFs
const short = (sha) => (sha ? ` SHA-256 ${sha.slice(0, 16)}…` : '');
async function addPicture(file, name) {
  pick = name; drawing = false;
  const tell = (text, bad) => { said = { text, bad }; icons(); };
  if (!file) return;
  if (file.size > 25e6) { tell('That file is over 25 MB. Pick a smaller one.', true); return; }
  tell('Checking the file…');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = kind(bytes);
  if (!type) { tell('That is not a picture Zeepy can use. PNG, JPG, WebP and GIF work.', true); return; }
  const r = await window.pane.check(file.name, bytes);
  if (!r || !r.ok) { tell(`Not used: ${r ? r.why : 'it could not be checked'}.${short(r && r.sha)}`, true); return; }
  try {
    const c = await toPicture(bytes, type, 48);
    said = { text: `${r.note}.${short(r.sha)}` };
    const was = JSON.stringify(d);
    change((x) => { x.icons[name] = c; });
    if (JSON.stringify(d) === was) icons();
  } catch { tell('That picture is damaged or in a form Zeepy cannot read.', true); }
}
$('pic').onchange = () => { addPicture($('pic').files[0], pick); $('pic').value = ''; };
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (!f || $('edit').hidden) return;
  const on = e.target.closest && e.target.closest('[data-icon]');
  // Videos, and anything dropped on the page part of the model, become the wallpaper.
  if (f.type.startsWith('video/') || (!on && e.target.closest && e.target.closest('.pg'))) { said = { text: 'Checking the file…' }; icons(); window.pane.drop(f).then((r) => { said = r && r.ok ? { text: `Set as your new tab wallpaper. ${r.note}.` } : { text: r ? r.why : 'It could not be checked', bad: true }; icons(); }); return; }
  addPicture(f, on ? on.dataset.icon : pick);
});

// ------------------------------------------------ lists
const card = (x, line, ...buttons) => el('div', { class: 'item' }, model(x), el('footer', {}, el('div', {}, el('b', { title: x.name }, x.name), el('small', {}, line)), ...buttons));
function drawMine() {
  $('mine').replaceChildren(mine.length ? el('div', { class: 'list' }, ...mine.map((x) => {
    const rid = el('button', { onclick: () => { if (rid.dataset.sure) send('drop', x.name); else { rid.dataset.sure = '1'; rid.textContent = 'Really delete?'; } } }, 'Delete');
    return card(x, x.by ? `By ${x.by}` : 'Yours', rid, el('button', { class: 'main', onclick: () => { take(x, true); clearTimeout(later); send('mine', x.name); } }, 'Use'));
  })) : el('p', {}, 'Nothing saved yet. Make a design and press Save.'));
}
async function drawAll(fresh) {
  const box = $('all');
  if (!repo) {
    const field = el('input', { type: 'text', placeholder: 'yourname/pane-designs', 'aria-label': 'GitHub repository' });
    box.replaceChildren(el('div', { class: 'card', id: 'setup' }, el('h2', {}, 'The community needs a home first'), el('p', {}, 'Designs are posted to a free public GitHub repository. Set it up once:'),
      el('ol', {}, el('li', {}, 'On GitHub, make a new ', el('b', {}, 'public'), ' repository, such as pane-designs.'), el('li', {}, 'Leave ', el('b', {}, 'Issues'), ' turned on. Each design becomes one issue.'), el('li', {}, 'Type its name here.')),
      el('form', { class: 'line', onsubmit: (e) => { e.preventDefault(); if (field.value.trim()) send('repo', field.value); } }, field, el('button', { class: 'main' }, 'Connect')),
      el('p', { style: 'margin-top:14px' }, 'Until then, share a design with its code: Code and files, then Copy code. It works on Discord, Reddit or anywhere else.')));
    return;
  }
  box.replaceChildren(el('p', {}, 'Loading…'));
  const r = await window.pane.community(fresh);
  if (!r) return;
  const bar = el('div', { class: 'line', style: 'margin-bottom:16px' }, el('span', { style: 'flex:1;color:var(--dim)' }, `From ${repo}`), el('button', { onclick: () => drawAll(true) }, 'Refresh'), el('button', { onclick: () => send('see') }, 'Open on GitHub'), el('button', { onclick: () => send('repo', '') }, 'Disconnect'));
  if (r.state !== 'ok') { box.replaceChildren(bar, el('p', {}, r.why)); return; }
  box.replaceChildren(bar, r.items.length ? el('div', { class: 'list' }, ...r.items.map((i) => card(i.design, `By ${i.design.by}${i.likes ? `, ${i.likes} like${i.likes > 1 ? 's' : ''}` : ''}`, el('button', { title: 'Like or report it on GitHub', onclick: () => send('see', i.n) }, 'View'), el('button', { class: 'main', onclick: async (e) => { const b = e.target; b.disabled = true; b.textContent = 'Checking…'; const r = await window.pane.use(i.n, 'all'); if (r && r.ok) { take(i.design, true); } else { b.disabled = false; b.textContent = 'Use'; b.closest('.item').querySelector('small').textContent = r ? r.why : 'That did not work'; } } }, 'Use')))) : el('p', {}, 'No designs yet. Press Post to add the first one.'));
}

// ------------------------------------------------ the top bar
function go(page) {
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-selected', String(b.dataset.go === page));
  for (const s of ['edit', 'mine', 'all']) $(s).hidden = s !== page;
  if (page === 'mine') drawMine();
  if (page === 'all') drawAll();
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => go(b.dataset.go);
$('keep').onclick = () => send('keep', d);
$('off').onclick = () => { past.push(JSON.stringify(d)); d = clean(normal); lastStep = ''; clearTimeout(later); send('use', null); draw(); };
$('post').onclick = () => { if (repo) send('post', d); else go('all'); };
async function fromText(text) {
  const r = await window.pane.share('paste', { text });
  return !r ? 'That did not work.' : r.why ? r.why : r.ok ? null : r.note;
}
let asked = null;
function box(note) {
  const area = el('textarea', { id: 'code', placeholder: 'Paste a design code or link here', 'aria-label': 'Design code' });
  const p = el('p', { role: 'status' }, note || '');
  $('box').replaceChildren(el('h2', {}, 'Code and files'), el('div', { class: 'acts' }, el('button', { onclick: async () => { const r = await window.pane.share('code', { design: d, pictures: false }); asked.textContent = r.why || `Copied without pictures, ${r.size} characters.`; } }, 'Copy my code'),
    el('button', { onclick: async () => { const r = await window.pane.share('code', { design: d, pictures: true }); asked.textContent = r.why || `Copied with pictures, ${r.size} characters.`; } }, 'Copy with pictures'),
    el('button', { onclick: async () => { const r = await window.pane.share('save', { design: d }); if (r) asked.textContent = r.why || `Saved ${r.saved}, with the full wallpaper.`; } }, 'Save as file'),
    el('button', { onclick: async () => { const r = await window.pane.share('open'); if (r && r.why) asked.textContent = r.why; else if (r) $('box').close(); } }, 'Open file')),
  area, p, el('div', { class: 'acts', style: 'margin:0;justify-content:flex-end' }, el('button', { onclick: () => $('box').close() }, 'Close'),
    el('button', { class: 'main', onclick: async () => { const bad = await fromText(area.value); if (bad) p.textContent = bad; else $('box').close(); } }, 'Use it')));
  asked = p;
}
$('share').onclick = () => { box(); $('box').showModal(); };

// ------------------------------------------------ drawing the page
$('starts').append(...PRESETS.map((x) => { const i = el('i'); i.style.setProperty('--a', x.bar); i.style.setProperty('--b', x.accent); return el('button', { onclick: () => take({ ...x, icons: d.icons, order: d.order, hide: d.hide, by: '' }) }, i, x.name); }));
function draw(step) {
  $('stage').replaceChildren(model(d, true));
  tray();
  // Keep the control in use while its value is still being dragged or typed.
  if (step) warn(); else colours();
  if (!drawing) icons();
  $('undo').disabled = !past.length;
}
let normal = BASE;
window.pane.on((s) => {
  if (s.put) { past.push(JSON.stringify(d)); d = clean(s.put); lastStep = ''; draw(); return; }
  if (s.mine) { mine = s.mine; if (!$('mine').hidden) drawMine(); }
  if (s.repo !== undefined) { repo = s.repo; if (!$('all').hidden) drawAll(); }
  if (s.accent) {
    document.documentElement.style.setProperty('--hot', s.accent[0]);
    document.documentElement.style.setProperty('--hot-ink', s.accent[1]);
    normal = s.light ? { ...BASE, back: '#e9e8e4', bar: '#fbfaf8', text: '#23252b', icon: '#23252b', page: ['#e9e8e4', '#e9e8e4'], accent: s.accent[0] } : { ...BASE, accent: s.accent[0] };
    document.documentElement.classList.toggle('light', s.light && !s.now);
  }
  if (!started) { started = true; d = clean(s.now || normal); delete d.home; draw(); go('edit'); }
});
send('ready');
