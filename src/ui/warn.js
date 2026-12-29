// Zeepy Browser 1.0, by Zeepy
const $ = (id) => document.getElementById(id);
window.pane.info().then((d) => {
  if (!d) { window.pane.act('back'); return; }
  $('host').textContent = d.host;
  $('what').textContent = d.kind === 'test' ? "is Google's harmless test page. The warning works, and a real scam site is stopped the same way." : d.kind === 'page' ? 'is a normal site, but this page on it is a known scam.' : 'is a known scam site.';
});
$('back').onclick = (e) => { if (e.isTrusted) window.pane.act('back'); };
$('go').onclick = (e) => { if (e.isTrusted) window.pane.act('go'); };
$('details').onclick = () => { const m = $('more'); m.hidden = !m.hidden; $('details').setAttribute('aria-expanded', String(!m.hidden)); };
$('back').focus();
