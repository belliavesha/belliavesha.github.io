/* the burin: a photograph re-engraved in the book's two inks — wavy lines bent by the tone, cross-hatched in the
   shadows, ink-blue on peach. Used by About (the portrait, the piano) and Research (the cities). Needs site.js.

   RV.engraving(canvas, src, options)   loads the photo, engraves it now and again whenever its size changes
   options:
     zoom        < 1 crops tighter                      fx, fy   where the crop sits (0–1)
     tone        gamma (< 1 lighter, > 1 darker)        white    the share of pixels below the paper's white
     local       lifts each pixel against its surroundings (for hazy photos; 0 = off)
     pitch       px between lines                       wave     [height px, length px, phase] of the lines' ripple
     bend        px the lines follow the tone           cross    darkness where the cross-hatching starts
     edge        soft vignette, as a share of the width (0 = none) */
(() => {
'use strict';
const { clamp } = RV;
const INK = [43, 49, 66], PEACH = [231, 196, 166];
const DEF = { zoom: 1, fx: 0.5, fy: 0.5, tone: 1, white: 0.9, local: 0, pitch: 2.5, wave: [4, 34, 0], bend: 6, cross: 0.6, edge: 0 };
const greys = (x, w, h) => { const px = x.getImageData(0, 0, w, h).data, L = new Float32Array(w * h); for (let i = 0, k = 0; k < L.length; i += 4, k++) L[k] = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255; return L; };

// the photo, cover-cropped around its focus, as stretched luminance (0–1) at w × h
function tones(im, w, h, o) {
  const iw = im.naturalWidth, ih = im.naturalHeight, ar = w / h;
  let sw = iw, sh = iw / ar; if (sh > ih) { sh = ih; sw = ih * ar; } sw *= o.zoom; sh *= o.zoom;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
  x.drawImage(im, (iw - sw) * o.fx, (ih - sh) * o.fy, sw, sh, 0, 0, w, h);
  const L = greys(x, w, h), hist = new Uint32Array(256);
  if (o.local) {                                         // push each pixel away from a heavily blurred copy (drawn tiny, then scaled up)
    const b = document.createElement('canvas'); b.width = Math.max(4, Math.round(w / 14)); b.height = Math.max(4, Math.round(h / 14));
    const bx = b.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(c, 0, 0, b.width, b.height);
    x.clearRect(0, 0, w, h); x.drawImage(b, 0, 0, w, h);
    const B = greys(x, w, h); for (let k = 0; k < L.length; k++) L[k] = clamp(L[k] + o.local * (L[k] - B[k]), 0, 1);
  }
  for (let k = 0; k < L.length; k++) hist[L[k] * 255 | 0]++;
  let acc = 0, lo = 0, hi = 255; for (let q = 0; q < 256; q++) { acc += hist[q]; if (acc < L.length * 0.02) lo = q; if (acc < L.length * o.white) hi = q; }
  const g = 0.9 * o.tone, d = Math.max(0.1, (hi - lo) / 255);
  for (let k = 0; k < L.length; k++) L[k] = Math.pow(clamp((L[k] - lo / 255) / d, 0, 1), g);
  return L;
}

function engrave(cv, im, o) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr), size = w + 'x' + h;
  if (w < 20 || cv.dataset.cut === size) return;         // (a resize that kept the size: nothing to do)
  const L = tones(im, w, h, o); cv.dataset.cut = size; cv.width = w; cv.height = h;
  const c = cv.getContext('2d'), img = c.createImageData(w, h), d = img.data;
  const P = o.pitch * dpr, aa = P / 2.1, bend = o.bend * dpr;
  const ripple = Float32Array.from({ length: w }, (_, x) => o.wave[0] * dpr * Math.sin(x / (o.wave[1] * dpr) + o.wave[2]));
  const ew = o.edge * w, eh = o.edge * 0.8 * h;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
    const l = L[k], dk = 1 - l; let a = 0;
    if (dk > 0.03) {
      const p = (y + ripple[x] + bend * l) / P;
      a = clamp((Math.min(1, Math.pow(dk, 0.92) * 1.06) - Math.abs(p - Math.floor(p) - 0.5) * 2) * aa + 0.5, 0, 1);
      if (dk > o.cross) { const q = (x * 0.72 + y * 0.7) / P; a = Math.max(a, clamp((Math.min(0.85, (dk - o.cross) / (1 - o.cross) * 0.9) - Math.abs(q - Math.floor(q) - 0.5) * 2) * aa + 0.5, 0, 1)); }
      if (ew) a *= clamp(Math.min(x / ew, (w - x) / ew, y / eh, (h - y) / eh), 0, 1);
    }
    const i = k * 4; d[i] = PEACH[0] + (INK[0] - PEACH[0]) * a; d[i + 1] = PEACH[1] + (INK[1] - PEACH[1]) * a; d[i + 2] = PEACH[2] + (INK[2] - PEACH[2]) * a; d[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
}

RV.engraving = (cv, src, opts) => {
  const o = Object.assign({}, DEF, opts), im = new Image();
  const plain = () => { const i = document.createElement('img'); i.src = src; i.alt = cv.getAttribute('aria-label') || ''; cv.replaceWith(i); };   // if anything fails, the plain photo stands in
  const cut = () => { try { engrave(cv, im, o); } catch (e) { plain(); } };
  let t = 0;
  im.onerror = plain;
  im.onload = () => { cut(); addEventListener('resize', () => { clearTimeout(t); t = setTimeout(cut, 180); }); };
  im.src = src;
};
})();
