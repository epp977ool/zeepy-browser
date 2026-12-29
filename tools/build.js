// Zeepy Browser 1.0, by Zeepy
'use strict';
// Makes the installed version: Electron for Windows with Zeepy's name, icon and code inside it.
//   node tools/build.js <folder with Electron for Windows> <output folder> [--media]
// --media is for castLabs' Electron, which tools/engine.js gets.
// Then: makensis -DFILES=<output folder> -DAPP=<this folder> -DVERSION=1.0.0 -DOUT="Zeepy-Full-Installer.exe" tools/installer.nsi
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { stamp } = require('./brand');

(async () => {
  const [from, to] = process.argv.slice(2).filter((x) => x !== '--media').map((x) => path.resolve(x));
  const root = path.join(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
  fs.rmSync(path.join(to, 'resources', 'default_app.asar'), { force: true });
  // Only what runs goes in: no tools, tests or developer packages.
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'zeepy-app-'));
  for (const d of ['src', 'assets']) fs.cpSync(path.join(root, d), path.join(app, d), { recursive: true });
  const { scripts, devDependencies, ...keep } = pkg;
  const media = process.argv.includes('--media');
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify(keep, null, 2));
  fs.copyFileSync(path.join(root, 'package-lock.json'), path.join(app, 'package-lock.json'));
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--omit=dev', '--no-audit', '--no-fund', '--ignore-scripts'], { cwd: app, stdio: 'inherit', shell: process.platform === 'win32' });
  const asar = await import('@electron/asar');
  await asar.createPackage(app, path.join(to, 'resources', 'app.asar'));
  fs.rmSync(app, { recursive: true, force: true });
  const plain = ['electron.exe', 'electron'].find((f) => fs.existsSync(path.join(to, f)));
  const mine = path.join(to, plain === 'electron.exe' ? 'Zeepy.exe' : 'zeepy');
  if (plain === 'electron.exe') { await stamp(path.join(to, plain), mine, root, media ? [{ file: 'resources\\app.asar', alg: 'SHA256', value: crypto.createHash('sha256').update(asar.getRawHeader(path.join(to, 'resources', 'app.asar')).headerString).digest('hex') }] : null); fs.rmSync(path.join(to, plain)); } else fs.renameSync(path.join(to, plain), mine);
  // Ways to make the program run other code instead of the browser are switched off.
  const { flipFuses, FuseVersion, FuseV1Options: F } = await import('@electron/fuses');
  await flipFuses(mine, { version: FuseVersion.V1, [F.RunAsNode]: false, [F.EnableNodeOptionsEnvironmentVariable]: false, [F.EnableNodeCliInspectArguments]: false, [F.OnlyLoadAppFromAsar]: true,
    // castLabs signs the media version only with exactly this set.
    ...(media ? { [F.EnableCookieEncryption]: true, [F.EnableEmbeddedAsarIntegrityValidation]: true, [F.LoadBrowserProcessSpecificV8Snapshot]: false, [F.GrantFileProtocolExtraPrivileges]: true } : {}) });
  console.log('built', mine);
})().catch((e) => { console.error(e); process.exit(1); });
