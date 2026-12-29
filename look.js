// Zeepy Browser 1.0, by Zeepy
// The browser's own look: the design in use, the ones the person saved, and the community's.
// The community list is a public GitHub repository, where each design is one issue.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { net } = require('electron');
const store = require('./store');
const guard = require('./guard');
const LOOKS = require('./ui/looks');
const share = require('./share');

const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
let data = null;
const load = () => {
  if (data) return data;
  const d = store.load('look', {});
  data = { now: LOOKS.clean(d.now), mine: (Array.isArray(d.mine) ? d.mine : []).map(LOOKS.clean).filter(Boolean).slice(0, 60), repo: REPO.test(d.repo) ? d.repo : '', files: d.files && typeof d.files === 'object' ? d.files : {} };
  return data;
};
const save = () => store.save('look', data);
const now = () => load().now;
const vars = () => (now() ? LOOKS.vars(now()) : null);
function use(d) { load().now = d ? LOOKS.clean(d) : null; if (data.now) delete data.now.home; save(); }
// A saved design remembers which wallpaper file goes with it.
function keep(d, wall) {
  const c = LOOKS.clean(d);
  if (!c) return;
  if (wall && wall.file) load().files[c.name] = { kind: wall.kind, file: wall.file }; else delete load().files[c.name];
  const at = load().mine.findIndex((m) => m.name === c.name);
  if (at >= 0) data.mine[at] = c; else data.mine.unshift(c);
  data.mine = data.mine.slice(0, 60);
  save();
}
function drop(name) { load().mine = data.mine.filter((m) => m.name !== name); delete data.files[name]; save(); }
const fileOf = (name) => (Object.hasOwn(load().files, name) ? load().files[name] : null);
const files = () => Object.values(load().files).map((f) => f.file);

const builtIn = require('../package.json').community || '';
const repo = () => load().repo || (REPO.test(builtIn) ? builtIn : '');
function setRepo(text) {
  const r = String(text || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/(\.git)?\/?$/i, '');
  if (r && !REPO.test(r)) return false;
  load().repo = r; list = null; save();
  return true;
}

// GitHub allows 60 of these an hour without an account, so one answer is kept for ten minutes.
let list = null;
// A wallpaper someone dragged into their post. Only GitHub's own file addresses count.
const FULL = /https:\/\/(?:github\.com\/user-attachments\/assets\/[0-9a-f-]{36}|user-images\.githubusercontent\.com\/[\w./-]{10,160})(?![\w-])/i;
const fullIn = (text) => FULL.exec(String(text).replace(/PANE1 \{.*\}|(?:ZEEPY|PANE)2\.[\w-]+/, ''))?.[0] || null;
const item = (n) => (list ? list.items.find((i) => i.n === n) : null);
const web = { get: (url) => net.fetch(url, { headers: { accept: 'application/vnd.github+json' }, credentials: 'omit', signal: AbortSignal.timeout(12000) }) };
async function community(fresh) {
  const r = repo();
  if (!r) return { state: 'none' };
  if (list && list.repo === r && Date.now() - list.at < (fresh ? 20000 : 600000)) return list;
  try {
    const res = await web.get(`https://api.github.com/repos/${r}/issues?state=open&per_page=100&sort=created`);
    if (res.status === 404) return { state: 'error', repo: r, why: `There is no public GitHub repository called ${r}` };
    if (res.status === 403 || res.status === 429) return list || { state: 'error', repo: r, why: 'GitHub allows 60 checks an hour, and this PC has used them. Try again later.' };
    if (!res.ok) return { state: 'error', repo: r, why: `GitHub answered ${res.status}` };
    const found = [];
    for (const i of await res.json()) {
      if (i.pull_request || typeof i.body !== 'string') continue;
      const d = share.unpack(i.body);
      // The author is whoever posted it, not what the design says.
      if (d) found.push({ design: { ...d, by: String((i.user && i.user.login) || '').slice(0, 40) }, likes: (i.reactions && i.reactions['+1']) || 0, n: i.number, full: FULL.exec(i.body.replace(/PANE1 \{.*\}|(?:ZEEPY|PANE)2\.[\w-]+/, ''))?.[0] || null });
    }
    found.sort((a, b) => b.likes - a.likes);
    list = { state: 'ok', repo: r, at: Date.now(), items: found };
    return list;
  } catch { return list || { state: 'error', repo: r, why: 'Could not reach GitHub' }; }
}
// Fetch a posted wallpaper to a file, stopping if it is larger than it should be.
async function fetchFull(url, file, max = 105e6) {
  const r = await web.get(url);
  if (!r.ok) throw new Error('That wallpaper is no longer on GitHub');
  if (Number(r.headers.get('content-length')) > max) throw new Error('That wallpaper is too big');
  const out = fs.createWriteStream(file, { flags: 'wx' });
  let got = 0;
  try {
    for await (const part of r.body) { got += part.length; if (got > max) throw new Error('That wallpaper is too big'); if (!out.write(part)) await new Promise((ok) => { out.once('drain', ok); }); }
  } finally { await new Promise((ok) => { out.end(ok); }); }
}
// The GitHub page for a new post. A long design does not fit in an address, so that one is copied instead.
const MAX_POST = 60000;
function post(d, attach) {
  const r = repo();
  const c = LOOKS.clean(d);
  if (!r || !c) return null;
  const code = share.pack(c);
  if (code.length > MAX_POST) return { big: Math.ceil((code.length - MAX_POST) / 1024) };
  const link = (body) => `https://github.com/${r}/issues/new?title=${encodeURIComponent(`[Design] ${c.name}`)}&body=${encodeURIComponent(body)}`;
  const whole = link(`${code}\n`);
  if (whole.length < 7000 && !attach) return { url: whole };
  return { url: link(attach ? 'Step 1: paste your design here with Ctrl+V.\n\nStep 2: drag your wallpaper file in here too and wait for it to finish.\n\nThen press the green button.\n' : 'Paste your design here with Ctrl+V, then press the green button.'), copy: code };
}

// Every picture or design file someone picks goes through the same checks as a download.
async function check(name, bytes) {
  const buf = Buffer.from(bytes);
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const file = path.join(os.tmpdir(), `pane-check-${crypto.randomUUID()}${path.extname(guard.cleanName(name)).slice(0, 8)}`);
  try {
    fs.writeFileSync(file, buf, { flag: 'wx' });
    const about = await guard.inspect(file);
    if (about.type === 'program' || about.program) return { ok: false, sha, why: 'There is a Windows program inside it' };
    const v = await guard.verify(file, sha);
    if (v.state !== 'bad' && !fs.existsSync(file)) return { ok: false, sha, why: 'Your antivirus removed it' };
    return v.state === 'bad' ? { ok: false, sha, why: v.bad[0] } : { ok: true, sha, note: v.good.join('. ') || 'The virus checks could not be reached' };
  } catch { return { ok: false, sha, why: 'It could not be checked' }; } finally { try { fs.rmSync(file, { force: true }); } catch { /* already gone */ } }
}

module.exports = { fullIn, MAX_POST, item, fileOf, files, fetchFull, load, now, vars, use, keep, drop, repo, setRepo, community, post, check, web };
