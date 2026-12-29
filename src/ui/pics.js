// Zeepy Browser 1.0, by Zeepy
'use strict';
// Turns a checked picture into a small new one. It is drawn again from scratch, so nothing of
// the original file is kept. A GIF becomes a strip of up to 24 frames.
function shrink(n, fn, size) {
  const c = el('canvas', { width: size, height: size * n });
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  fn(g);
  return c.toDataURL('image/webp', 0.82);
}
const fit = (g, img, w, h, size) => { const k = Math.min(size / w, size / h); g.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k); };
function kind(b) {
  const t = (from, s) => String.fromCharCode(...b.slice(from, from + s.length)) === s;
  if (t(0, 'GIF8')) return 'image/gif';
  if (t(1, 'PNG')) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (t(0, 'RIFF') && t(8, 'WEBP')) return 'image/webp';
  if (t(4, 'ftypavi')) return 'image/avif';
  if (t(0, 'BM')) return 'image/bmp';
  return null;
}
async function toPicture(bytes, type, size) {
  if (type !== 'image/bmp' && window.ImageDecoder && await ImageDecoder.isTypeSupported(type)) {
    const dec = new ImageDecoder({ data: bytes, type });
    await dec.tracks.ready; await dec.completed;
    const count = Math.min(dec.tracks.selectedTrack ? dec.tracks.selectedTrack.frameCount : 1, 400);
    if (count > 1) {
      const all = [];
      let ms = 0;
      // Frames are spread evenly over the time the animation takes.
      const small = Math.min(size, 96);
      for (let i = 0; i < count; i++) {
        const { image } = await dec.decode({ frameIndex: i });
        const k = el('canvas', { width: small, height: small });
        const g = k.getContext('2d');
        g.imageSmoothingQuality = 'high';
        fit(g, image, image.displayWidth, image.displayHeight, small);
        all.push([k, ms]);
        ms += Math.max(20, (image.duration || 100000) / 1000);
        image.close();
      }
      dec.close();
      const n = Math.min(24, count);
      const src = shrink(n, (g) => { for (let i = 0; i < n; i++) { const at = ms * i / n; let f = all[0]; for (const x of all) if (x[1] <= at + 0.5) f = x; g.drawImage(f[0], 0, i * small); } }, small);
      return { src, n, ms };
    }
    dec.close();
  }
  const img = await createImageBitmap(new Blob([bytes], { type }));
  return { src: shrink(1, (g) => fit(g, img, img.width, img.height, size), size) };
}
