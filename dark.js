// Zeepy Browser 1.0, by Zeepy
'use strict';
// Dark pages. Every site is told the theme, and preload-tab.js switches on a site's own dark mode
// where it has one. This file does the rest: Chromium's auto dark mode, for search pages (they often
// answer in white whatever they are told) and, if the person asks for it, for every site.
const GOOGLE = /^www\.google\.(com|[a-z]{2}|com?\.[a-z]{2})$/;
let isDark = () => true;
let engines = () => [];
let how = () => 'own'; // own: the site's dark mode. force: every page. off: leave sites alone.
let spare = () => false; // sites left out of force
const mine = new WeakMap(); // page -> what it was last told
const start = (o) => { ({ isDark, engines, how, spare } = o); };

const bare = (h) => h.replace(/^www\./, '');
function searchSite(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  if (GOOGLE.test(u.hostname)) return true;
  return engines().some((e) => { try { return bare(new URL(e.replace('%s', 'x')).hostname) === bare(u.hostname); } catch { return false; } });
}
const isMine = (wc) => mine.has(wc);
function off(wc) {
  if (!mine.has(wc)) return;
  mine.delete(wc);
  try { wc.debugger.detach(); } catch { /* already gone */ }
}
// Called as each page starts to load.
function visit(wc, url) {
  if (wc.isDestroyed()) return;
  const find = searchSite(url);
  const want = !isDark() || how() === 'off' || !/^https?:/.test(url) ? null : find ? 'search' : how() === 'force' && !spare(url) ? 'page' : null;
  if (!want) { off(wc); return; }
  if (mine.get(wc) === want && wc.debugger.isAttached()) return;
  off(wc);
  try {
    if (wc.debugger.isAttached()) return;
    wc.debugger.attach('1.3');
    mine.set(wc, want);
    const send = (what, args) => wc.debugger.sendCommand(what, args).catch(() => {});
    // Text and white areas are changed, pictures are not. Parts that are already dark stay as they are.
    send('Emulation.setAutoDarkModeOverride', { enabled: true });
    send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    if (find) {
      // A search made on the results page goes out without the theme, unless it is added here.
      send('Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0 });
      send('Network.setExtraHTTPHeaders', { headers: { 'Sec-CH-Prefers-Color-Scheme': '"dark"' } });
    }
  } catch { /* something else has the page, so leave it alone */ }
}
// A page did not hear the theme from the browser. Say it straight to that page instead.
function insist(wc) {
  if (wc.isDestroyed() || !isDark() || how() === 'off') return;
  try {
    if (!wc.debugger.isAttached()) { wc.debugger.attach('1.3'); mine.set(wc, 'told'); }
    if (mine.has(wc)) wc.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }).catch(() => {});
  } catch { /* something else has the page */ }
}
module.exports = { insist, start, visit, off, searchSite, isMine };
