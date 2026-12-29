// Zeepy Browser 1.0, by Zeepy
'use strict';
// The list under a search box: past searches, pages you have been to, and a button to ask an AI.
// Used by the address bar and by the New Tab page.
function suggester({ input, box, ask, go, askAi, forget, hide, pickAi, onOpen = () => {} }) {
  let items = []; let at = -1; let typed = ''; let turn = 0; let info = null; let choosing = false;
  const isOpen = () => !box.hidden;
  function close() { turn++; if (box.hidden) return; box.hidden = true; at = -1; choosing = false; input.setAttribute('aria-expanded', 'false'); onOpen(false); }
  async function open(text) {
    const mine = ++turn;
    typed = text;
    const r = await ask(text);
    if (mine !== turn || !r) return;
    info = r; items = r.items; at = -1; choosing = false;
    draw();
  }
  // Bold the part that finishes what was typed.
  const words = (s) => { const i = typed ? s.toLowerCase().indexOf(typed.trim().toLowerCase()) : -1; if (i < 0 || !typed.trim()) return [s]; const n = typed.trim().length; return [el('b', {}, s.slice(0, i)), s.slice(i, i + n), el('b', {}, s.slice(i + n))]; };
  function draw() {
    const ai = info.ai && (typed.trim() || items.length || choosing);
    if (!items.length && !ai) { close(); return; }
    const keep = (e) => e.preventDefault();
    box.replaceChildren(...[
      ai ? el('div', { class: 'sai' }, el('button', { type: 'button', class: 'ask', title: 'Ctrl+Enter', disabled: !typed.trim(), onclick: () => { const t = typed; close(); askAi(t); } }, icon('spark'), typed.trim() ? el('span', { class: 'cut2' }, `Ask ${info.ai.name}: ${typed.trim()}`) : `Type a question to ask ${info.ai.name}`),
        el('button', { type: 'button', class: 'which', title: 'Choose the AI', 'aria-label': 'Choose the AI', 'aria-expanded': String(choosing), onclick: () => { choosing = !choosing; draw(); } }, icon(choosing ? 'up' : 'down'))) : null,
      choosing ? el('div', { class: 'ais' }, ...['free', 'account', undefined].flatMap((g) => [g ? el('small', { class: 'aig' }, g === 'free' ? 'No account needed' : 'Needs an account') : null, ...info.ais.filter((x) => x[2] === g)]).filter(Boolean).map((x) => { if (!Array.isArray(x)) return x; const [k, t] = x; return el('button', { type: 'button', 'aria-pressed': String(k === info.ai.pick), onclick: async () => { await pickAi(k); const t2 = typed; await open(t2); input.focus(); } }, t); })) : null,
      ...items.map((x, i) => el('div', { class: `srow${i === at ? ' on' : ''}`, role: 'option', id: `${box.id}-${i}`, 'aria-selected': String(i === at), onclick: () => use(x) }, icon(x.t === 'page' ? 'win' : 'history'), el('span', { class: 'g' }, ...(x.t === 'page' ? [...words(x.title), el('small', {}, x.show)] : words(x.q))),
        x.t === 'search' ? el('button', { type: 'button', class: 'sx', title: 'Remove (Shift+Delete)', 'aria-label': `Remove ${x.q}`, onclick: (e) => { e.stopPropagation(); drop(i); } }, icon('x')) : null)),
      items.length ? el('div', { class: 'sfoot' }, el('button', { type: 'button', onclick: () => { hide(); close(); } }, 'Hide past searches')) : null].filter(Boolean));
    // Pressing anything in the list must not take the cursor out of the box.
    box.onpointerdown = keep;
    if (box.hidden) { box.hidden = false; input.setAttribute('aria-expanded', 'true'); onOpen(true); }
  }
  function use(x) { close(); go(x.t === 'page' ? x.url : x.q, x.t === 'search'); }
  async function drop(i) { const x = items[i]; if (!x || x.t !== 'search') return; await forget(x.q); open(typed); }
  function step(by) {
    if (!items.length) return;
    at = at + by; if (at >= items.length) at = -1; if (at < -1) at = items.length - 1;
    input.value = at < 0 ? typed : items[at].t === 'page' ? items[at].url : items[at].q;
    for (const [i, n] of [...box.querySelectorAll('.srow')].entries()) { n.classList.toggle('on', i === at); n.setAttribute('aria-selected', String(i === at)); if (i === at) n.scrollIntoView({ block: 'nearest' }); }
    input.setAttribute('aria-activedescendant', at < 0 ? '' : `${box.id}-${at}`);
  }
  input.setAttribute('aria-expanded', 'false');
  input.addEventListener('input', () => open(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (isOpen()) step(e.key === 'ArrowDown' ? 1 : -1); else open(input.value); }
    if (e.key === 'Escape' && isOpen()) { e.preventDefault(); e.stopPropagation(); input.value = typed; close(); }
    if (e.key === 'Delete' && e.shiftKey && at >= 0) { e.preventDefault(); drop(at); }
    if (e.key === 'Enter' && e.ctrlKey && input.value.trim() && info && info.ai) { e.preventDefault(); const t = input.value; close(); askAi(t); return; }
    if (e.key === 'Enter' && at >= 0) { e.preventDefault(); use(items[at]); return; }
    if (e.key === 'Enter' || e.key === 'Tab') close();
  });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input && !box.contains(document.activeElement)) close(); }, 60));
  addEventListener('pointerdown', (e) => { if (isOpen() && !box.contains(e.target) && e.target !== input) close(); }, true);
  return { open, close, isOpen };
}
