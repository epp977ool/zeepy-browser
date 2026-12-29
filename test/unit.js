// Zeepy Browser 1.0, by Zeepy
// Run with: npm test
const assert = require('assert');
const L = require('../src/layout');
const rect = { x: 0, y: 0, w: 1008, h: 608 };
const { leaf, insert, remove, compute, coupled, moveDivider, leaves, PRESETS } = L;

let t = insert(leaf(1), 1, 'right', leaf(2));
assert.deepStrictEqual(compute(t, rect).panes.map((p) => [p.tab, p.x, p.w]), [[1, 0, 500], [2, 508, 500]]);
moveDivider(t, rect, [], 0, 300);
assert.strictEqual(compute(t, rect).panes[0].w, 300);
moveDivider(t, rect, [], 0, -900);
assert.strictEqual(Math.round(compute(t, rect).panes[0].w), L.MIN, 'a pane never shrinks below the minimum');
t = insert(t, 2, 'bottom', leaf(3));
assert.deepStrictEqual(leaves(t), [1, 2, 3]);
assert.deepStrictEqual(leaves(insert(t, null, 'left', leaf(4))), [4, 1, 2, 3]);
assert.deepStrictEqual(remove(remove(t, 2), 3), leaf(1), 'splits with one child unwrap');
assert.strictEqual(remove(leaf(1), 1), null);

const g = PRESETS.grid.make([1, 2, 3, 4]);
const c = compute(g, rect);
const cols = c.dividers.filter((d) => d.dir === 'col');
assert.strictEqual(coupled(c.dividers, cols[0]).length, 2, 'both halves of the grid row move together');
for (const [name, p] of Object.entries(PRESETS)) {
  const ids = Array.from({ length: p.slots }, (_, i) => i + 1);
  const { panes } = compute(p.make(ids), rect);
  assert.deepStrictEqual(panes.map((q) => q.tab).sort(), ids, name);
  for (const q of panes) assert(q.w > 0 && q.h > 0 && q.x + q.w <= rect.w && q.y + q.h <= rect.h, name);
}
console.log('layout tests pass');

// Which tabs may sleep, by speed setting and free memory.
const Module = require('module');
const load = Module._load;
Module._load = (n, ...r) => (n === 'electron' ? { app: {} } : load(n, ...r));
const speed = require('../src/speed');
const now = 1e9;
const some = [{ id: 1, used: now - 40 * 60000, busy: true }, { id: 2, used: now - 20 * 60000 }, { id: 3, used: now - 3 * 60000 }, { id: 4, used: now - 10000 }];
const who = (m, space, min = 5) => speed.toSleep(m, min, some, now, space).map((t) => t.id);
assert.deepStrictEqual(who('fast', 'fine'), []);
assert.deepStrictEqual(who('fast', 'out'), [2, 3]);
assert.deepStrictEqual(who('smart', 'fine'), [2]);
assert.deepStrictEqual(who('smart', 'tight'), [2, 3]);
assert.deepStrictEqual(who('smart', 'fine', 0), []);
assert.deepStrictEqual(who('light', 'fine'), [2, 3]);
assert.strictEqual(speed.room(0.5e9, 16e9), 'out');
assert.strictEqual(speed.room(2.5e9, 16e9), 'tight');
assert.strictEqual(speed.room(6e9, 16e9), 'fine');
console.log('speed tests pass');

// Past searches, the AI button, and which addresses count as your own network.
const search = require('../src/search');
const G = ['https://www.google.com/search?q=%s', 'https://duckduckgo.com/?q=%s'];
assert.strictEqual(search.wordsIn('https://www.google.com/search?q=hi+there&sei=x', G), 'hi there');
assert.strictEqual(search.wordsIn('https://www.google.com/maps?q=x', G), null);
assert.strictEqual(search.aiFor('auto', 'google').name, 'Google AI Mode');
assert.strictEqual(search.aiFor('claude', 'google').name, 'Claude');
assert.strictEqual(search.aiFor('off', 'google'), null);
const { isLocal } = require('../src/local');
for (const h of ['192.168.1.1', '10.0.0.5', '172.20.1.1', '[::1]', 'nas', 'router.local', 'localhost']) assert(isLocal(h), h);
for (const h of ['8.8.8.8', '172.32.0.1', 'dbs.com.sg', 'router.local.evil.com', '2001:db8::1', '']) assert(!isLocal(h), h);
console.log('search and network tests pass');

// A fifth tab goes in the middle of four.
const L5 = require('../src/layout');
const order = (n) => L5.compute(n, { x: 0, y: 0, w: 1500, h: 800 }).panes;
for (const four of [L5.PRESETS.grid.make([1, 2, 3, 4]), L5.split('col', [L5.split('row', [L5.leaf(1), L5.leaf(2)]), L5.split('row', [L5.leaf(3), L5.leaf(4)])])]) {
  const p = order(L5.insertCentre(four, L5.leaf(5)));
  const m = p.find((q) => q.tab === 5);
  assert.strictEqual(p.length, 5);
  assert(Math.abs(m.x + m.w / 2 - 750) < 6 && m.h === 800, 'centre');
  for (const a of p) for (const b of p) if (a !== b) assert(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'overlap');
}
assert.deepStrictEqual(order(L5.insertCentre(L5.split('row', [L5.leaf(1), L5.leaf(2)]), L5.leaf(3))).map((q) => q.tab), [1, 3, 2]);
assert.strictEqual(L5.leaves(L5.insertCentre(L5.insertCentre(L5.PRESETS.grid.make([1, 2, 3, 4]), L5.leaf(5)), L5.leaf(6))).length, 6);
console.log('centre tests pass');

// Sharing: a code survives the trip through a chat, and a bad one is refused.
const share = require('../src/share');
const looks = require('../src/ui/looks');
const made = looks.clean({ ...looks.PRESETS[3], home: { free: true, items: { clock: { x: 20, y: 30, s: 2, a: looks.MOVES.Spin } }, extra: [{ text: 'hi', x: 5, y: 5 }], wall: { kind: 'stars', dim: 10 }, cursor: { kind: 'fire', c1: '#112233' } } });
const code = share.pack(made);
assert.deepStrictEqual(share.unpack(`look at this:\n> ${code}\nnice`), looks.clean({ ...made, by: '' }));
assert(code.length < 1990, `short code is ${code.length}`);
assert.deepStrictEqual(share.unpack(looks.encode(made)), made);
assert.strictEqual(share.unpack(code.slice(0, -40)), null);
assert.strictEqual(share.unpack(`ZEEPY2.${require('zlib').deflateRawSync(Buffer.alloc(5e7, 32)).toString('base64url')}`), null);
assert.strictEqual(share.source('https://github.com/a/b/issues/12').kind, 'issue');
assert.strictEqual(share.source('https://gist.github.com/a/0123456789abcdef0123456789abcdef').kind, 'gist');
assert.strictEqual(share.source('https://github.com.evil.com/a/b/issues/12').kind, 'page');
assert.strictEqual(share.source('hello'), null);
assert.deepStrictEqual(share.unpack(code.replace('ZEEPY2', 'PANE2')), looks.clean({ ...made, by: '' }), 'codes from before the new name');
console.log(`sharing tests pass (short code: ${code.length} characters)`);

// The last working design comes back if a new one breaks things.
const saved = {};
require('../src/store').save = (k, v) => { saved[k] = JSON.parse(JSON.stringify(v)); };
require('../src/store').flush = () => {};
require('../src/store').load = (k, d) => saved[k] || d;
const steady = require('../src/steady');
assert.strictEqual(steady.start({ a: 1 }), null);
steady.changed({ a: 2 }, 0);
assert(saved.steady.trial, 'written down at once');
assert.deepStrictEqual(steady.start({ a: 2 }), { a: 1 }, 'died on trial');
steady.changed({ a: 3 }, 0);
assert(!steady.fine({ a: 3 }, 5000) && steady.fine({ a: 3 }, 13000));
steady.changed({ a: 4 }, 0);
assert.deepStrictEqual(steady.back({ a: 4 }), { a: 3 });
assert.deepStrictEqual(steady.back({ a: 3 }), { a: 1 });
assert.strictEqual(steady.back({ a: 1 }), null);
console.log('safety tests pass');

{
  const { newest } = require('../src/update');
  const rel = (tag, more) => ({ tag_name: tag, assets: [{ name: 'Zeepy.Browser.Installer.zip' }], ...more });
  assert.strictEqual(newest([rel('v1.0.1'), rel('v1.0.10'), rel('v1.0.9')], '1.0.1', 'a/b').name, '1.0.10');
  assert.strictEqual(newest([rel('v1.0.1')], '1.0.1', 'a/b'), null);
  assert.strictEqual(newest([rel('v1.0.2', { assets: [{ name: 'Zeepy-Setup.exe' }] })], '1.0.1', 'a/b').name, '1.0.2');
  assert.strictEqual(newest([rel('v2.0.0', { draft: true }), rel('v2.0.0', { assets: [] }), rel('nonsense'), null], '1.0.1', 'a/b'), null);
  assert.strictEqual(newest([rel('v1.1.0')], '1.0.1', 'a/b').url, 'https://github.com/a/b/releases/tag/v1.1.0');
  assert.strictEqual(newest({ message: 'rate limited' }, '1.0.1', 'a/b'), null);
  const os = require('os'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
  const { download, right } = require('../src/update');
  const body = crypto.randomBytes(300000); const sha = crypto.createHash('sha256').update(body).digest('hex');
  const full = (more) => ({ name: 'Zeepy-Full-Installer.exe', size: body.length, digest: `sha256:${sha}`, browser_download_url: 'https://github.com/a/b/releases/download/v1.0.2/Zeepy-Full-Installer.exe', ...more });
  const from = (a) => newest([{ tag_name: 'v1.0.2', assets: [a] }], '1.0.1', 'a/b');
  assert.strictEqual(from(full()).file.sha, sha);
  for (const bad of [{ digest: null }, { digest: 'sha256:zz' }, { browser_download_url: 'https://evil.example/x.exe' }, { browser_download_url: 'https://github.com/a/bad/releases/download/x.exe' }, { size: 9e9 }]) assert.strictEqual(from(full(bad)).file, null);
  (async () => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zu-')), 'updates');
    let asked = 0;
    const give = (b) => async () => { asked += 1; return new Response(b); };
    const got = from(full());
    const file = await download(give(body), got, dir);
    assert.ok(file && right(file, sha));
    await download(give(body), got, dir);
    assert.strictEqual(asked, 1, 'a good download is not fetched twice');
    fs.appendFileSync(file, 'x');
    assert.ok(!right(file, sha), 'a changed file is noticed');
    for (const b of [crypto.randomBytes(body.length), body.subarray(0, 1000), Buffer.concat([body, body])]) { assert.strictEqual(await download(give(b), got, dir), null); assert.deepStrictEqual(fs.readdirSync(dir), []); }
    assert.strictEqual(await download(async () => { throw new Error('offline'); }, got, dir), null);
    const { look } = require('../src/update');
    await assert.rejects(look(async () => { throw new Error('net::ERR_INTERNET_DISCONNECTED'); }, '1.0.1', 'a/b'), /could not be reached/);
    await assert.rejects(look(async () => net.fetch('x'), '1.0.1', 'a/b'), /check broke/); // eslint-disable-line no-undef
    await assert.rejects(look(async () => new Response('{}', { status: 403 }), '1.0.1', 'a/b'), /busy/);
    assert.strictEqual(await look(async () => new Response('[]'), '1.0.1', 'a/b'), null);
    // 1.0.1 could not update itself, because it used a part of Electron it had not asked for.
    const used = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
    const has = /const \{([^}]+)\} = require\('electron'\)/.exec(used)[1].split(',').map((x) => x.trim());
    for (const n of ['app', 'net', 'session', 'shell', 'screen', 'dialog', 'clipboard', 'protocol', 'nativeTheme', 'nativeImage', 'safeStorage', 'powerMonitor', 'webContents', 'desktopCapturer', 'components']) assert.ok(has.includes(n) || !new RegExp(`(?<![\\w.$'])${n}\\.\\w+\\(`).test(used.replace(/\/\/.*$/gm, '')), `main.js uses ${n} without asking for it`);
    const eng = require('../tools/engine');
    assert.strictEqual(eng.best(['a refs/tags/v45.2.1+wvcus', 'a refs/tags/v46.0.0-alpha.7+wvcus', 'a refs/tags/v45.10.0+wvcus', 'a refs/tags/v45.9.0+wvcus']), '45.10.0+wvcus');
    assert.strictEqual(eng.sumOf('abc *electron-v45.5.0+wvcus-win32-x64.zip\nx *y', '45.5.0+wvcus'), 'abc');
    fs.rmSync(path.dirname(dir), { recursive: true, force: true });
    console.log('update tests pass');
  })().catch((e) => { console.error(e); process.exit(1); });
}

// Scam list and saved passwords.
(async () => {
  const scam = require('../src/scam');
  scam.use(await scam.digest('evil-bank.top\nwww.steal.example\nsites.google.com\nbad line here\n', 'https://sites.google.com/view/fake-dbs\nhttp://good.example/login.php?a=1\nhttps://good.example/\n'));
  assert.strictEqual(scam.check('https://evil-bank.top/any'), 'site');
  assert.strictEqual(scam.check('http://WWW.Evil-Bank.top.:80/'), 'site');
  assert.strictEqual(scam.check('https://steal.example/x'), 'site');
  assert.strictEqual(scam.check('https://notevil-bank.top/'), null);
  assert.strictEqual(scam.check('https://sites.google.com/view/mine'), null, 'a shared host is never blocked whole');
  assert.strictEqual(scam.check('https://sites.google.com/view/fake-dbs'), 'page');
  assert.strictEqual(scam.check('https://good.example/'), null, 'the front page of a site is not blocked by a link');
  assert.strictEqual(scam.check('https://good.example/login.php?a=1#x'), 'page');
  assert.strictEqual(scam.check('file:///C:/evil-bank.top'), null);
  assert.strictEqual(scam.check('https://testsafebrowsing.appspot.com/s/phishing.html'), 'test');
  assert.strictEqual(scam.check('https://testsafebrowsing.appspot.com/'), null);
  const answer = (t, ok = true) => ({ ok, status: ok ? 200 : 500, headers: { get: () => null }, text: async () => t });
  const good = scam.state().count;
  await assert.rejects(scam.update(async () => answer('<html>'), 9e15));
  await assert.rejects(scam.update(async (u) => answer(/manifest/.test(u) ? u.split('/').pop().replace('.manifest', '1') : 'a.example'), 9e15), /too short/);
  assert.strictEqual(scam.state().count, good, 'a broken list never replaces a good one');
  assert.strictEqual(await scam.update(async (u) => answer(/manifest/.test(u) ? u.split('/').pop().replace('.manifest', '1') : 'new-scam.example'), 9e15, 1), true);
  assert.strictEqual(scam.check('https://new-scam.example/'), 'site');
  console.log('scam list tests pass');

  const { make, originOf, fromCsv } = require('../src/vault');
  const disk = {}; let when = 0;
  const mk = (safe = {}) => make({ now: () => when, store: { load: (n, d) => (disk[n] ? JSON.parse(disk[n]) : d), save: (n, d) => { disk[n] = JSON.stringify(d); } }, safe: { isEncryptionAvailable: () => true, encryptString: (x) => Buffer.from(`W${x}`), decryptString: (b) => { const x = b.toString(); if (x[0] !== 'W') throw new Error('no'); return x.slice(1); }, ...safe } });
  assert.strictEqual(originOf('http://bank.example/'), null, 'no saving on pages that are not secure');
  assert.strictEqual(originOf('https://a.example:8443/x'), 'https://a.example:8443');
  let v = mk();
  v.save('https://a.example/login', 'lester', 'hunter2-secret'); v.save('https://b.example', 'x', 'other');
  assert(!/hunter2|lester|a\.example/.test(disk.passwords), 'nothing readable in the file');
  v = mk();
  const [a] = v.forSite('https://a.example');
  assert.strictEqual(a.pass, undefined, 'lists never hold passwords');
  assert.strictEqual(v.secret(a.id, 'https://a.example').pass, 'hunter2-secret');
  assert.strictEqual(v.secret(a.id, 'https://a.example.evil.top'), null, 'a login only goes to its own site');
  assert.strictEqual(v.secret(a.id, 'https://sub.a.example'), null);
  assert.deepStrictEqual([v.state('https://a.example', 'lester', 'hunter2-secret'), v.state('https://a.example', 'lester', 'z'), v.state('https://a.example', 'q', 'z')], ['same', 'changed', 'new']);
  await assert.rejects(v.setMaster('short'));
  await v.setMaster('correct horse');
  v = mk();
  assert.strictEqual(v.isLocked(), true);
  assert.throws(() => v.list(), /Unlock/);
  assert.strictEqual(await v.unlock('wrong horse'), false);
  assert.strictEqual(v.isLocked(), true);
  assert.strictEqual(await v.unlock('correct horse'), true);
  assert.strictEqual(v.list().length, 2);
  when += 11 * 60e3;
  assert.strictEqual(v.isLocked(), true, 'locks again by itself');
  await v.unlock('correct horse'); v.dropMaster(); v = mk();
  assert.strictEqual(v.secret(v.forSite('https://a.example')[0].id).pass, 'hunter2-secret');
  const kept = disk.passwords;
  const other = mk({ decryptString: () => { throw new Error('other account'); } });
  assert.throws(() => other.save('https://c.example', 'u', 'p'), /Windows/);
  assert.strictEqual(disk.passwords, kept, 'a vault that will not open is never written over');
  assert.deepStrictEqual(fromCsv('\uFEFFname,url,username,password,note\r\nx,https://a.example/,me,"p,""q""\nz",\r\ny,android://x,u,p,\r\n').map((r) => r.pass), ['p,"q"\nz', 'p']);
  assert.strictEqual(v.addAll([{ url: 'https://d.example/', user: 'u', pass: 'p' }, { url: 'android://x', user: 'u', pass: 'p' }]), 1);
  assert.strictEqual(fromCsv('hello'), null);
  console.log('password tests pass');
})().catch((e) => { console.error(e); process.exit(1); });
