// Zeepy Browser 1.0, by Zeepy
// Saved passwords. The file is locked with AES-256, and its key is locked by Windows for this Windows
// account, so a copied file is useless on another PC. With a master password, the key is locked with
// that as well, and nobody who sits down at this PC can use them either.
const crypto = require('crypto');

const COST = { N: 1 << 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const IDLE = 10 * 60e3;
const stretch = (word, salt) => new Promise((done, no) => { crypto.scrypt(String(word).normalize('NFKC'), salt, 32, COST, (e, k) => (e ? no(e) : done(k))); });
const seal = (key, buf) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const d = Buffer.concat([c.update(buf), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); };
const unseal = (key, s) => { const b = Buffer.from(s, 'base64'); const c = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); c.setAuthTag(b.subarray(12, 28)); return Buffer.concat([c.update(b.subarray(28)), c.final()]); };

// Only secure pages, and pages on this PC, can have a saved login. It only ever fits the exact same site.
function originOf(url) {
  try { const u = new URL(url); return u.protocol === 'https:' || (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) ? u.origin : null; } catch { return null; }
}

function make({ store, safe, now = Date.now }) {
  let key = null; let items = null; let used = 0;
  const read = () => store.load('passwords', {});
  const can = () => safe.isEncryptionAvailable();
  const hasMaster = () => !!read().salt;
  const isLocked = () => { if (hasMaster() && key && now() - used > IDLE) lock(); return hasMaster() && !key; };
  function lock() { if (hasMaster()) { key = null; items = null; } }
  function write(f) { store.save('passwords', f); if (store.flush) store.flush(); }
  // The key as Windows gives it back. With a master password it is still sealed.
  const held = (f) => safe.decryptString(Buffer.from(f.key, 'base64'));
  function open() {
    if (isLocked()) throw new Error('Unlock your passwords first');
    used = now();
    if (items) return items;
    const f = read();
    if (!f.key) { items = []; return items; }
    try { key = key || Buffer.from(held(f), 'base64'); items = JSON.parse(unseal(key, f.data).toString('utf8')); } catch { key = null; throw new Error('Windows could not unlock your passwords. They only open in the Windows account that saved them.'); }
    return items;
  }
  function keep() {
    if (!can()) throw new Error('This PC cannot store passwords safely, so Zeepy did not save it');
    const f = read();
    if (!key) { key = crypto.randomBytes(32); f.key = safe.encryptString(key.toString('base64')).toString('base64'); }
    write({ v: 1, key: f.key, ...(f.salt ? { salt: f.salt } : {}), data: seal(key, Buffer.from(JSON.stringify(items))) });
  }
  const pub = (x) => ({ id: x.id, site: x.site, user: x.user });
  return {
    can, hasMaster, isLocked, lock,
    touch() { used = now(); },
    count: () => (isLocked() ? null : open().length),
    list: () => open().map(pub).sort((a, b) => a.site.localeCompare(b.site) || a.user.localeCompare(b.user)),
    forSite: (origin) => (origin ? open().filter((x) => x.site === origin).map(pub) : []),
    // The password itself leaves here for one login at a time.
    secret(id, origin) { const x = open().find((y) => y.id === id); return !x || (origin !== undefined && x.site !== origin) ? null : { user: x.user, pass: x.pass }; },
    state(origin, user, pass) { const x = open().find((y) => y.site === origin && y.user === user); return !x ? 'new' : x.pass === pass ? 'same' : 'changed'; },
    save(origin, user, pass) {
      const site = originOf(origin);
      if (!site || !pass) return false;
      const all = open();
      const [u, p] = [String(user || '').slice(0, 300), String(pass).slice(0, 1000)];
      const x = all.find((y) => y.site === site && y.user === u);
      const was = x ? { ...x } : null;
      if (x) x.pass = p; else all.push({ id: crypto.randomUUID(), site, user: u, pass: p });
      try { keep(); } catch (e) { if (was) Object.assign(x, was); else all.pop(); throw e; }
      return true;
    },
    // Many at once, written in one go.
    addAll(rows) {
      const all = open();
      let n = 0;
      for (const r of rows.slice(0, 10000)) {
        const site = originOf(r.url);
        if (!site || !r.pass) continue;
        const x = all.find((y) => y.site === site && y.user === r.user);
        if (x) x.pass = r.pass; else all.push({ id: crypto.randomUUID(), site, user: String(r.user || '').slice(0, 300), pass: String(r.pass).slice(0, 1000) });
        n++;
      }
      if (n) keep();
      return n;
    },
    remove(id) { const all = open(); const i = all.findIndex((x) => x.id === id); if (i < 0) return false; all.splice(i, 1); keep(); return true; },
    async unlock(word) {
      const f = read();
      if (!f.salt) return true;
      let k;
      try { k = unseal(await stretch(word, Buffer.from(f.salt, 'base64')), held(f)); } catch { return false; }
      key = k; items = null; used = now(); open();
      return true;
    },
    async setMaster(word) {
      if (String(word || '').length < 8) throw new Error('Use at least 8 characters');
      open();
      if (!can()) throw new Error('This PC cannot store passwords safely');
      const k = key || crypto.randomBytes(32);
      const salt = crypto.randomBytes(16);
      const outer = await stretch(word, salt);
      key = k;
      write({ v: 1, salt: salt.toString('base64'), key: safe.encryptString(seal(outer, k)).toString('base64'), data: seal(k, Buffer.from(JSON.stringify(items || []))) });
      used = now();
    },
    dropMaster() { open(); const f = read(); if (!f.salt) return; write({ v: 1, key: safe.encryptString(key.toString('base64')).toString('base64'), data: f.data }); },
    wipe() { key = null; items = null; write({}); },
  };
}

// Reads the file Chrome, Edge and Firefox make when you export your passwords.
function fromCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  const s = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; } else if (c === '"') quoted = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = (rows.shift() || []).map((h) => h.trim().toLowerCase());
  const [u, n, p] = [head.indexOf('url'), head.indexOf('username'), head.indexOf('password')];
  if (u < 0 || p < 0) return null;
  return rows.filter((r) => r[u] && r[p]).map((r) => ({ url: r[u], user: n < 0 ? '' : r[n] || '', pass: r[p] }));
}

module.exports = { make, originOf, fromCsv };
