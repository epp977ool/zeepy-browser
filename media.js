// Zeepy Browser 1.0, by Zeepy
'use strict';
const $ = (id) => document.getElementById(id);
const { send } = window.pane;
const P = { down: 'M6 9l6 6 6-6', x: 'M6 6l12 12M18 6L6 18', fold: 'M6 9l6 6 6-6', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', sound: 'M4 10v4h4l5 4V6l-5 4zM17 9a4 4 0 010 6', mute: 'M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4', pip: 'M4 5h16v14H4zM12 12h6v5h-6z',
  note: 'M9 18V6l10-2v12M9 18a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0zM19 16a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0z', call: 'M6 4h3l2 5-2 1.500a11 11 0 004.500 4.500L15 13l5 2v3a2 2 0 01-2 2A14 14 0 014 6a2 2 0 012-2z' };
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', P[name]);
  s.append(p);
  return s;
}
function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n) n[k] = v; else n.setAttribute(k, v); }
  n.append(...kids);
  return n;
}
const clock = (s) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
const act = (id, a) => () => send('media-act', { id, act: a });
let sig = '';
let seeking = null;
$('x').append(icon('x'));
$('x').onclick = () => send('media', false);
let follow = true;
$('follow').textContent = 'Follow tabs';
$('follow').onclick = () => send('setting', { key: 'mediaFollow', value: !follow });

// Two rows and a peek at the third, until the user asks for the whole list.
let whole = false;
let count = 0;
$('all').onclick = () => { whole = !whole; fit(); if (!whole) $('list').scrollTop = 0; };
function fit() {
  const rows = $('list').children;
  const long = count > 2;
  if (!long) whole = false;
  $('all').hidden = !long;
  $('all').setAttribute('aria-expanded', whole);
  $('all').replaceChildren(whole ? 'Show less' : `Show all ${count}`, icon('down'));
  const each = rows[0] ? rows[0].offsetHeight : 40;
  const full = [...rows].reduce((n, r) => n + r.offsetHeight + (r.tagName === 'P' ? 10 : 0), 0) + 4;
  const list = long && !whole ? Math.round(each * 2.45) : full;
  send('mini-size', document.querySelector('header').offsetHeight + list + (long ? 33 : 0) + 2);
}

function under(x) {
  const time = x.of ? `${clock(x.at)} / ${clock(x.of)}` : '';
  const state = !x.playing && x.kind !== 'Call' ? 'Paused' : time ? '' : x.kind;
  return [state, time, x.by || x.site].filter(Boolean).join(' · ');
}
function row(x) {
  const call = x.kind === 'Call';
  const button = (name, title, fn, lit) => el('button', { class: `ic${lit ? ' lit' : ''}`, title, 'aria-label': title, onclick: fn }, icon(name));
  const r = el('div', { class: `row${x.playing ? ' on' : ''}` },
    el('button', { class: 'what', title: `${x.title}\nGo to this tab`, onclick: act(x.id, 'show') },
      x.art ? el('img', { class: 'art', src: x.art, alt: '' }) : el('span', { class: 'art' }, icon(call ? 'call' : x.kind === 'Music' ? 'note' : 'play')),
      el('span', { class: 'g' }, el('span', {}, x.title), el('small', {}, ''))),
    ...(x.video ? [button('pip', 'Floating video', act(x.id, 'pip'))] : []),
    button(x.muted ? 'mute' : 'sound', x.muted ? 'Unmute' : 'Mute', () => send('mute', x.id), x.muted),
    ...(call || x.still ? [] : [button(x.playing ? 'pause' : 'play', x.playing ? 'Pause' : 'Play', act(x.id, 'toggle'))]));
  if (x.of) r.append(el('input', { type: 'range', class: 'seek', min: 0, max: x.of, 'aria-label': 'Position', onpointerdown: () => { seeking = x.id; }, onpointerup: () => { seeking = null; },
    oninput: (e) => e.target.style.setProperty('--p', `${(e.target.value / x.of) * 100}%`), onchange: (e) => { seeking = null; send('media-act', { id: x.id, act: 'seek', to: +e.target.value }); } }));
  r.dataset.id = x.id;
  return r;
}
window.pane.on((type, d) => {
  if (type !== 'state') return;
  document.documentElement.style.setProperty('--hot', d.accent[0]);
  document.documentElement.style.setProperty('--ink', d.accent[1]);
  for (const k of ['--bg', '--bar', '--text', '--raise', '--line', '--dim', '--hot-text']) { if (d.vars) document.documentElement.style.setProperty(k, d.vars[k]); else document.documentElement.style.removeProperty(k); }
  follow = d.follow;
  if (document.body.classList.contains('slim') !== !!d.slim) { document.body.classList.toggle('slim', !!d.slim); $('x').replaceChildren(icon(d.slim ? 'fold' : 'x')); $('x').title = d.slim ? 'Hide. The button below brings it back.' : 'Close'; }
  $('follow').setAttribute('aria-pressed', follow);
  $('follow').title = follow ? 'Moves with your tabs. Click to keep it here.' : 'Click to make it move with your tabs';
  // Calls first, then whatever is playing, then paused things.
  const list = [...d.playing].sort((a, b) => (b.kind === 'Call') - (a.kind === 'Call') || b.playing - a.playing);
  const now = JSON.stringify(list.map(({ at, ...x }) => x));
  if (now !== sig && seeking === null) {
    sig = now;
    const y = $('list').scrollTop;
    $('list').replaceChildren(...(list.length ? list.map(row) : [el('p', {}, 'Nothing is playing.')]));
    $('list').scrollTop = y;
  }
  for (const x of list) {
    const r = $('list').querySelector(`[data-id="${x.id}"]`);
    if (!r) continue;
    r.querySelector('small').textContent = under(x);
    const s = r.querySelector('.seek');
    if (s && seeking !== x.id) { s.value = x.at; s.style.setProperty('--p', `${(x.at / x.of) * 100}%`); }
  }
  count = list.length;
  $('grip').className = d.grip || 'right';
  fit();
});

const bar = document.querySelector('header');
let held = false;
let queued = false;
bar.addEventListener('pointerdown', (e) => { if (e.button !== 0 || e.target.closest('button')) return; held = { x: e.screenX, y: e.screenY, on: false }; bar.setPointerCapture(e.pointerId); send('mini-grab'); });
bar.addEventListener('pointermove', (e) => {
  if (!held) return;
  if (!held.on) { if (Math.hypot(e.screenX - held.x, e.screenY - held.y) < 5) return; held.on = true; }
  if (!queued) { queued = true; setTimeout(() => { queued = false; if (held) send('mini-move'); }, 8); }
});
const drop = () => { if (held) send(held.on ? 'mini-drop' : 'mini-let'); held = false; };
bar.addEventListener('pointerup', drop);
bar.addEventListener('lostpointercapture', drop);

const grip = $('grip');
let sizing = false;
grip.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; sizing = true; grip.setPointerCapture(e.pointerId); send('mini-scale', 'start'); });
grip.addEventListener('pointermove', () => { if (sizing && !queued) { queued = true; setTimeout(() => { queued = false; if (sizing) send('mini-scale', 'move'); }, 8); } });
const sized = () => { if (sizing) { sizing = false; send('mini-scale', 'end'); } };
grip.addEventListener('pointerup', sized);
grip.addEventListener('lostpointercapture', sized);
