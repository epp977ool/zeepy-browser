// Zeepy Browser 1.0, by Zeepy
'use strict';
// A small list that opens under a button. With more than three things in it, it scrolls and has a search box.
const Picker = (() => {
  let box = null; let from = null;
  function close() { if (!box) return; box.remove(); box = null; if (from) from.setAttribute('aria-expanded', 'false'); from = null; }
  // items: { name, sub, icon: node, go, edit }
  function open(button, title, items, extra = []) {
    const again = from === button;
    close();
    if (again) return;
    from = button;
    button.setAttribute('aria-expanded', 'true');
    let at = -1;
    const many = items.length > 3;
    const list = el('div', { class: `plist${many ? ' many' : ''}`, role: 'listbox' });
    const find = el('input', { type: 'text', placeholder: `Search ${items.length}`, 'aria-label': `Search ${title}`, spellcheck: false });
    const shown = () => { const q = find.value.trim().toLowerCase(); return items.filter((x) => !q || x.name.toLowerCase().includes(q) || String(x.sub || '').toLowerCase().includes(q)); };
    const draw = () => {
      const now = shown();
      list.replaceChildren(...(now.length ? now.map((x, i) => el('div', { class: `pitem${i === at ? ' on' : ''}`, role: 'option', title: x.sub || x.name, onclick: (e) => { close(); x.go(e.ctrlKey); }, onauxclick: (e) => { if (e.button === 1) { close(); x.go(true); } } }, x.icon(), el('span', { class: 'pn' }, x.name, x.hint ? el('small', {}, x.hint) : ''), x.edit ? el('button', { type: 'button', class: 'pedit', title: 'Change or remove', 'aria-label': `Change ${x.name}`, onclick: (e) => { e.stopPropagation(); close(); x.edit(); } }, icon('dots3')) : '')) : [el('p', {}, 'Nothing matches.')]));
      const on = list.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    find.oninput = () => { at = find.value.trim() ? 0 : -1; draw(); };
    box = el('div', { class: 'pick', onkeydown: (e) => {
      const now = shown();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + now.length) % Math.max(1, now.length); draw(); }
      if (e.key === 'Enter' && now[Math.max(0, at)]) { e.preventDefault(); const x = now[Math.max(0, at)]; close(); x.go(e.ctrlKey); }
      if (e.key === 'Escape') { e.stopPropagation(); close(); button.focus(); }
    } }, el('b', { class: 'ptitle' }, title), ...(many ? [find] : []), list, ...extra.map(([text, fn]) => el('button', { type: 'button', class: 'pmore', onclick: () => { close(); fn(); } }, text)));
    box.tabIndex = -1;
    document.body.append(box);
    draw();
    const r = button.getBoundingClientRect(); const b = box.getBoundingClientRect();
    box.style.left = `${Math.max(8, Math.min(innerWidth - b.width - 8, r.x + r.width / 2 - b.width / 2))}px`;
    const below = r.bottom + 6 + b.height < innerHeight;
    box.style.top = `${below ? r.bottom + 6 : Math.max(8, r.y - b.height - 6)}px`;
    (many ? find : box).focus();
  }
  addEventListener('pointerdown', (e) => { if (box && !box.contains(e.target) && !(from && from.contains(e.target))) close(); }, true);
  addEventListener('resize', close);
  return { open, close };
})();
