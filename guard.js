// Zeepy Browser 1.0, by Zeepy
// Checks downloads before they can be opened. The SHA-256 is worked out here and looked up in two
// free databases that need no key, and Microsoft Defender scans the file on this PC.
// VirusTotal is extra, for people who add a key. Only the hash is ever sent, never the file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { net, safeStorage } = require('electron');
const store = require('./store');

// Kinds of file that can run something on the computer when opened.
const RISKY = { exe: 'program', msi: 'installer', msix: 'installer', appx: 'installer', bat: 'script', cmd: 'script', ps1: 'script', psm1: 'script', vbs: 'script', vbe: 'script', js: 'script', jse: 'script', wsf: 'script', wsh: 'script', hta: 'script', py: 'script', sh: 'script',
  scr: 'program', com: 'program', pif: 'program', cpl: 'program', dll: 'program part', sys: 'driver', jar: 'Java program', apk: 'Android app', reg: 'registry change', inf: 'driver setup', lnk: 'shortcut', url: 'shortcut', scf: 'shortcut', chm: 'help file that can run code', iso: 'disc image', img: 'disc image', vhd: 'disk image', vhdx: 'disk image',
  docm: 'document with macros', xlsm: 'sheet with macros', pptm: 'slides with macros', xll: 'Excel add-in', dmg: 'Mac installer', pkg: 'installer', deb: 'installer', rpm: 'installer', appimage: 'program', crx: 'browser extension', zip: 'archive', rar: 'archive', '7z': 'archive', cab: 'archive', gz: 'archive', tar: 'archive' };
const kindOf = (name) => RISKY[path.extname(name).slice(1).toLowerCase()] || null;

// Take out characters used to disguise a name, such as ones that reverse the text.
const cleanName = (n) => path.basename(String(n || 'download')).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/g, '').replace(/[. ]+$/, '').slice(0, 180) || 'download';
// "invoice.pdf.exe" pretends to be a PDF.
const disguised = (n) => /\.(pdf|docx?|xlsx?|pptx?|txt|jpe?g|png|gif|mp[34]|zip)\s*\.[a-z0-9]{2,5}$/i.test(n) && !!kindOf(n);

// What a file really is, going by its bytes. The name can say anything.
function sniff(b) {
  const at = (i, s) => b.length >= i + s.length && b.toString('latin1', i, i + s.length) === s;
  if (at(0, 'MZ')) return 'program';
  if (at(0, '\x7fELF')) return 'Linux program';
  if (at(0, 'GIF87a') || at(0, 'GIF89a')) return 'gif';
  if (at(0, '\x89PNG\r\n')) return 'png';
  if (at(0, '\xff\xd8\xff')) return 'jpg';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'webp';
  if (at(4, 'ftypavi')) return 'avif';
  if (at(4, 'ftyp')) return 'mp4';
  if (at(0, '\x1a\x45\xdf\xa3')) return 'webm';
  if (at(0, 'BM') && b.length > 14 && b.readUInt32LE(6) === 0) return 'bmp';
  if (at(0, 'PK\x03\x04') || at(0, 'Rar!') || at(0, '7z\xbc\xaf')) return 'archive';
  if (at(0, '%PDF')) return 'pdf';
  return null;
}
const PICTURE = ['gif', 'png', 'jpg', 'webp', 'avif', 'bmp'];
const FILM = ['mp4', 'webm'];
// SHA-256 and a look at the contents in one read, so big videos are not loaded whole.
const STUB = Buffer.from('This program cannot be run in DOS mode');
function inspect(file) {
  return new Promise((done, fail) => {
    const h = crypto.createHash('sha256');
    let head = null;
    let tail = Buffer.alloc(0);
    let inside = false;
    fs.createReadStream(file, { highWaterMark: 1 << 20 }).on('data', (d) => {
      h.update(d);
      if (!head) head = Buffer.from(d.subarray(0, 64));
      if (!inside) { inside = Buffer.concat([tail, d]).includes(STUB); tail = Buffer.from(d.subarray(-STUB.length)); }
    }).on('end', () => done({ sha: h.digest('hex'), type: sniff(head || Buffer.alloc(0)), program: inside })).on('error', fail);
  });
}
// A program that calls itself a picture, document, song or video.
function faking(name, type) {
  return /program/.test(type || '') && /^\.(pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|gif|webp|avif|bmp|svg|mp[34]|m4[av]|mov|webm|mkv|avi|wav|ogg|zip|rar|7z|html?|json)$/i.test(path.extname(name));
}

function hash(file) {
  return new Promise((done, fail) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => done(h.digest('hex'))).on('error', fail);
  });
}

function setKey(key) {
  const k = String(key || '').trim();
  if (!k) { store.save('virustotal', {}); return true; }
  if (!/^[a-f0-9]{64}$/i.test(k)) return false;
  if (!safeStorage.isEncryptionAvailable()) throw new Error('This PC cannot store the key safely, so Zeepy did not save it');
  store.save('virustotal', { key: safeStorage.encryptString(k).toString('base64') });
  memo = k;
  return true;
}
let memo;
function getKey() {
  if (memo) return memo;
  try { const { key } = store.load('virustotal', {}); memo = key ? safeStorage.decryptString(Buffer.from(key, 'base64')) : ''; } catch { memo = ''; }
  return memo;
}
const forgetKey = () => { memo = ''; store.save('virustotal', {}); };

// { state: 'clean' | 'bad' | 'unknown' | 'nokey' | 'error', bad, total, why }
async function lookUp(sha) {
  const key = getKey();
  if (!key) return { state: 'nokey' };
  try {
    const r = await net.fetch(`https://www.virustotal.com/api/v3/files/${sha}`, { headers: { 'x-apikey': key }, credentials: 'omit', signal: AbortSignal.timeout(15000) });
    if (r.status === 404) return { state: 'unknown' };
    if (r.status === 401 || r.status === 403) return { state: 'error', why: 'VirusTotal did not accept your key' };
    if (r.status === 429) return { state: 'error', why: 'VirusTotal is over its free limit, 4 checks a minute' };
    if (!r.ok) return { state: 'error', why: `VirusTotal answered ${r.status}` };
    const s = (await r.json()).data.attributes.last_analysis_stats;
    const bad = (s.malicious || 0) + (s.suspicious || 0);
    const total = bad + (s.harmless || 0) + (s.undetected || 0);
    if (!total) return { state: 'unknown' };
    return { state: bad ? 'bad' : 'clean', bad, total };
  } catch { return { state: 'error', why: 'Could not reach VirusTotal' }; }
}

// Tell Windows the file came from the internet, so SmartScreen checks it too.
function markFromWeb(file) {
  if (process.platform !== 'win32') return;
  try { fs.writeFileSync(`${file}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n'); } catch { /* the drive does not support it */ }
}

// Commands that fake "prove you are human" pages put on the clipboard for people to paste into Windows.
const TRAP = /\b(powershell|pwsh|mshta|rundll32|regsvr32|certutil|bitsadmin|msiexec|wscript|cscript|cmd(\.exe)?\s*\/[ck])\b[\s\S]*(https?:|\\\\|-e(nc|ncodedcommand)?\s|\biex\b|invoke-|hidden|frombase64)/i;
const isTrap = (text) => TRAP.test(String(text).slice(0, 5000));

// Programs that hand control of the PC to someone else. Fine when you want one, and a favourite of phone scammers.
const remote = (n) => !!kindOf(n) && /any\s?desk|team\s?viewer|rust\s?desk|ultra\s?viewer|supremo|screen\s?connect|connectwise|logmein|gotoassist|ammyy|aeroadmin|splashtop|atera|remote\s?utilities|dwservice|dwagent|quasar|(tight|ultra|real|tiger)?vnc|netsupport|action1|hopto\s?desk|zoho\s?assist|chrome\s?remote/i.test(n);

// Swappable, so the checks can be tested without Windows or the internet.
const tools = {
  dns: (name) => { const r = new (require('dns').promises.Resolver)({ timeout: 4000, tries: 2 }); return r.resolve4(name); },
  get: (url) => net.fetch(url, { headers: { accept: 'application/json' }, credentials: 'omit', signal: AbortSignal.timeout(9000) }),
  defender: () => {
    if (process.platform !== 'win32') return null;
    const base = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows Defender', 'Platform');
    let found = [];
    try { found = fs.readdirSync(base).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map((v) => path.join(base, v, 'MpCmdRun.exe')); } catch { /* older layout */ }
    found.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Windows Defender', 'MpCmdRun.exe'));
    return found.find((f) => fs.existsSync(f)) || null;
  },
};

// Team Cymru's list of known malware. A long hash is split in two to fit in a DNS name.
// 127.0.0.2 means malware, and no such name means it is not on the list.
async function cymru(sha) {
  try { return (await tools.dns(`${sha.slice(0, 32)}.${sha.slice(32)}.hash.cymru.com`)).includes('127.0.0.2') ? 'bad' : 'error'; } catch (e) { return ['ENOTFOUND', 'ENODATA'].includes(e.code) ? 'unlisted' : 'error'; }
}
// CIRCL's list of known files, such as Windows parts and common software. Trust runs 0 to 100, 50 is no opinion.
async function circl(sha) {
  try {
    const r = await tools.get(`https://hashlookup.circl.lu/lookup/sha256/${sha.toUpperCase()}`);
    if (r.status === 404) return { state: 'unlisted' };
    if (!r.ok) return { state: 'error' };
    const d = await r.json();
    if (d.KnownMalicious && String(d.KnownMalicious).length) return { state: 'bad' };
    const trust = Number(d['hashlookup:trust']);
    const name = String((d.ProductCode && d.ProductCode.ProductName) || d.FileName || '').split(/[\\/]/).pop().slice(0, 60);
    return { state: trust > 50 ? 'known' : 'unlisted', name };
  } catch { return { state: 'error' }; }
}
// One scan at a time: Defender fails when several are started together.
let turn = Promise.resolve();
function defender(file) {
  const exe = tools.defender();
  if (!exe) return Promise.resolve('error');
  const job = turn.then(() => new Promise((done) => {
    require('child_process').execFile(exe, ['-Scan', '-ScanType', '3', '-File', file, '-DisableRemediation'], { timeout: 120000, windowsHide: true, maxBuffer: 4e6 }, (err, stdout) => {
      const code = err ? err.code : 0;
      // 2 stands for a threat and also for a failed scan. A failed one prints an error number.
      done(code === 0 ? 'clean' : code === 2 && !/hr\s*=\s*0x/i.test(stdout) ? 'bad' : 'error');
    });
  }));
  turn = job.catch(() => {});
  return job;
}
// All checks together: what they found, in words, and one answer.
async function verify(file, sha) {
  const [mal, known, scan, vt] = await Promise.all([cymru(sha), circl(sha), defender(file), lookUp(sha)]);
  const bad = [];
  const good = [];
  if (vt.state === 'bad') bad.push(`${vt.bad} of ${vt.total} VirusTotal scanners say it is harmful`);
  if (mal === 'bad') bad.push('Its SHA-256 is on Team Cymru\'s malware list');
  if (known.state === 'bad') bad.push('Its SHA-256 is listed as malicious by CIRCL');
  if (scan === 'bad') bad.push('Microsoft Defender found a threat in it');
  if (scan === 'clean') good.push('Microsoft Defender found nothing');
  if (vt.state === 'clean') good.push(`0 of ${vt.total} VirusTotal scanners flagged it`);
  if (known.state === 'known') good.push(known.name ? `Known file: ${known.name}` : 'It is a known file');
  if (mal === 'unlisted') good.push('Not on the known malware list');
  const failed = [mal === 'error' && 'malware list', known.state === 'error' && 'known files list', scan === 'error' && 'Microsoft Defender', vt.state === 'error' && 'VirusTotal'].filter(Boolean);
  return { bad, good, failed, state: bad.length ? 'bad' : vt.state === 'clean' || (known.state === 'known' && scan !== 'error') ? 'clean' : good.length ? 'nothing' : 'unchecked' };
}

// The answer in everyday words. It never promises safety, because no check can.
function plain(v, name) {
  const k = kindOf(name);
  if (v.state === 'bad') return { level: 'bad', title: 'Not safe', text: `Do not open it. Delete it. ${v.bad[0]}.` };
  if (disguised(name)) return { level: 'care', title: 'Do not trust this', text: `It pretends to be another kind of file, but it is a ${k}. Honest files do not do that.` };
  if (remote(name)) return { level: 'care', title: 'Only if you wanted it', text: 'It lets someone else control this PC. If a caller, an email or a pop-up told you to get it, it is a scam.' };
  if (v.state === 'unchecked') return { level: 'care', title: 'Could not be checked', text: 'The checks did not answer. Go online and try again before you open it.' };
  if (v.state === 'clean') return { level: 'ok', title: 'Looks safe', text: 'It is a known file or passed every scanner, and nothing bad was found.' };
  if (k === 'archive') return { level: 'care', title: 'Nothing bad found, but look inside', text: 'It is a folder packed into one file. Check anything inside it before you run it.' };
  if (k) return { level: 'care', title: 'Nothing bad found, but be careful', text: `It is a ${k} that the lists do not know. Open it only if you meant to get it and trust where it came from.` };
  return { level: 'ok', title: 'Looks safe', text: 'Nothing bad was found, and this kind of file does not run programs by itself.' };
}

module.exports = { plain, sniff, inspect, faking, PICTURE, FILM, tools, verify, remote, kindOf, cleanName, disguised, hash, lookUp, setKey, hasKey: () => !!getKey(), forgetKey, markFromWeb, isTrap };
