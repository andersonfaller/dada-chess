// Chess pieces as found objects: buttons, rusty tiles, torn paper, wood slices, bottle caps.
// White pieces wear hollow (outlined) stamps on light materials,
// black pieces wear solid stamps on darker, rustier materials.
import { P, TAU, INK, RED, mkCanvas, clamp, tornPoly, tornCircle, polyPath, fillPaper, shade, ink, shadowOf, rgbaGrain } from './paint.js';

/* ----------------------------------------------------------------- glyphs */
// All glyphs live in a 100×100 box. Bodies are lists of closed primitives (filled
// one by one, so overlaps never cancel). Details are [path, 'f' | 's'].
const C = (cx, cy, r) => {
  const p = new Path2D();
  p.arc(cx, cy, r, 0, TAU);
  return p;
};
const E = (cx, cy, rx, ry) => {
  const p = new Path2D();
  p.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  return p;
};
const S = (d) => new Path2D(d);
const RR = (x, y, w, h, r) => {
  const p = new Path2D();
  if (p.roundRect) p.roundRect(x, y, w, h, r);
  else p.rect(x, y, w, h);
  return p;
};

export const GLYPHS = {
  p: {
    body: () => [C(50, 27, 12.5), E(50, 43, 15, 4.5), S('M41 45 C41 57 35 65 30 74 L70 74 C65 65 59 57 59 45 Z'), RR(24, 73, 52, 13, 3)],
    detail: () => [[S('M31 74 H69'), 's']],
  },
  r: {
    body: () => [
      S('M25 13 H36 V21 H43 V13 H57 V21 H64 V13 H75 V33 H25 Z'),
      S('M32 32 H68 L65 70 H35 Z'),
      RR(28, 68, 44, 8, 2),
      RR(23, 75, 54, 12, 3),
    ],
    detail: () => [
      [S('M29 33 H71'), 's'],
      [S('M31 69 H69'), 's'],
      [S('M27 76 H73'), 's'],
    ],
  },
  n: {
    body: () => [
      S('M32 78 C34 66 40 60 46 54 C40 56 34 58 28 58 C22 58 16 54 18 47 L30 30 C34 24 39 20 44 18 L46 6 L54 15 C67 17 78 29 78 48 C78 60 74 70 73 78 Z'),
      RR(23, 76, 57, 12, 3),
    ],
    detail: () => [
      [C(38, 31, 3.2), 'f'],
      [S('M57 21 C67 30 71 45 69 63'), 's'],
      [S('M20 52 L27 51'), 's'],
      [S('M27 77 H76'), 's'],
    ],
  },
  b: {
    body: () => [
      C(50, 11, 5.5),
      S('M50 16 C38 27 33 39 37 49 C40 56 60 56 63 49 C67 39 62 27 50 16 Z'),
      E(50, 58, 15, 4.5),
      S('M42 60 C42 68 37 72 34 77 L66 77 C63 72 58 68 58 60 Z'),
      RR(24, 76, 52, 12, 3),
    ],
    detail: () => [
      [S('M50 27 V45 M42 36 H58'), 's'],
      [S('M28 77 H72'), 's'],
    ],
  },
  q: {
    body: () => [
      S('M30 68 L20 31 L35 51 L37 22 L45 47 L50 16 L55 47 L63 22 L65 51 L80 31 L70 68 Z'),
      C(20, 29, 4.8),
      C(37, 19, 4.8),
      C(50, 13, 4.8),
      C(63, 19, 4.8),
      C(80, 29, 4.8),
      S('M29 67 H71 L69 76 H31 Z'),
      RR(24, 76, 52, 12, 3),
    ],
    detail: () => [
      [S('M31 67.5 H69'), 's'],
      [S('M29 77 H71'), 's'],
    ],
  },
  k: {
    body: () => [
      RR(46.5, 3, 7, 25, 1.5),
      RR(40, 9, 20, 7, 1.5),
      S('M28 69 C18 52 25 35 39 37 C44 38 48 42 50 47 C52 42 56 38 61 37 C75 35 82 52 72 69 Z'),
      C(50, 34, 6),
      S('M28 68 H72 L70 77 H30 Z'),
      RR(24, 77, 52, 11, 3),
    ],
    detail: () => [
      [S('M30 68.5 H70'), 's'],
      [S('M29 78 H71'), 's'],
      [S('M50 42 V66'), 's'],
    ],
  },
};

// Stamp a glyph into ctx x (CSS coords) centred at (cx, cy), gs = glyph box size.
export function stampGlyph(x, type, white, cx, cy, gs, o = {}) {
  const { color = INK, weight = 4.6, wear = 0.3, alpha = 0.95, emboss = white ? 0 : 0.35, mode = 'multiply' } = o;
  ink(
    x,
    (c) => {
      c.translate(cx - gs / 2, cy - gs / 2);
      c.scale(gs / 100, gs / 100);
      const g = GLYPHS[type];
      const body = g.body();
      const det = g.detail();
      c.fillStyle = color;
      c.strokeStyle = color;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      if (white) {
        c.lineWidth = weight * 2;
        body.forEach((p) => {
          c.fill(p);
          c.stroke(p);
        });
        c.globalCompositeOperation = 'destination-out';
        body.forEach((p) => c.fill(p));
        c.globalCompositeOperation = 'source-over';
        c.lineWidth = weight * 0.9;
        det.forEach(([p, m]) => (m === 'f' ? c.fill(p) : c.stroke(p)));
      } else {
        c.lineWidth = weight * 0.5;
        body.forEach((p) => {
          c.fill(p);
          c.stroke(p);
        });
        c.globalCompositeOperation = 'destination-out';
        c.lineWidth = weight * 0.8;
        det.forEach(([p, m]) => (m === 'f' ? c.fill(p) : c.stroke(p)));
      }
    },
    { wear, alpha, emboss, mode },
  );
}

// Silhouette of a glyph, dilated, as a list of paths in CSS coords (for paper cut-outs).
function glyphCut(x, type, cx, cy, gs, grow, fillStyle) {
  x.save();
  x.translate(cx - gs / 2, cy - gs / 2);
  x.scale(gs / 100, gs / 100);
  x.fillStyle = fillStyle;
  x.strokeStyle = fillStyle;
  x.lineWidth = grow * 2;
  x.lineJoin = 'round';
  GLYPHS[type].body().forEach((p) => {
    x.fill(p);
    x.stroke(p);
  });
  x.restore();
}

/* -------------------------------------------------------------- materials */

export const BUTTONS_W = [
  { hi: '#fffdf6', base: '#ebe5d6', lo: '#b4ad9c', style: 'dish' },
  { hi: '#fffaf0', base: '#efe5cd', lo: '#bfae8c', style: 'rim' },
  { hi: '#ffffff', base: '#e2e4e2', lo: '#a1a6a8', style: 'pearl' },
  { hi: '#fff7e2', base: '#eddcba', lo: '#b9a27a', style: 'grooves' },
  { hi: '#f4f4f0', base: '#d6d6d0', lo: '#8f8f8a', style: 'metal' },
];
export const BUTTONS_B = [
  { hi: '#a87a62', base: '#76503d', lo: '#3e271c', style: 'rust' },
  { hi: '#94704f', base: '#664631', lo: '#33221a', style: 'wood' },
  { hi: '#8a6c5c', base: '#5f4639', lo: '#2b1d17', style: 'dish' },
  { hi: '#a0805c', base: '#71553a', lo: '#3a2a1a', style: 'grooves' },
  { hi: '#8c7a6a', base: '#5e5045', lo: '#2c241f', style: 'rim' },
];

function disc(x, r, m) {
  const g = x.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r * 1.02);
  g.addColorStop(0, m.hi);
  g.addColorStop(0.55, m.base);
  g.addColorStop(1, m.lo);
  x.fillStyle = g;
  x.beginPath();
  x.arc(0, 0, r, 0, TAU);
  x.fill();
}

export function drawButton(x, r, m, rng) {
  disc(x, r, m);
  x.save();
  x.beginPath();
  x.arc(0, 0, r, 0, TAU);
  x.clip();
  rgbaGrain(x, r * 2, r * 2, 0.18);
  if (m.style === 'rust') {
    for (let i = 0; i < 26; i++) {
      const a = rng.range(0, TAU);
      const d = rng.range(0, r);
      const rr = rng.range(r * 0.04, r * 0.22);
      x.fillStyle = rng.chance(0.5) ? `rgba(170,90,40,${rng.range(0.15, 0.4)})` : `rgba(40,20,10,${rng.range(0.15, 0.35)})`;
      x.beginPath();
      x.arc(Math.cos(a) * d, Math.sin(a) * d, rr, 0, TAU);
      x.fill();
    }
  }
  if (m.style === 'wood') {
    x.strokeStyle = 'rgba(30,15,5,0.25)';
    x.lineWidth = r * 0.03;
    for (let i = 0; i < 14; i++) {
      x.beginPath();
      const yy = -r + (i + rng.next()) * ((r * 2) / 14);
      x.moveTo(-r, yy);
      x.bezierCurveTo(-r * 0.3, yy + rng.gauss() * r * 0.1, r * 0.3, yy + rng.gauss() * r * 0.1, r, yy);
      x.stroke();
    }
  }
  x.restore();
  // raised rim + concave dish
  const ri = r * 0.8;
  const dg = x.createRadialGradient(ri * 0.3, ri * 0.35, ri * 0.1, 0, 0, ri);
  dg.addColorStop(0, 'rgba(255,255,255,0.18)');
  dg.addColorStop(0.7, 'rgba(0,0,0,0.04)');
  dg.addColorStop(1, 'rgba(0,0,0,0.22)');
  x.fillStyle = dg;
  x.beginPath();
  x.arc(0, 0, ri, 0, TAU);
  x.fill();
  x.lineWidth = r * 0.05;
  x.strokeStyle = 'rgba(255,255,255,0.35)';
  x.beginPath();
  x.arc(0, 0, ri, Math.PI * 0.15, Math.PI * 1.1);
  x.stroke();
  x.strokeStyle = 'rgba(0,0,0,0.25)';
  x.beginPath();
  x.arc(0, 0, ri, Math.PI * 1.15, Math.PI * 2.1);
  x.stroke();
  if (m.style === 'rim') {
    x.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      x.beginPath();
      x.arc(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, r * 0.025, 0, TAU);
      x.fill();
    }
  }
  if (m.style === 'grooves') {
    x.strokeStyle = 'rgba(0,0,0,0.12)';
    x.lineWidth = r * 0.015;
    for (let i = 1; i < 6; i++) {
      x.beginPath();
      x.arc(0, 0, ri * (i / 6), 0, TAU);
      x.stroke();
    }
  }
  if (m.style === 'pearl') {
    const pg = x.createLinearGradient(-r, -r, r, r);
    pg.addColorStop(0, 'rgba(255,220,230,0.18)');
    pg.addColorStop(0.5, 'rgba(210,240,255,0.16)');
    pg.addColorStop(1, 'rgba(240,255,220,0.16)');
    x.fillStyle = pg;
    x.beginPath();
    x.arc(0, 0, r, 0, TAU);
    x.fill();
  }
  if (m.style === 'metal') {
    metalSheen(x, r);
  }
  x.lineWidth = Math.max(0.6, r * 0.025);
  x.strokeStyle = 'rgba(30,20,10,0.45)';
  x.beginPath();
  x.arc(0, 0, r - x.lineWidth / 2, 0, TAU);
  x.stroke();
}

function metalSheen(x, r) {
  if (!x.createConicGradient) return;
  const g = x.createConicGradient(0.6, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.3)');
  g.addColorStop(0.12, 'rgba(0,0,0,0.12)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.14)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.26)');
  g.addColorStop(0.85, 'rgba(0,0,0,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0.3)');
  x.fillStyle = g;
  x.beginPath();
  x.arc(0, 0, r, 0, TAU);
  x.fill();
}

export function drawCap(x, r, white, rng) {
  const n = 21;
  const p = new Path2D();
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * TAU;
    const rr = i % 2 ? r * 0.9 : r;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) p.moveTo(px, py);
    else {
      const am = ((i - 0.5) / (n * 2)) * TAU;
      const rm = r * 0.95;
      p.quadraticCurveTo(Math.cos(am) * rm * 1.02, Math.sin(am) * rm * 1.02, px, py);
    }
  }
  p.closePath();
  const m = white
    ? { hi: '#ffffff', base: '#d7d8d4', lo: '#7d7f7c' }
    : { hi: '#c9a77d', base: '#8b6a48', lo: '#3f2e1d' };
  const g = x.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r);
  g.addColorStop(0, m.hi);
  g.addColorStop(0.6, m.base);
  g.addColorStop(1, m.lo);
  x.fillStyle = g;
  x.fill(p);
  x.save();
  x.clip(p);
  metalSheen(x, r);
  // radial ridges of the crimped skirt
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU;
    x.strokeStyle = i % 2 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.3)';
    x.lineWidth = r * 0.05;
    x.beginPath();
    x.moveTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78);
    x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    x.stroke();
  }
  rgbaGrain(x, r * 2, r * 2, 0.15);
  if (!white) {
    for (let i = 0; i < 14; i++) {
      x.fillStyle = `rgba(60,90,70,${rng.range(0.08, 0.2)})`; // verdigris
      x.beginPath();
      x.arc(rng.range(-r, r), rng.range(-r, r), rng.range(r * 0.05, r * 0.2), 0, TAU);
      x.fill();
    }
  }
  x.restore();
  // flat face
  const f = x.createRadialGradient(-r * 0.2, -r * 0.25, 0, 0, 0, r * 0.78);
  f.addColorStop(0, white ? 'rgba(255,255,255,0.35)' : 'rgba(255,230,200,0.18)');
  f.addColorStop(1, 'rgba(0,0,0,0.12)');
  x.fillStyle = f;
  x.beginPath();
  x.arc(0, 0, r * 0.78, 0, TAU);
  x.fill();
  x.lineWidth = r * 0.04;
  x.strokeStyle = 'rgba(0,0,0,0.25)';
  x.beginPath();
  x.arc(0, 0, r * 0.78, Math.PI * 1.1, Math.PI * 2.1);
  x.stroke();
  x.strokeStyle = 'rgba(255,255,255,0.4)';
  x.beginPath();
  x.arc(0, 0, r * 0.78, Math.PI * 0.1, Math.PI * 1.1);
  x.stroke();
}

function drawTile(x, s, white, rng) {
  const rad = s * 0.08;
  const p = new Path2D();
  if (p.roundRect) p.roundRect(-s / 2, -s / 2, s, s, rad);
  else p.rect(-s / 2, -s / 2, s, s);
  const base = white ? '#c9cbc6' : '#7a4a2c';
  x.fillStyle = base;
  x.fill(p);
  x.save();
  x.clip(p);
  if (white) {
    // galvanised spangle
    for (let i = 0; i < 40; i++) {
      const v = rng.range(-1, 1);
      x.fillStyle = v > 0 ? `rgba(255,255,255,${v * 0.25})` : `rgba(40,45,50,${-v * 0.18})`;
      x.beginPath();
      const cx = rng.range(-s / 2, s / 2);
      const cy = rng.range(-s / 2, s / 2);
      const rr = rng.range(s * 0.05, s * 0.18);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + rng.range(-0.3, 0.3);
        const d = rr * rng.range(0.6, 1.2);
        if (k) x.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
        else x.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
      }
      x.fill();
    }
    for (let i = 0; i < 10; i++) {
      x.fillStyle = `rgba(150,90,50,${rng.range(0.05, 0.18)})`;
      const ex = rng.chance(0.5) ? rng.sign() * s * 0.48 : rng.range(-s / 2, s / 2);
      const ey = rng.range(-s / 2, s / 2);
      x.beginPath();
      x.arc(ex, ey, rng.range(s * 0.02, s * 0.08), 0, TAU);
      x.fill();
    }
  } else {
    for (let i = 0; i < 60; i++) {
      const t = rng.next();
      x.fillStyle =
        t < 0.45
          ? `rgba(180,95,40,${rng.range(0.15, 0.45)})`
          : t < 0.8
            ? `rgba(45,22,10,${rng.range(0.15, 0.4)})`
            : `rgba(120,70,40,${rng.range(0.2, 0.5)})`;
      x.beginPath();
      x.arc(rng.range(-s / 2, s / 2), rng.range(-s / 2, s / 2), rng.range(s * 0.01, s * 0.12), 0, TAU);
      x.fill();
    }
  }
  rgbaGrain(x, s, s, 0.25);
  const g = x.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  x.fillStyle = g;
  x.fillRect(-s / 2, -s / 2, s, s);
  x.restore();
  x.lineWidth = Math.max(0.8, s * 0.025);
  x.strokeStyle = white ? 'rgba(60,62,60,0.5)' : 'rgba(30,15,5,0.6)';
  x.stroke(p);
  // rivets
  x.fillStyle = white ? 'rgba(90,92,90,0.6)' : 'rgba(30,15,5,0.6)';
  for (const [rx, ry] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    x.beginPath();
    x.arc(rx * s * 0.4, ry * s * 0.4, s * 0.025, 0, TAU);
    x.fill();
  }
}

function drawPaper(x, s, kind, rng) {
  const pts = tornPoly(s, s * rng.range(0.92, 1.04), rng, { amp: s * 0.025, step: Math.max(1.2, s * 0.03), rim: s * 0.03, torn: [true, true, true, true] });
  x.save();
  x.translate(-s / 2, -s / 2);
  x.fillStyle = kind.startsWith('kraft') || kind === 'dark' ? '#e3caa2' : '#f6f2e8';
  x.fill(polyPath(pts));
  x.clip(polyPath(pts, true));
  fillPaper(x, kind, s, s, rng, rng.range(-0.2, 0.2));
  shade(x, s, s, rng, 0.8);
  x.restore();
}

export function drawWood(x, rx, ry, rng) {
  const p = new Path2D();
  p.ellipse(0, 0, rx, ry, 0, 0, TAU);
  const g = x.createRadialGradient(-rx * 0.2, -ry * 0.25, 0, 0, 0, Math.max(rx, ry));
  g.addColorStop(0, '#b1835a');
  g.addColorStop(0.6, '#7d5434');
  g.addColorStop(1, '#3a2414');
  x.fillStyle = g;
  x.fill(p);
  x.save();
  x.clip(p);
  const ox = rng.range(-rx * 0.2, rx * 0.2);
  const oy = rng.range(-ry * 0.1, ry * 0.3);
  for (let i = 1; i < 16; i++) {
    x.strokeStyle = `rgba(40,20,8,${rng.range(0.12, 0.3)})`;
    x.lineWidth = rng.range(0.4, 1.4);
    x.beginPath();
    const k = i / 16;
    for (let a = 0; a <= TAU + 0.01; a += TAU / 40) {
      const wob = 1 + Math.sin(a * 3 + i) * 0.04 + rng.gauss() * 0.01;
      const px = ox + Math.cos(a) * rx * k * 1.25 * wob;
      const py = oy + Math.sin(a) * ry * k * 1.25 * wob;
      if (a === 0) x.moveTo(px, py);
      else x.lineTo(px, py);
    }
    x.stroke();
  }
  // burnt edge
  const bg = x.createRadialGradient(0, 0, Math.min(rx, ry) * 0.6, 0, 0, Math.max(rx, ry));
  bg.addColorStop(0, 'rgba(20,10,5,0)');
  bg.addColorStop(1, 'rgba(20,10,5,0.55)');
  x.fillStyle = bg;
  x.fillRect(-rx, -ry, rx * 2, ry * 2);
  rgbaGrain(x, rx * 2, ry * 2, 0.2);
  x.restore();
  x.lineWidth = Math.max(1, rx * 0.06);
  x.strokeStyle = 'rgba(40,24,12,0.85)';
  x.stroke(p);
}

/* -------------------------------------------------------------- the piece */

const SCALE = { p: 0.62, r: 0.74, n: 0.84, b: 0.84, q: 0.84, k: 0.9 };

// Returns { body, shadow, W, H, res } — canvases sized W×H CSS px.
export function pieceSprite(type, color, sq, rng) {
  const white = color === 'w';
  const size = sq * SCALE[type];
  const pad = Math.ceil(sq * 0.12);
  const W = size + pad * 2;
  const H = W;
  const res = Math.min(P.dpr * 1.25, 3);
  const body = mkCanvas(W * res, H * res);
  const x = body.getContext('2d');
  x.scale(res, res);
  x.translate(W / 2, H / 2);
  const s = size;
  const wear = 0.28;
  if (type === 'p') {
    const m = rng.pick(white ? BUTTONS_W : BUTTONS_B);
    drawButton(x, s / 2, m, rng);
    stampGlyph(x, 'p', white, 0, s * 0.01, s * 0.66, { wear, weight: 5.5 });
  } else if (type === 'r') {
    drawTile(x, s, white, rng);
    stampGlyph(x, 'r', white, 0, s * 0.02, s * 0.82, { wear });
  } else if (type === 'n') {
    drawPaper(x, s, white ? rng.pick(['cream', 'white', 'cream']) : rng.pick(['dark', 'kraft2']), rng);
    stampGlyph(x, 'n', white, s * 0.01, s * 0.02, s * 0.86, { wear });
  } else if (type === 'b') {
    if (white) {
      // a cut-out of cream paper following the glyph
      x.save();
      x.shadowColor = 'rgba(0,0,0,0)';
      glyphCut(x, 'b', 0, 0, s * 0.92, 7, '#efe7d3');
      x.globalCompositeOperation = 'source-atop';
      x.translate(-s / 2, -s / 2);
      fillPaper(x, 'cream', s, s, rng);
      shade(x, s, s, rng, 0.7);
      x.restore();
      stampGlyph(x, 'b', true, 0, 0, s * 0.8, { wear });
    } else {
      drawWood(x, s * 0.36, s * 0.5, rng);
      stampGlyph(x, 'b', false, 0, s * 0.02, s * 0.78, { wear });
    }
  } else if (type === 'q') {
    drawCap(x, s / 2, white, rng);
    stampGlyph(x, 'q', white, 0, s * 0.01, s * 0.64, { wear, weight: 5 });
  } else if (type === 'k') {
    drawPaper(x, s, white ? 'cream' : rng.pick(['dark', 'kraft2']), rng);
    stampGlyph(x, 'k', white, 0, s * 0.01, s * 0.86, { wear, color: white ? RED : INK, weight: 5 });
  }
  const shadow = shadowOf(body, clamp(sq * 0.06, 2, 8), res, 0.55);
  return { body, shadow, W, H, res };
}

// Small helper for UI: a lone glyph stamp on a transparent canvas.
export function glyphCanvas(type, white, size, color) {
  const res = P.dpr;
  const c = mkCanvas(size * res, size * res);
  const x = c.getContext('2d');
  x.scale(res, res);
  stampGlyph(x, type, white, size / 2, size / 2, size, { color, mode: 'source-over', wear: 0.2 });
  return c;
}

export { tornCircle };
