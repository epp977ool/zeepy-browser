// Zeepy Browser 1.0, by Zeepy
// Ways to hand a whole design to someone else: a code, a link to a page that holds one, or a file
// that also carries the wallpaper itself.
const fs = require('fs');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const LOOKS = require('./ui/looks');

const MAX = 3e6; // the largest design accepted once unpacked, so a tiny code cannot fill the memory
const pack = (d) => `ZEEPY2.${zlib.deflateRawSync(Buffer.from(JSON.stringify(LOOKS.clean({ ...d, by: '' }))), { level: 9 }).toString('base64url')}`;
// Finds a design anywhere in a piece of text, in the new form or the older one.
function unpack(text) {
  const t = String(text || '').slice(0, MAX);
  const m = /(?:ZEEPY|PANE)2\.([A-Za-z0-9_-]{20,})/.exec(t);
  if (!m) return LOOKS.decode(t);
  try { return LOOKS.clean(JSON.parse(zlib.inflateRawSync(Buffer.from(m[1], 'base64url'), { maxOutputLength: MAX }).toString('utf8'))); } catch { return null; }
}
// Without pictures the code is short enough for a chat message.
function light(d) {
  const c = LOOKS.clean(d);
  c.icons = {};
  if (c.home) {
    c.home.extra = c.home.extra.filter((x) => !x.pic);
    delete c.home.thumb;
    if (c.home.wall.kind === 'own') c.home.wall.kind = 'none';
  }
  return c;
}

// Links that can be read directly. Any other page that shows a code works by opening it in Zeepy.
function source(text) {
  const t = String(text || '').trim();
  const i = /^https:\/\/github\.com\/([\w-]{1,39})\/([\w.-]{1,100})\/issues\/(\d{1,9})(?:[?#]\S*)?$/i.exec(t);
  if (i) return { kind: 'issue', url: `https://api.github.com/repos/${i[1]}/${i[2]}/issues/${i[3]}` };
  const g = /^https:\/\/gist\.github\.com\/(?:[\w-]{1,39}\/)?([0-9a-f]{20,40})(?:[/?#]\S*)?$/i.exec(t);
  if (g) return { kind: 'gist', url: `https://api.github.com/gists/${g[1]}` };
  return /^https?:\/\/\S+$/i.test(t) ? { kind: 'page', url: t } : null;
}
async function read(src, get) {
  const r = await get(src.url);
  if (r.status === 404) throw new Error('Nothing was found at that link. It may be private or deleted');
  if (r.status === 403 || r.status === 429) throw new Error('GitHub is busy. Try again in an hour, or paste the code itself');
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  const j = await r.json();
  if (src.kind === 'issue') return { text: String(j.body || ''), by: (j.user && j.user.login) || '' };
  return { text: Object.values(j.files || {}).map((f) => String((f && f.content) || '')).join('\n'), by: (j.owner && j.owner.login) || '' };
}

// The file: a first line, the length of the code, the code, then the wallpaper exactly as it is.
const HEAD = 'PANEFILE1\n';
async function writeFile(to, d, wall) {
  const code = Buffer.from(pack(d));
  const size = Buffer.alloc(4); size.writeUInt32LE(code.length);
  await fs.promises.writeFile(to, Buffer.concat([Buffer.from(HEAD), size, code]));
  if (wall) await pipeline(fs.createReadStream(wall), fs.createWriteStream(to, { flags: 'a' }));
}
async function readFile(from, wallTo) {
  const f = await fs.promises.open(from);
  try {
    const all = (await f.stat()).size;
    const top = Buffer.alloc(HEAD.length + 4);
    await f.read(top, 0, top.length, 0);
    if (top.toString('latin1', 0, HEAD.length) !== HEAD) return all < MAX ? { design: unpack(await fs.promises.readFile(from, 'utf8')), wall: false } : { design: null };
    const n = top.readUInt32LE(HEAD.length);
    if (n > MAX || top.length + n > all) return { design: null };
    const code = Buffer.alloc(n);
    await f.read(code, 0, n, top.length);
    const at = top.length + n;
    if (all > at) await pipeline(fs.createReadStream(from, { start: at }), fs.createWriteStream(wallTo, { flags: 'wx' }));
    return { design: unpack(code.toString('latin1')), wall: all > at };
  } finally { await f.close(); }
}
module.exports = { pack, unpack, light, source, read, writeFile, readFile };
