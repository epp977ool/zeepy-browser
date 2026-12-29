// Zeepy Browser 1.0, by Zeepy
'use strict';
addEventListener('error', (e) => { if (e.error) window.pane.send('broken', String(e.message)); });
const $ = (id) => document.getElementById(id);
const { send } = window.pane;
const clock = document.querySelector('time');
let hour12 = false;
let showDate = true;
const two = (n) => String(n).padStart(2, '0');
function tick() {
  const d = new Date();
  const h = d.getHours();
  clock.textContent = hour12 ? `${h % 12 || 12}:${two(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}` : `${two(h)}:${two(d.getMinutes())}`;
  // Day, month, year, whatever the PC's own format is.
  $('date').textContent = `${d.toLocaleDateString('en-GB', { weekday: 'long' })}, ${two(d.getDate())}/${two(d.getMonth() + 1)}/${two(d.getFullYear() % 100)}`;
  $('date').hidden = !showDate && !document.body.classList.contains('free');
}
tick();
setInterval(tick, 1000);

// ---- moving wallpapers, drawn at half size and 30 frames a second to stay light
const SCENES = {
  aurora: () => {
    const blobs = [['#1f8a70', 0.3, 0.35], ['#5b4bb5', 0.7, 0.3], ['#0f6f9c', 0.5, 0.75], ['#2bb58b', 0.15, 0.8]];
    return (c, w, h, t) => {
      c.globalCompositeOperation = 'source-over'; c.fillStyle = '#0b1420'; c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'screen';
      blobs.forEach(([col, x, y], i) => {
        const cx = (x + Math.sin(t / 9 + i * 2) * 0.16) * w; const cy = (y + Math.cos(t / 11 + i * 1.7) * 0.15) * h; const r = Math.max(w, h) * 0.5;
        const g = c.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `${col}b0`); g.addColorStop(1, `${col}00`);
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });
    };
  },
  stars: () => {
    const s = Array.from({ length: 260 }, () => [Math.random(), Math.random(), Math.random()]);
    return (c, w, h, t) => {
      c.fillStyle = '#070a14'; c.fillRect(0, 0, w, h);
      for (const [x, y, z] of s) { c.globalAlpha = 0.35 + z * 0.4 + Math.sin(t * (0.6 + z) + x * 40) * 0.25; c.fillStyle = z > 0.85 ? '#ffe2b0' : '#fff'; const r = 0.4 + z * 1.1; c.beginPath(); c.arc(((x + t * 0.0025 * (0.3 + z)) % 1) * w, y * h, r, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    };
  },
  waves: () => (c, w, h, t) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d1b2e'); g.addColorStop(1, '#1b3d5a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    ['#1a4a69', '#1d5a7d', '#23708f', '#2b86a6'].forEach((col, i) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, h * (0.55 + i * 0.11) + Math.sin(x / (w * 0.13) + t * (0.35 + i * 0.12) + i) * h * 0.03 + Math.sin(x / (w * 0.05) - t * 0.4) * h * 0.008);
      c.lineTo(w, h); c.fill();
    });
  },
};
let stop = () => {};
// Frames a second for the moving wallpapers, by speed setting, and whether they are resting.
let gap = 32;
let resting = false;
let wakeWall = () => {};
window.pane.rest((on) => { if (on === resting) return; resting = on; document.documentElement.classList.toggle('resting', on); wakeWall(); hold(); });
let shown = '';
function wallpaper(wall) {
  const sig = `${wall.kind} ${wall.src}`;
  $('dim').style.opacity = wall.kind === 'none' ? 0 : wall.dim / 100;
  if (sig === shown) return;
  shown = sig;
  stop();
  stop = () => {};
  wakeWall = () => {};
  document.body.classList.toggle('wall', wall.kind !== 'none');
  const box = $('wall');
  if (wall.kind === 'image') { const i = new Image(); i.alt = ''; i.src = wall.src; box.replaceChildren(i); return; }
  if (wall.kind === 'video') {
    const v = document.createElement('video');
    Object.assign(v, { src: wall.src, muted: true, loop: true, autoplay: true, playsInline: true });
    box.replaceChildren(v);
    const see = () => { if (document.hidden || resting) v.pause(); else v.play().catch(() => {}); };
    document.addEventListener('visibilitychange', see);
    wakeWall = see;
    stop = () => { document.removeEventListener('visibilitychange', see); v.removeAttribute('src'); v.load(); };
    return;
  }
  if (wall.kind === 'dusk') { const d = document.createElement('div'); d.className = 'dusk'; box.replaceChildren(d); return; }
  if (!SCENES[wall.kind]) { box.replaceChildren(); return; }
  const canvas = document.createElement('canvas');
  box.replaceChildren(canvas);
  const c = canvas.getContext('2d');
  const draw = SCENES[wall.kind]();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0;
  let id = 0;
  const frame = (now) => {
    if (now - last > gap || !last) {
      last = now;
      const cut = gap > 40 ? 3 : 2; const w = Math.ceil(innerWidth / cut); const h = Math.ceil(innerHeight / cut);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      draw(c, w, h, now / 1000);
    }
    id = still || resting ? 0 : requestAnimationFrame(frame);
  };
  id = requestAnimationFrame(frame);
  wakeWall = () => { if (!resting && !id && !still) id = requestAnimationFrame(frame); };
  if (still) addEventListener('resize', () => { last = 0; frame(1); });
  stop = () => cancelAnimationFrame(id);
}

// ---- settings
let mail = null;
// The site's own icon if Zeepy has it, or its first letter.
function logo(key, name, icons) {
  const has = icons && icons[key];
  const n = document.createElement(has ? 'img' : 'span');
  n.className = 'logo';
  if (has) { n.alt = ''; n.src = has.src; n.onerror = () => n.replaceWith(logo('', name, null)); } else n.textContent = name[0].toUpperCase();
  return n;
}
const option = (value, text, selected) => { const o = document.createElement('option'); o.value = value; o.textContent = text; o.selected = selected; return o; };
window.pane.on((s) => {
  document.documentElement.style.setProperty('--hot', s.accent[0]);
  document.documentElement.style.setProperty('--ink', s.accent[1]);
  for (const k of ['--bg', '--card', '--text', '--raise', '--line', '--dim', '--page1', '--page2', '--on-page']) { if (s.vars) document.documentElement.style.setProperty(k, s.vars[k]); else document.documentElement.style.removeProperty(k); }
  gap = { fast: 15, light: 64 }[s.mode] || 32;
  wallpaper(s.wall);
  $('dimmer').value = s.wall.dim;
  $('custom').textContent = 'Customise';
  for (const b of document.querySelectorAll('[data-wall]')) b.setAttribute('aria-pressed', b.dataset.wall === s.wall.kind);
  const list = [...s.engines, ...(s.ownEngine ? [['own', 'My own']] : [])];
  const now = list.find(([k]) => k === s.engine) || list[0];
  $('engine').replaceChildren(logo(now[0], now[1], s.icons));
  $('engine').title = `Searching with ${now[1]}. Click to change.`;
  $('engine').setAttribute('aria-label', `Search engine: ${now[1]}`);
  $('q').dataset.ph = `Search ${now[0] === 'own' ? '' : `${now[1].replace(/ Search$/, '')} `}or type a web address`;
  $('engines').replaceChildren(...list.map(([k, t]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', String(k === now[0]));
    b.append(logo(k, t, s.icons), t);
    b.onclick = () => { engines(false); send('set', k === 'own' ? { ownEngine: s.ownEngine } : { engine: k }); $('q').focus(); };
    return b;
  }));
  hour12 = s.hour12;
  showDate = s.showDate;
  tick();
  $('showdate').checked = showDate;
  for (const b of document.querySelectorAll('[data-hour]')) b.setAttribute('aria-pressed', String((b.dataset.hour === '12') === hour12));
  if (s.engine === 'own') $('ownengine').firstElementChild.value = s.ownEngine;
  mail = s.mail;
  Links.show(s);
  Ask.names(s.picWith, s.aiName);
  home(s);
  Mail.show(s);
  ownWords();
});
window.pane.picks((list) => {
  $('picks').hidden = !list.length;
  $('picks').querySelector('div').replaceChildren(...list.map((t) => {
    const b = document.createElement('button');
    const name = document.createElement('span');
    name.textContent = t.title;
    b.append(logo('x', t.title || '?', t.icon ? { x: { src: t.icon } } : null), name);
    b.onclick = () => send('fill', t.id);
    return b;
  }));
});
const panel = (on) => { $('panel').hidden = !on; if (!on) editing(false); wording(); $('custom').setAttribute('aria-expanded', on); };
$('custom').onclick = () => panel($('panel').hidden);
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#panel,#custom,#mail,.pick,dialog') && !document.body.classList.contains('edit')) panel(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') panel(false); });
document.querySelector('.walls').onclick = (e) => { if (e.target.dataset.wall) send('set', { wall: e.target.dataset.wall }); };
$('file').onclick = () => send('wall-file');
$('dimmer').oninput = () => { $('dim').style.opacity = $('dimmer').value / 100; };
$('dimmer').onchange = () => send('set', { dim: +$('dimmer').value });
// Three engines show at a time and the rest scroll. The list sits above everything else on the page.
function engines(on) {
  $('engines').hidden = !on; document.body.classList.toggle('engining', on);
  if (on) { const h = $('engines').firstChild.offsetHeight * 3 + 12; $('engines').style.maxHeight = `${h}px`; $('engines').classList.toggle('up', $('go').getBoundingClientRect().bottom + h + 12 > innerHeight); }
  $('engine').setAttribute('aria-expanded', String(on)); if (on) ($('engines').querySelector('[aria-selected=true]') || $('engines').firstChild).focus(); }
$('engine').onclick = () => engines($('engines').hidden);
$('engines').addEventListener('keydown', (e) => {
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!by) return;
  e.preventDefault();
  const all = [...$('engines').children];
  all[(all.indexOf(document.activeElement) + by + all.length) % all.length].focus();
});
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#engines,#engine')) engines(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('engines').hidden) { engines(false); $('engine').focus(); } });
clock.onclick = () => !document.body.classList.contains('edit') && send('set', { hour12: !hour12 });
$('showdate').onchange = () => dateShown($('showdate').checked);
for (const b of document.querySelectorAll('[data-hour]')) b.onclick = () => send('set', { hour12: b.dataset.hour === '12' });
$('mailno').onclick = () => send('set', { mailAsk: false });
$('ownengine').onsubmit = (e) => { e.preventDefault(); const v = e.target.firstElementChild.value.trim(); if (v) send('set', { ownEngine: v }); };
const sug = suggester({ input: $('q'), box: $('sug'), ask: (t) => (document.body.classList.contains('edit') || Ask.has() ? null : window.pane.suggest('list', t)), forget: (q) => window.pane.suggest('forget', q), hide: () => window.pane.suggest('hide'), pickAi: (k) => window.pane.suggest('ai', k),
  go: (v) => send('go', v), askAi: (v) => send('ask-ai', v),
  onOpen: (on) => { document.body.classList.toggle('sugging', on); if (!on) return; engines(false); const r = $('go').getBoundingClientRect(); const up = r.top > innerHeight * 0.62; $('sug').classList.toggle('up', up); $('sug').style.setProperty('--under', `${up ? innerHeight - r.top : r.bottom}px`); } });
$('q').addEventListener('pointerdown', () => { if (!sug.isOpen()) sug.open($('q').value); });
$('go').onsubmit = (e) => { e.preventDefault(); if (Ask.has()) { Ask.submit(); return; } const v = $('q').value; if (v.trim()) send('go', v); };
