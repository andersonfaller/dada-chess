// Procedural "found materials": papers, newsprint, torn edges, ink, halftone.
// Everything is painted on canvases once and then only moved around.
import { makeRng } from './rng.js';

export const TAU = Math.PI * 2;
export const INK = '#1c1916';
export const RED = '#ad271d';

export const P = {
  u: 10, // 1% of the viewport's short side, in CSS px
  dpr: 1,
  tex: {},
  texSize: 512,
  rng: null,
  noise: null,
  coarse: null,
  speck: null,
};

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

// Pixel density for a sprite of CSS size w×h (large sheets get a little softer).
export function resFor(w, h, maxPx = 1.5e6) {
  return Math.max(0.5, Math.min(P.dpr, Math.sqrt(maxPx / Math.max(1, w * h))));
}

/* Canvases are painted once, then swapped for <img> elements in the background:
   browsers composite static images far more cheaply than live canvases. */
const imgQueue = [];
let imgGen = 0;
let imgBusy = 0;
let imgURLs = [];

export function imgify(canvas) {
  if (!canvas || typeof canvas.toBlob !== 'function') return;
  imgQueue.push({ canvas, gen: imgGen });
  pumpImg();
}

export function imgifyAll(root) {
  for (const c of root.querySelectorAll('canvas:not(.live)')) imgify(c);
}

export function newImgGeneration() {
  imgGen++;
  imgQueue.length = 0;
  const old = imgURLs;
  imgURLs = [];
  setTimeout(() => old.forEach((u) => URL.revokeObjectURL(u)), 4000);
}

function pumpImg() {
  while (imgBusy < 3 && imgQueue.length) {
    const job = imgQueue.shift();
    if (job.gen !== imgGen || !job.canvas.isConnected) continue;
    imgBusy++;
    const done = () => {
      imgBusy--;
      pumpImg();
    };
    job.canvas.toBlob((blob) => {
      if (!blob || job.gen !== imgGen || !job.canvas.isConnected) return done();
      const url = URL.createObjectURL(blob);
      imgURLs.push(url);
      const img = new Image();
      img.alt = '';
      img.draggable = false;
      img.className = job.canvas.className;
      img.style.cssText = job.canvas.style.cssText;
      img.src = url;
      const swap = () => {
        if (job.canvas.isConnected && job.gen === imgGen) job.canvas.replaceWith(img);
        done();
      };
      if (img.decode) img.decode().then(swap, done);
      else img.onload = swap;
    });
  }
}

export function setupPaint(u, dpr, seed) {
  P.u = u;
  P.dpr = dpr;
  P.rng = makeRng(seed);
  P.noise = noiseCanvas(256, P.rng);
  P.coarse = coarseCanvas(P.rng);
  P.speck = speckCanvas(256, P.rng);
  P.texSize = Math.round(clamp(64 * u * dpr, 384, 1280));
  P.tex = {};
}

export function tex(kind) {
  if (!P.tex[kind]) P.tex[kind] = genPaper(kind, P.texSize, P.rng.fork());
  return P.tex[kind];
}

/* ------------------------------------------------------------------ noise */

function noiseCanvas(size, rng) {
  const c = mkCanvas(size, size);
  const x = c.getContext('2d');
  const img = x.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = 128 + (rng.next() - 0.5) * 230;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}

function coarseCanvas(rng) {
  // smooth blotchy noise: small noise upscaled with smoothing, two octaves
  const out = mkCanvas(256, 256);
  const o = out.getContext('2d');
  o.fillStyle = '#808080';
  o.fillRect(0, 0, 256, 256);
  for (const [n, a] of [
    [8, 0.8],
    [24, 0.45],
  ]) {
    const s = noiseCanvas(n, rng);
    const pat = o.createPattern(s, 'repeat');
    o.save();
    o.globalAlpha = a;
    o.imageSmoothingEnabled = true;
    o.scale(256 / n, 256 / n);
    o.fillStyle = pat;
    o.fillRect(0, 0, n, n);
    o.restore();
  }
  return out;
}

function speckCanvas(size, rng) {
  const c = mkCanvas(size, size);
  const x = c.getContext('2d');
  for (let i = 0; i < size * 1.6; i++) {
    x.fillStyle = `rgba(0,0,0,${rng.range(0.3, 1)})`;
    const r = rng.range(0.4, 1.6);
    x.beginPath();
    x.arc(rng.range(0, size), rng.range(0, size), r, 0, TAU);
    x.fill();
  }
  for (let i = 0; i < 18; i++) {
    // a few scratches
    x.strokeStyle = `rgba(0,0,0,${rng.range(0.2, 0.6)})`;
    x.lineWidth = rng.range(0.4, 1.1);
    const a = rng.range(0, TAU);
    const px = rng.range(0, size);
    const py = rng.range(0, size);
    const l = rng.range(4, 18);
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
    x.stroke();
  }
  return c;
}

/* ----------------------------------------------------------------- papers */

export const PAPERS = {
  cream: { c: '#e9dfc7', mott: 0.16, grain: 0.1, fib: 0.5, fibC: ['255,248,232', '140,115,80'] },
  white: { c: '#f1ede3', mott: 0.1, grain: 0.07, fib: 0.25, fibC: ['255,255,255', '150,140,120'] },
  grey: { c: '#cdc8bd', mott: 0.14, grain: 0.12, fib: 0.3, fibC: ['240,236,228', '90,85,78'] },
  news: { c: '#dfd8c5', mott: 0.14, grain: 0.1, fib: 0.2, fibC: ['250,246,236', '120,110,90'], news: 1 },
  news2: { c: '#d6ceb8', mott: 0.16, grain: 0.12, fib: 0.2, fibC: ['250,246,236', '120,110,90'], news: 2 },
  grid: { c: '#ece8da', mott: 0.08, grain: 0.07, fib: 0.2, fibC: ['255,255,255', '150,140,120'], grid: 1 },
  music: { c: '#e8dfc6', mott: 0.14, grain: 0.08, fib: 0.25, fibC: ['255,250,236', '140,120,90'], music: 1 },
  crumple: { c: '#e4d9c1', mott: 0.12, grain: 0.08, fib: 0.25, fibC: ['255,250,236', '140,120,90'], crumple: 1 },
  kraft: { c: '#b4885b', mott: 0.22, grain: 0.17, fib: 1.7, fibC: ['226,192,146', '96,64,36'], specks: 1 },
  kraft2: { c: '#a87c50', mott: 0.24, grain: 0.18, fib: 1.5, fibC: ['220,186,140', '84,56,30'], specks: 1 },
  dark: { c: '#7f5a39', mott: 0.24, grain: 0.2, fib: 1.3, fibC: ['176,136,96', '50,32,18'], specks: 1 },
  card: { c: '#b78f5f', mott: 0.2, grain: 0.15, fib: 1.1, fibC: ['226,192,146', '96,64,36'], corr: 1 },
  black: { c: '#2b2824', mott: 0.3, grain: 0.22, fib: 0.5, fibC: ['90,86,80', '0,0,0'] },
  red: { c: '#a92a1f', mott: 0.22, grain: 0.14, fib: 0.5, fibC: ['220,120,100', '80,10,5'] },
  ochre: { c: '#c49641', mott: 0.22, grain: 0.14, fib: 0.6, fibC: ['240,210,150', '110,70,20'] },
  blue: { c: '#7d93a0', mott: 0.22, grain: 0.14, fib: 0.5, fibC: ['210,225,232', '40,55,65'] },
  rose: { c: '#cfa595', mott: 0.2, grain: 0.12, fib: 0.5, fibC: ['250,225,215', '120,70,60'] },
};

export const RIM = {
  kraft: '#e6cfa8',
  kraft2: '#e0c8a0',
  dark: '#c9a87c',
  card: '#e6cfa8',
  black: '#d9d3c7',
  red: '#efd8cf',
  ochre: '#f3e5c2',
  blue: '#e7ecee',
  rose: '#f7e9e2',
};

function wrapEach(size, px, py, r, fn) {
  for (const dx of [-size, 0, size]) {
    if (px + dx + r < 0 || px + dx - r > size) continue;
    for (const dy of [-size, 0, size]) {
      if (py + dy + r < 0 || py + dy - r > size) continue;
      fn(px + dx, py + dy);
    }
  }
}

function genPaper(kind, size, rng) {
  const spec = PAPERS[kind] || PAPERS.cream;
  const c = mkCanvas(size, size);
  const x = c.getContext('2d');
  const d = P.dpr;
  x.fillStyle = spec.c;
  x.fillRect(0, 0, size, size);

  // mottling
  x.save();
  x.globalCompositeOperation = 'overlay';
  x.globalAlpha = spec.mott;
  const cp = x.createPattern(P.coarse, 'repeat');
  x.scale(size / 512, size / 512);
  x.fillStyle = cp;
  x.fillRect(0, 0, 512, 512);
  x.restore();

  // soft stains
  for (let i = 0; i < 7; i++) {
    const px = rng.range(0, size);
    const py = rng.range(0, size);
    const r = rng.range(size * 0.05, size * 0.22);
    const dark = rng.chance(0.55);
    const a = rng.range(0.02, 0.07);
    wrapEach(size, px, py, r, (qx, qy) => {
      const g = x.createRadialGradient(qx, qy, 0, qx, qy, r);
      g.addColorStop(0, dark ? `rgba(90,60,30,${a})` : `rgba(255,252,240,${a * 1.4})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(qx - r, qy - r, r * 2, r * 2);
    });
  }

  if (spec.corr) corrugate(x, size, rng);
  if (spec.crumple) crumple(x, size, rng);

  // fibres
  const nf = Math.round((spec.fib * size * size) / (900 * d * d));
  x.lineCap = 'round';
  for (let i = 0; i < nf; i++) {
    const px = rng.range(0, size);
    const py = rng.range(0, size);
    const l = rng.range(2, 9) * d;
    const a = rng.range(0, TAU);
    const col = rng.chance(0.55) ? spec.fibC[0] : spec.fibC[1];
    x.strokeStyle = `rgba(${col},${rng.range(0.12, 0.4)})`;
    x.lineWidth = rng.range(0.3, 0.9) * d;
    x.beginPath();
    x.moveTo(px, py);
    x.quadraticCurveTo(
      px + Math.cos(a + 0.6) * l * 0.5,
      py + Math.sin(a + 0.6) * l * 0.5,
      px + Math.cos(a) * l,
      py + Math.sin(a) * l,
    );
    x.stroke();
  }
  if (spec.specks) {
    for (let i = 0; i < nf * 0.35; i++) {
      x.fillStyle = `rgba(50,30,15,${rng.range(0.15, 0.5)})`;
      x.beginPath();
      x.arc(rng.range(0, size), rng.range(0, size), rng.range(0.3, 1.1) * d, 0, TAU);
      x.fill();
    }
  }

  // grain
  x.save();
  x.globalCompositeOperation = 'overlay';
  x.globalAlpha = spec.grain;
  x.fillStyle = x.createPattern(P.noise, 'repeat');
  x.fillRect(0, 0, size, size);
  x.restore();

  if (spec.news) drawNews(x, size, rng, spec.news);
  if (spec.grid) drawGrid(x, size);
  if (spec.music) drawMusic(x, size, rng);
  return c;
}

function corrugate(x, size, rng) {
  const d = P.dpr;
  const n = Math.max(8, Math.round(size / (clamp(P.u * 0.7, 3.5, 9) * d)));
  const p = size / n;
  for (let i = 0; i < n; i++) {
    const g = x.createLinearGradient(i * p, 0, (i + 1) * p, 0);
    g.addColorStop(0, 'rgba(255,235,200,0.10)');
    g.addColorStop(0.5, 'rgba(60,35,10,0.12)');
    g.addColorStop(1, 'rgba(255,235,200,0.10)');
    x.fillStyle = g;
    x.fillRect(i * p, 0, p, size);
  }
  void rng;
}

function crumple(x, size, rng) {
  const n = 22;
  for (let i = 0; i < n; i++) {
    const px = rng.range(0, size);
    const py = rng.range(0, size);
    const a = rng.range(0, TAU);
    const w = rng.range(0.02, 0.07) * size;
    const len = rng.range(0.25, 0.9) * size;
    const ad = rng.range(0.05, 0.11);
    const al = rng.range(0.06, 0.12);
    wrapEach(size, px, py, len, (qx, qy) => {
      x.save();
      x.translate(qx, qy);
      x.rotate(a);
      const g = x.createLinearGradient(0, -w, 0, w);
      g.addColorStop(0, 'rgba(70,45,20,0)');
      g.addColorStop(0.49, `rgba(70,45,20,${ad})`);
      g.addColorStop(0.5, `rgba(255,252,240,${al})`);
      g.addColorStop(1, 'rgba(255,252,240,0)');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(-len / 2, 0);
      x.lineTo(0, -w);
      x.lineTo(len / 2, 0);
      x.lineTo(0, w);
      x.closePath();
      x.fill();
      x.restore();
    });
  }
}

function drawGrid(x, size) {
  const d = P.dpr;
  const n = Math.max(10, Math.round(size / (clamp(P.u * 1.1, 6, 13) * d)));
  const g = size / n;
  for (let i = 0; i < n; i++) {
    const major = i % 5 === 0;
    x.strokeStyle = major ? 'rgba(80,115,150,0.42)' : 'rgba(80,115,150,0.22)';
    x.lineWidth = (major ? 0.9 : 0.5) * d;
    x.beginPath();
    x.moveTo(i * g + 0.5, 0);
    x.lineTo(i * g + 0.5, size);
    x.moveTo(0, i * g + 0.5);
    x.lineTo(size, i * g + 0.5);
    x.stroke();
  }
}

function drawMusic(x, size, rng) {
  const d = P.dpr;
  let sp = clamp(P.u * 0.42, 2.4, 5.5) * d;
  const period = sp * 9;
  const staves = Math.max(2, Math.round(size / period));
  sp = size / staves / 9;
  x.lineCap = 'round';
  for (let s = 0; s < staves; s++) {
    const top = s * sp * 9 + sp * 2.5;
    x.strokeStyle = 'rgba(40,30,22,0.55)';
    x.lineWidth = Math.max(0.5, sp * 0.1);
    x.beginPath();
    for (let l = 0; l < 5; l++) {
      x.moveTo(0, top + l * sp);
      x.lineTo(size, top + l * sp);
    }
    x.stroke();
    let px = rng.range(0, sp * 3);
    let bar = 0;
    while (px < size - sp) {
      const step = rng.pick([2.2, 2.8, 3.5, 4.5]) * sp;
      const pos = rng.int(-2, 10);
      const ny = top + pos * sp * 0.5;
      x.fillStyle = 'rgba(30,22,18,0.82)';
      x.strokeStyle = 'rgba(30,22,18,0.82)';
      x.save();
      x.translate(px, ny);
      x.rotate(-0.35);
      x.beginPath();
      x.ellipse(0, 0, sp * 0.62, sp * 0.44, 0, 0, TAU);
      if (rng.chance(0.75)) x.fill();
      else {
        x.lineWidth = sp * 0.18;
        x.stroke();
      }
      x.restore();
      if (rng.chance(0.85)) {
        const up = pos > 4;
        x.lineWidth = Math.max(0.5, sp * 0.12);
        x.beginPath();
        const sx = up ? px - sp * 0.55 : px + sp * 0.55;
        x.moveTo(sx, ny);
        x.lineTo(sx, ny + (up ? 3.3 : -3.3) * sp);
        x.stroke();
      }
      px += step;
      bar += step;
      if (bar > sp * 14) {
        bar = 0;
        x.lineWidth = Math.max(0.6, sp * 0.14);
        x.beginPath();
        x.moveTo(px - step * 0.45, top);
        x.lineTo(px - step * 0.45, top + 4 * sp);
        x.stroke();
      }
    }
  }
}

/* ------------------------------------------------------- asemic writing */

// "Greeked" print: the texture and rhythm of a line of type, made of stems and
// specks only — it reads as newsprint from afar and as nothing up close.
export function asemicRun(x, x0, y, x1, h, rng) {
  let gx = x0;
  const step = h * 0.36;
  while (gx < x1 - h * 0.5) {
    const letters = rng.int(1, 9);
    for (let i = 0; i < letters && gx < x1 - h * 0.3; i++) {
      const stems = rng.chance(0.35) ? 2 : 1;
      for (let k = 0; k < stems; k++) {
        const r = rng.next();
        const top = r < 0.2 ? y - h * 1.55 : r < 0.3 ? y - h * 0.55 : y - h;
        const bot = r > 0.9 ? y + h * 0.5 : y;
        const sx = gx + rng.gauss() * h * 0.03;
        x.moveTo(sx, top);
        x.lineTo(sx + rng.gauss() * h * 0.05, bot);
        gx += step;
      }
      if (rng.chance(0.18)) {
        x.moveTo(gx - step * 1.2, y - h * 0.5);
        x.lineTo(gx - step * 0.2, y - h * 0.5);
      }
      gx += step * 0.35;
    }
    gx += h * rng.range(0.55, 0.95);
  }
}

// Big, jumbled typographic *shapes* — the rhythm of a Dada poster, with no letters in it.
export function headline(x, x0, y, x1, h, rng, colors = [INK]) {
  let gx = x0;
  x.lineCap = 'butt';
  x.lineJoin = 'miter';
  while (gx < x1 - h * 0.4) {
    const col = rng.pick(colors);
    const t = rng.int(0, 10);
    const hh = h * rng.range(0.55, 1.3);
    const by = y + rng.gauss() * h * 0.12;
    let w = hh * rng.range(0.4, 0.9);
    const invert = rng.chance(0.1);
    x.save();
    x.translate(gx + w / 2, by - hh / 2);
    x.rotate(rng.gauss() * 0.3);
    x.translate(-(gx + w / 2), -(by - hh / 2));
    if (invert) {
      x.fillStyle = col;
      x.fillRect(gx - h * 0.1, by - hh * 1.1, w + h * 0.2, hh * 1.2);
    }
    const c = invert ? '#efe8d8' : col;
    x.fillStyle = c;
    x.strokeStyle = c;
    x.lineWidth = hh * rng.range(0.14, 0.26);
    const cx = gx + w / 2;
    const cy = by - hh / 2;
    x.beginPath();
    switch (t) {
      case 0: // fat block
        w = hh * rng.range(0.55, 1.1);
        x.fillRect(gx, by - hh, w, hh * rng.range(0.5, 1));
        break;
      case 1: // long rule
        w = hh * rng.range(1.2, 2.6);
        x.fillRect(gx, by - hh * rng.range(0.3, 0.7), w, hh * rng.range(0.12, 0.3));
        break;
      case 2: // disc
        w = hh * 0.9;
        x.arc(gx + w / 2, cy, hh * 0.45, 0, TAU);
        x.fill();
        break;
      case 3: { // eclipse: a disc bitten by a smaller one
        w = hh * 0.9;
        const ex = gx + w / 2;
        x.save();
        x.beginPath();
        x.arc(ex, cy, hh * 0.45, 0, TAU);
        x.clip();
        x.beginPath();
        x.arc(ex, cy, hh * 0.45, 0, TAU);
        x.moveTo(ex + hh * 0.18 + hh * 0.3, cy - hh * 0.12);
        x.arc(ex + hh * 0.18, cy - hh * 0.12, hh * 0.3, 0, TAU);
        x.fill('evenodd');
        x.restore();
        break;
      }
      case 4: // half disc
        w = hh;
        x.arc(gx + w / 2, rng.chance(0.5) ? by : by - hh, hh * 0.5, rng.chance(0.5) ? Math.PI : 0, rng.chance(0.5) ? 0 : Math.PI);
        x.fill();
        break;
      case 5: // triangle
        if (rng.chance(0.5)) {
          x.moveTo(gx, by);
          x.lineTo(cx, by - hh);
          x.lineTo(gx + w, by);
        } else {
          x.moveTo(gx, by - hh);
          x.lineTo(cx, by);
          x.lineTo(gx + w, by - hh);
        }
        x.fill();
        break;
      case 6: // slanted slab
        x.moveTo(gx, by);
        x.lineTo(gx + w * 0.35, by - hh);
        x.lineTo(gx + w, by - hh);
        x.lineTo(gx + w * 0.65, by);
        x.fill();
        break;
      case 7: // a starburst
        w = hh;
        for (let i = 0; i < 7; i++) {
          const ang = (i / 7) * TAU + rng.range(0, 0.4);
          x.moveTo(cx, cy);
          x.lineTo(cx + Math.cos(ang) * hh * 0.5, cy + Math.sin(ang) * hh * 0.5);
        }
        x.lineWidth = hh * 0.1;
        x.stroke();
        break;
      case 8: // hollow square
        x.strokeRect(gx + x.lineWidth / 2, by - hh + x.lineWidth / 2, w - x.lineWidth, hh - x.lineWidth);
        break;
      case 9: // stack of dots
        w = hh * 0.35;
        for (let i = 0; i < 3; i++) {
          x.moveTo(cx + hh * 0.15, by - hh * (0.17 + i * 0.33));
          x.arc(gx + w / 2, by - hh * (0.17 + i * 0.33), hh * 0.15, 0, TAU);
        }
        x.fill();
        break;
      default: // checkerboard patch
        w = hh;
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) x.fillRect(gx + (i * w) / 3, by - hh + (j * hh) / 3, w / 3, hh / 3);
        break;
    }
    x.restore();
    gx += w + h * rng.range(0.1, 0.3);
    if (rng.chance(0.15)) gx += h * 0.6;
  }
}

/* --------------------------------------------------------------- halftone */

export function halftone(x, bx, by, bw, bh, cell, fn, color = INK, angle = Math.PI / 4) {
  x.save();
  x.beginPath();
  x.rect(bx, by, bw, bh);
  x.clip();
  x.fillStyle = color;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  const R = Math.hypot(bw, bh) / 2 + cell;
  x.beginPath();
  for (let gy = -R; gy <= R; gy += cell) {
    for (let gx = -R; gx <= R; gx += cell) {
      const px = cx + gx * ca - gy * sa;
      const py = cy + gx * sa + gy * ca;
      if (px < bx - cell || px > bx + bw + cell || py < by - cell || py > by + bh + cell) continue;
      const v = fn((px - bx) / bw, (py - by) / bh);
      if (v <= 0.03) continue;
      const r = Math.sqrt(Math.min(1, v)) * cell * 0.64;
      x.moveTo(px + r, py);
      x.arc(px, py, r, 0, TAU);
    }
  }
  x.fill();
  x.restore();
}

const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const IMAGES = {
  sphere: () => (u, v) => {
    const dx = (u - 0.5) * 2.2;
    const dy = (v - 0.52) * 2.2;
    const d = dx * dx + dy * dy;
    if (d > 1) return 0.18 + v * 0.25;
    const nz = Math.sqrt(1 - d);
    const lit = clamp(-dx * 0.5 - dy * 0.6 + nz * 0.62, 0, 1);
    return 0.95 - lit * 0.9;
  },
  rings: () => (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5);
    return 0.5 + 0.5 * Math.sin(d * 46);
  },
  checker: () => (u, v) => {
    // a chessboard seen in a grainy photograph — a nod to Duchamp
    const py = 0.25 + v * 0.75;
    const fx = (u - 0.5) / py;
    const fy = 1 / py;
    const c = (Math.floor(fx * 5 + 50) + Math.floor(fy * 3)) % 2;
    return (c ? 0.85 : 0.12) * smooth(0.0, 0.35, v) + (1 - smooth(0, 0.35, v)) * 0.3;
  },
  moon: () => (u, v) => {
    const a = Math.hypot(u - 0.5, v - 0.5);
    const b = Math.hypot(u - 0.62, v - 0.42);
    if (a < 0.32 && b > 0.28) return 0.08;
    return 0.85 - v * 0.2;
  },
  crowd: (rng) => {
    const heads = [];
    for (let i = 0; i < 26; i++) heads.push([rng.range(0, 1), rng.range(0.35, 1.05), rng.range(0.05, 0.11)]);
    return (u, v) => {
      let d = 0.15 + (1 - v) * 0.2;
      for (const [hx, hy, r] of heads) {
        const q = Math.hypot(u - hx, (v - hy) * 1.1);
        if (q < r) d = Math.max(d, 0.55 + (r - q) / r * 0.4);
        if (v > hy && Math.abs(u - hx) < r * 1.3) d = Math.max(d, 0.75);
      }
      return d;
    };
  },
  gradient: (rng) => {
    const a = rng.range(0, TAU);
    return (u, v) => clamp(0.5 + ((u - 0.5) * Math.cos(a) + (v - 0.5) * Math.sin(a)) * 1.4, 0, 1);
  },
  eye: () => eyeFn(0, 0, true),
};

// Halftone eye. (ix, iy) is the iris offset; withIris=false leaves the eye white.
export function eyeFn(ix, iy, withIris) {
  return (u, v) => {
    const x = (u - 0.5) * 2;
    const y = (v - 0.55) * 2;
    const lid = 0.46 * Math.pow(Math.max(0, 1 - x * x), 0.75);
    const inEye = Math.abs(y + 0.04 * (1 - x * x)) < lid;
    if (inEye) {
      if (withIris) {
        const dx = x - ix;
        const dy = (y - iy) * 0.9;
        const q = Math.hypot(dx, dy);
        if (q < 0.08 && Math.hypot(dx + 0.1, dy + 0.12) < 0.06) return 0;
        if (q < 0.14) return 1;
        if (q < 0.34) return 0.5 + 0.3 * Math.sin(Math.atan2(dy, dx) * 9) * 0.5 + (q > 0.3 ? 0.3 : 0);
      }
      const edge = lid - Math.abs(y);
      return 0.06 + clamp(0.18 - edge, 0, 0.18) * 1.5;
    }
    // skin, lashes, crease, brow
    const upper = y < 0;
    let d = 0.28 + Math.abs(x) * 0.12;
    const distLid = Math.abs(Math.abs(y + 0.04 * (1 - x * x)) - lid);
    if (upper && distLid < 0.07) d = 0.9;
    else if (!upper && distLid < 0.035) d = 0.6;
    const crease = Math.abs(y + lid + 0.2 - 0.05 * x * x);
    if (upper && crease < 0.04 && Math.abs(x) < 0.85) d = Math.max(d, 0.55);
    const brow = Math.abs(y + 0.85 - 0.25 * x * x + x * 0.08);
    if (brow < 0.11 && Math.abs(x) < 0.95) d = Math.max(d, 0.78 - brow * 2);
    return d;
  };
}

/* ------------------------------------------------------------ newspaper */

function drawNews(x, size, rng, variant) {
  const d = P.dpr;
  const rows = Math.max(36, Math.round(size / (clamp(P.u * 0.62, 3.4, 7.5) * d)));
  const lh = size / rows;
  const xh = lh * 0.42;
  const cols = variant === 2 ? 3 : 4;
  const cw = size / cols;
  const gut = lh * 1.5;
  const blocks = [];
  const nImg = rng.int(1, 2);
  for (let i = 0; i < nImg; i++) {
    const c = rng.int(0, cols - 1);
    const r0 = rng.int(0, rows - 20);
    blocks.push({ c0: c, c1: c, r0, r1: r0 + rng.int(9, 18), type: 'img', img: rng.pick(Object.keys(IMAGES)) });
  }
  if (variant === 2) {
    const r0 = rng.int(2, rows - 12);
    blocks.push({ c0: 0, c1: rng.int(1, 2), r0, r1: r0 + 4, type: 'head' });
    const c = rng.int(0, cols - 1);
    const r1 = rng.int(0, rows - 14);
    blocks.push({ c0: c, c1: c, r0: r1, r1: r1 + rng.int(6, 10), type: 'ad' });
  }
  const blockAt = (c, r) => blocks.find((b) => c >= b.c0 && c <= b.c1 && r >= b.r0 && r <= b.r1);
  x.lineCap = 'round';
  x.lineJoin = 'round';
  const inkC = 'rgba(34,30,26,0.8)';
  for (let c = 0; c < cols; c++) {
    const x0 = c * cw + gut / 2;
    const x1 = (c + 1) * cw - gut / 2;
    let r = 0;
    let para = rng.int(3, 12);
    let indent = true;
    while (r < rows) {
      const b = blockAt(c, r);
      if (b) {
        if (c === b.c0 && !b.drawn) {
          drawBlock(x, b, cw, lh, gut, rng);
          b.drawn = true;
        }
        r = b.r1 + 1;
        indent = true;
        continue;
      }
      const y = (r + 1) * lh - lh * 0.32;
      x.strokeStyle = inkC;
      if (para <= 0) {
        para = rng.int(3, 14);
        indent = true;
        if (rng.chance(0.14)) {
          x.lineWidth = Math.max(0.8, lh * 0.2);
          x.beginPath();
          asemicRun(x, x0 + lh, y, lerp(x0, x1, rng.range(0.4, 0.8)), xh * 1.15, rng);
          x.stroke();
          r += 2;
          continue;
        }
      }
      const last = para === 1;
      const sx = x0 + (indent ? lh * 1.6 : 0);
      const ex = last ? lerp(x0, x1, rng.range(0.2, 0.85)) : x1;
      x.lineWidth = Math.max(0.55, lh * 0.1);
      x.beginPath();
      asemicRun(x, sx, y, ex, xh, rng);
      x.stroke();
      indent = false;
      para--;
      r++;
    }
    if (c < cols - 1 && rng.chance(0.55)) {
      x.strokeStyle = 'rgba(34,30,26,0.5)';
      x.lineWidth = Math.max(0.5, lh * 0.06);
      x.beginPath();
      x.moveTo((c + 1) * cw, 0);
      x.lineTo((c + 1) * cw, size);
      x.stroke();
    }
  }
}

function drawBlock(x, b, cw, lh, gut, rng) {
  const bx = b.c0 * cw + gut / 2;
  const bw = (b.c1 - b.c0 + 1) * cw - gut;
  const by = b.r0 * lh + lh * 0.3;
  const bh = (b.r1 - b.r0 + 1) * lh - lh * 0.6;
  if (b.type === 'img') {
    const fn = IMAGES[b.img](rng);
    halftone(x, bx, by, bw, bh, Math.max(2, lh * 0.55), fn, 'rgba(28,24,20,0.86)');
  } else if (b.type === 'head') {
    x.lineCap = 'butt';
    headline(x, bx, by + bh * 0.85, bx + bw, bh * 0.7, rng, ['rgba(28,24,20,0.92)', 'rgba(28,24,20,0.92)', 'rgba(160,40,30,0.85)']);
    x.lineCap = 'round';
  } else if (b.type === 'ad') {
    x.fillStyle = 'rgba(30,26,22,0.88)';
    x.fillRect(bx, by, bw, bh);
    headline(x, bx + lh, by + lh * 2.4, bx + bw - lh, lh * 1.6, rng, ['rgba(235,228,212,0.9)']);
    x.strokeStyle = 'rgba(235,228,212,0.85)';
    x.lineCap = 'round';
    x.lineWidth = Math.max(0.55, lh * 0.1);
    for (let yy = by + lh * 3.6; yy < by + bh - lh * 0.6; yy += lh) {
      x.beginPath();
      asemicRun(x, bx + lh, yy, bx + bw - lh, lh * 0.42, rng);
      x.stroke();
    }
  }
}

/* ------------------------------------------------------------ torn shapes */

export function tornPoly(w, h, rng, o = {}) {
  const u = P.u;
  const amp = o.amp ?? clamp(Math.min(w, h) * 0.022, 0.6, u * 0.5);
  const step = o.step ?? clamp(u * 0.32, 1.4, 4.5);
  const torn = o.torn ?? [rng.chance(0.55), rng.chance(0.55), rng.chance(0.55), rng.chance(0.55)];
  const rimMax = o.rim ?? clamp(u * 0.3, 0.8, 3.4);
  const pts = [];
  const edges = [
    [0, 0, w, 0, 0, 1],
    [w, 0, w, h, -1, 0],
    [w, h, 0, h, 0, -1],
    [0, h, 0, 0, 1, 0],
  ];
  edges.forEach(([x0, y0, x1, y1, nx, ny], i) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.round(len / step));
    let off = amp;
    let vel = 0;
    const skew = rng.range(-1, 1) * amp * 0.7;
    for (let j = 0; j < n; j++) {
      const t = j / n;
      let o2;
      let rim = 0;
      if (torn[i]) {
        vel = vel * 0.62 + rng.gauss() * amp * 0.55;
        off += vel;
        off += (amp - off) * 0.22;
        o2 = clamp(off + rng.gauss() * amp * 0.28, 0, amp * 3.4);
        rim = rimMax * clamp(0.4 + rng.next() * 0.6, 0.2, 1);
      } else {
        o2 = Math.max(0, amp * 0.5 + skew * (t - 0.5) * 2 + rng.gauss() * 0.06);
      }
      pts.push({ x: x0 + (x1 - x0) * t + nx * o2, y: y0 + (y1 - y0) * t + ny * o2, nx, ny, rim });
    }
  });
  return pts;
}

export function tornCircle(r, rng, o = {}) {
  const u = P.u;
  const amp = o.amp ?? clamp(r * 0.04, 0.5, u * 0.45);
  const step = o.step ?? clamp(u * 0.3, 1.2, 4);
  const torn = o.tornCircle ?? true;
  const rimMax = o.rim ?? clamp(u * 0.28, 0.8, 3);
  const n = Math.max(24, Math.round((TAU * r) / step));
  const pts = [];
  let off = amp;
  let vel = 0;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    let o2 = amp * 0.4;
    let rim = 0;
    if (torn) {
      vel = vel * 0.6 + rng.gauss() * amp * 0.5;
      off += vel;
      off += (amp - off) * 0.25;
      o2 = clamp(off, 0, amp * 3);
      rim = rimMax * rng.range(0.35, 1);
    }
    const nx = -Math.cos(a);
    const ny = -Math.sin(a);
    pts.push({ x: r - nx * (r - o2), y: r - ny * (r - o2), nx, ny, rim });
  }
  return pts;
}

export function polyPath(pts, inset = false) {
  const p = new Path2D();
  pts.forEach((q, i) => {
    const px = inset ? q.x + q.nx * q.rim : q.x;
    const py = inset ? q.y + q.ny * q.rim : q.y;
    if (i) p.lineTo(px, py);
    else p.moveTo(px, py);
  });
  p.closePath();
  return p;
}

/* ------------------------------------------------------------ fill & ink */

export function fillPaper(x, kind, w, h, rng, rot) {
  const t = tex(kind);
  const pat = x.createPattern(t, 'repeat');
  const D = (Math.hypot(w, h) * 0.5 + 4) * P.dpr;
  const angle =
    rot ?? rng.weighted([
      [0, 5],
      [Math.PI, 3],
      [Math.PI / 2, 1],
      [-Math.PI / 2, 1],
    ]) + rng.range(-0.05, 0.05);
  x.save();
  x.translate(w / 2, h / 2);
  x.rotate(angle);
  x.scale(1 / P.dpr, 1 / P.dpr);
  const ox = rng.range(0, t.width);
  const oy = rng.range(0, t.height);
  x.translate(-ox, -oy);
  x.fillStyle = pat;
  x.fillRect(ox - D, oy - D, D * 2, D * 2);
  x.restore();
}

export function shade(x, w, h, rng, k = 1) {
  const a = rng.range(0, TAU);
  const R = Math.hypot(w, h) / 2;
  const cx = w / 2;
  const cy = h / 2;
  const g = x.createLinearGradient(cx + Math.cos(a) * R, cy + Math.sin(a) * R, cx - Math.cos(a) * R, cy - Math.sin(a) * R);
  g.addColorStop(0, `rgba(255,250,238,${0.1 * k})`);
  g.addColorStop(1, `rgba(45,28,12,${0.12 * k})`);
  x.fillStyle = g;
  x.fillRect(-2, -2, w + 4, h + 4);
  if (rng.chance(0.28 * k)) {
    // a fold
    const fa = rng.range(0, TAU);
    const px = rng.range(w * 0.2, w * 0.8);
    const py = rng.range(h * 0.2, h * 0.8);
    const fw = Math.min(w, h) * 0.06;
    x.save();
    x.translate(px, py);
    x.rotate(fa);
    const fg = x.createLinearGradient(0, -fw, 0, fw);
    fg.addColorStop(0, 'rgba(60,40,20,0)');
    fg.addColorStop(0.48, 'rgba(60,40,20,0.12)');
    fg.addColorStop(0.52, 'rgba(255,250,240,0.16)');
    fg.addColorStop(1, 'rgba(255,250,240,0)');
    x.fillStyle = fg;
    x.fillRect(-R * 2, -fw, R * 4, fw * 2);
    x.restore();
  }
}

// Draw ink on a separate layer (same pixel grid as target), wear it, then press it in.
export function ink(target, draw, o = {}) {
  const { wear = 0.35, mode = 'multiply', alpha = 0.94, emboss = 0 } = o;
  const off = mkCanvas(target.canvas.width, target.canvas.height);
  const c = off.getContext('2d');
  c.setTransform(target.getTransform());
  draw(c);
  if (wear > 0) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = wear;
    const pat = c.createPattern(P.speck, 'repeat');
    const s = P.rng ? P.rng.range(0, 256) : 0;
    c.translate(s, s * 0.7);
    c.fillStyle = pat;
    c.fillRect(-s, -s, off.width + 512, off.height + 512);
    c.restore();
  }
  target.save();
  target.setTransform(1, 0, 0, 1, 0, 0);
  if (emboss) {
    // a faint light edge below/right, as if the stamp was pressed into the material
    const hi = mkCanvas(off.width, off.height);
    const hc = hi.getContext('2d');
    hc.drawImage(off, 0, 0);
    hc.globalCompositeOperation = 'source-in';
    hc.fillStyle = 'rgba(255,240,215,1)';
    hc.fillRect(0, 0, hi.width, hi.height);
    target.globalAlpha = emboss;
    const e = Math.max(1, target.getTransform().a * 0.7);
    target.drawImage(hi, e, e);
  }
  target.globalCompositeOperation = mode;
  target.globalAlpha = alpha;
  target.drawImage(off, 0, 0);
  target.restore();
}

/* ---------------------------------------------------------------- sprites */

// A torn scrap of paper with baked shadow. Returns {canvas, w, h, pad, W, H}.
export function scrap(w, h, kind, rng, o = {}) {
  const u = P.u;
  const pad = o.pad ?? Math.ceil(clamp(u * 1.1, 4, 14));
  const W = w + pad * 2;
  const H = h + pad * 2;
  const res = o.res ?? resFor(W, H);
  const c = mkCanvas(W * res, H * res);
  const x = c.getContext('2d');
  x.scale(res, res);
  x.translate(pad, pad);
  let pts;
  if (o.shape === 'circle') {
    pts = tornCircle(w / 2, rng, o);
  } else pts = tornPoly(w, h, rng, o);
  const outer = polyPath(pts);
  const inner = polyPath(pts, true);
  const rimColor = o.rimColor ?? RIM[kind] ?? '#f5f0e5';
  const sh = o.shadow ?? 1;
  const rimFill = (c) => {
    c.fillStyle = rimColor;
    c.fill(outer);
  };
  if (sh) dropShadow(x, rimFill, clamp(u * 0.55, 2, 9) * sh, u * 0.1 * sh, u * 0.22 * sh, 0.34 * Math.min(1.4, sh));
  rimFill(x);
  x.save();
  x.clip(inner);
  fillPaper(x, kind, w, h, rng, o.texRot);
  if (o.decorate) o.decorate(x, w, h, rng, res);
  if (o.shade !== false) shade(x, w, h, rng, o.shadeK ?? 1);
  x.restore();
  return { canvas: c, w, h, pad, W, H, res };
}

// A blank sprite canvas the caller paints into (CSS coords, origin at content top-left).
export function blank(w, h, o = {}) {
  const pad = o.pad ?? Math.ceil(clamp(P.u * 1.1, 4, 14));
  const W = w + pad * 2;
  const H = h + pad * 2;
  const res = o.res ?? resFor(W, H);
  const c = mkCanvas(W * res, H * res);
  const x = c.getContext('2d');
  x.scale(res, res);
  x.translate(pad, pad);
  return { canvas: c, ctx: x, w, h, pad, W, H, res };
}

export function withShadow(x, res, k, fn) {
  const u = P.u;
  dropShadow(x, fn, clamp(u * 0.55, 2, 9) * k, u * 0.1 * k, u * 0.22 * k, 0.36 * Math.min(1.4, k));
  x.save();
  fn(x);
  x.restore();
}

// A cheap soft drop shadow: draw the silhouette on a tiny canvas, blur it a little
// there and scale it back up (canvas shadowBlur at full size is very slow).
export function dropShadow(x, fn, blur, ox, oy, alpha) {
  const m = x.getTransform();
  const scale = Math.hypot(m.a, m.b);
  const f = Math.max(1, (blur * scale) / 2.4);
  const cw = x.canvas.width;
  const ch = x.canvas.height;
  const sw = Math.ceil(cw / f) + 6;
  const sh = Math.ceil(ch / f) + 6;
  const s = mkCanvas(sw, sh);
  const c = s.getContext('2d');
  c.setTransform(m.a / f, m.b / f, m.c / f, m.d / f, m.e / f + 3, m.f / f + 3);
  fn(c);
  const s2 = mkCanvas(sw, sh);
  const c2 = s2.getContext('2d');
  c2.shadowColor = `rgba(30,20,10,${alpha})`;
  c2.shadowBlur = 2.2;
  c2.shadowOffsetX = sw + 10;
  c2.drawImage(s, -sw - 10, 0);
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.imageSmoothingEnabled = true;
  x.drawImage(s2, -3 * f + ox * scale, -3 * f + oy * scale, sw * f, sh * f);
  x.restore();
}

// Separate soft shadow canvas from a sprite canvas silhouette.
export function shadowOf(canvas, blurCss, res, alpha = 0.5) {
  const f = Math.max(1, (blurCss * res) / 2.4);
  const sw = Math.ceil(canvas.width / f) + 6;
  const sh = Math.ceil(canvas.height / f) + 6;
  const s = mkCanvas(sw, sh);
  const c = s.getContext('2d');
  c.shadowColor = `rgba(25,15,5,${alpha})`;
  c.shadowBlur = 2.2;
  c.shadowOffsetX = sw + 10;
  c.drawImage(canvas, -sw - 10 + 3, 3, canvas.width / f, canvas.height / f);
  const out = mkCanvas(canvas.width, canvas.height);
  const o = out.getContext('2d');
  o.imageSmoothingQuality = 'high';
  o.drawImage(s, -3 * f, -3 * f, sw * f, sh * f);
  return out;
}

export function rgbaGrain(x, w, h, alpha = 0.12) {
  x.save();
  x.globalCompositeOperation = 'overlay';
  x.globalAlpha = alpha;
  x.scale(1 / P.dpr, 1 / P.dpr);
  x.fillStyle = x.createPattern(P.noise, 'repeat');
  x.fillRect(0, 0, w * P.dpr, h * P.dpr);
  x.restore();
}
