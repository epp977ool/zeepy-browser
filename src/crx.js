// Zeepy Browser 1.0, by Zeepy
// Unpacks Chrome extension packages (.crx or .zip) with only Node built-ins.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const MAX = 300 * 1024 * 1024;

function stripHeader(buf) {
  if (buf.toString('latin1', 0, 4) !== 'Cr24') return buf;
  const v = buf.readUInt32LE(4);
  if (v === 3) return buf.subarray(12 + buf.readUInt32LE(8));
  if (v === 2) return buf.subarray(16 + buf.readUInt32LE(8) + buf.readUInt32LE(12));
  throw new Error('Unknown extension package version');
}

function unpack(input, dest) {
  const buf = stripHeader(input);
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('That file is not a valid extension package');
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  let total = 0;
  const root = path.resolve(dest);
  fs.mkdirSync(root, { recursive: true });
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Damaged extension package');
    const method = buf.readUInt16LE(p + 10);
    const packed = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const local = buf.readUInt32LE(p + 42);
    p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    const out = path.resolve(root, name);
    if (out !== root && !out.startsWith(root + path.sep)) throw new Error('Unsafe path inside extension package');
    if (/[\\/]$/.test(name)) { fs.mkdirSync(out, { recursive: true }); continue; }
    total += size;
    if (total > MAX) throw new Error('Extension package is too large');
    const from = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(from, from + packed);
    if (method !== 0 && method !== 8) throw new Error('Unsupported compression in extension package');
    const data = method === 0 ? raw : zlib.inflateRawSync(raw, { maxOutputLength: Math.max(size, 1) });
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, data);
  }
}
module.exports = { unpack, stripHeader };
