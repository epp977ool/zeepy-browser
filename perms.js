// Zeepy Browser 1.0, by Zeepy
// What each site may do: ask, allow or block. Saved to disk, except in Incognito.
const store = require('./store');

const LIST = {
  camera: ['Camera', 'use your camera'], mic: ['Microphone', 'use your microphone'], screen: ['Share your screen', 'share your screen'],
  location: ['Location', 'know your location'], notify: ['Notifications', 'show notifications'], clipboard: ['Read what you copied', 'read what you copied'],
  downloads: ['Downloads you did not click', 'download files by itself'], popups: ['Pop-up windows', 'open pop-up windows'], midi: ['Music devices (MIDI)', 'use your MIDI devices'], idle: ['Know when you are away', 'know when you are away from your PC'],
};
// Used unless the user picked something for the site.
const USUAL = { popups: 'allow' };
const FROM = { geolocation: 'location', notifications: 'notify', 'clipboard-read': 'clipboard', midi: 'midi', midiSysex: 'midi', 'idle-detection': 'idle' };

let saved = null;
const hidden = {}; // Incognito choices, forgotten when Zeepy closes
const all = (incognito) => (incognito ? hidden : (saved = saved || store.load('permissions', {})));
const originOf = (url) => { try { const u = new URL(url); return /^(https?|file):$/.test(u.protocol) ? (u.protocol === 'file:' ? 'file://' : u.origin) : null; } catch { return null; } };

function get(url, what, incognito) {
  const o = originOf(url);
  const mine = o && Object.hasOwn(all(incognito), o) ? all(incognito)[o] : {};
  return mine[what] || USUAL[what] || 'ask';
}
function set(url, what, value, incognito) {
  const o = originOf(url);
  if (!o || !Object.hasOwn(LIST, what) || !['ask', 'allow', 'block'].includes(value)) return;
  const a = all(incognito);
  const mine = Object.hasOwn(a, o) ? a[o] : {};
  if (value === (USUAL[what] || 'ask')) delete mine[what]; else mine[what] = value;
  if (Object.keys(mine).length) a[o] = mine; else delete a[o];
  if (!incognito) store.save('permissions', a);
}
const site = (url, incognito) => Object.fromEntries(Object.keys(LIST).map((k) => [k, get(url, k, incognito)]));
const changed = (url, incognito) => { const o = originOf(url); return !!o && Object.hasOwn(all(incognito), o); };
const sites = () => Object.keys(all(false));
function clear() { saved = {}; for (const k of Object.keys(hidden)) delete hidden[k]; store.save('permissions', saved); }

module.exports = { LIST, FROM, get, set, site, changed, sites, clear, originOf };
