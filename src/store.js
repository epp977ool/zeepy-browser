// Zeepy Browser 1.0, by Zeepy
// Small JSON files in the user data folder, written with a delay and swapped in atomically.
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const pending = new Map();
const file = (name) => path.join(app.getPath('userData'), `${name}.json`);

function load(name, fallback) {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return fallback; }
}
function writeNow(name) {
  const job = pending.get(name);
  if (!job) return;
  clearTimeout(job.timer);
  pending.delete(name);
  try {
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.writeFileSync(`${file(name)}.tmp`, JSON.stringify(job.data));
    fs.renameSync(`${file(name)}.tmp`, file(name));
  } catch (e) { console.error('save failed', name, e.message); }
}
function save(name, data) {
  const old = pending.get(name);
  if (old) clearTimeout(old.timer);
  pending.set(name, { data, timer: setTimeout(() => writeNow(name), 600) });
}
const flush = () => [...pending.keys()].forEach(writeNow);

module.exports = { load, save, flush };
