// Zeepy Browser 1.0, by Zeepy
'use strict';
// Windows takes the name in Task Manager, the volume mixer, the firewall and so on from inside the
// program file. Electron's says "Electron", so this makes a copy that says Zeepy Browser.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// `check` is a note of what app.asar should be. With it, Windows refuses to run a changed one.
async function stamp(from, to, root, check) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const icon = fs.readFileSync(path.join(root, 'assets', 'icon.ico'));
  const { NtExecutable, NtExecutableResource, Resource, Data } = await import('resedit');
  const exe = NtExecutable.from(fs.readFileSync(from), { ignoreCert: true });
  const res = NtExecutableResource.from(exe);
  const info = Resource.VersionInfo.fromEntries(res.entries)[0];
  const [a, b, c] = pkg.version.split('.').map(Number);
  info.setFileVersion(a, b, c, 0);
  info.setProductVersion(a, b, c, 0);
  for (const lang of info.getAllLanguagesForStringValues()) {
    info.setStringValues(lang, { FileDescription: 'Zeepy Browser', ProductName: 'Zeepy Browser', InternalName: 'Zeepy', OriginalFilename: 'Zeepy.exe', CompanyName: 'Zeepy', LegalCopyright: 'Zeepy. Built with Electron, Copyright GitHub, Inc.', FileVersion: pkg.version, ProductVersion: pkg.version });
  }
  info.outputToResourceEntries(res.entries);
  for (const g of Resource.IconGroupEntry.fromEntries(res.entries)) Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, Data.IconFile.from(icon).icons.map((i) => i.data));
  if (check) { const b = Buffer.from(JSON.stringify(check)); res.entries.push({ type: 'INTEGRITY', id: 'ELECTRONASAR', bin: b.buffer.slice(b.byteOffset, b.byteOffset + b.length), lang: 1033, codepage: 1200 }); }
  res.outputResource(exe);
  fs.writeFileSync(to, Buffer.from(exe.generate()));
}
async function brand(root = path.join(__dirname, '..')) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const dir = path.join(root, 'node_modules', 'electron');
  const dist = path.join(dir, 'dist');
  const plain = path.join(dist, 'electron.exe');
  const mine = path.join(dist, 'Zeepy.exe');
  const point = () => fs.writeFileSync(path.join(dir, 'path.txt'), 'Zeepy.exe');
  const icon = fs.readFileSync(path.join(root, 'assets', 'icon.ico'));
  const mark = JSON.stringify([pkg.version, fs.readFileSync(path.join(dist, 'version'), 'utf8').trim(), crypto.createHash('sha256').update(icon).digest('hex')]);
  const note = path.join(dist, 'zeepy.txt');
  const from = fs.existsSync(plain) ? plain : mine;
  if (fs.existsSync(mine) && fs.existsSync(note) && fs.readFileSync(note, 'utf8') === mark) { point(); if (from === plain) fs.rmSync(plain, { force: true }); return 'same'; }

  // Written beside the old one first, so stopping half way never leaves a broken program.
  const part = `${mine}.part`;
  await stamp(from, part, root);
  fs.renameSync(part, mine);
  fs.writeFileSync(note, mark);
  point();
  try { fs.rmSync(plain, { force: true }); } catch { /* still open; next time */ }
  return 'made';
}
module.exports = { brand, stamp };
