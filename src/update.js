// Zeepy Browser 1.0, by Zeepy
'use strict';
// Keeps an installed Zeepy up to date from its GitHub releases. The full installer is downloaded in
// the background, compared with the SHA-256 that GitHub lists for it, and run once Zeepy has closed.
// The Microsoft Store version does not use this, because the Store updates it.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FULL = 'Zeepy-Full-Installer.exe';
const MOST = 500e6;
const parts = (v) => { const m = /^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(String(v || '')); return m ? m.slice(1).map(Number) : null; };
const newer = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
// The newest published release above this version, or null. `file` is there only if it can be checked.
function newest(list, now, repo) {
  let best = null;
  const mine = parts(now);
  if (!mine || !Array.isArray(list)) return null;
  for (const r of list) {
    const v = r && !r.draft && parts(r.tag_name);
    if (!v || !newer(v, mine) || (best && !newer(v, best.v)) || !Array.isArray(r.assets)) continue;
    if (!r.assets.some((a) => /installer|setup/i.test(a && a.name))) continue;
    const a = r.assets.find((x) => x && x.name === FULL);
    const sha = a && (/^sha256:([0-9a-f]{64})$/i.exec(a.digest || '') || [])[1];
    const from = a && String(a.browser_download_url || '');
    const good = sha && from.startsWith(`https://github.com/${repo}/releases/download/`) && a.size > 0 && a.size < MOST;
    best = { v, name: v.join('.'), url: `https://github.com/${repo}/releases/tag/${encodeURIComponent(r.tag_name)}`, file: good ? { url: from, sha: sha.toLowerCase(), size: a.size } : null };
  }
  return best;
}
// Null when there is nothing newer. Throws, in words a person can read, when it could not find out.
async function look(get, now, repo) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) return null;
  let r;
  try { r = await get(`https://api.github.com/repos/${repo}/releases?per_page=10`); } catch (e) { throw new Error(/^(ReferenceError|TypeError)$/.test(e.name) && !/fetch|net::/i.test(e.message) ? `The update check broke (${e.message}).` : 'GitHub could not be reached.'); }
  if (!r.ok) throw new Error(r.status === 403 || r.status === 429 ? 'GitHub is busy.' : `GitHub answered with error ${r.status}.`);
  return newest(await r.json(), now, repo);
}
const place = (dir, got) => path.join(dir, `Zeepy-${got.name}.exe`);
// Read from disk each time, so a file changed after the download is noticed.
function right(file, sha) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const h = crypto.createHash('sha256'); const b = Buffer.alloc(4 << 20);
    for (let n; (n = fs.readSync(fd, b, 0, b.length, null)) > 0;) h.update(b.subarray(0, n));
    return h.digest('hex') === sha;
  } catch { return false; } finally { if (fd !== undefined) fs.closeSync(fd); }
}
// Downloads it unless it is already here. Gives the file, or null if anything about it is off.
async function download(get, got, dir, tell = () => {}) {
  const file = place(dir, got);
  if (right(file, got.file.sha)) return file;
  const part = `${file}.part`;
  let out;
  try {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const r = await get(got.file.url);
    if (!r.ok || !r.body) return null;
    out = await fs.promises.open(part, 'w');
    let size = 0;
    for await (const bit of r.body) { size += bit.length; if (size > got.file.size) throw new Error('too big'); await out.write(bit); tell(Math.floor(size / got.file.size * 20) * 5); }
    await out.close(); out = null;
    if (size !== got.file.size || !right(part, got.file.sha)) throw new Error('not the right file');
    fs.renameSync(part, file);
    return file;
  } catch {
    if (out) await out.close().catch(() => {});
    fs.rmSync(part, { force: true });
    return null;
  }
}
module.exports = { newest, look, download, right };
