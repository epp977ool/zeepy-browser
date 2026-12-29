// Zeepy Browser 1.0, by Zeepy
// Effects around the mouse. Nothing is drawn, and no canvas exists, while the mouse is still.
window.paneCursor = (cfg) => {
  if (window.paneCursorOff) window.paneCursorOff();
  window.paneCursorOff = null;
  if (!cfg) return;
  const lite = cfg.lite;
  const size = cfg.size;
  let host = null; let canvas = null; let c = null; let id = 0; let last = 0; let idle = 0;
  let x = 0; let y = 0; let gx = 0; let gy = 0; let on = 0; let hue = 0; let owed = 0;
  let bits = []; let line = []; let box = null;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = rgb(cfg.c1); const B = rgb(cfg.c2);
  // Between the two colours, or right through the rainbow.
  const colour = (k, a) => (cfg.rainbow ? `hsla(${(hue + k * 90) % 360},95%,62%,${a})` : `rgba(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join()},${a})`);
  const most = lite ? 40 : 140;
  const fit = () => { if (!canvas) return; const d = lite ? 1 : Math.min(2, devicePixelRatio || 1); canvas.width = innerWidth * d; canvas.height = innerHeight * d; c.setTransform(d, 0, 0, d, 0, 0); };
  function open() {
    if (host || !document.documentElement) return;
    host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'width:100%;height:100%;display:block';
    host.attachShadow({ mode: 'closed' }).append(canvas);
    c = canvas.getContext('2d');
    document.documentElement.append(host);
    fit();
  }
  function shut() { cancelAnimationFrame(id); id = 0; if (host) host.remove(); host = canvas = c = null; box = null; }
  const rnd = (n) => (Math.random() - 0.5) * n;
  function bit(px, py, wild) {
    if (bits.length >= most) return;
    const k = Math.random();
    const b = { x: px + rnd(6), y: py + rnd(6), k, t: 0, life: 0.5 + Math.random() * 0.6, r: (2 + Math.random() * 4) * size, vx: rnd(wild ? 260 : 50), vy: rnd(wild ? 260 : 50), a: Math.random() * 6 };
    if (cfg.kind === 'sparkles') b.vy += wild ? 0 : 40;
    if (cfg.kind === 'bubbles') { b.vy -= 60; b.r *= 1.6; b.life += 0.5; }
    if (cfg.kind === 'fire') { b.vy -= 90; b.r *= 2.4; b.life *= 0.7; }
    if (cfg.kind === 'hearts') { b.vy -= 45; b.r *= 1.7; b.life += 0.3; }
    if (cfg.kind === 'snow') { b.vy = 45 + Math.random() * 40; b.vx = rnd(30); b.life += 0.8; }
    bits.push(b);
  }
  const DUST = ['sparkles', 'bubbles', 'fire', 'hearts', 'snow'].includes(cfg.kind);
  function shape(b, fade) {
    const r = b.r;
    c.fillStyle = c.strokeStyle = colour(b.k, fade);
    c.beginPath();
    if (cfg.kind === 'bubbles') { c.lineWidth = 1.4 * size; c.arc(b.x, b.y, r, 0, 7); c.stroke(); return; }
    if (cfg.kind === 'fire') { c.arc(b.x, b.y, r * (1 - b.t / b.life * 0.8), 0, 7); c.fill(); return; }
    if (cfg.kind === 'hearts') { c.moveTo(b.x, b.y + r); c.bezierCurveTo(b.x - r * 2, b.y - r * 0.4, b.x - r * 0.8, b.y - r * 1.6, b.x, b.y - r * 0.5); c.bezierCurveTo(b.x + r * 0.8, b.y - r * 1.6, b.x + r * 2, b.y - r * 0.4, b.x, b.y + r); c.fill(); return; }
    if (cfg.kind === 'snow') { c.arc(b.x, b.y, r * 0.6, 0, 7); c.fill(); return; }
    // A four-pointed star. Clicks use it for the effects that have no pieces of their own.
    const s = r * (0.7 + Math.sin(b.t * 14 + b.a) * 0.4);
    c.moveTo(b.x, b.y - s * 1.7); c.quadraticCurveTo(b.x, b.y, b.x + s * 1.7, b.y); c.quadraticCurveTo(b.x, b.y, b.x, b.y + s * 1.7); c.quadraticCurveTo(b.x, b.y, b.x - s * 1.7, b.y); c.quadraticCurveTo(b.x, b.y, b.x, b.y - s * 1.7); c.fill();
  }
  function frame(now) {
    id = requestAnimationFrame(frame);
    if (lite && now - last < 30) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (!c) return;
    // Only the part drawn last time is wiped, which keeps big screens cheap.
    if (box) c.clearRect(box[0], box[1], box[2], box[3]);
    let l = 1e9; let t = 1e9; let r = -1e9; let m = -1e9;
    const mark = (px, py, pad) => { l = Math.min(l, px - pad); t = Math.min(t, py - pad); r = Math.max(r, px + pad); m = Math.max(m, py + pad); };
    hue = (hue + dt * 120) % 360;
    let busy = false;
    const still = now - on;
    const near = Math.max(0, 1 - Math.max(0, still - 500) / 400);
    if (cfg.kind === 'trail') {
      line = line.filter((p) => now - p[2] < 380);
      c.lineCap = 'round';
      for (let i = 1; i < line.length; i++) { const k = 1 - (now - line[i][2]) / 380; c.strokeStyle = colour(1 - k, k); c.lineWidth = Math.max(0.5, 9 * size * k); c.beginPath(); c.moveTo(line[i - 1][0], line[i - 1][1]); c.lineTo(line[i][0], line[i][1]); c.stroke(); mark(line[i][0], line[i][1], 12 * size); mark(line[i - 1][0], line[i - 1][1], 12 * size); }
      busy = line.length > 0;
    }
    if (cfg.kind === 'glow' || cfg.kind === 'ring') {
      const f = 1 - Math.exp(-dt * (cfg.kind === 'glow' ? 14 : 18));
      gx += (x - gx) * f; gy += (y - gy) * f;
      if (near > 0) {
        busy = true;
        if (cfg.kind === 'glow') { const R = 60 * size; const g = c.createRadialGradient(gx, gy, 0, gx, gy, R); g.addColorStop(0, colour(0, 0.5 * near)); g.addColorStop(0.5, colour(1, 0.2 * near)); g.addColorStop(1, colour(1, 0)); c.fillStyle = g; c.fillRect(gx - R, gy - R, R * 2, R * 2); mark(gx, gy, R + 2); } else { const R = 17 * size; c.lineWidth = 2.5 * size; const g = c.createLinearGradient(gx - R, gy - R, gx + R, gy + R); g.addColorStop(0, colour(0, near)); g.addColorStop(1, colour(1, near)); c.strokeStyle = g; c.beginPath(); c.arc(gx, gy, R, 0, 7); c.stroke(); mark(gx, gy, R + 5 * size); }
      }
    }
    bits = bits.filter((b) => (b.t += dt) < b.life);
    for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - dt * 2; shape(b, Math.min(1, (1 - b.t / b.life) * 1.5)); mark(b.x, b.y, b.r * 2.4 + 3); }
    box = r > l ? [l - 1, t - 1, r - l + 2, m - t + 2] : null;
    if (bits.length) busy = true;
    if (busy) idle = 0; else if (++idle > 20) shut();
  }
  function start() { if (!host) open(); if (!id && host) { last = performance.now(); id = requestAnimationFrame(frame); } }
  const move = (e) => {
    if (e.pointerType === 'touch' || document.fullscreenElement) return;
    const far = on ? Math.hypot(e.clientX - x, e.clientY - y) : 0;
    x = e.clientX; y = e.clientY;
    if (!id) { gx = x; gy = y; line = []; }
    on = performance.now();
    if (cfg.kind === 'trail') { line.push([x, y, on]); if (line.length > 60) line.shift(); }
    if (DUST) { owed += Math.min(4, far / (lite ? 26 : 11)); while (owed >= 1) { owed--; bit(x, y); } }
    start();
  };
  const down = (e) => { if (!cfg.click || document.fullscreenElement) return; for (let i = 0; i < (lite ? 7 : 16); i++) bit(e.clientX, e.clientY, true); start(); };
  const o = { capture: true, passive: true };
  addEventListener('pointermove', move, o); addEventListener('pointerdown', down, o); addEventListener('resize', fit);
  window.paneCursorOff = () => { removeEventListener('pointermove', move, o); removeEventListener('pointerdown', down, o); removeEventListener('resize', fit); shut(); };
};
