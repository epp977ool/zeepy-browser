// Zeepy Browser 1.0, by Zeepy
// Send pictures and files along with a question. Pictures can go to a search by picture. Anything
// can go to the chosen AI, where it is put in the page's own file box. Nothing is ever sent by itself.
const dark = require('./dark');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { nativeImage } = require('electron');

const HOME = { google: 'https://www.google.com/search?udm=50', bing: 'https://copilot.microsoft.com/', brave: 'https://search.brave.com/ask', duck: 'https://duck.ai/', duckclaude: 'https://duck.ai/', chatgpt: 'https://chatgpt.com/', claude: 'https://claude.ai/new', perplexity: 'https://www.perplexity.ai/', grok: 'https://grok.com/', gemini: 'https://gemini.google.com/app', copilot: 'https://copilot.microsoft.com/', deepseek: 'https://chat.deepseek.com/' };
const PIC = /\.(png|jpe?g|gif|webp|bmp|avif)$/i;
const picEngine = (engine) => (engine === 'bing' ? 'Bing' : 'Google Lens');

// Pasted pictures have no file of their own, so they get one until Zeepy closes.
let dir = null;
function keep(name, bytes) {
  if (!dir) dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pane-ask-'));
  const file = path.join(dir, `${crypto.randomUUID().slice(0, 8)}-${String(name).replace(/[^\w. -]/g, '').slice(-60) || 'picture.png'}`);
  fs.writeFileSync(file, Buffer.from(bytes), { flag: 'wx' });
  return file;
}
const tidy = () => { if (dir) try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* the system clears it later */ } };

// The request that opens a picture search. Big pictures are made smaller first.
function picture(engine, file) {
  let img = nativeImage.createFromPath(file);
  let bytes; let type = 'image/jpeg';
  if (img.isEmpty()) { bytes = fs.readFileSync(file); type = { '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.png': 'image/png' }[path.extname(file).toLowerCase()] || type; if (bytes.length > 12e6) throw new Error('That picture is too big. Use one under 12 MB.'); } else {
    const { width, height } = img.getSize();
    if (Math.max(width, height) > 1200) img = img.resize(width > height ? { width: 1200 } : { height: 1200 });
    bytes = img.toJPEG(88);
  }
  const line = `----pane${crypto.randomBytes(12).toString('hex')}`;
  const field = (name, value) => Buffer.from(`--${line}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);
  const end = Buffer.from(`--${line}--\r\n`);
  const body = engine === 'bing' ? Buffer.concat([field('imgurl', ''), field('cbir', 'sbi'), field('imageBin', bytes.toString('base64')), end])
    : Buffer.concat([Buffer.from(`--${line}\r\nContent-Disposition: form-data; name="encoded_image"; filename="picture.${type.split('/')[1]}"\r\nContent-Type: ${type}\r\n\r\n`), bytes, Buffer.from('\r\n'), end]);
  return { url: engine === 'bing' ? 'https://www.bing.com/images/search?view=detailv2&iss=sbiupload&FORM=SBIHMP' : `https://lens.google.com/v3/upload?ep=ccm&st=${Date.now()}`,
    options: { postData: [{ type: 'rawData', bytes: body }], extraHeaders: `Content-Type: multipart/form-data; boundary=${line}\n` } };
}

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const site = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// Whether a page's file box takes a file, going by the list the page gives for it.
const MIME = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', tsv: 'text/tab-separated-values', html: 'text/html', json: 'application/json', rtf: 'application/rtf', xml: 'text/xml', epub: 'application/epub+zip', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif', py: 'text/x-python', js: 'text/javascript' };
function takes(accept, file) {
  const list = String(accept || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
  if (!list.length) return true;
  const end = path.extname(file).toLowerCase();
  const type = MIME[end.slice(1)] || '';
  return list.some((x) => x === '*' || x === '*/*' || x === end || (type && (x === type || (x.endsWith('/*') && type.startsWith(x.slice(0, -1))))));
}
// Drop files on the page's text box. It only counts if the page takes the drop.
async function drop(wc, files) {
  const at = await wc.executeJavaScript(`(()=>{const a=[...document.querySelectorAll('textarea,[contenteditable=true],[contenteditable=plaintext-only],[role=textbox]')].map(n=>n.getBoundingClientRect()).filter(r=>r.width*r.height>400).sort((x,y)=>y.width*y.height-x.width*x.height)[0];if(!a)return null;window.__took=false;addEventListener('drop',(e)=>setTimeout(()=>{window.__took=e.defaultPrevented}),{capture:true,once:true});return [a.x+a.width/2,a.y+a.height/2]})()`);
  if (!at) return false;
  const send = (type) => wc.debugger.sendCommand('Input.dispatchDragEvent', { type, x: at[0], y: at[1], data: { items: [], files, dragOperationsMask: 1 } });
  await send('dragEnter'); await send('dragOver');
  // A page that does not want files would open them itself, so stop there.
  await wc.executeJavaScript('window.__wants=new Promise((r)=>{addEventListener("dragover",(e)=>setTimeout(()=>r(e.defaultPrevented)),{capture:true,once:true});setTimeout(()=>r(false),800)});0');
  await send('dragOver');
  const wants = await wc.executeJavaScript('window.__wants');
  if (!wants) { await send('dragCancel'); return false; }
  await send('drop');
  await wait(300);
  return wc.executeJavaScript('window.__took').catch(() => false);
}
// Wait for the AI's page, put the files in its file box and the question in its text box.
// Only on that AI's own address, so a sign-in page or a redirect never gets the files.
async function attach(wc, home, files, text, tries = 40) {
  const host = site(home);
  for (let i = 0; i < tries; i++) {
    await wait(500);
    if (wc.isDestroyed()) return 'gone';
    if (site(wc.getURL()) !== host || wc.isLoadingMainFrame()) continue;
    let mine = false;
    let done = false;
    let refused = false;
    try {
      if (!(dark.isMine(wc) && wc.debugger.isAttached())) {
        if (wc.debugger.isAttached() || wc.isDevToolsOpened()) return 'no';
        wc.debugger.attach('1.3'); mine = true;
      }
      const { root } = await wc.debugger.sendCommand('DOM.getDocument', { depth: 0 });
      const { nodeIds } = await wc.debugger.sendCommand('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'input[type=file]:not([disabled])' });
      const pics = files.every((f) => PIC.test(f));
      const box = [];
      for (const id of nodeIds) {
        const { attributes: a } = await wc.debugger.sendCommand('DOM.getAttributes', { nodeId: id });
        const at = (k) => { const n = a.indexOf(k); return n % 2 === 0 && n >= 0 ? a[n + 1] : null; };
        const accept = at('accept') || '';
        if (!files.every((f) => takes(accept, f))) { refused = true; continue; }
        const only = accept && accept.split(',').every((x) => /image|\.(png|jpe?g|gif|webp)/i.test(x));
        if (at('webkitdirectory') !== null || (only && !pics) || (files.length > 1 && at('multiple') === null)) continue;
        box.push([only ? 1 : 2, id]);
      }
      box.sort((x, y) => y[0] - x[0]);
      if (box.length && site(wc.getURL()) === host) { await wc.debugger.sendCommand('DOM.setFileInputFiles', { nodeId: box[0][1], files }); done = true; }
      // No box to be found after a few looks: drop the files on the page instead, as you would by hand.
      else if (!refused && i >= 8 && i % 4 === 0 && site(wc.getURL()) === host) done = await drop(wc, files);
      else if (refused && i >= 10) return 'type';
    } catch { /* the page is still changing, so look again */ } finally { if (mine) try { wc.debugger.detach(); } catch { /* already gone */ } }
    if (!done) continue;
    if (text) {
      await wait(400);
      const ready = await wc.executeJavaScript(`(()=>{const v=(n)=>{const r=n.getBoundingClientRect();return r.width*r.height};const a=[...document.querySelectorAll('textarea,[contenteditable=true],[contenteditable=plaintext-only],[role=textbox]')].filter(n=>v(n)>400).sort((x,y)=>v(y)-v(x))[0];if(!a)return false;a.focus();return true})()`, true).catch(() => false);
      if (ready && site(wc.getURL()) === host) await wc.insertText(text);
    }
    return 'ok';
  }
  return 'no';
}
// For AIs that take no question from the address: type it in their box and press Enter, on their own
// address only. Asking is what the person just clicked, so this one is sent.
async function ask(wc, home, text, tries = 30) {
  const host = site(home);
  const box = `(()=>{const v=(n)=>{const r=n.getBoundingClientRect();return r.width*r.height};const a=[...document.querySelectorAll('textarea,[contenteditable=true],[contenteditable=plaintext-only],[role=textbox]')].filter(n=>v(n)>400&&!n.disabled&&!n.readOnly).sort((x,y)=>v(y)-v(x))[0];if(!a)return null;a.focus();return (a.value??a.innerText).trim()})()`;
  for (let i = 0; i < tries; i++) {
    await wait(500);
    if (wc.isDestroyed()) return 'gone';
    if (site(wc.getURL()) !== host || wc.isLoadingMainFrame()) continue;
    try {
      if (await wc.executeJavaScript(box) !== '') continue;
      await wait(300);
      await wc.insertText(text);
      await wait(400);
      if (site(wc.getURL()) !== host || !await wc.executeJavaScript(box)) continue;
      for (const type of ['keyDown', 'char', 'keyUp']) wc.sendInputEvent({ type, keyCode: type === 'char' ? '\r' : 'Enter' });
      return 'ok';
    } catch { /* still changing */ }
  }
  return 'no';
}
module.exports = { ask, takes, HOME, PIC, picEngine, keep, tidy, picture, attach };
