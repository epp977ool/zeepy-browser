// Zeepy Browser 1.0, by Zeepy
'use strict';
addEventListener('error', (e) => { if (e.error) window.pane.send('broken', String(e.message)); });
const $ = (id) => document.getElementById(id);
const send = (cmd, arg) => window.pane.send(cmd, arg);
const put = (id, name) => { const b = $(id); if (b.dataset.ic !== name) { b.dataset.ic = name; b.replaceChildren(icon(name)); } };
put('add', 'plus'); put('back', 'back'); put('fwd', 'fwd'); put('split', 'split'); put('dl', 'dl'); put('fold', 'up'); put('media', 'note'); put('mover', 'dots'); put('more', 'more'); put('star', 'star'); put('site', 'tune');
put('findprev', 'up'); put('findnext', 'down'); put('findx', 'x');
const [bMin, bMax, bX] = $('winbtns').children;
const setIcons = () => {

  $('ext').querySelector('i').replaceChildren(icon('puzzle'));
};
setIcons();
bMin.append(icon('min')); bX.append(icon('x'));
// The person's own design: colours, shapes, the order of the buttons, and their pictures.
const SLOT = { back: 'back', fwd: 'fwd', reload: 'reload', address: 'address', ext: 'ext', media: 'media', split: 'split', fold: 'fold', dl: 'dl', more: 'more' };
// Any colour at all, beside the ready-made ones.
function anyColour() {
  let wait = null;
  const now = S.accent[0];
  const i = el('input', { type: 'color', class: 'any', title: 'Any colour', 'aria-label': 'Any colour', value: now, oninput: () => { clearTimeout(wait); wait = setTimeout(() => send('setting', { key: 'accent', value: i.value }), 120); } });
  if (!Object.values(S.accents).some(([c]) => c === now)) i.classList.add('on');
  return i;
}
let worn = [];
function wear(d) {
  const root = document.documentElement;
  for (const k of worn) root.style.removeProperty(k);
  worn = d ? Object.keys(d.vars) : [];
  for (const k of worn) root.style.setProperty(k, d.vars[k]);
  root.dataset.shape = d ? d.tabs : '';
  Object.keys(SLOT).forEach((k) => { $(SLOT[k]).style.order = d ? d.order.indexOf(k) * 2 : ''; $(SLOT[k]).classList.toggle('gone', !!d && d.hide.includes(k)); });
  $('pins').style.order = d ? d.order.indexOf('ext') * 2 - 1 : '';
  CUSTOM = d ? d.icons : {};
  $('dockbtn').dataset.n = '';
  for (const b of document.querySelectorAll('[data-ic]')) { const n = b.dataset.ic; b.dataset.ic = ''; put(b.id, n); }
  setIcons();
  tabEls.forEach((n) => n.remove()); tabEls.clear(); lastOrder = '';
  if (S.settings.tabsAt) { drawTabs(); drawPanes(); drawBar(); }
}

let S = { tabs: [], panes: [], dividers: [], extensions: [], scripts: [], downloads: [], settings: {}, page: null, marks: [], playing: [], engines: [], ais: [], sets: [], tabsAt: 'top', row: 42, accents: {}, accent: ['#ffb651', '#2a1a00'] };

// ------------------------------------------------ tabs
const tabEls = new Map();
function fav(t) {
  if (t.loading) return el('span', { class: 'fav spin' });
  const box = el('span', { class: 'fav' });
  const letter = (t.title || '?').trim()[0] || '?';
  if (t.icon) box.append(el('img', { src: t.icon, alt: '', draggable: false, onerror: () => box.replaceChildren(letter.toUpperCase()) }));
  else box.append(letter.toUpperCase());
  return box;
}
const chipEls = new Map();
let seenTab = null;
function setChip(g, count) {
  let n = chipEls.get(g.id);
  if (!n) { n = el('button', { class: 'setchip', onclick: () => send('set-fold', g.id), oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); send('set-menu', g.id); } }); n.dataset.set = g.id; chipEls.set(g.id, n); }
  n.style.setProperty('--set', g.colour);
  n.title = `${g.name || 'Unnamed group'}, ${count} tab${count > 1 ? 's' : ''}. Click to ${g.shut ? 'open' : 'fold'}, right-click for more.`;
  n.replaceChildren(...[g.name ? el('span', {}, g.name) : '', g.shut ? el('b', {}, String(count)) : ''].filter(Boolean));
  n.classList.toggle('bare', !g.name && !g.shut);
  return n;
}
function drawTabs() {
  // Remember where the tabs were, so a new order can slide instead of jump.
  const order = S.tabs.map((t) => t.id).join();
  const slide = order !== lastOrder && lastOrder && !calm.matches;
  lastOrder = order;
  const was = slide ? new Map([...tabEls].map(([id, n]) => [id, n.getBoundingClientRect()])) : null;
  const want = new Set(S.tabs.map((t) => t.id));
  for (const [id, n] of tabEls) if (!want.has(id)) { n.remove(); tabEls.delete(id); }
  // The strip holds the tabs, and the name of each group before its first tab.
  let spot = 0;
  let prev = null;
  const names = new Set();
  const put1 = (n) => { if ($('tabs').children[spot] !== n) $('tabs').insertBefore(n, $('tabs').children[spot] || null); spot++; };
  S.tabs.forEach((t) => {
    if (t.set && t.set !== prev) { const g = S.sets.find((x) => x.id === t.set); if (g) { names.add(g.id); put1(setChip(g, S.tabs.filter((x) => x.set === g.id).length)); } }
    prev = t.set;
    let n = tabEls.get(t.id);
    if (!n) { n = el('div', { class: 'tab' }); n.dataset.id = t.id; tabEls.set(t.id, n); }
    put1(n);
    const sig = JSON.stringify([t, t.set && (S.sets.find((x) => x.id === t.set) || {}).colour]);
    if (n.sig === sig) return;
    n.sig = sig;
    n.className = ['tab', ...['on', 'focus', 'joined', 'first', 'last', 'asleep', 'hid', 'tuck', 'set'].filter((k) => t[k])].join(' ');
    n.style.setProperty('--set', t.set ? (S.sets.find((x) => x.id === t.set) || {}).colour : '');
    if (t.hid) { n.title = 'Hidden tab. Double-click to show it.'; n.replaceChildren(icon('eyeoff'), el('button', { 'aria-label': 'Close hidden tab', onclick: () => send('close', t.id) }, icon('x'))); return; }
    n.title = t.url ? `${t.title}\n${t.url}` : t.title;
    n.replaceChildren(...[fav(t), el('span', { class: 't' }, t.title),
      t.audible || t.muted ? el('button', { 'aria-label': t.muted ? 'Unmute tab' : 'Mute tab', onclick: () => send('mute', t.id) }, icon(t.muted ? 'mute' : 'sound')) : null,
      el('button', { 'aria-label': `Close ${t.title}`, onclick: () => send('close', t.id) }, icon('x'))].filter(Boolean));
  });
  for (const [id, n] of chipEls) if (!names.has(id)) { n.remove(); chipEls.delete(id); }
  // Keep the tab in use in view when the strip is too long to show them all.
  const now = S.tabs.find((t) => t.focus);
  if (now && now.id !== seenTab) { seenTab = now.id; const n = tabEls.get(now.id); if (n && !now.tuck) n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  $('tabbox').classList.toggle('crowded', $('tabs').scrollWidth > $('tabs').clientWidth + 2);
  markLifted();
  sendRects();
  if (was) for (const [id, n] of tabEls) {
    const a = was.get(id);
    const b = n.getBoundingClientRect();
    if (a && (Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) > 1)) n.animate([{ translate: `${a.x - b.x}px ${a.y - b.y}px` }, { translate: '0 0' }], { duration: 170, easing: 'cubic-bezier(.2,.8,.3,1)' });
    else if (!a) n.animate([{ opacity: 0, scale: '.9' }, { opacity: 1, scale: '1' }], { duration: 130, easing: 'ease-out' });
  }
}
let lastOrder = '';
let rectSig = '';
function sendRects() {
  // A folded tab counts as being where its group's name is.
  const r = [...$('tabs').children].filter((n) => n.dataset.id).map((n) => { const t = S.tabs.find((x) => x.id === +n.dataset.id); const c = t && t.tuck && chipEls.get(t.set); const b = (c || n).getBoundingClientRect(); return { id: +n.dataset.id, x: b.x, y: b.y, w: b.width, h: b.height }; });
  const sig = JSON.stringify(r);
  if (sig !== rectSig) { rectSig = sig; send('rects', r); }
}
addEventListener('resize', sendRects);
$('tabs').addEventListener('scroll', sendRects);

// The pointer is captured by a node that never goes away, so a drag survives its tab leaving the window.
// The see-through copy that follows the mouse while a tab or page header is dragged.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let ghostOf = null;
function ghostStart(src, id, e) {
  if (!src) return;
  const r = src.getBoundingClientRect();
  const g = $('ghost');
  const copy = src.cloneNode(true);
  copy.className = `${src.classList.contains('head') ? 'head' : 'tab on'} copy`;
  copy.removeAttribute('style');
  g.replaceChildren(copy);
  g.style.width = `${Math.min(r.width, 240)}px`;
  ghostOf = { id, dx: Math.min(e.clientX - r.x, 220), dy: e.clientY - r.y };
  g.hidden = false;
  document.body.classList.add('dragging');
  ghostMove(e);
  markLifted();
}
function ghostMove(e) { if (ghostOf) $('ghost').style.translate = `${e.clientX - ghostOf.dx}px ${e.clientY - ghostOf.dy}px`; }
function ghostEnd(drop) {
  if (!ghostOf) return;
  const g = $('ghost');
  const home = drop && tabEls.get(ghostOf.id);
  ghostOf = null;
  document.body.classList.remove('dragging');
  // Glide into its place instead of vanishing.
  if (home && home.isConnected && !calm.matches) {
    const r = home.getBoundingClientRect();
    g.animate([{ translate: g.style.translate, opacity: 0.75 }, { translate: `${r.x}px ${r.y}px`, opacity: 1 }], { duration: 130, easing: 'ease-out' }).finished.then(() => { if (!ghostOf) g.hidden = true; markLifted(); });
  } else { g.hidden = true; markLifted(); }
}
function markLifted() {
  for (const [id, n] of tabEls) n.classList.toggle('lifted', !!ghostOf && ghostOf.id === id);
}
function draggable(node, find, from) {
  let at = null;
  let on = false;
  let queued = false;
  const stop = () => { if (on) { send('drag-end'); ghostEnd(true); } at = null; on = false; };
  node.addEventListener('pointerdown', (e) => {
    const id = e.button === 0 && !e.target.closest('button') && find(e);
    if (!id) return;
    at = { id, x: e.screenX, y: e.screenY, src: e.target.closest('.tab, .head') };
    node.setPointerCapture(e.pointerId);
    // With an empty side in the split, a click puts the tab there. A drag still drags.
    const me = S.tabs.find((t) => t.id === id);
    at.fill = from === 'strip' && S.panes.length > 1 && !!me && !me.on && !me.joined && !!me.url && S.tabs.some((t) => t.on && !t.url);
    if (!at.fill) send('activate', id);
  });
  node.addEventListener('pointermove', (e) => {
    if (!at) return;
    if (!(e.buttons & 1)) { stop(); return; }
    if (!on) {
      if (Math.hypot(e.screenX - at.x, e.screenY - at.y) < 6) return;
      on = true;
      ghostStart(at.src, at.id, e);
      send('drag-start', { tab: at.id, from });
    }
    ghostMove(e);
    if (!queued) { queued = true; setTimeout(() => { queued = false; if (on) send('drag-move'); }, 8); }
  });
  node.addEventListener('pointerup', () => { if (on) send('drag-move'); else if (at && at.fill) send('fill', at.id); stop(); });
  node.addEventListener('pointercancel', stop);
  node.addEventListener('lostpointercapture', stop);
}
const tabAt = (e) => { const n = e.target.closest('.tab'); return n && +n.dataset.id; };
draggable($('tabs'), tabAt, 'strip');
$('tabs').addEventListener('auxclick', (e) => { if (e.button === 1 && tabAt(e)) send('close', tabAt(e)); });
$('tabs').addEventListener('contextmenu', (e) => { if (tabAt(e)) send('tab-menu', tabAt(e)); });
$('add').addEventListener('click', () => { shut(); send('new-tab'); });
// Pressing a tab may start a drag, which redirects the events, so look at what is under the mouse.
// Both presses have to be on the same tab: fast clicks on + slide a new tab under the mouse.
let pressed = [];
addEventListener('pointerdown', (e) => { const n = e.target.closest && !e.target.closest('button') && e.target.closest('#tabs .tab'); pressed = [pressed[1], n ? n.dataset.id : null]; }, true);
$('tabs').addEventListener('wheel', (e) => { if (['left', 'right'].includes(S.tabsAt)) return; e.preventDefault(); $('tabs').scrollLeft += e.deltaY || e.deltaX; }, { passive: false });
put('tabfind', 'down');
$('tabfind').onclick = () => flip('tabs');
addEventListener('dblclick', (e) => { const at = document.elementFromPoint(e.clientX, e.clientY); const n = at && at.closest('#tabs .tab'); if (n && pressed[0] === n.dataset.id && pressed[1] === n.dataset.id && !at.closest('button')) send('hide-tab', +n.dataset.id); });
$('dockbtn').onclick = () => send('media-dock');
$('grip').addEventListener('dblclick', () => send('max'));

// ------------------------------------------------ split panes
const paneRoot = $('panes');
draggable(paneRoot, (e) => { const h = e.target.closest('.head'); return h && +h.dataset.id; }, 'pane');
const place = (n, r) => Object.assign(n.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
let paneSig = '';
let held = -1;
function drawPanes() {
  const info = new Map(S.tabs.map((t) => [t.id, t]));
  const heads = S.panes.map((p) => info.get(p.tab)).filter(Boolean);
  const sig = JSON.stringify([heads, S.dividers.length]);
  if (sig !== paneSig) {
    paneSig = sig;
    paneRoot.replaceChildren(
      ...heads.map((t) => {
        const h = el('div', { class: `head${t.focus ? ' focus' : ''}`, 'aria-label': t.title }, fav(t), el('span', { class: 't' }, t.title), el('span', { class: 't link' }, t.url || t.title),
          el('button', { class: 'again', title: 'Reload', onclick: () => send('reload-tab', t.id) }, icon('reload')),
          el('button', { title: 'Move to its own window', onclick: () => send('pop-out', t.id) }, icon('out')),
          el('button', { title: 'Close', onclick: () => send('close', t.id) }, icon('x')));
        h.dataset.id = t.id;
        return h;
      }),
      ...S.dividers.map((_d, i) => {
        const n = el('div', { class: 'div', title: 'Drag to resize. Double-click for equal sizes.' });
        n.dataset.i = i;
        return n;
      }));
  }
  S.panes.forEach((p, i) => paneRoot.children[i] && place(paneRoot.children[i], { ...p, h: S.head }));
  S.dividers.forEach((d, i) => {
    const n = paneRoot.children[S.panes.length + i];
    if (n) { place(n, d); n.className = `div ${d.dir}${held === i ? ' held' : ''}`; }
  });
}
paneRoot.addEventListener('pointerdown', (e) => {
  const d = e.button === 0 && e.target.closest('.div');
  if (!d) return;
  held = +d.dataset.i;
  paneRoot.setPointerCapture(e.pointerId);
  document.body.style.cursor = d.classList.contains('row') ? 'ew-resize' : 'ns-resize';
  send('size-start', held);
});
let sizeQueued = false;
paneRoot.addEventListener('pointermove', () => {
  if (held < 0 || sizeQueued) return;
  sizeQueued = true;
  setTimeout(() => { sizeQueued = false; if (held >= 0) send('size-move'); }, 8);
});
const letGo = () => { if (held < 0) return; send('size-move'); send('size-end'); held = -1; document.body.style.cursor = ''; drawPanes(); };
paneRoot.addEventListener('pointerup', letGo);
paneRoot.addEventListener('lostpointercapture', letGo);
paneRoot.addEventListener('dblclick', (e) => { const d = e.target.closest('.div'); if (d) send('size-even', +d.dataset.i); });

// ------------------------------------------------ toolbar
document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) { shut(); send(b.dataset.do); } });
const url = $('url');
let shownPage = null;
let typed = false;
url.addEventListener('input', () => { typed = true; });
$('address').addEventListener('submit', (e) => { e.preventDefault(); const v = url.value; typed = false; url.blur(); send('go', v); });
url.addEventListener('focus', () => { setTimeout(() => url.select()); send('typing', true); });
url.addEventListener('blur', () => send('typing', false));
url.addEventListener('keydown', (e) => { if (e.key === 'Escape') { url.value = S.page ? S.page.url : ''; url.select(); } });
// Past searches and the AI button drop down from the address box. They open on a click or typing,
// not when a new tab puts the cursor there by itself.
const sug = suggester({ input: url, box: $('sug'), ask: (t) => window.pane.suggest('list', t), forget: (q) => window.pane.suggest('forget', q), hide: () => window.pane.suggest('hide'), pickAi: (k) => window.pane.suggest('ai', k),
  go: (v) => { typed = false; url.blur(); send('go', v); }, askAi: (v) => { typed = false; url.blur(); send('ask-ai', v); },
  onOpen: (on) => { if (on) { const r = $('address').getBoundingClientRect(); const s = $('sug').style; s.left = `${r.left}px`; s.width = `${r.width}px`; const low = r.top > innerHeight / 2; s.top = low ? 'auto' : `${r.bottom + 4}px`; s.bottom = low ? `${innerHeight - r.top + 4}px` : 'auto'; } send('sug', on); } });
url.addEventListener('pointerdown', () => { if (!sug.isOpen()) { shut(); sug.open(typed ? url.value : ''); } });
$('site').onclick = () => flip('site');
$('lang').onclick = () => send('translate');
$('star').onclick = () => send('star');
$('shield').onclick = () => send('site-ads');
$('fold').onclick = () => send('setting', { key: 'compact', value: !S.compact });
$('ext').onclick = () => { if (S.page && S.page.storeId && !S.page.storeHas) { toast('Getting the extension…'); send('ext-store', S.page.storeId); } else flip('extensions'); };
$('split').onclick = () => flip('layouts');
$('dl').onclick = () => flip('downloads');
$('more').onclick = () => flip('main');

function eIcon(x) { return x.icon ? el('img', { class: 'eic', src: x.icon, alt: '', draggable: false }) : el('span', { class: 'eic' }, x.name[0].toUpperCase()); }
// ------------------------------------------------ moving the tab bar
let placed = '';
function drawPlaces() {
  const sig = `${S.tabsAt} ${S.compact}`;
  document.body.style.setProperty('--row', `${S.row}px`);
  $('grip').textContent = S.tabsAt === 'bottom' ? (S.tabs.find((t) => t.focus) || {}).title || '' : '';
  if (sig === placed) return;
  placed = sig;
  document.body.dataset.tabs = S.tabsAt;
  if (S.tabsAt === 'top') $('strip').prepend($('tabbox')); else document.body.insertBefore($('tabbox'), $('hint'));
  // The window buttons always stay top right, in whichever row is showing.
  const slim = S.row > 0;
  if (S.tabsAt === 'bottom') $('tabbox').append($('corner')); else $('grip').after($('corner'));
  (slim ? $('strip') : $('bar')).append($('winbtns'));
  requestAnimationFrame(sendRects);
}
const SIDES = { top: 'Top', left: 'Left', right: 'Right', bottom: 'Bottom' };
const sideAt = (x, y) => Object.entries({ top: y / innerHeight, bottom: 1 - y / innerHeight, left: x / innerWidth, right: 1 - x / innerWidth }).sort((a, b) => a[1] - b[1])[0][0];
// Drag a handle to a side of the window. Used by the tab bar and the Now Playing panel.
function carry(node, from, drop, click) {
  let grab = null;
  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !from(e)) return;
    grab = { x: e.clientX, y: e.clientY, to: null };
    node.setPointerCapture(e.pointerId);
  });
  node.addEventListener('pointermove', (e) => {
    if (!grab) return;
    if (!grab.to) {
      if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 8) return;
      send('moving', true);
      $('sides').replaceChildren(...Object.entries(SIDES).map(([k, t]) => { const n = el('div', {}, t); n.dataset.side = k; return n; }));
      $('sides').hidden = false;
    }
    grab.to = sideAt(e.clientX, e.clientY);
    for (const n of $('sides').children) n.classList.toggle('lit', n.dataset.side === grab.to);
  });
  const letDown = () => {
    if (!grab) return;
    const { to } = grab;
    grab = null;
    if (to) { $('sides').hidden = true; send('moving', false); drop(to); } else if (click) click();
  };
  node.addEventListener('pointerup', letDown);
  node.addEventListener('lostpointercapture', letDown);
}
carry($('mover'), () => true, (to) => send('setting', { key: 'tabsAt', value: to }), () => show('place'));

// ------------------------------------------------ bookmarks bar
let markSig = '';
function drawMarks() {
  const sig = JSON.stringify(S.marks);
  $('marks').hidden = !S.marks.length;
  document.body.style.setProperty('--marks', S.marks.length ? '34px' : '0px');
  if (sig === markSig) return;
  markSig = sig;
  $('marks').replaceChildren(...S.marks.map((b) => el('button', { title: `${b.title}\n${b.url}`, onclick: (e) => send(e.ctrlKey ? 'open' : 'go', b.url), onauxclick: (e) => { if (e.button === 1) send('open', b.url); }, oncontextmenu: () => send('mark-menu', b.url) },
    fav(b), el('span', {}, b.title || b.url))));
}
$('marks').addEventListener('contextmenu', (e) => { if (e.target === $('marks')) send('mark-menu', ''); });

// ------------------------------------------------ now playing
$('media').onclick = () => send('media');
addEventListener('pointerdown', (e) => { if (S.media && !e.target.closest('#media')) send('media-off'); }, true);
function drawSide() {
  const n = S.playing.filter((x) => x.playing).length;
  $('media').classList.toggle('lit', n > 0);
  $('media').title = n ? `${n} playing (Ctrl+M)` : 'Now playing (Ctrl+M)';
}

let pinSig = '';
function drawBar() {
  const n = S.playing.filter((x) => x.playing).length;
  $('dockbtn').hidden = !['left', 'right'].includes(S.tabsAt) || S.dock > 0;
  if ($('dockbtn').dataset.n !== String(n)) { $('dockbtn').dataset.n = String(n); $('dockbtn').replaceChildren(icon('note'), el('span', { class: 'g' }, n ? `${n} playing` : 'Now playing'), icon('up')); }
  document.body.style.setProperty('--dock', S.dock ? `${S.dock + 12}px` : '0px');
  const p = S.page;
  if (!p) return;
  const moved = shownPage !== `${p.id} ${p.url}`;
  if (moved || document.activeElement !== url) {
    if (!(typed && document.activeElement === url && shownPage && shownPage.startsWith(`${p.id} `))) { url.value = p.url; typed = false; }
    shownPage = `${p.id} ${p.url}`;
  }
  $('back').disabled = !p.back;
  $('fwd').disabled = !p.forward;
  put('reload', p.loading ? 'x' : 'reload');
  $('star').hidden = !p.url;
  $('site').hidden = !p.perms;
  $('site').classList.toggle('lit', p.permSet && !p.unsafe);
  // Not secure: a red triangle in place of the usual button. Quieter for your own devices.
  $('site').classList.toggle('danger', !!p.unsafe && !p.near); $('site').classList.toggle('mild', !!p.unsafe && !!p.near);
  if ($('site').dataset.no !== String(!!p.unsafe)) { $('site').dataset.no = String(!!p.unsafe); if (p.unsafe) { $('site').dataset.ic = ''; $('site').replaceChildren(icon('warn'), 'Not secure'); } else { $('site').dataset.ic = ''; put('site', 'tune'); } }
  $('star').classList.toggle('lit', p.starred);
  const main = (S.langs || {})[S.settings.lang] || 'English';
  $('lang').hidden = !p.host;
  $('lang').classList.toggle('lit', !!S.translated || S.foreign);
  $('lang').replaceChildren(icon('lang'), S.translated === 'busy' ? 'Translating…' : S.translated ? 'Original' : S.foreign ? 'Translate' : '');
  $('lang').title = S.translated ? 'Show the original page' : `Translate to ${main} with Google Translate`;
  $('shield').hidden = !p.host || p.engine !== 'pane';
  $('shield').classList.toggle('lit', p.adblock);
  $('shield').replaceChildren(icon('shield'), p.adblock ? String(p.blocked) : 'off');
  $('shield').title = p.adblock ? `${p.blocked} ads and trackers blocked. Click to allow them on this site.` : 'Ads allowed here. Click to block them.';
  const on = S.extensions.filter((x) => x.enabled);
  const offer = p.storeId && !p.storeHas;
  $('ext').querySelector(':scope>span').textContent = offer ? 'Add this extension' : 'Extensions';
  $('ext').classList.toggle('offer', !!offer);
  document.body.classList.toggle('compact', S.compact);
  document.body.classList.toggle('peek', S.peek);
  // With the bar hidden, Extensions and the menu move up next to the window buttons.
  if (S.compact !== ($('ext').parentNode === $('corner'))) {
    if (S.compact) $('corner').append($('ext'), $('more'));
    else { $('pins').after($('ext')); $('dl').after($('more')); }
  }
  drawPlaces();
  drawMarks();
  drawSide();
  put('fold', S.compact ? 'down' : 'up');
  $('fold').title = S.compact ? 'Keep the address bar showing (Ctrl+Shift+B)' : 'Hide the address bar (Ctrl+Shift+B)';
  const badge = $('ext').querySelector('b');
  badge.hidden = !on.length || !!offer;
  badge.textContent = on.length;
  $('ext').title = offer ? 'Add this extension to Zeepy' : `Extensions${on.length ? ` (${on.length} on)` : ''}, Ctrl+Shift+E`;
  $('ext').setAttribute('aria-label', offer ? 'Add this extension' : 'Extensions');
  const pins = on.filter((x) => x.pinned);
  const sig = JSON.stringify(pins.map((x) => [x.path, x.name, x.version]));
  if (sig !== pinSig) {
    pinSig = sig;
    $('pins').replaceChildren(...pins.map((x) => el('button', { title: x.name, onclick: (e) => openExt(x, e.currentTarget), oncontextmenu: () => send('ext-menu', x.path) }, eIcon(x))));
  }
  $('dl').hidden = !S.downloads.length;
  $('dl').classList.toggle('lit', S.downloads.some((d) => d.state === 'progressing'));
  bMax.replaceChildren(icon(S.max ? 'unmax' : 'max'));
  $('incog').hidden = !S.incognito;
  $('find').hidden = !S.find;
}
const openExt = (x, node) => { const r = node.getBoundingClientRect(); shut(); if (x.popup || x.options) send('ext-open', { path: x.path, x: r.right }); else toast(`${x.name} works by itself, it has no menu`); };

$('find').addEventListener('submit', (e) => { e.preventDefault(); send('find', { text: $('findtext').value, next: true }); });
$('findtext').addEventListener('input', () => send('find', { text: $('findtext').value }));
$('findprev').onclick = () => send('find', { text: $('findtext').value, back: true, next: true });
$('findx').onclick = () => send('show-find', false);

// ------------------------------------------------ dropdowns
let open = null;
const pop = $('pop');
function show(name, arg) {
  const was = open;
  open = name;
  pop.className = ['tabs', 'extensions', 'script', 'history', 'bookmarks', 'downloads'].includes(name) ? 'wide' : '';
  pop.replaceChildren(...PAGES[name](arg));
  pop.classList.toggle('left', name === 'site');
  pop.scrollTop = 0;
  liveSig = LIVE[name] ? name + JSON.stringify(LIVE[name]()) : '';
  pop.hidden = $('shade').hidden = false;
  if (!was) send('menu', true);
}
function shut() { if (!open) return; open = null; pop.hidden = $('shade').hidden = true; send('menu', false); }
const flip = (name) => (open === name ? shut() : show(name));
$('shade').addEventListener('pointerdown', shut);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) shut(); });

const item = (ic, label, right, fn) => el('button', { class: 'item', onclick: fn }, icon(ic), el('span', { class: 'g' }, label), right === '>' ? icon('fwd', 'go') : right ? el('small', {}, right) : null);
const run = (cmd, arg) => () => { shut(); send(cmd, arg); };
const head = (title, from = 'main', ...right) => el('header', {}, el('button', { class: 'ic', title: 'Back', onclick: () => show(from) }, icon('back')), el('h2', { class: 'g' }, title), ...right);
const toggle = (on, label, fn) => el('button', { class: 'sw', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label, onclick: fn });
const row = (title, sub, ...right) => el('div', { class: 'row2' }, el('div', { class: 'g' }, el('div', {}, title), sub ? el('small', {}, sub) : null), ...right);
const mb = (n) => (n > 1e6 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);
const LAYOUTS = { five: ['Four around the centre', [[1, 2], [1.2, 1], [1, 2]]], half: ['Half and half', [[1, 1], [1, 1]]], focusLeft: ['One big, two stacked', [[1, 1], [1, 2]]], wide: ['Wide and narrow', [[2.3, 1], [1, 1]]], focusRight: ['Two stacked, one big', [[1, 2], [1, 1]]],
  grid: ['Four squares', [[1, 2], [1, 2]]], thirds: ['Three columns', [[1, 1], [1, 1], [1, 1]]], centre: ['Big centre', [[1, 1], [2, 1], [1, 1]]], stacked: ['Top and bottom', [[1, 2]]] };

const gb = (n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : `${Math.round(n / 1048576)} MB`);
// ---- Saved passwords. Names and sites only: a password comes when you press Show and goes again after 10 seconds.
let pw = null;
let pwFind = '';
const dots = () => '\u2022'.repeat(10);
function drawPw() {
  const box = $('pw');
  if (open !== 'passwords' || !box || !pw) return;
  const field = (o) => el('input', { autocomplete: 'off', spellcheck: 'false', ...o });
  if (pw.locked) {
    const word = field({ type: 'password', placeholder: 'Master password', 'aria-label': 'Master password' });
    box.replaceChildren(el('p', {}, 'Your passwords are locked.'), el('form', { class: 'line', onsubmit: (e) => { e.preventDefault(); send('pw-unlock', word.value); word.value = ''; } }, word, el('button', { class: 'btn main', type: 'submit' }, 'Unlock')), el('button', { class: 'btn', onclick: () => send('pw-reset') }, 'I forgot it'));
    word.focus();
    return;
  }
  const hostName = (x) => x.site.replace(/^https?:\/\/(www\.)?/, '');
  const list = el('div', { class: 'box' });
  const fill = () => {
    const q = pwFind.toLowerCase();
    const got = pw.list.filter((x) => !q || hostName(x).includes(q) || (!pw.hide && x.user.toLowerCase().includes(q)));
    list.replaceChildren(...got.slice(0, 200).map((x) => {
      const word = el('small', { class: 'pwword', 'data-id': x.id }, dots());
      return el('div', { class: 'row2 pwrow' }, el('div', { class: 'g' }, el('div', {}, hostName(x)), el('small', {}, pw.hide ? dots() : x.user || 'No name'), word),
        S.page && S.page.url && S.page.url.startsWith(`${x.site}/`) ? el('button', { class: 'btn main', onclick: () => { shut(); send('pw-fill', { id: x.id }); } }, 'Fill') : '',
        el('button', { class: 'btn', 'aria-label': `Show the password for ${hostName(x)}`, onclick: (e) => { if (word.classList.contains('on')) { hidePw(); send('pw-hide'); } else { hidePw(); e.currentTarget.dataset.on = '1'; send('pw-show', x.id); } } }, 'Show'),
        el('button', { class: 'pin', title: 'Copy password', onclick: () => send('pw-copy', x.id) }, icon('clip')), el('button', { class: 'pin', title: 'Delete', onclick: () => send('pw-remove', x.id) }, icon('trash')));
    }), ...(got.length ? [] : [el('p', {}, pw.list.length ? 'Nothing matches.' : 'None yet. Zeepy offers to save one when you sign in to a site.')]));
  };
  fill();
  const site = field({ placeholder: 'Site, such as example.com', 'aria-label': 'Site' }); const user = field({ placeholder: 'Email or username', 'aria-label': 'Email or username' }); const pass = field({ type: 'password', placeholder: 'Password', 'aria-label': 'Password' });
  const master = field({ type: 'password', placeholder: 'At least 8 characters', 'aria-label': 'New master password' });
  box.replaceChildren(...[
    pw.why ? el('p', {}, pw.why) : '', pw.can ? '' : el('p', {}, 'This PC cannot lock passwords safely, so Zeepy will not save any.'),
    pw.list.length > 5 ? el('div', { class: 'line' }, field({ placeholder: 'Search passwords', 'aria-label': 'Search passwords', value: pwFind, oninput: (e) => { pwFind = e.target.value; fill(); } })) : '',
    list,
    el('details', {}, el('summary', {}, 'Add one yourself'), el('form', { class: 'pwadd', onsubmit: (e) => { e.preventDefault(); send('pw-add', { site: site.value, user: user.value, pass: pass.value }); } }, site, user, pass, el('button', { class: 'btn main', type: 'submit' }, 'Save'))),
    el('div', { class: 'box' },
      row('Offer to save passwords', 'When you sign in to a site', toggle(!pw.off, 'Offer to save passwords', () => { send('setting', { key: 'pwSave', value: pw.off }); send('passwords'); })),
      row('Hide names too', 'For when you are live or sharing your screen', toggle(pw.hide, 'Hide names too', () => { send('setting', { key: 'pwHide', value: !pw.hide }); send('passwords'); })),
      row('From another browser', 'Export them there, then pick that file', el('button', { class: 'btn', onclick: () => send('pw-import') }, 'Import')),
      pw.never ? row('Sites Zeepy stopped asking about', `${pw.never}`, el('button', { class: 'btn', onclick: () => send('pw-again') }, 'Ask again')) : '',
      pw.master ? row('Master password', 'On. It locks after 10 minutes', el('button', { class: 'btn', onclick: () => send('pw-lock') }, 'Lock now'), el('button', { class: 'btn', onclick: () => send('pw-master-off') }, 'Turn off')) : ''),
    pw.master ? '' : el('details', {}, el('summary', {}, 'Add a master password'), el('p', {}, 'Without one, anyone using your Windows account can see your passwords. If you forget it, they are gone.'), el('form', { class: 'line', onsubmit: (e) => { e.preventDefault(); send('pw-master', master.value); master.value = ''; } }, master, el('button', { class: 'btn main', type: 'submit' }, 'Set'))),
    el('p', {}, 'Locked on this PC with AES-256 and never sent anywhere. While you look at a password, Zeepy disappears from streams, recordings and screenshots.'),
  ].filter(Boolean));
}
function hidePw() { for (const n of document.querySelectorAll('.pwword.on')) { n.classList.remove('on'); n.textContent = dots(); } for (const b of document.querySelectorAll('.pwrow [data-on]')) { delete b.dataset.on; b.textContent = 'Show'; } }

let usageJob = null;
function drawUsage(d) {
  if (open !== 'usage' || !$('usage')) return;
  $('usage').replaceChildren(el('div', { class: 'big' }, el('b', {}, gb(d.mem)), el('span', {}, 'memory'), el('b', {}, `${d.cpu.toFixed(d.cpu < 10 ? 1 : 0)}%`), el('span', {}, 'CPU')),
    el('small', {}, `${gb(d.free)} of ${gb(d.total)} free on this PC.${d.asleep ? ` ${d.asleep} tab${d.asleep > 1 ? 's' : ''} asleep.` : ''}`),
    el('div', { class: 'box' }, ...d.list.map((x) => el('div', { class: 'row2' }, el('div', { class: 'g' }, el('div', { class: 'cut' }, x.name), el('small', {}, `${gb(x.mem)}${x.cpu >= 0.1 ? `, ${x.cpu.toFixed(1)}% CPU` : ''}`)), x.can ? el('button', { class: 'btn', onclick: () => send('sleep-tab', x.tab) }, 'Sleep') : ''))));
}
let checkedFile = null;
let tabList = [];
let tabQuery = '';
function drawFound() {
  const box = $('found');
  if (!box) return;
  const q = tabQuery.trim().toLowerCase();
  const hit = tabList.filter((t) => !q || `${t.title} ${t.site} ${t.set ? t.set.name : ''}`.toLowerCase().includes(q));
  $('foundn').textContent = q ? `${hit.length} of ${tabList.length}` : `${tabList.length} open`;
  let head = null;
  box.replaceChildren(...hit.flatMap((t, i) => {
    const label = t.set ? t.set.name : t.here ? '' : 'Other windows';
    const row = el('div', { class: `trow${i === 0 && q ? ' first' : ''}${t.on ? ' on' : ''}`, title: t.url || t.title, onclick: () => { shut(); send('go-tab', t.id); } }, fav(t), el('span', { class: 'g' }, t.title, t.site ? el('small', {}, t.site) : ''), t.audible ? icon('sound') : '', el('button', { class: 'ic', title: 'Close tab', 'aria-label': `Close ${t.title}`, onclick: (e) => { e.stopPropagation(); tabList = tabList.filter((x) => x !== t); send('close', t.id); drawFound(); } }, icon('x')));
    if (label === head) return [row];
    head = label;
    if (!label) return [row];
    const h = el('div', { class: 'tset' }, label); if (t.set) h.style.setProperty('--set', t.set.colour);
    return [h, row];
  }), ...(hit.length ? [] : [el('p', {}, 'No open tab matches.')]));
}
const PAGES = {
  tabs: () => {
    tabQuery = '';
    send('tab-list');
    const find = el('input', { id: 'tabq', placeholder: 'Search open tabs', 'aria-label': 'Search open tabs', spellcheck: false, oninput: () => { tabQuery = find.value; drawFound(); }, onkeydown: (e) => { if (e.key === 'Enter') { const r = document.querySelector('#found .trow'); if (r) r.click(); } } });
    setTimeout(() => find.focus());
    return [el('div', { class: 'line' }, find), el('div', { class: 'line wrap' }, el('small', { id: 'foundn', class: 'g' }), el('button', { class: 'btn', onclick: () => send('group-sites') }, 'Group by site'), el('button', { class: 'btn', onclick: () => send('close-blank') }, 'Close empty tabs')), el('div', { id: 'found' })];
  },
  setname: (g) => { const f = el('input', { value: g.name, maxLength: 24, placeholder: 'School, Work, Watch later…', 'aria-label': 'Group name' }); const done = (e) => { e.preventDefault(); send('set-name', { id: g.id, name: f.value }); shut(); }; setTimeout(() => { f.focus(); f.select(); }); return [el('h2', {}, 'Name this group'), el('form', { class: 'line', onsubmit: done }, f, el('button', { class: 'btn main' }, 'Save')), el('p', {}, 'Click the name on the tab bar to fold the group away.')]; },
  usage: () => { send('usage'); clearInterval(usageJob); usageJob = setInterval(() => { if (open === 'usage') send('usage'); else clearInterval(usageJob); }, 2000); return [head('Memory and CPU', 'settings', el('button', { class: 'btn', onclick: () => send('sleep-all') }, 'Sleep unused tabs')), el('div', { id: 'usage' }, el('p', {}, 'Reading…'))]; },
  site: () => {
    const p = S.page;
    if (!p || !p.perms) return [el('p', {}, 'This page has no permissions.')];
    const used = Object.keys(p.perms);
    return [el('header', {}, el('h2', { class: 'g', style: 'padding-left:6px' }, p.host || 'This page')),
      el('div', { class: `secure${p.secure ? '' : ' no'}` }, icon(p.secure ? 'lock' : 'open'), p.ownCert ? 'You chose to open this without a valid certificate' : p.secure ? 'Connection is private' : 'Not private. Do not type passwords here.'),
      el('div', { class: 'box' }, ...used.map((k) => row(S.permNames[k], null, el('select', { class: p.perms[k], 'aria-label': S.permNames[k], onchange: (e) => { changedPerm = true; send('site-perm', { what: k, value: e.target.value }); } },
        ...[['ask', 'Ask'], ['allow', 'Allow'], ['block', 'Block']].map(([v, t]) => el('option', { value: v, selected: p.perms[k] === v }, t)))))),
      el('div', { class: 'line wrap' }, changedPerm ? el('button', { class: 'btn main', onclick: () => { changedPerm = false; shut(); send('reload'); } }, 'Reload to use changes') : '', el('button', { class: 'btn', onclick: () => show('sites') }, 'Cookies and data'), p.ownCert ? el('button', { class: 'btn', onclick: () => { shut(); send('cert-forget'); } }, 'Stop trusting it') : '')];
  },
  main: () => [
    el('div', { class: 'cards' }, ...[['plus', 'New tab', 'new-tab', 'Ctrl+T'], ['win', 'New window', 'new-window', 'Ctrl+N'], ['incog', 'Incognito', 'incognito', 'Ctrl+Shift+N']]
      .map(([i, t, c, k]) => el('button', { title: k, onclick: run(c) }, icon(i), t))),
    el('h2', {}, 'Your browser'),
    el('div', { class: 'box' },
      item('history', 'History', 'Ctrl+H', () => show('history')),
      item('dl', 'Downloads', 'Ctrl+J', () => show('downloads')),
      item('mark', 'Bookmarks', '>', () => show('bookmarks')),
      item('pin', 'Extensions and scripts', '>', () => show('extensions')),
      item('lock', 'Passwords', '>', () => show('passwords')),
      item('panel', 'Tab bar position', SIDES[S.tabsAt], () => show('place')),
      item('zoom', 'Search tabs', 'Ctrl+Shift+A', () => show('tabs')),
      item('shield', 'Is this file safe?', '>', () => { checkedFile = null; show('filecheck'); }),
      item('brush', 'Design my browser', S.design, () => { shut(); send('design'); }),
      item('note', 'Now playing', 'Ctrl+M', run('media', true)),
      item('split', 'Split screen', '>', () => show('layouts')),
      item(S.compact ? 'down' : 'up', S.compact ? 'Always show address bar' : 'Hide address bar', 'Ctrl+Shift+B', () => { shut(); send('setting', { key: 'compact', value: !S.compact }); }),
      item('trash', 'Delete browsing data', 'Ctrl+Shift+Del', () => show('clear'))),
    el('h2', {}, 'Tools'),
    el('div', { class: 'box' },
      el('div', { class: 'zoom' }, icon('zoom'), el('span', { class: 'g' }, 'Zoom'),
        el('button', { class: 'ic', title: 'Zoom out', onclick: () => send('zoom', -1) }, icon('min')), el('output', { id: 'zoomn' }, `${S.page ? S.page.zoom : 100}%`),
        el('button', { class: 'ic', title: 'Zoom in', onclick: () => send('zoom', 1) }, icon('plus')),
        el('button', { class: 'ic', title: 'Full screen (F11)', onclick: run('fullscreen') }, icon('full'))),
      item('lang', S.translated ? 'Show original page' : 'Translate page', (S.langs || {})[S.settings.lang], run('translate')),
      item('out', 'Open in my usual browser', null, run('open-out')),
      item('print', 'Print', 'Ctrl+P', run('print')),
      item('zoom', 'Find in page', 'Ctrl+F', run('show-find', true)),
      item('code', 'Developer tools', 'F12', run('devtools'))),
    el('div', { class: 'foot' }, el('button', { onclick: run('exit') }, icon('exit'), 'Exit'), el('button', { onclick: () => show('settings') }, icon('gear'), 'Settings')),
  ],
  settings: () => [head('Settings'), el('div', { class: 'box' },
    row('Design', S.design ? `Using ${S.design}. Changing Theme turns it off.` : 'Colours, icons and buttons, your way', el('button', { class: 'btn', onclick: () => { shut(); send('design'); } }, 'Open')),
    row('Undo a design', 'Zeepy keeps your last working ones', el('button', { class: 'btn', onclick: () => send('design-back') }, 'Go back'), el('button', { class: 'btn', onclick: () => send('design-normal') }, 'Normal')),
    S.drm ? row('Protected music and video', S.drm) : '',
    S.ownUpdates ? row('Updates', S.updateReady ? `Version ${S.updateReady} is ready and installs when you close Zeepy` : S.updateSeen && S.settings.updates !== 'off' && !S.updateNote ? `Version ${S.updateSeen} is out` : S.updateNote && S.settings.updates !== 'off' ? S.updateNote : { auto: 'Zeepy updates itself when you close it', tell: 'Zeepy tells you, and you install it', off: 'You will miss security fixes unless you update by hand' }[S.settings.updates], el('select', { 'aria-label': 'Updates', onchange: (e) => send('setting', { key: 'updates', value: e.target.value }) },
      ...[['auto', 'Automatic'], ['tell', 'Just tell me'], ['off', 'Off']].map(([k, t]) => el('option', { value: k, selected: S.settings.updates === k }, t)))) : '',
    S.ownUpdates && !S.updateReady && S.settings.updates !== 'off' ? el('button', { class: 'btn', onclick: run('check-update') }, 'Check for updates now') : '',
    S.ownUpdates && S.updateReady ? el('button', { class: 'btn', onclick: run('update-now') }, 'Restart and update now') : '',
    S.installed ? row('Default browser', 'Links from other apps open in Zeepy', el('button', { class: 'btn', onclick: run('default-browser') }, 'Choose in Windows')) : '',
    row('Theme', null, el('select', { 'aria-label': 'Theme', onchange: (e) => send('setting', { key: 'theme', value: e.target.value }) },
      ...[['dark', 'Dark'], ['light', 'Light'], ['system', 'Same as PC']].map(([k, t]) => el('option', { value: k, selected: S.settings.theme === k }, t)))),
    row('Dark websites', { own: "Uses the site's own dark mode when it has one", force: 'Every site is made dark. Some may be hard to read. Right-click a page to leave that site out', off: 'Sites choose for themselves' }[S.settings.darkSites], el('select', { 'aria-label': 'Dark websites', onchange: (e) => send('setting', { key: 'darkSites', value: e.target.value }) },
      ...[['own', 'If the site has it'], ['force', 'Force dark'], ['off', 'Off']].map(([k, t]) => el('option', { value: k, selected: S.settings.darkSites === k }, t)))),
    row('Colour', null, el('div', { class: 'dots' }, ...Object.entries(S.accents).map(([k, [c]]) => { const b = el('button', { title: k, 'aria-label': k, 'aria-pressed': String(S.settings.accent === k), onclick: () => send('setting', { key: 'accent', value: k }) }); b.style.setProperty('--c', c); return b; }), anyColour())),
    row('Ad blocker', S.settings.adEngine === 'ublock' ? (S.extensions.some((x) => /ublock/i.test(x.name) && x.enabled) ? 'Click its red shield for each site' : 'uBlock is turned off or missing') : null, el('select', { 'aria-label': 'Ad blocker', onchange: (e) => send('setting', { key: 'adEngine', value: e.target.value }) },
      ...[['ublock', 'uBlock'], ['pane', "Zeepy's own"], ['off', 'Off']].map(([k, t]) => el('option', { value: k, selected: S.settings.adEngine === k }, t)))),
    row('Ads on YouTube', S.settings.yt === 'strip' ? 'This can make videos stop after 45 seconds' : null, el('select', { 'aria-label': 'Ads on YouTube', onchange: (e) => send('setting', { key: 'yt', value: e.target.value }) },
      ...[['strip', S.settings.adEngine === 'pane' ? 'Block them' : 'uBlock'], ['skip', 'Skip them'], ['leave', 'Leave them']].map(([k, t]) => el('option', { value: k, selected: S.settings.yt === k }, t)))),
    row('Ads on Twitch', S.settings.twitch === 'ext' ? (S.twitchExt ? `${S.twitchExt} handles them` : 'No extension yet, so they are covered for now') : S.settings.twitch === 'hide' ? 'Covered and silent until the stream is back' : null, el('select', { 'aria-label': 'Ads on Twitch', onchange: (e) => send('setting', { key: 'twitch', value: e.target.value }) },
      ...[['ext', 'Extension'], ['hide', 'Cover them'], ['leave', 'Leave them']].map(([k, t]) => el('option', { value: k, selected: S.settings.twitch === k }, t)))),
    row('Open YouTube in my usual browser', 'Links and searches go straight there', toggle(S.settings.ytOut, 'Open YouTube in my usual browser', () => send('setting', { key: 'ytOut', value: !S.settings.ytOut }))),
    row('YouTube acting up?', 'Copies what went wrong', el('button', { class: 'btn', onclick: () => send('yt-report') }, 'Copy report')),
    el('div', { class: 'row2' }, el('div', { class: 'g' }, el('div', {}, 'Virus check for downloads'), el('small', {}, S.vtKey ? 'On, with VirusTotal too' : 'On. Free, no key needed')),
      S.vtKey ? el('button', { class: 'btn', onclick: () => send('vt-key', null) }, 'Remove key') : el('button', { class: 'btn', onclick: () => show('vt') }, 'Details')),
    row('Warn me about scam sites', S.settings.scams === false ? 'Off. Zeepy will open them without a word' : S.scamList && S.scamList.count ? `${S.scamList.count.toLocaleString()} on the list, checked on this PC` : 'Getting the list. You are not covered until it is here', toggle(S.settings.scams !== false, 'Warn me about scam sites', () => send('setting', { key: 'scams', value: S.settings.scams === false }))),
    row('Passwords', 'Saved and locked on this PC', el('button', { class: 'btn', onclick: () => show('passwords') }, 'Open')),
    row('Show past searches', 'While you type in a search box', toggle(S.settings.suggest, 'Show past searches', () => send('setting', { key: 'suggest', value: !S.settings.suggest }))),
    row('Ask AI with', 'Most work without an account', el('select', { 'aria-label': 'Ask AI with', onchange: (e) => send('setting', { key: 'ai', value: e.target.value }) }, ...S.ais.map(([k, t, g]) => el('option', { value: k, selected: S.settings.ai === k }, g === 'account' ? `${t} (needs an account)` : t)))),
    row('Search with', S.settings.engine === 'own' ? 'Using your own engine' : null, el('select', { 'aria-label': 'Search engine', onchange: (e) => send('setting', { key: 'engine', value: e.target.value }) },
      ...(S.settings.engine === 'own' ? [el('option', { selected: true }, 'My own')] : []), ...S.engines.map(([k, t]) => el('option', { value: k, selected: S.settings.engine === k }, t)))),
    row('DNS', 'How Zeepy looks up websites', el('select', { 'aria-label': 'DNS', onchange: (e) => send('setting', { key: 'dns', value: e.target.value }) },
      ...[['pc', 'Same as PC'], ['cloudflare', 'Cloudflare'], ['google', 'Google'], ['quad9', 'Quad9']].map(([k, t]) => el('option', { value: k, selected: S.settings.dns === k }, t)))),
    row('My language', 'Pages translate into this', el('select', { 'aria-label': 'My language', onchange: (e) => send('setting', { key: 'lang', value: e.target.value }) },
      ...Object.entries(S.langs || {}).map(([k, t]) => el('option', { value: k, selected: S.settings.lang === k }, t)))),
    row('Always translate foreign pages', 'Sends the text of those pages to Google', toggle(S.settings.autoTranslate, 'Always translate', () => send('setting', { key: 'autoTranslate', value: !S.settings.autoTranslate }))),
    row('Now playing follows my tabs', 'Off: it stays where you drag it', toggle(S.mediaFollow, 'Follow tabs', () => send('setting', { key: 'mediaFollow', value: !S.mediaFollow }))),
    row('Bookmarks bar', 'Shows once you bookmark a site', toggle(S.settings.marks, 'Bookmarks bar', () => send('setting', { key: 'marks', value: !S.settings.marks }))),
    row('Hide the address bar', 'It drops down when you point at the tabs', toggle(S.settings.compact, 'Hide address bar', () => send('setting', { key: 'compact', value: !S.settings.compact }))),
    row('Reopen my tabs on start', null, toggle(S.settings.restore, 'Reopen tabs', () => send('setting', { key: 'restore', value: !S.settings.restore }))),
    row('Stop security key pop-ups', 'They only open when you pick a passkey button', toggle(S.settings.keyAsk, 'Stop security key pop-ups', () => send('setting', { key: 'keyAsk', value: !S.settings.keyAsk }))),
    row('Performance', { fast: 'Tabs stay ready. They only sleep if the PC runs out of memory.', smart: 'Fast, and tidies up unused tabs when memory gets tight.', light: 'Least memory and battery. Unused tabs sleep after a minute.' }[S.settings.mode], el('select', { 'aria-label': 'Performance', onchange: (e) => send('setting', { key: 'mode', value: e.target.value }) },
      ...[['fast', 'Fastest'], ['smart', 'Balanced'], ['light', 'Light']].map(([k, t]) => el('option', { value: k, selected: S.settings.mode === k }, t)))),
    row('Moving wallpapers', { away: 'They stop while another program is in front.', monitor: 'With two monitors, they keep going while your mouse is on the other one.', never: 'They always run, which uses more power.' }[S.settings.restWhen], el('select', { 'aria-label': 'Moving wallpapers', onchange: (e) => send('setting', { key: 'restWhen', value: e.target.value }) }, ...[['away', 'Pause when away'], ['monitor', 'Run on other monitor'], ['never', 'Always run']].map(([k, t]) => el('option', { value: k, selected: S.settings.restWhen === k }, t)))),
    row('Memory and CPU in use', null, el('button', { class: 'btn', onclick: () => show('usage') }, 'See')),
    S.settings.mode !== 'smart' ? '' : row('Put unused tabs to sleep', 'Frees memory. They wake when clicked.', el('select', { 'aria-label': 'Sleep after', onchange: (e) => send('setting', { key: 'sleep', value: +e.target.value }) },
      ...[[0, 'Never'], [1, '1 min'], [2, '2 min'], [5, '5 min'], [15, '15 min'], [30, '30 min']].map(([v, t]) => el('option', { value: v, selected: S.settings.sleep === v }, t))))), el('p', { style: 'text-align:center' }, `Zeepy ${S.version}, by Zeepy`)],
  passwords: () => {
    send('passwords');
    return [head('Passwords'), el('div', { id: 'pw' }, el('p', {}, 'Opening…'))];
  },
  place: () => [head('Tab bar position'), el('div', { class: 'grid' }, ...Object.entries(SIDES).map(([k, t]) => el('button', { title: t, 'aria-label': t, class: S.tabsAt === k ? 'now' : '', onclick: () => { shut(); send('setting', { key: 'tabsAt', value: k }); } },
    el('div', { class: `mini ${k}` })))), el('p', { style: 'margin-top:10px' }, 'You can also drag the six dots next to your tabs to any side.')],
  vt: () => { const k = el('input', { type: 'password', placeholder: 'Paste your key', 'aria-label': 'VirusTotal key', autocomplete: 'off' });
    return [head('Virus check', 'settings'), el('div', { class: 'line' }, el('button', { class: 'btn main', onclick: () => { show('filecheck'); send('check-file'); } }, 'Check a file')), el('p', {}, 'Every download is checked by itself. Zeepy works out its SHA-256, looks it up in two free lists, and has Microsoft Defender scan it.'),
      el('h2', {}, 'Extra: VirusTotal'), el('p', {}, 'Optional. With a free key, about 70 more scanners answer by themselves. Without one, the VirusTotal button opens the right report for you.'),
      el('div', { class: 'line' }, k, el('button', { class: 'btn main', onclick: () => { send('vt-key', k.value); show('settings'); } }, 'Save')),
      el('div', { class: 'line' }, el('button', { class: 'btn', onclick: run('open', 'https://www.virustotal.com/gui/my-apikey') }, 'Get a free key')),
      el('p', {}, 'The key stays on this PC, encrypted. Only a file\'s SHA-256 is ever sent, never the file.')]; },
  filecheck: () => {
    const f = checkedFile;
    const top = [head('Is this file safe?', 'main')];
    const pick = el('button', { class: `dropfile${f ? ' small' : ''}`, onclick: () => send('check-file') }, f ? 'Check another file' : 'Drop a file here, or click to pick one');
    pick.ondragover = (e) => { e.preventDefault(); pick.classList.add('hot'); };
    pick.ondragleave = () => pick.classList.remove('hot');
    pick.ondrop = (e) => { e.preventDefault(); const x = e.dataTransfer.files[0]; if (x) send('check-file', window.pane.fileAt(x)); };
    if (!f) return [...top, pick, el('p', {}, 'The file stays on this PC. Only its SHA-256, a kind of fingerprint, is looked up.')];
    if (f.busy) return [...top, el('p', { class: 'fname' }, f.name), el('p', {}, 'Checking… big files take a little longer.')];
    return [...top, el('p', { class: 'fname' }, f.name), el('div', { class: `answer ${f.answer.level}` }, icon(f.answer.level === 'ok' ? 'tick' : 'warn'), el('div', {}, el('b', {}, f.answer.title), el('span', {}, f.answer.text))),
      el('ul', { class: 'why' }, ...f.bad.map((t) => el('li', {}, icon('warn'), t)), ...f.good.map((t) => el('li', { class: 'fine' }, icon('tick'), t)), ...(f.failed.length ? [el('li', { class: 'fine' }, icon('min'), `No answer from: ${f.failed.join(', ')}`)] : [])),
      ...(f.sha ? [el('button', { class: 'btn main wide', onclick: run('open', `https://www.virustotal.com/gui/file/${f.sha}`) }, 'See its VirusTotal report'), el('p', {}, 'Opens with the SHA-256 filled in. 0 at the top means no scanner flagged it. More than a few means stay away. “No matches” means nobody has checked it yet.'),
        el('button', { class: 'shab', title: 'Copy', onclick: () => send('copy', f.sha) }, `SHA-256 ${f.sha}`)] : []), pick, el('p', {}, 'No check catches everything. If you did not expect the file, do not open it.')];
  },
  layouts: () => [el('h2', {}, 'Split screen'), el('div', { class: 'grid' }, ...Object.entries(LAYOUTS).map(([k, [name, cols]]) =>
    el('button', { title: name, 'aria-label': name, onclick: run('preset', k) }, el('div', { class: 'pv' }, ...cols.map(([w, n]) => { const c = el('div', {}, ...Array.from({ length: n }, () => el('i'))); c.style.flex = w; return c; }))))),
    el('p', { style: 'margin-top:10px' }, 'Or drag a tab out and drop it on the side of a page.'),
    S.panes.length ? el('button', { class: 'btn', style: 'margin:0 6px 4px', onclick: run('unsplit') }, 'Back to one page') : null].filter(Boolean),
  extensions: () => [head('Extensions'),
    el('div', { class: 'line' }, el('input', { id: 'storelink', placeholder: 'Search for an extension, or paste its link', 'aria-label': 'Search extensions', onkeydown: (e) => { if (e.key === 'Enter') e.target.nextSibling.click(); } }),
      el('button', { class: 'btn main', onclick: () => { const v = $('storelink').value; if (v.trim()) { shut(); send('ext-find', v); } } }, 'Find')),
    el('div', { class: 'line' }, el('button', { class: 'btn', onclick: run('open', 'https://chromewebstore.google.com/category/extensions') }, 'Open Web Store'),
      el('button', { class: 'btn', onclick: () => send('ext-folder') }, 'Load a folder')),
    S.extensions.length ? el('p', {}, 'Pinned extensions show on the toolbar. The rest stay hidden in here.') : el('p', {}, 'No extensions yet. Search for one, open its page, then press the blue "Add to Zeepy" button.'),
    S.extensions.length ? el('div', { class: 'box' }, ...S.extensions.map((x) => el('div', { class: 'row2' }, eIcon(x),
      el('button', { class: 'g', style: 'display:block;text-align:left', disabled: !x.enabled, title: x.options ? 'Open settings' : 'Open', onclick: (e) => { if (x.options) { shut(); send('ext-settings', x.path); } else openExt(x, e.currentTarget); } }, el('div', {}, x.name), x.error ? el('small', { class: 'err' }, x.error) : el('small', {}, !x.enabled ? 'Off' : x.options ? 'Click for settings' : x.popup ? 'Click to open' : 'No settings, works by itself')),
      el('button', { class: 'pin', 'aria-pressed': String(x.pinned), title: x.pinned ? 'Hide from toolbar' : 'Show on toolbar', onclick: () => send('ext-pin', x.path) }, icon('pin')),
      x.options && x.enabled ? el('button', { class: 'pin', title: 'Settings', onclick: () => { shut(); send('ext-settings', x.path); } }, icon('gear')) : null,
      el('button', { class: 'pin', title: 'Remove', onclick: () => confirmIn(`Remove ${x.name}?`, 'Remove', () => send('ext-remove', x.path), 'extensions') }, icon('trash')),
      toggle(x.enabled, `${x.name} on or off`, () => send('ext-toggle', x.path))))) : null,
    el('h2', {}, 'My scripts'),
    S.scripts.length ? el('div', { class: 'box' }, ...S.scripts.map((s) => row(s.name, s.match,
      el('button', { class: 'pin', title: 'Edit', onclick: () => show('script', s) }, icon('code')), toggle(s.enabled, `${s.name} on or off`, () => send('script-save', { ...s, enabled: !s.enabled }))))) : null,
    el('button', { class: 'btn', style: 'margin:4px 6px', onclick: () => show('script', { match: S.page && S.page.host ? S.page.host : '*' }) }, 'New script')].filter(Boolean),
  script: (s) => {
    const f = { name: el('input', { value: s.name || '', placeholder: 'Dark mode for my school site' }), match: el('input', { value: s.match || '' }), js: el('textarea', { value: s.js || '', spellcheck: false }), css: el('textarea', { value: s.css || '', spellcheck: false }) };
    const lab = (t, n) => el('label', {}, t, n);
    return [head(s.id ? 'Edit script' : 'New script', 'extensions'), el('div', { class: 'form' }, lab('Name', f.name), lab('Runs on (site.com, or a pattern with *)', f.match), lab('JavaScript', f.js), lab('CSS', f.css)),
      el('div', { class: 'line' }, el('button', { class: 'btn main', onclick: () => { send('script-save', { id: s.id, enabled: s.enabled, name: f.name.value || 'My script', match: f.match.value, js: f.js.value, css: f.css.value }); show('extensions'); } }, 'Save'),
        s.id ? el('button', { class: 'btn', onclick: () => confirmIn(`Delete ${s.name}?`, 'Delete', () => send('script-remove', s.id), 'extensions') }, 'Delete') : null)];
  },
  history: () => { send('history', ''); return [head('History', 'main', el('button', { class: 'btn', onclick: () => show('clear') }, 'Clear data')), el('div', { class: 'line' }, el('input', { placeholder: 'Search history', 'aria-label': 'Search history', oninput: (e) => send('history', e.target.value) })), el('div', { id: 'list' })]; },
  bookmarks: () => { send('bookmarks'); return [head('Bookmarks'), el('div', { id: 'list' })]; },
  downloads: () => [head('Downloads', 'main', S.downloads.some((d) => d.state !== 'progressing') ? el('button', { class: 'btn', onclick: () => {
    confirmIn('Clear downloads?', 'Clear the list', () => send('downloads-clear', {}), 'downloads', 'Clearing the list keeps your files.',
      el('button', { class: 'btn', onclick: () => { send('downloads-clear', { files: true }); show('downloads'); } }, 'Also move files to Recycle Bin'));
  } }, 'Clear all') : ''), S.downloads.length ? el('div', { class: 'box' }, ...S.downloads.map((d) => {
    const busy = d.state === 'progressing';
    const act = (a) => () => send('download-act', { id: d.id, act: a });
    return el('div', { class: 'row2' }, el('div', { class: 'g' }, el('div', { title: d.name }, d.name),
      el('small', {}, busy ? `${mb(d.got)}${d.total ? ` of ${mb(d.total)}` : ''}${d.paused ? ', paused' : ''}` : d.state === 'completed' ? `${mb(d.got)}${d.checked ? `. ${d.checked}` : ''}` : { cancelled: 'Cancelled', checking: 'Checking…', held: d.why || 'Waiting for you', discarded: 'Discarded', removed: 'Removed by your antivirus' }[d.state] || 'Failed'),
      busy ? el('progress', d.total ? { max: d.total, value: d.got } : {}) : null),
    ...(busy ? [el('button', { class: 'btn', onclick: act('pause') }, d.paused ? 'Resume' : 'Pause'), el('button', { class: 'btn', onclick: act('cancel') }, 'Cancel')]
      : d.state === 'completed' ? [el('button', { class: 'btn', onclick: act('open') }, 'Open'), el('button', { class: 'pin', title: 'Show in folder', onclick: act('show') }, icon('folder'))] : d.state === 'held' ? [el('button', { class: 'btn', onclick: act('keep') }, d.bad ? 'Keep anyway' : 'Keep'), el('button', { class: 'btn main', onclick: act('discard') }, 'Discard')] : []),
    busy || d.state === 'held' || d.state === 'checking' ? '' : el('button', { class: 'pin', title: 'Remove from list (keeps the file)', onclick: () => send('downloads-clear', { id: d.id }) }, icon('x')));
  })) : el('p', {}, 'Nothing downloaded yet.')],
  clear: (first) => {
    send('clear-info');
    const pick = first || { history: true, cookies: false, cache: true, downloads: false, closed: false, settings: false };
    const line = (k, t, s) => { const c = el('input', { type: 'checkbox', checked: pick[k], onchange: () => { pick[k] = c.checked; } }); return el('label', { class: 'pickrow' }, c, el('span', {}, t, el('small', { id: `ci-${k}` }, s))); };
    const range = el('select', { 'aria-label': 'Time range' }, ...[[0, 'All time'], [1, 'Last hour'], [24, 'Last 24 hours'], [168, 'Last 7 days'], [672, 'Last 4 weeks']].map(([v, t]) => el('option', { value: v }, t)));
    return [head('Delete browsing data'), el('div', { class: 'box' },
      line('history', 'Browsing history', '…'), line('cookies', 'Cookies and other site data', '…'), line('cache', 'Cached images and files', '…'),
      line('downloads', 'Download history', '…'), line('closed', 'Recently closed tabs', '…'), line('settings', 'Site settings', '…')),
    el('div', { class: 'row2' }, el('div', { class: 'g' }, 'Time range', el('small', {}, 'For history and downloads. The rest is cleared fully.')), range),
    el('div', { class: 'line' }, el('button', { class: 'btn main', onclick: () => { toast('Deleting…'); send('clear', { ...pick, hours: +range.value }); shut(); } }, 'Delete data'), el('button', { class: 'btn', onclick: () => show('sites') }, 'Pick single sites'))];
  },
  sites: () => { send('site-list'); return [head('Sites with saved data', 'clear'), el('p', {}, 'Removing a site signs you out of it.'), el('div', { id: 'list' })]; },
};
function confirmIn(q, yes, fn, back, note, extra) {
  pop.replaceChildren(el('h2', {}, q), note ? el('p', {}, note) : '', el('div', { class: 'line wrap' }, el('button', { class: 'btn main', onclick: () => { fn(); show(back); } }, yes), extra || '', el('button', { class: 'btn', onclick: () => show(back) }, 'Cancel')));
  open = 'confirm';
}
const day = (t) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function drawList({ kind, items }) {
  const box = $('list');
  if (!box || open !== kind) return;
  if (kind === 'sites') {
    box.className = items.length ? 'box' : '';
    box.replaceChildren(...(items.length ? items.map((x) => row(x.site, `${x.count} cookie${x.count > 1 ? 's' : ''}`, el('button', { class: 'pin', title: `Remove ${x.site}`, onclick: () => send('site-remove', x.site) }, icon('trash')))) : [el('p', {}, 'No site has saved anything.')]));
    return;
  }
  box.className = items.length ? 'box' : '';
  box.replaceChildren(...(items.length ? items.map((h) => {
    const b = el('button', { class: 'item', title: h.url, onclick: run('open', h.url) }, el('span', { class: 'g' }, h.title || h.url, el('span', { class: 'sub' }, h.url)), h.at ? el('small', {}, day(h.at)) : null);
    b.style.padding = '5px 10px';
    const r = el('div', { style: 'display:flex;align-items:center' }, b, el('button', { class: 'pin', title: kind === 'bookmarks' ? 'Remove bookmark' : 'Remove from history', onclick: () => { if (kind === 'bookmarks') send('bookmark-remove', h.url); else { send('history-remove', { url: h.url, at: h.at }); r.remove(); } } }, icon('x')));
    b.style.width = 'calc(100% - 34px)';
    return r;
  }) : [el('p', {}, kind === 'history' ? 'No pages found.' : 'No bookmarks yet. Press the star in the address bar.')]));
}

// One question at a time. Enter says yes, Escape says no.
function drawAsk(q) {
  const box = $('ask');
  box.hidden = !q;
  if (!q) { box.replaceChildren(); return; }
  let chosen = null;
  const sound = q.sound ? el('input', { type: 'checkbox', checked: true }) : null;
  const say = (ok) => { box.hidden = true; box.replaceChildren(); send('answer', { id: q.id, ok, pick: chosen, sound: !!(sound && sound.checked) }); };
  box.className = q.at || '';
  const no = el('button', { type: 'button', class: 'btn', onclick: () => say(false) }, q.no);
  const yes = el('button', { type: 'submit', class: 'btn main' }, q.yes);
  const form = el('form', { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'askt', onsubmit: (e) => { e.preventDefault(); say(true); }, onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); say(q.at ? null : false); } } },
    el('div', { class: 'who' }, q.name ? eIcon({ name: q.name, icon: q.icon }) : '', el('h2', { id: 'askt' }, q.title)),
    q.lead ? el('div', { class: `answer ${q.lead.level}` }, icon(q.lead.level === 'ok' ? 'tick' : 'warn'), el('div', {}, el('b', {}, q.lead.title), el('span', {}, q.lead.text))) : '',
    (q.lines && q.lines.length) || (q.good && q.good.length) ? el('ul', {}, ...(q.lines || []).map((l) => el('li', {}, icon(q.bad || q.good ? 'open' : 'shield'), l)), ...(q.good || []).map((l) => el('li', { class: 'fine' }, icon('tick'), l))) : '',
    q.pick ? el('div', { class: 'picks' }, ...q.pick.map((x) => { const b = el('button', { type: 'button', 'aria-pressed': 'false', title: x.name, onclick: () => { chosen = x.id; yes.disabled = false; for (const o of form.querySelectorAll('.picks button')) o.setAttribute('aria-pressed', String(o === b)); }, ondblclick: () => say(true) }, x.pic ? el('img', { src: x.pic, alt: '' }) : el('div', { class: 'nopic' }, icon('win')), el('span', {}, x.name)); return b; })) : '',
    sound ? el('label', { class: 'pickrow' }, sound, el('span', {}, 'Share sound from this PC too')) : '',
    q.note ? el('p', { class: 'fine2' }, q.note) : '',
    q.link ? el('button', { type: 'button', class: 'look', onclick: () => { say(null); send('open', q.link.url); } }, q.link.text) : '', el('div', { class: 'acts' }, no, yes));
  form.classList.toggle('bad', !!q.bad);
  form.classList.toggle('big', !!q.pick);
  if (q.pick) yes.disabled = true;
  box.onpointerdown = (e) => { if (e.target === box) say(q.at ? null : false); };
  box.replaceChildren(form);
  (q.safe ? no : yes).focus();
}

let asked = '';
let changedPerm = false;
let toastTimer;
function toast(d) {
  const t = $('toast');
  const { text, button, cmd, arg } = typeof d === 'string' ? { text: d } : d;
  asked = cmd || '';
  t.replaceChildren(text, ...(button ? [el('button', { onclick: () => { t.hidden = true; send(cmd, arg); } }, button)] : []));
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, button ? 15000 : 3500);
}

// ------------------------------------------------ messages from the app
const LIVE = { site: () => [S.page && S.page.perms, S.page && S.page.url], extensions: () => [S.extensions, S.scripts], settings: () => [S.design, S.scamList, S.twitchExt, S.settings, S.mediaFollow, S.vtKey, S.extensions.map((x) => x.enabled)], downloads: () => S.downloads };
let liveSig = '';
window.pane.on((type, d) => {
  if (type === 'look') wear(d);
  if (type === 'cursor') window.paneCursor(d);
  if (type === 'usage') drawUsage(d);
  if (type === 'passwords') { pw = d; drawPw(); }
  if (type === 'pw-hidden') hidePw();
  if (type === 'pw-shown') { const n = document.querySelector(`.pwword[data-id="${CSS.escape(d.id)}"]`); if (n) { n.textContent = d.pass; n.classList.add('on'); const b = n.closest('.pwrow').querySelector('[data-on]'); if (b) b.textContent = 'Hide'; } }
  if (type === 'tab-list') { tabList = d; drawFound(); }
  if (type === 'set-name') show('setname', d);
  if (type === 'find-tabs') { if (open === 'tabs') shut(); else show('tabs'); }
  if (type === 'checked') { checkedFile = d; show('filecheck'); }
  if (type === 'state') {
    S = { ...S, ...d };
    document.documentElement.style.setProperty('--hot', S.accent[0]);
    document.documentElement.style.setProperty('--hot-ink', S.accent[1]);
    if (S.accent[2]) document.documentElement.style.setProperty('--hot-text', S.accent[2]); else if (!worn.length) document.documentElement.style.removeProperty('--hot-text');
    if (asked === 'get-ublock' && S.extensions.some((x) => /ublock/i.test(x.name))) $('toast').hidden = true;
    drawTabs(); drawPanes(); drawBar();
    if (open === 'main' && $('zoomn')) $('zoomn').textContent = `${S.page.zoom}%`;
    if (LIVE[open]) {
      const sig = open + JSON.stringify(LIVE[open]());
      // Redrawing would shut the colour box while a colour is being picked.
      const picking = document.activeElement && document.activeElement.classList.contains('any');
      if (liveSig && sig !== liveSig && liveSig.startsWith(open) && !picking) { const y = pop.scrollTop; const typed = $('storelink') && $('storelink').value; pop.replaceChildren(...PAGES[open]()); pop.scrollTop = y; if (typed) $('storelink').value = typed; }
      liveSig = sig;
    }
  }
  if (type === 'ask') drawAsk(d);
  if (type === 'torn') ghostEnd(false);
  if (type === 'hint') {
    const h = $('hint');
    h.hidden = !d;
    if (d) { place(h, d.rect); h.className = d.kind === 'strip' ? 'strip' : ''; h.firstChild.textContent = 'Drop to put side by side'; }
  }
  if (type === 'clear-info' && open === 'clear') {
    const n = (c, one, many = `${one}s`) => (c ? `${c} ${c === 1 ? one : many}` : 'None');
    const say = { history: d.top ? `From ${d.top}${d.sites > 1 ? ` + ${n(d.sites - 1, 'site')}` : ''}` : 'None', cookies: d.cookies ? `From ${n(d.cookies, 'site')}. Signs you out.` : 'None', cache: d.cache ? mb(d.cache) : 'None',
      downloads: d.downloads ? `${n(d.downloads, 'item')}. Your files stay.` : 'None', closed: n(d.closed, 'tab'), settings: d.settings ? `${n(d.settings, 'site')} with ad or permission choices` : 'None' };
    for (const [k, v] of Object.entries(say)) if ($(`ci-${k}`)) $(`ci-${k}`).textContent = v;
  }
  if (type === 'menu') show(PAGES[d] ? d : 'main');
  if (type === 'focus-address') { url.focus(); url.select(); }
  if (type === 'focus-find') { $('findtext').focus(); $('findtext').select(); }
  if (type === 'found') $('findn').textContent = d.of ? `${d.n} of ${d.of}` : 'No match';
  if (type === 'list') drawList(d);
  if (type === 'toast') toast(d);
});
