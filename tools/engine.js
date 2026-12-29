// Zeepy Browser 1.0, by Zeepy
'use strict';
// Gets the engine for the version people download: castLabs' Electron, which can play protected
// music and video (Spotify, Netflix). package.json says which one, and its SHA-256.
//   node tools/engine.js <empty folder>   downloads, checks and unpacks it
//   node tools/engine.js --newest         puts the newest finished one in package.json
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const HOME = 'https://github.com/castlabs/electron-releases';
const file = path.join(__dirname, '..', 'package.json');
const url = (v, name) => `${HOME}/releases/download/${encodeURIComponent(`v${v}`)}/${name}`;
const zip = (v) => `electron-v${v}-win32-x64.zip`;
const parts = (v) => v.split('+')[0].split('.').map(Number);
const newer = (a, b) => { const [x, y] = [parts(a), parts(b)]; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
// Test versions (alpha, beta) do not count.
const best = (list) => list.map((t) => (/refs\/tags\/v(\d+\.\d+\.\d+\+wvcus)$/.exec(t.trim()) || [])[1]).filter(Boolean).reduce((a, b) => (!a || newer(b, a) ? b : a), null);
const sumOf = (text, v) => (text.split('\n').map((l) => l.trim().split(/\s+\*?/)).find((x) => x[1] === zip(v)) || [])[0];

async function get(address) {
  const r = await fetch(address, { signal: AbortSignal.timeout(15 * 60e3) });
  if (!r.ok) throw new Error(`${address} answered ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
async function main() {
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
  const now = pkg.mediaEngine;
  if (process.argv[2] === '--newest') {
    const to = best(execFileSync('git', ['ls-remote', '--tags', HOME], { encoding: 'utf8' }).split('\n'));
    if (!to || !newer(to, now.version)) { console.log('same'); return; }
    const sha256 = sumOf((await get(url(to, 'SHASUMS256.txt'))).toString(), to);
    if (!/^[0-9a-f]{64}$/.test(sha256 || '')) throw new Error(`no checksum for ${to}`);
    pkg.mediaEngine = { version: to, sha256 };
    fs.writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
    console.log(to);
    return;
  }
  const into = path.resolve(process.argv[2]);
  const data = await get(url(now.version, zip(now.version)));
  const sum = crypto.createHash('sha256').update(data).digest('hex');
  if (sum !== now.sha256) throw new Error(`the engine is not the file it should be: ${sum}`);
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zeepy-engine-')), 'engine.zip');
  fs.writeFileSync(tmp, data);
  fs.rmSync(into, { recursive: true, force: true });
  fs.mkdirSync(into, { recursive: true });
  // Windows' own tar opens zip files.
  if (process.platform === 'win32') execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', tmp, '-C', into]);
  else execFileSync('unzip', ['-q', tmp, '-d', into]);
  fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
  if (!fs.existsSync(path.join(into, 'electron.exe'))) throw new Error('the engine did not unpack');
  console.log(`engine ${now.version} is ready`);
}
module.exports = { best, sumOf, newer };
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
