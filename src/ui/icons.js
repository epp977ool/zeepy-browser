// Zeepy Browser 1.0, by Zeepy
'use strict';
// Pictures for buttons, shared by the browser window and the Design page.
// A design can swap any of them for its own picture or animation.
const P = {
  plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', reload: 'M20 11a8 8 0 10-2.3 5.7M20 5v6h-6',
  min: 'M5 12h14', max: 'M6 6h12v12H6z', unmax: 'M8 8V5h11v11h-3M5 8h11v11H5z', star: 'M12 4l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', split: 'M4 5h16v14H4zM12 5v14', dl: 'M12 4v11M7 11l5 5 5-5M5 20h14', more: 'M12 5v.01M12 12v.01M12 19v.01',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', out: 'M14 4h6v6M20 4l-8 8M18 14v5H5V6h5', win: 'M4 5h16v14H4zM4 9h16', incog: 'M4 11h16M7 11l1.5-6h7L17 11M7 18a2.5 2.5 0 100-.01M17 18a2.5 2.5 0 100-.01M9.500 17.500h5',
  history: 'M4 12a8 8 0 108-8 8 8 0 00-7 4M4 4v4h4M12 8v4l3 2', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', zoom: 'M10.500 17a6.500 6.500 0 100-13 6.500 6.500 0 000 13zM20 20l-5-5', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5', exit: 'M10 4H5v16h5M14 8l5 4-5 4M19 12H9', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', mark: 'M7 4h10v16l-5-4-5 4z',
  sound: 'M4 10v4h4l5 4V6l-5 4zM17 9a4 4 0 010 6', mute: 'M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4', pin: 'M9 4h6l-1 6 4 4H6l4-4zM12 14v6', folder: 'M4 6h6l2 2h8v11H4z',
  note: 'M9 18V6l10-2v12M9 18a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0zM19 16a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0z', dots: 'M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', call: 'M6 4h3l2 5-2 1.500a11 11 0 004.500 4.500L15 13l5 2v3a2 2 0 01-2 2A14 14 0 014 6a2 2 0 012-2z', pip: 'M4 5h16v14H4zM12 12h6v5h-6z', panel: 'M4 5h16v14H4zM9 5v14',
  lang: 'M4 6h9M8.500 4v2M11 6c-.8 4-3.500 6.500-7 8M6 9c1 2.300 3 4 5.500 5M12 20l4-10 4 10M13.400 17h5.200',
  tune: 'M4 8h7M17 8h3M14 5.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM4 16h3M13 16h7M10 13.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3', open: 'M12 8v5M12 16.500v.01M12 3l9.500 17h-19z',
  tick: 'M5 12.500l4.500 4.500L19 7.500',
  clip: 'M19 11l-7.500 7.500a4.600 4.600 0 01-6.500-6.500L13 4a3 3 0 014.300 4.300L9.600 16a1.500 1.500 0 01-2.100-2.100L14.500 7',
  pic: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9a.8.8 0 100-.01',
  doc: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  dots3: 'M6 12v.01M12 12v.01M18 12v.01',
  eyeoff: 'M4 4l16 16M10 6.200A9.500 9.500 0 0112 6c5 0 8.500 4.500 9.500 6a16 16 0 01-2.700 3.200M6.500 7.800A16 16 0 002.500 12c1 1.500 4.500 6 9.500 6a9 9 0 004-1M10 10.200a2.600 2.600 0 003.700 3.700',
  warn: 'M12 4L2.500 20.500h19zM12 10v5M12 17.800v.01',
  spark: 'M11 4l1.800 5.200L18 11l-5.200 1.800L11 18l-1.800-5.200L4 11l5.200-1.800zM18.500 3v4M16.500 5h4M18.500 16.500v3M17 18h3',
  brush: 'M20 4c-5 1.500-9 5-11 9l2 2c4-2 7.500-6 9-11zM8.500 14c-2.500 0-3.500 1.500-3.500 3.500 0 1-.700 1.500-1.500 1.800 3 1.700 7 .7 7-2.800',
  puzzle: 'M5 5.500h4.300v-.700a2.200 2.200 0 014.400 0v.700H18v4.300h.700a2.200 2.200 0 010 4.400H18V20H5v-4.400h.500a2.200 2.200 0 000-4.400H5z',
};
const NS = 'http://www.w3.org/2000/svg';
let CUSTOM = {};
// One still, or a strip of frames stacked top to bottom that plays as an animation.
function picture(c) {
  const s = document.createElement('span');
  s.className = c.n > 1 ? 'cic move' : 'cic';
  s.style.backgroundImage = `url("${c.src}")`;
  if (c.w) { s.style.width = `${c.w}px`; s.style.height = `${c.h}px`; }
  if (c.n > 1) { s.style.setProperty('--n', c.n); s.style.setProperty('--ms', `${c.ms}ms`); }
  return s;
}
function icon(name, cls) {
  if (Object.hasOwn(CUSTOM, name)) return picture(CUSTOM[name]);
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  if (cls) s.setAttribute('class', cls);
  if (name === 'more' || name === 'dots') s.style.strokeWidth = 3;
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', P[name]);
  s.append(p);
  return s;
}
// Tiny element builder. Text always goes in as text, never as HTML.
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k in n && k !== 'list') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.filter((x) => x != null && x !== false));
  return n;
}
