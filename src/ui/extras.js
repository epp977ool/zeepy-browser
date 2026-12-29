// Zeepy Browser 1.0, by Zeepy
'use strict';
// Pictures and files in the search box, and the shortcuts under it.
const Ask = (() => {
  let files = [];
  let how = { pic: 'Google Lens', ai: 'AI' };
  const isPic = (f) => f.type.startsWith('image/');
  const busy = (text) => { const p = $('att').querySelector('p') || $('att').appendChild(el('p')); p.textContent = text; };
  function add(list) {
    for (const f of list) if (files.length < 6) files.push(f);
    draw(); sug.close(); $('q').focus();
  }
  function draw() {
    const box = $('att');
    box.hidden = !files.length;
    for (const i of box.querySelectorAll('img')) URL.revokeObjectURL(i.src);
    const one = files.length === 1 && isPic(files[0]);
    box.replaceChildren(...files.map((f, i) => el('div', { class: 'file', title: f.name }, isPic(f) ? el('img', { src: URL.createObjectURL(f), alt: '' }) : icon('doc'), el('span', {}, f.name || 'Picture'), el('button', { type: 'button', 'aria-label': `Remove ${f.name}`, onclick: () => { files.splice(i, 1); draw(); } }, icon('x')))),
      el('div', { class: 'goes' }, ...(one ? [el('button', { type: 'button', class: $('q').value.trim() ? '' : 'main', title: 'Find where it is from, or what is in it', onclick: () => go('picture') }, `Search with ${how.pic}`)] : []),
        how.ai ? el('button', { type: 'button', class: one && !$('q').value.trim() ? '' : 'main', onclick: () => go('ai') }, `Ask ${how.ai}`) : one ? '' : el('small', {}, 'AI is off. Turn it on in Customise, AI.')));
  }
  async function go(where) {
    busy('');
    const r = await window.pane.askFiles(files, $('q').value, where);
    if (!r || !r.ok) busy(r ? r.why : 'That did not work');
  }
  $('clip').append(icon('clip'));
  // The paperclip asks which kind first, so the file window only shows what fits.
  $('clip').onclick = () => {
    if (document.body.classList.contains('edit')) return;
    sug.close();
    Picker.open($('clip'), 'Add to your search', [
      { name: 'Files', hint: 'PDF, Word, Excel, PowerPoint, text, code', icon: () => icon('doc'), go: () => $('askdoc').click() },
      { name: 'Images', hint: 'Find where it is from, or ask about it', icon: () => icon('pic'), go: () => $('askpic').click() },
    ]);
  };
  for (const id of ['askpic', 'askdoc']) $(id).onchange = () => { add([...$(id).files]); $(id).value = ''; };
  $('q').addEventListener('input', () => { if (files.length) draw(); });
  $('q').addEventListener('paste', (e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); add(f); } });
  return { add, has: () => files.length > 0, submit: () => go(files.length === 1 && isPic(files[0]) && (!how.ai || !$('q').value.trim()) ? 'picture' : 'ai'), names: (pic, ai) => { how = { pic, ai }; if (files.length) draw(); } };
})();

const Mail = (() => {
  let list = []; let icons = {}; let kinds = []; let hadMail = -1;
  const origin = (u) => { try { return new URL(u).origin; } catch { return ''; } };
  const pic = (x) => { const k = kinds.find(([, t]) => x.name.startsWith(t)); return logo(k ? `mail-${k[0]}` : `link-${origin(x.url)}`, x.name, icons); };
  const go = (x, fresh) => send(fresh ? 'open-new' : 'open', x.url);
  const setup = () => { panel(true); page('more'); $('mails').focus(); };
  const save = () => send('set', { mailList: list });
  function show(s) {
    list = structuredClone(s.mailList || []); icons = s.icons || {}; kinds = s.mails;
    $('mail').hidden = !list.length && !s.mailAsk;
    $('mailno').hidden = !!list.length;
    const calm = (fn) => (e) => { if (!document.body.classList.contains('edit')) fn(e); };
    // One to three can each have a button. More than that share one that opens a list.
    if (!list.length) $('mailgo').replaceChildren(el('button', { type: 'button', onclick: calm(setup) }, '✉  Add your email'));
    else if (list.length > 3 || (s.mailMenu && list.length > 1)) { const b = el('button', { type: 'button', class: 'drop', 'aria-expanded': 'false', onclick: calm(() => Picker.open(b, 'Email', list.map((x) => ({ name: x.name, sub: x.url, icon: () => pic(x), go: (f) => go(x, f) })), [['Add or change emails', setup]])) }, pic(list[0]), el('span', { 'data-was': `Email (${list.length})` }, `Email (${list.length})`)); $('mailgo').replaceChildren(b); } else $('mailgo').replaceChildren(...list.map((x) => el('button', { type: 'button', title: x.url, onclick: calm((e) => go(x, e.ctrlKey)) }, pic(x), el('span', {}, x.name))));
    $('mailmenu').checked = s.mailMenu || list.length > 3;
    $('mailmenu').disabled = list.length > 3;
    $('maillist').classList.toggle('many', list.length > 3);
    if (!$('maillist').contains(document.activeElement)) { const at = $('maillist').scrollTop; const more = list.length > hadMail && hadMail >= 0; hadMail = list.length; $('maillist').replaceChildren(...list.map((x, i) => el('div', { class: 'line' }, el('input', { type: 'text', value: x.name, maxLength: 30, title: x.url, 'aria-label': 'Name', onchange: (e) => { list[i].name = e.target.value; save(); } }), el('button', { type: 'button', onclick: () => { list.splice(i, 1); document.activeElement.blur(); save(); } }, 'Remove')))); $('maillist').scrollTop = more ? 1e6 : at; }
    if (!$('mails').options.length) $('mails').replaceChildren(...kinds.map(([k, t]) => option(k, t)), option('own', 'Another one'));
  }
  $('mails').onchange = () => { $('mailurl').hidden = $('mails').value !== 'own'; if (!$('mailurl').hidden) $('mailurl').focus(); };
  $('ownmail').onsubmit = (e) => { e.preventDefault(); const own = $('mails').value === 'own'; const what = own ? $('mailurl').value.trim() : $('mails').value; if (!what) return; send('set', { mailAdd: what, mailName: $('mailname').value }); $('mailname').value = $('mailurl').value = ''; };
  $('mailmenu').onchange = () => send('set', { mailMenu: $('mailmenu').checked });
  return { show, names: () => list.map((x) => x.name), rename(i, name) { if (!list[i] || !name.trim()) return; list[i].name = name; save(); } };
})();

const Links = (() => {
  let list = []; let top = []; let icons = {}; let held = -1;
  const save = () => send('set', { links: list });
  const groups = () => [...new Set(list.map((x) => x.g).filter(Boolean))];
  function edit(i, group = '') {
    const x = list[i] || { name: '', url: '', g: group };
    const g = el('input', { placeholder: 'Group, such as School (optional)', 'aria-label': 'Group', maxLength: 24, value: x.g || '', list: 'linkgroups' });
    const name = el('input', { placeholder: 'Name', 'aria-label': 'Name', maxLength: 30, value: x.name });
    const url = el('input', { placeholder: 'Address, such as twitch.tv', 'aria-label': 'Address', value: x.url, spellcheck: false });
    const box = $('linkbox');
    const done = () => { if (!url.value.trim()) return; const v = { name: name.value, url: url.value.trim(), ...(g.value.trim() ? { g: g.value.trim() } : {}) }; if (i < 0) list.push(v); else list[i] = v; box.close(); save(); };
    box.replaceChildren(el('h2', {}, i < 0 ? 'Add a shortcut' : 'Change shortcut'),
      ...(i < 0 && top.length ? [el('div', { class: 'tops' }, ...top.map((t) => el('button', { type: 'button', onclick: () => { list.push({ ...t, ...(g.value.trim() ? { g: g.value.trim() } : {}) }); box.close(); save(); } }, t.name)))] : []),
      el('form', { onsubmit: (e) => { e.preventDefault(); done(); } }, url, name, g, el('datalist', { id: 'linkgroups' }, ...groups().map((n) => el('option', { value: n }))), el('div', { class: 'row' }, ...(i >= 0 ? [el('button', { type: 'button', style: 'margin-right:auto', onclick: () => { list.splice(i, 1); box.close(); save(); } }, 'Remove')] : []), el('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), el('button', { class: 'main' }, i < 0 ? 'Add' : 'Save'))));
    box.showModal();
    url.focus();
  }
  function draw() {
    const origin = (u) => { try { return new URL(u).origin; } catch { return ''; } };
    // A group is one tile. It opens a list, which can be searched once it holds more than three.
    const seen = new Set();
    const openGroup = (n, name) => Picker.open(n, name, list.map((x, i) => [x, i]).filter(([x]) => x.g === name).map(([x, i]) => ({ name: x.name, sub: x.url, icon: () => logo(`link-${origin(x.url)}`, x.name, icons), go: (f) => send(f ? 'open-new' : 'open', x.url), edit: () => edit(i) })), [['Add to this group', () => edit(-1, name)], ['Rename group', () => renameGroup(name)]]);
    const folder = (name) => {
      const mine = list.filter((x) => x.g === name);
      const n = el('button', { type: 'button', class: 'tile', 'data-g': name, title: `${name}, ${mine.length} shortcuts`, 'aria-expanded': 'false', onclick: () => { if (!document.body.classList.contains('edit')) openGroup(n, name); }, oncontextmenu: (e) => { e.preventDefault(); renameGroup(name); } }, el('span', { class: 'im fold' }, ...mine.slice(0, 4).map((x) => logo(`link-${origin(x.url)}`, x.name, icons))), el('span', { class: 'nm' }, name));
      n.addEventListener('dragover', (e) => { if (held >= 0) { e.preventDefault(); n.classList.add('over'); } });
      n.addEventListener('dragleave', () => n.classList.remove('over'));
      n.addEventListener('drop', (e) => { if (held < 0) return; e.preventDefault(); e.stopPropagation(); list[held].g = name; held = -1; draw(); save(); });
      return n;
    };
    $('links').replaceChildren(...list.map((x, i) => {
      if (x.g) { if (seen.has(x.g)) return null; seen.add(x.g); return folder(x.g); }
      const n = el('div', { class: 'tile', 'data-i': i, role: 'link', tabIndex: 0, draggable: true, title: `${x.name}\n${x.url}`, onclick: (e) => { if (!document.body.classList.contains('edit')) send(e.ctrlKey ? 'open-new' : 'open', x.url); }, onauxclick: (e) => { if (e.button === 1) send('open-new', x.url); }, onkeydown: (e) => { if (e.key === 'Enter' && e.target === n) send('open', x.url); }, oncontextmenu: (e) => { e.preventDefault(); edit(i); } },
        el('span', { class: 'im' }, logo(`link-${origin(x.url)}`, x.name, icons)), el('span', { class: 'nm' }, x.name), el('button', { type: 'button', class: 'tdots', title: 'Change or remove', 'aria-label': `Change ${x.name}`, onclick: (e) => { e.stopPropagation(); edit(i); } }, icon('dots3')));
      // Drag one onto another to change the order.
      n.addEventListener('dragstart', (e) => { held = i; e.dataTransfer.setData('text/plain', x.url); e.dataTransfer.effectAllowed = 'move'; });
      n.addEventListener('dragover', (e) => { if (held >= 0) { e.preventDefault(); n.classList.add('over'); } });
      n.addEventListener('dragleave', () => n.classList.remove('over'));
      n.addEventListener('drop', (e) => { if (held < 0) return; e.preventDefault(); e.stopPropagation(); const [m] = list.splice(held, 1); list.splice(i, 0, m); held = -1; draw(); save(); });
      n.addEventListener('dragend', () => { held = -1; draw(); });
      return n;
    }).filter(Boolean), ...(list.length < 120 ? [el('button', { type: 'button', class: 'tile add', onclick: () => { if (!document.body.classList.contains('edit')) edit(-1); } }, el('span', { class: 'im' }, icon('plus')), el('span', { class: 'nm' }, 'Add shortcut'))] : []));
  }
  function renameGroup(name) {
    const f = el('input', { value: name, maxLength: 24, 'aria-label': 'Group name' });
    const box = $('linkbox');
    const all = (fn) => { list.forEach((x) => { if (x.g === name) fn(x); }); box.close(); save(); };
    box.replaceChildren(el('h2', {}, 'Rename group'), el('form', { onsubmit: (e) => { e.preventDefault(); const v = f.value.trim(); all((x) => { if (v) x.g = v; else delete x.g; }); } }, f, el('div', { class: 'row' }, el('button', { type: 'button', style: 'margin-right:auto', onclick: () => all((x) => { delete x.g; }) }, 'Ungroup'), el('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), el('button', { class: 'main' }, 'Save'))));
    box.showModal(); f.select();
  }
  let sig = '';
  return { name: (i) => list[i] && list[i].name, rename(sub, name) { if (!name.trim()) return; if (sub.g !== undefined) { list.forEach((x) => { if (x.g === sub.g) x.g = name.trim(); }); sub.g = name.trim(); } else if (list[sub.i]) list[sub.i].name = name; save(); }, show(s) { const now = JSON.stringify([s.links, s.top, Object.keys(s.icons || {}), s.linksOff]); $('links').hidden = s.linksOff; $('showlinks').checked = !s.linksOff; if (now === sig || held >= 0) return; sig = now; list = structuredClone(s.links); top = s.top; icons = s.icons || {}; draw(); } };
})();
$('showlinks').onchange = () => send('set', { linksOff: !$('showlinks').checked });
