// The surrounding collage. Torn sheets, halftone eyes, rotoreliefs, gears, a bicycle
// wheel, a pointing hand, threads and tape — all of it jolts when a move lands, and
// slowly re-composes itself by chance.
import { Sprite, tween, ease, motion } from './anim.js';
import {
  P,
  TAU,
  INK,
  RED,
  clamp,
  lerp,
  mkCanvas,
  scrap,
  blank,
  ink,
  halftone,
  headline,
  asemicRun,
  IMAGES,
  eyeFn,
  fillPaper,
  shade,
  withShadow,
  rgbaGrain,
  tornPoly,
  polyPath,
} from './paint.js';
import { drawButton, BUTTONS_W, BUTTONS_B, stampGlyph } from './pieces.js';
import { makeRng } from './rng.js';

const SHEET_KINDS = [
  ['news', 3],
  ['news2', 2],
  ['kraft', 2],
  ['cream', 2],
  ['white', 1],
  ['grid', 1],
  ['music', 1],
  ['crumple', 1],
  ['card', 1],
  ['grey', 1],
  ['black', 0.6],
  ['red', 0.35],
  ['ochre', 0.35],
  ['blue', 0.35],
  ['rose', 0.3],
];
const LIGHT_KINDS = new Set(['news', 'news2', 'cream', 'white', 'grid', 'music', 'crumple', 'grey']);
const STAMP_COLORS = ['#a8473a', '#557055', '#4f6683', '#6f5a86', '#b0813a', '#3d3d3d'];

function div(cls, parent) {
  const e = document.createElement('div');
  e.className = cls;
  if (parent) parent.appendChild(e);
  return e;
}

function spriteEl(sp, cls = 'sp') {
  const e = div(cls);
  e.style.width = `${sp.W}px`;
  e.style.height = `${sp.H}px`;
  const inner = div('fill inner', e);
  sp.canvas.className = 'fill';
  inner.appendChild(sp.canvas);
  return e;
}

/* ------------------------------------------------------------- builders */

function sheet(rng, u, big = 1) {
  const kind = rng.weighted(SHEET_KINDS);
  const w = u * rng.range(15, 34) * big;
  const h = u * rng.range(17, 42) * big;
  const light = LIGHT_KINDS.has(kind);
  let decorate = null;
  const r = rng.next();
  if (light && r < 0.18) {
    decorate = (x, w2, h2, rr) => {
      x.save();
      x.translate(w2 * 0.08, h2 * 0.12);
      headline(x, 0, h2 * 0.05, w2 * 0.84, h2 * 0.1, rr, [INK, INK, RED]);
      x.restore();
    };
  } else if (r < 0.3) {
    decorate = (x, w2, h2, rr) => {
      const fn = IMAGES[rr.pick(['sphere', 'crowd', 'checker', 'moon', 'rings'])](rr);
      const bw = w2 * rr.range(0.5, 0.8);
      const bh = h2 * rr.range(0.35, 0.6);
      halftone(x, rr.range(0, w2 - bw), rr.range(0, h2 - bh), bw, bh, Math.max(2.2, u * 0.55), fn, light ? 'rgba(28,24,20,0.85)' : 'rgba(20,16,12,0.7)');
    };
  } else if (r < 0.4) {
    decorate = (x, w2, h2, rr) => {
      ink(
        x,
        (c) => {
          c.strokeStyle = rr.chance(0.6) ? RED : INK;
          c.lineWidth = u * rr.range(0.6, 1.6);
          c.beginPath();
          c.arc(rr.range(0.3, 0.7) * w2, rr.range(0.3, 0.7) * h2, Math.min(w2, h2) * rr.range(0.2, 0.38), 0, TAU);
          c.stroke();
        },
        { wear: 0.4, alpha: 0.85 },
      );
    };
  } else if (r < 0.48) {
    decorate = (x, w2, h2, rr) => {
      ink(
        x,
        (c) => {
          c.fillStyle = rr.chance(0.5) ? INK : RED;
          c.translate(rr.range(0.2, 0.8) * w2, rr.range(0.2, 0.8) * h2);
          c.rotate(rr.range(0, TAU));
          const s = Math.min(w2, h2) * rr.range(0.25, 0.45);
          if (rr.chance(0.5)) c.fillRect(-s / 2, -s / 2, s, s);
          else {
            c.beginPath();
            c.moveTo(0, -s / 2);
            c.lineTo(s / 2, s / 2);
            c.lineTo(-s / 2, s / 2);
            c.fill();
          }
        },
        { wear: 0.25, alpha: 0.9 },
      );
    };
  } else if (light && r < 0.58) {
    // a sound poem: tiny lines of nonsense script broken by big typographic shapes
    decorate = (x, w2, h2, rr) => {
      let y = h2 * 0.1;
      while (y < h2 * 0.92) {
        if (rr.chance(0.3)) {
          const hh = u * rr.range(1.4, 3);
          y += hh * 1.3;
          headline(x, w2 * rr.range(0.05, 0.3), y, w2 * rr.range(0.6, 0.95), hh, rr, rr.chance(0.3) ? [RED, INK] : [INK]);
        } else {
          const hh = u * rr.range(0.32, 0.45);
          y += hh * 3;
          x.strokeStyle = 'rgba(28,24,20,0.85)';
          x.lineWidth = Math.max(0.5, hh * 0.18);
          x.lineCap = 'round';
          x.beginPath();
          const x0 = w2 * rr.range(0.05, 0.3);
          asemicRun(x, x0, y, Math.min(w2 * 0.95, x0 + w2 * rr.range(0.3, 0.7)), hh, rr);
          x.stroke();
        }
      }
    };
  }
  return { sp: scrap(w, h, kind, rng, { decorate }), cls: 'sheet', mobility: 0.55 };
}

function headlineScrap(rng, u) {
  const w = u * rng.range(13, 26);
  const h = u * rng.range(3.6, 6.5);
  const kind = rng.pick(['white', 'cream', 'news', 'grey', 'ochre', 'rose']);
  return {
    sp: scrap(w, h, kind, rng, {
      torn: [rng.chance(0.4), true, rng.chance(0.4), true],
      decorate: (x, w2, h2, rr) => headline(x, h2 * 0.25, h2 * 0.8, w2 - h2 * 0.25, h2 * 0.6, rr, rr.chance(0.3) ? [RED, INK] : [INK]),
    }),
    cls: 'mid',
    mobility: 1,
  };
}

function photoScrap(rng, u) {
  const w = u * rng.range(9, 17);
  const h = u * rng.range(10, 19);
  const img = rng.pick(['sphere', 'crowd', 'checker', 'moon', 'rings', 'gradient', 'eye']);
  const tint = rng.chance(0.35) ? rng.pick(['rgba(170,40,30,0.18)', 'rgba(60,90,130,0.18)', 'rgba(200,150,50,0.2)']) : null;
  return {
    sp: scrap(w, h, rng.pick(['news', 'white', 'grey']), rng, {
      decorate: (x, w2, h2, rr) => {
        const m = Math.min(w2, h2) * 0.08;
        halftone(x, m, m, w2 - m * 2, h2 - m * 2, Math.max(2, u * 0.5), IMAGES[img](rr), 'rgba(26,22,18,0.88)');
        if (tint) {
          x.fillStyle = tint;
          x.globalCompositeOperation = 'multiply';
          x.fillRect(0, 0, w2, h2);
          x.globalCompositeOperation = 'source-over';
        }
      },
    }),
    cls: 'mid',
    mobility: 1,
  };
}

function disc(rng, u) {
  const r = u * rng.range(2.5, 7.5);
  const kind = rng.pick(['red', 'black', 'ochre', 'blue', 'cream', 'red', 'black']);
  const clean = rng.chance(0.6);
  return {
    sp: scrap(r * 2, r * 2, kind, rng, { shape: 'circle', tornCircle: !clean, rim: clean ? 0 : undefined, amp: clean ? 0.4 : undefined }),
    cls: 'mid',
    mobility: 1.2,
  };
}

function rotorelief(rng, u) {
  const r = u * rng.range(5.5, 9.5);
  const b = blank(r * 2, r * 2);
  const x = b.ctx;
  withShadow(x, b.res, 1, (x) => {
    x.fillStyle = '#efe9dc';
    x.beginPath();
    x.arc(r, r, r, 0, TAU);
    x.fill();
  });
  x.save();
  x.beginPath();
  x.arc(r, r, r, 0, TAU);
  x.clip();
  fillPaper(x, 'white', r * 2, r * 2, rng);
  const n = rng.int(5, 9);
  const accent = rng.int(0, n - 1);
  const accentC = rng.pick(['#c49641', '#6f8796', INK]);
  for (let i = 0; i < n; i++) {
    const k = 1 - i / n;
    const off = r * 0.16 * Math.sin(i * 1.3) * (1 - k * 0.3);
    x.strokeStyle = i === accent ? accentC : INK;
    x.lineWidth = r * rng.range(0.025, 0.07);
    x.beginPath();
    x.arc(r + off, r + off * 0.6, r * 0.93 * k, 0, TAU);
    x.stroke();
  }
  if (rng.chance(0.5)) {
    x.fillStyle = INK;
    x.beginPath();
    x.arc(r + r * 0.18, r + r * 0.1, r * 0.08, 0, TAU);
    x.fill();
  }
  shade(x, r * 2, r * 2, rng, 0.6);
  x.restore();
  x.lineWidth = Math.max(0.8, r * 0.015);
  x.strokeStyle = 'rgba(40,30,20,0.4)';
  x.beginPath();
  x.arc(r, r, r - 0.5, 0, TAU);
  x.stroke();
  return { sp: b, cls: 'mid', mobility: 0.8, spinner: { speed: rng.range(8, 16) * rng.sign() } };
}

function wheel(rng, u) {
  const r = u * rng.range(7, 11);
  const b = blank(r * 2, r * 2);
  const x = b.ctx;
  withShadow(x, b.res, 0.7, (x) => {
    x.strokeStyle = '#1f1c19';
    x.lineWidth = r * 0.07;
    x.beginPath();
    x.arc(r, r, r * 0.95, 0, TAU);
    x.stroke();
  });
  x.strokeStyle = 'rgba(160,160,155,0.95)';
  x.lineWidth = r * 0.025;
  x.beginPath();
  x.arc(r, r, r * 0.88, 0, TAU);
  x.stroke();
  x.strokeStyle = 'rgba(40,38,36,0.85)';
  x.lineWidth = Math.max(0.5, r * 0.007);
  const n = 32;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const hubA = a + (i % 2 ? 0.35 : -0.35);
    x.beginPath();
    x.moveTo(r + Math.cos(hubA) * r * 0.07, r + Math.sin(hubA) * r * 0.07);
    x.lineTo(r + Math.cos(a) * r * 0.88, r + Math.sin(a) * r * 0.88);
    x.stroke();
  }
  withShadow(x, b.res, 0.5, (x) => {
    const g = x.createRadialGradient(r - r * 0.03, r - r * 0.03, 0, r, r, r * 0.09);
    g.addColorStop(0, '#e8e8e4');
    g.addColorStop(1, '#6e6e6a');
    x.fillStyle = g;
    x.beginPath();
    x.arc(r, r, r * 0.09, 0, TAU);
    x.fill();
  });
  return { sp: b, cls: 'mid', mobility: 0.7, wheel: true };
}

function gearPath(R, teeth, hole) {
  const p = new Path2D();
  const inner = R * 0.82;
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * TAU;
    const a1 = ((i + 0.18) / teeth) * TAU;
    const a2 = ((i + 0.32) / teeth) * TAU;
    const a3 = ((i + 0.5) / teeth) * TAU;
    const a4 = ((i + 0.68) / teeth) * TAU;
    if (i === 0) p.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
    p.lineTo(Math.cos(a1) * inner, Math.sin(a1) * inner);
    p.lineTo(Math.cos(a2) * R, Math.sin(a2) * R);
    p.lineTo(Math.cos(a3) * R, Math.sin(a3) * R);
    p.lineTo(Math.cos(a4) * inner, Math.sin(a4) * inner);
  }
  p.closePath();
  p.moveTo(hole, 0);
  p.arc(0, 0, hole, 0, TAU, true);
  return p;
}

function gearCanvas(R, teeth, kind, rng) {
  const b = blank(R * 2, R * 2);
  const x = b.ctx;
  const path = gearPath(R, teeth, R * 0.18);
  x.translate(R, R);
  withShadow(x, b.res, 0.9, (x) => {
    x.fillStyle = '#d8c7a6';
    x.fill(path, 'evenodd');
  });
  x.save();
  x.clip(path, 'evenodd');
  x.translate(-R, -R);
  fillPaper(x, kind, R * 2, R * 2, rng);
  shade(x, R * 2, R * 2, rng, 0.8);
  x.translate(R, R);
  if (rng.chance(0.6)) {
    // spokes drawn like a Picabia diagram
    x.strokeStyle = kind === 'black' ? 'rgba(230,220,200,0.6)' : 'rgba(28,24,20,0.7)';
    x.lineWidth = Math.max(0.6, R * 0.03);
    x.beginPath();
    x.arc(0, 0, R * 0.6, 0, TAU);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      x.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2);
      x.lineTo(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6);
    }
    x.stroke();
  }
  x.restore();
  return b;
}

function gears(rng, u) {
  const R1 = u * rng.range(3.5, 6.5);
  const t1 = Math.max(8, Math.round(R1 / (u * 0.45)));
  const pair = rng.chance(0.65);
  const R2 = pair ? u * rng.range(2.5, 5) : 0;
  const t2 = pair ? Math.max(7, Math.round((t1 * R2) / R1)) : 0;
  const k1 = rng.pick(['black', 'kraft', 'grey', 'ochre', 'red']);
  const k2 = rng.pick(['black', 'kraft', 'cream', 'blue']);
  const g1 = gearCanvas(R1, t1, k1, rng);
  const a = rng.range(0, TAU);
  const dist = (R1 + R2) * 0.9;
  const W = pair ? Math.max(R1 * 2, R1 + Math.abs(Math.cos(a)) * dist + R2) + Math.abs(Math.cos(a)) * dist : R1 * 2;
  const H = pair ? Math.max(R1 * 2, R1 + Math.abs(Math.sin(a)) * dist + R2) + Math.abs(Math.sin(a)) * dist : R1 * 2;
  const box = { W: W + g1.pad * 2, H: H + g1.pad * 2 };
  const cx = box.W / 2;
  const cy = box.H / 2;
  const parts = [{ c: g1, x: cx - (pair ? (Math.cos(a) * dist) / 2 : 0), y: cy - (pair ? (Math.sin(a) * dist) / 2 : 0), teeth: t1, dir: 1 }];
  if (pair) {
    const g2 = gearCanvas(R2, t2, k2, rng);
    parts.push({ c: g2, x: parts[0].x + Math.cos(a) * dist, y: parts[0].y + Math.sin(a) * dist, teeth: t2, dir: -1 });
  }
  return { box, parts, cls: 'mid', mobility: 0.7, gears: true };
}

function stamp(rng, u) {
  const w = u * rng.range(5, 8);
  const h = w * rng.range(1.15, 1.35);
  const col = rng.pick(STAMP_COLORS);
  const b = blank(w, h);
  const x = b.ctx;
  const bite = Math.max(1.2, u * 0.32);
  const path = new Path2D();
  path.rect(0, 0, w, h);
  withShadow(x, b.res, 0.8, (x) => {
    x.fillStyle = '#f3efe4';
    x.fill(path);
  });
  x.save();
  x.globalCompositeOperation = 'destination-out';
  for (let px = bite; px < w; px += bite * 2.4) {
    for (const py of [0, h]) {
      x.beginPath();
      x.arc(px, py, bite * 0.7, 0, TAU);
      x.fill();
    }
  }
  for (let py = bite; py < h; py += bite * 2.4) {
    for (const px of [0, w]) {
      x.beginPath();
      x.arc(px, py, bite * 0.7, 0, TAU);
      x.fill();
    }
  }
  x.restore();
  const m = w * 0.13;
  x.save();
  x.beginPath();
  x.rect(m, m, w - m * 2, h - m * 2);
  x.clip();
  x.fillStyle = col;
  x.globalAlpha = 0.9;
  x.fillRect(m, m, w - m * 2, h - m * 2);
  x.globalAlpha = 1;
  const t = rng.int(0, 3);
  if (t === 0) halftone(x, m, m, w - m * 2, h - m * 2, Math.max(1.6, u * 0.35), IMAGES.sphere(), 'rgba(20,15,10,0.6)');
  else if (t === 1) {
    stampGlyph(x, rng.pick(['n', 'k', 'q', 'b', 'r']), rng.chance(0.5), w / 2, h / 2, Math.min(w, h) * 0.62, { color: '#f4ecd8', mode: 'source-over', wear: 0.25 });
  } else if (t === 2) {
    x.strokeStyle = 'rgba(245,238,220,0.85)';
    x.lineWidth = w * 0.04;
    for (let i = 0; i < 4; i++) {
      x.beginPath();
      x.arc(w / 2, h / 2, (i + 1) * w * 0.09, 0, TAU);
      x.stroke();
    }
  } else {
    halftone(x, m, m, w - m * 2, h - m * 2, Math.max(1.6, u * 0.35), IMAGES.eye(), 'rgba(20,15,10,0.62)');
  }
  rgbaGrain(x, w, h, 0.15);
  x.restore();
  if (rng.chance(0.6)) {
    // a cancellation mark (wavy lines)
    ink(
      x,
      (c) => {
        c.strokeStyle = INK;
        c.lineWidth = Math.max(0.6, w * 0.025);
        const ox = rng.range(-w * 0.3, w * 0.3);
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          for (let k = 0; k <= 20; k++) {
            const px = ox + (k / 20) * w * 1.2;
            const py = h * 0.3 + i * h * 0.1 + Math.sin(k * 0.9) * h * 0.03;
            if (k) c.lineTo(px, py);
            else c.moveTo(px, py);
          }
          c.stroke();
        }
      },
      { wear: 0.45, alpha: 0.7 },
    );
  }
  return { sp: b, cls: 'small', mobility: 1.4 };
}

function ticket(rng, u) {
  const w = u * rng.range(9, 14);
  const h = u * rng.range(3.8, 5.5);
  const kind = rng.pick(['ochre', 'rose', 'blue', 'cream', 'grey']);
  return {
    sp: scrap(w, h, kind, rng, {
      torn: [false, rng.chance(0.5), false, rng.chance(0.5)],
      decorate: (x, w2, h2, rr) => {
        x.strokeStyle = 'rgba(30,25,20,0.55)';
        x.setLineDash([u * 0.3, u * 0.3]);
        x.lineWidth = Math.max(0.5, u * 0.08);
        x.beginPath();
        x.moveTo(w2 * 0.72, 0);
        x.lineTo(w2 * 0.72, h2);
        x.stroke();
        x.setLineDash([]);
        x.strokeStyle = 'rgba(28,24,20,0.8)';
        x.lineWidth = Math.max(0.6, u * 0.12);
        x.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          x.beginPath();
          asemicRun(x, w2 * 0.08, h2 * (0.35 + i * 0.22), w2 * 0.66, h2 * 0.08, rr);
          x.stroke();
        }
        x.globalCompositeOperation = 'destination-out';
        x.beginPath();
        x.arc(w2 * 0.86, h2 * 0.5, h2 * 0.13, 0, TAU);
        x.fill();
        x.globalCompositeOperation = 'source-over';
      },
    }),
    cls: 'small',
    mobility: 1.3,
  };
}

function bar(rng, u) {
  const horiz = rng.chance(0.6);
  const L = u * rng.range(10, 28);
  const T = u * rng.range(1.2, 2.6);
  return {
    sp: scrap(horiz ? L : T, horiz ? T : L, rng.pick(['black', 'black', 'red', 'ochre']), rng, {
      torn: horiz ? [false, true, false, true] : [true, false, true, false],
    }),
    cls: 'small',
    mobility: 1,
  };
}

export function tape(rng, u, len) {
  const w = len ?? u * rng.range(6, 12);
  const h = u * rng.range(2, 2.8);
  const b = blank(w, h, { pad: Math.ceil(u * 0.6) });
  const x = b.ctx;
  const p = new Path2D();
  const zig = (x0, dir) => {
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const yy = (i / n) * h;
      const xx = x0 + dir * (i % 2 ? h * 0.06 : 0) + rng.gauss() * h * 0.03;
      if (dir > 0) p.lineTo(xx, h - yy);
      else p.lineTo(xx, yy);
    }
  };
  p.moveTo(0, 0);
  zig(w, -1);
  zig(0, 1);
  p.closePath();
  withShadow(x, b.res, 0.3, (x) => {
    x.fillStyle = 'rgba(226,212,172,0.82)';
    x.fill(p);
  });
  x.save();
  x.clip(p);
  rgbaGrain(x, w, h, 0.18);
  x.fillStyle = 'rgba(255,255,240,0.12)';
  x.fillRect(0, 0, w, h * 0.12);
  x.fillStyle = 'rgba(120,100,60,0.12)';
  x.fillRect(0, h * 0.88, w, h * 0.12);
  x.restore();
  return { sp: b, cls: 'tape', mobility: 1.6 };
}

function looseButton(rng, u) {
  const r = u * rng.range(1.4, 2.8);
  const b = blank(r * 2, r * 2, { pad: Math.ceil(u * 0.8) });
  const x = b.ctx;
  x.translate(r, r);
  withShadow(x, b.res, 0.7, (x) => {
    x.fillStyle = '#888';
    x.beginPath();
    x.arc(0, 0, r * 0.98, 0, TAU);
    x.fill();
  });
  const pal = rng.chance(0.5) ? BUTTONS_W : BUTTONS_B;
  const m = rng.chance(0.25) ? { hi: '#e06a55', base: '#b8382a', lo: '#5e1a12', style: 'dish' } : rng.pick(pal);
  drawButton(x, r, m, rng);
  const holes = rng.pick([2, 4, 4]);
  x.fillStyle = 'rgba(25,15,10,0.8)';
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * TAU + Math.PI / 4;
    x.beginPath();
    x.arc(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25, r * 0.1, 0, TAU);
    x.fill();
  }
  if (rng.chance(0.5)) {
    x.strokeStyle = 'rgba(160,38,28,0.9)';
    x.lineWidth = r * 0.07;
    x.beginPath();
    x.moveTo(Math.cos(Math.PI / 4) * r * 0.25, Math.sin(Math.PI / 4) * r * 0.25);
    x.lineTo(Math.cos((Math.PI * 5) / 4) * r * 0.25, Math.sin((Math.PI * 5) / 4) * r * 0.25);
    if (holes === 4) {
      x.moveTo(Math.cos((Math.PI * 3) / 4) * r * 0.25, Math.sin((Math.PI * 3) / 4) * r * 0.25);
      x.lineTo(Math.cos((Math.PI * 7) / 4) * r * 0.25, Math.sin((Math.PI * 7) / 4) * r * 0.25);
    }
    x.stroke();
  }
  return { sp: b, cls: 'small', mobility: 1.6 };
}

function handPath() {
  // a manicule ☞ in a 100×60 box, pointing right
  const p = new Path2D();
  p.moveTo(4, 18);
  p.lineTo(22, 18);
  p.lineTo(22, 50);
  p.lineTo(4, 50);
  p.closePath();
  const q = new Path2D(
    'M22 20 C30 14 38 12 46 14 L92 14 C98 14 99 23 92 24 L58 25 C60 27 60 30 58 32 C62 34 62 38 58 40 C61 42 61 46 57 48 C58 51 56 54 52 54 L30 54 C26 54 22 52 22 48 Z',
  );
  return [p, q];
}

function hand(rng, u) {
  const w = u * rng.range(11, 15);
  const h = w * 0.6;
  const b = blank(w, h);
  const x = b.ctx;
  const paths = handPath();
  x.save();
  x.scale(w / 100, h / 60);
  withShadow(x, b.res, 0.8, (x) => {
    x.fillStyle = '#efe8d6';
    paths.forEach((p) => x.fill(p));
  });
  x.restore();
  x.save();
  x.scale(w / 100, h / 60);
  x.clip(paths[1]);
  x.restore();
  ink(
    x,
    (c) => {
      c.scale(w / 100, h / 60);
      c.strokeStyle = INK;
      c.fillStyle = INK;
      c.lineWidth = 2.6;
      c.lineJoin = 'round';
      paths.forEach((p) => c.stroke(p));
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(58, 25);
      c.lineTo(44, 25);
      c.moveTo(58, 32);
      c.lineTo(46, 32);
      c.moveTo(58, 40);
      c.lineTo(46, 40);
      c.moveTo(57, 48);
      c.lineTo(46, 48);
      c.moveTo(34, 22);
      c.quadraticCurveTo(40, 30, 32, 38);
      for (let i = 0; i < 3; i++) {
        c.moveTo(7, 24 + i * 9);
        c.lineTo(19, 24 + i * 9);
      }
      c.stroke();
    },
    { wear: 0.25, alpha: 0.95 },
  );
  return { sp: b, cls: 'special', mobility: 0.6, hand: true };
}

function star(rng, u) {
  const r = u * rng.range(2.5, 5);
  const b = blank(r * 2, r * 2);
  const x = b.ctx;
  const n = rng.int(5, 12);
  const p = new Path2D();
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * TAU;
    const rr = i % 2 ? r * rng.range(0.25, 0.45) : r * rng.range(0.85, 1);
    const px = r + Math.cos(a) * rr;
    const py = r + Math.sin(a) * rr;
    if (i) p.lineTo(px, py);
    else p.moveTo(px, py);
  }
  p.closePath();
  const kind = rng.pick(['black', 'red', 'ochre', 'news']);
  withShadow(x, b.res, 0.8, (x) => {
    x.fillStyle = '#ddd';
    x.fill(p);
  });
  x.save();
  x.clip(p);
  fillPaper(x, kind, r * 2, r * 2, rng);
  x.restore();
  return { sp: b, cls: 'small', mobility: 1.4 };
}

function arrowCut(rng, u) {
  const L = u * rng.range(8, 15);
  const T = L * 0.42;
  const b = blank(L, T);
  const x = b.ctx;
  const p = new Path2D();
  p.moveTo(0, T * 0.35);
  p.lineTo(L * 0.62, T * 0.35);
  p.lineTo(L * 0.62, 0);
  p.lineTo(L, T / 2);
  p.lineTo(L * 0.62, T);
  p.lineTo(L * 0.62, T * 0.65);
  p.lineTo(0, T * 0.65);
  p.closePath();
  const kind = rng.pick(['black', 'red', 'kraft', 'news']);
  withShadow(x, b.res, 0.8, (x) => {
    x.fillStyle = '#ccc';
    x.fill(p);
  });
  x.save();
  x.clip(p);
  fillPaper(x, kind, L, T, rng);
  x.restore();
  return { sp: b, cls: 'small', mobility: 1.2 };
}

function thread(rng, u, len) {
  const w = len;
  const h = u * rng.range(4, 9);
  const b = blank(w, h, { pad: Math.ceil(u * 1.2) });
  const x = b.ctx;
  const pts = [];
  const n = 5;
  for (let i = 0; i <= n; i++) pts.push([(i / n) * w, h / 2 + rng.gauss() * h * 0.3]);
  const path = new Path2D();
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1];
    const [qx, qy] = pts[i];
    path.bezierCurveTo(px + (qx - px) * 0.5, py, px + (qx - px) * 0.5, qy, qx, qy);
  }
  withShadow(x, b.res, 0.35, (x) => {
    x.strokeStyle = '#a3261c';
    x.lineWidth = Math.max(1, u * 0.2);
    x.lineCap = 'round';
    x.stroke(path);
  });
  x.strokeStyle = 'rgba(255,200,180,0.35)';
  x.lineWidth = Math.max(0.4, u * 0.05);
  x.setLineDash([u * 0.4, u * 0.5]);
  x.stroke(path);
  x.setLineDash([]);
  x.fillStyle = '#7f1b13';
  for (const [px, py] of [pts[0], pts[pts.length - 1]]) {
    x.beginPath();
    x.arc(px, py, Math.max(1.2, u * 0.32), 0, TAU);
    x.fill();
  }
  return { sp: b, cls: 'thread', mobility: 1.2 };
}

/* ----------------------------------------------------------- composites */

function eyeComposite(rng, w) {
  const h = w * 0.58;
  const u = P.u;
  const pad = Math.ceil(clamp(u * 1.1, 4, 14));
  const W = w + pad * 2;
  const H = h + pad * 2;
  const rect = { x: w * 0.06, y: h * 0.04, w: w * 0.88, h: h * 0.92 };
  const cell = Math.max(1.8, u * 0.4);
  const almond = new Path2D();
  const N = 40;
  const at = (uu, top) => {
    const xx = (uu - 0.5) * 2;
    const lid = 0.46 * Math.pow(Math.max(0, 1 - xx * xx), 0.75);
    const yy = (top ? -lid : lid) - 0.04 * (1 - xx * xx);
    return [rect.x + uu * rect.w, rect.y + (0.55 + yy / 2) * rect.h];
  };
  for (let i = 0; i <= N; i++) {
    const [px, py] = at(i / N, true);
    if (i) almond.lineTo(px, py);
    else almond.moveTo(px, py);
  }
  for (let i = N; i >= 0; i--) {
    const [px, py] = at(i / N, false);
    almond.lineTo(px, py);
  }
  almond.closePath();

  // front: torn newsprint with the halftone face and an almond-shaped hole
  const front = scrap(w, h, rng.pick(['news', 'white', 'grey']), rng, {
    pad,
    texRot: 0,
    decorate: (x) => {
      x.fillStyle = 'rgba(240,235,225,0.55)';
      x.fillRect(0, 0, w, h);
      halftone(x, rect.x, rect.y, rect.w, rect.h, cell, eyeFn(0, 0, false), 'rgba(24,20,16,0.9)');
    },
  });
  const fx = front.canvas.getContext('2d');
  fx.save();
  fx.setTransform(front.res, 0, 0, front.res, pad * front.res, pad * front.res);
  fx.globalCompositeOperation = 'destination-out';
  fx.fill(almond);
  fx.restore();

  // back: the white of the eye
  const back = blank(w, h, { pad });
  back.ctx.save();
  back.ctx.clip(almond);
  back.ctx.fillStyle = '#ebe5d6';
  back.ctx.fillRect(0, 0, w, h);
  halftone(back.ctx, rect.x, rect.y, rect.w, rect.h, cell, (uu, vv) => {
    const xx = (uu - 0.5) * 2;
    const yy = (vv - 0.55) * 2;
    return 0.05 + Math.max(0, Math.abs(yy) - 0.15) * 0.4 + Math.abs(xx) * 0.06;
  }, 'rgba(24,20,16,0.85)');
  back.ctx.restore();

  // iris
  const ir = rect.w * 0.17;
  const iris = blank(ir * 2, ir * 2, { pad: 2 });
  halftone(iris.ctx, 0, 0, ir * 2, ir * 2, cell * 0.8, (uu, vv) => {
    const dx = (uu - 0.5) * 2;
    const dy = (vv - 0.5) * 2;
    const q = Math.hypot(dx, dy);
    if (q > 1) return 0;
    if (Math.hypot(dx + 0.32, dy + 0.34) < 0.17) return 0;
    if (q < 0.4) return 1;
    if (q > 0.86) return 0.95;
    return 0.42 + (q - 0.4) * 0.5;
  }, 'rgba(24,20,16,0.92)');

  // lid (for blinking)
  const lid = blank(w, h, { pad });
  lid.ctx.save();
  lid.ctx.clip(almond);
  lid.ctx.fillStyle = '#ddd5c2';
  lid.ctx.fillRect(0, 0, w, h);
  halftone(lid.ctx, rect.x, rect.y, rect.w, rect.h, cell, () => 0.3, 'rgba(24,20,16,0.9)');
  lid.ctx.strokeStyle = 'rgba(24,20,16,0.9)';
  lid.ctx.lineWidth = u * 0.4;
  const [lx0, ly0] = at(0, false);
  lid.ctx.beginPath();
  lid.ctx.moveTo(lx0, ly0);
  for (let i = 1; i <= N; i++) lid.ctx.lineTo(...at(i / N, false));
  lid.ctx.stroke();
  lid.ctx.restore();

  const centre = { x: pad + rect.x + rect.w / 2, y: pad + rect.y + rect.h * 0.53 };
  return { W, H, front, back, iris, lid, centre, range: { x: rect.w * 0.22, y: rect.h * 0.1 }, almondTop: pad + rect.y + rect.h * 0.3 };
}

function metronomeParts(size, rng) {
  const u = P.u;
  const w = size * 0.62;
  const h = size;
  const body = blank(w, h, { pad: Math.ceil(u * 0.8) });
  const x = body.ctx;
  const p = new Path2D();
  p.moveTo(w * 0.32, 0);
  p.lineTo(w * 0.68, 0);
  p.lineTo(w, h);
  p.lineTo(0, h);
  p.closePath();
  withShadow(x, body.res, 0.9, (x) => {
    x.fillStyle = '#5a3b26';
    x.fill(p);
  });
  x.save();
  x.clip(p);
  fillPaper(x, 'dark', w, h, rng, Math.PI / 2);
  // wood grain
  x.strokeStyle = 'rgba(30,15,5,0.25)';
  x.lineWidth = Math.max(0.5, w * 0.01);
  for (let i = 0; i < 18; i++) {
    const xx = rng.range(0, w);
    x.beginPath();
    x.moveTo(xx, 0);
    x.bezierCurveTo(xx + rng.gauss() * w * 0.05, h * 0.3, xx + rng.gauss() * w * 0.05, h * 0.7, xx + rng.gauss() * w * 0.03, h);
    x.stroke();
  }
  // the scale plate
  const pw = w * 0.28;
  x.fillStyle = '#ece4cf';
  x.fillRect(w / 2 - pw / 2, h * 0.08, pw, h * 0.66);
  x.strokeStyle = INK;
  x.lineWidth = Math.max(0.5, w * 0.012);
  for (let i = 0; i < 16; i++) {
    const yy = h * 0.1 + i * h * 0.04;
    const l = i % 4 === 0 ? pw * 0.7 : pw * 0.35;
    x.beginPath();
    x.moveTo(w / 2 - l / 2, yy);
    x.lineTo(w / 2 + l / 2, yy);
    x.stroke();
  }
  shade(x, w, h, rng, 1.2);
  x.restore();
  // brass foot
  x.fillStyle = '#9b7a3c';
  x.fillRect(0, h * 0.94, w, h * 0.06);

  // arm: rod + weight + an eye cut from a photograph (after Man Ray)
  const aw = size * 0.3;
  const ah = size * 0.95;
  const arm = blank(aw, ah, { pad: Math.ceil(u * 0.6) });
  const a = arm.ctx;
  withShadow(a, arm.res, 0.6, (a) => {
    a.strokeStyle = '#b9b6ae';
    a.lineWidth = Math.max(1, aw * 0.05);
    a.beginPath();
    a.moveTo(aw / 2, ah * 0.98);
    a.lineTo(aw / 2, ah * 0.1);
    a.stroke();
    a.fillStyle = '#8f8a80';
    a.fillRect(aw / 2 - aw * 0.14, ah * 0.5, aw * 0.28, ah * 0.07);
  });
  const ew = aw;
  const eh = aw * 0.62;
  const eye = scrap(ew, eh, 'white', rng, {
    pad: 0,
    shadow: 0,
    torn: [true, false, true, false],
    decorate: (c) => halftone(c, ew * 0.05, eh * 0.02, ew * 0.9, eh * 0.96, Math.max(1.6, u * 0.32), IMAGES.eye(), 'rgba(24,20,16,0.9)'),
  });
  withShadow(a, arm.res, 0.6, (a) => {
    a.drawImage(eye.canvas, 0, ah * 0.02, ew, eh);
  });
  return { body, arm, pivotY: h * 0.88 };
}

/* ---------------------------------------------------------------- view */

export class ArtView {
  constructor(root, wall) {
    this.root = root;
    this.wall = wall;
    this.items = [];
    this.extra = [];
    this.rng = makeRng();
    this.thinking = false;
  }

  build(L, seed) {
    this.L = L;
    const rng = (this.rng = makeRng(seed));
    const u = L.u;
    const { W, H } = L;
    this.root.innerHTML = '';
    this.items = [];
    this.extra = [];
    this.diag = Math.hypot(W, H);
    this.paintWall(L, rng);

    const B = L.board;
    const freeArea = (W * H - B.S * B.S) / (u * u);
    const list = [];
    const nSheets = clamp(Math.round(freeArea / 650), 3, 16);
    for (let i = 0; i < nSheets; i++) list.push(sheet(rng, u, i < 3 ? 1.15 : 1));
    const nMid = clamp(Math.round(freeArea / 420), 4, 26);
    const mids = [headlineScrap, headlineScrap, photoScrap, photoScrap, disc, disc, rotorelief, gears, star, arrowCut];
    for (let i = 0; i < nMid; i++) {
      const f = i === 0 ? rotorelief : i === 1 ? wheel : i === 2 ? gears : rng.pick(mids);
      list.push(f(rng, u));
    }
    const nSmall = clamp(Math.round(freeArea / 380), 4, 28);
    const smalls = [stamp, stamp, ticket, bar, looseButton, looseButton, star];
    for (let i = 0; i < nSmall; i++) list.push(rng.pick(smalls)(rng, u));

    // placement by coverage: big things first, spread evenly over the free space
    const g = u * 3;
    const gw = Math.ceil(W / g);
    const gh = Math.ceil(H / g);
    const grids = { sheet: new Float32Array(gw * gh), mid: new Float32Array(gw * gh), small: new Float32Array(gw * gh) };
    const inBoard = (px, py, inset = 0) => px > B.x + inset && px < B.x + B.S - inset && py > B.y + inset && py < B.y + B.S - inset;
    const ctrl = L.ctrl;
    const inCtrl = (px, py) => ctrl && px > ctrl.x && px < ctrl.x + ctrl.w && py > ctrl.y && py < ctrl.y + ctrl.h;
    const hitsCtrl = (px, py, w, h) => {
      if (!ctrl) return false;
      const r = Math.max(w, h) * 0.5;
      return px + r > ctrl.x && px - r < ctrl.x + ctrl.w && py + r > ctrl.y && py - r < ctrl.y + ctrl.h;
    };
    const score = (grid, cx, cy, w, h) => {
      let s = 0;
      const x0 = Math.max(0, Math.floor((cx - w / 2) / g));
      const x1 = Math.min(gw - 1, Math.floor((cx + w / 2) / g));
      const y0 = Math.max(0, Math.floor((cy - h / 2) / g));
      const y1 = Math.min(gh - 1, Math.floor((cy + h / 2) / g));
      for (let yy = y0; yy <= y1; yy++)
        for (let xx = x0; xx <= x1; xx++) {
          const px = (xx + 0.5) * g;
          const py = (yy + 0.5) * g;
          if (inBoard(px, py, g)) s -= 0.3;
          else s += 1 / (1 + grid[yy * gw + xx] * 3);
        }
      return s;
    };
    const mark = (grid, cx, cy, w, h) => {
      const x0 = Math.max(0, Math.floor((cx - w / 2) / g));
      const x1 = Math.min(gw - 1, Math.floor((cx + w / 2) / g));
      const y0 = Math.max(0, Math.floor((cy - h / 2) / g));
      const y1 = Math.min(gh - 1, Math.floor((cy + h / 2) / g));
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) grid[yy * gw + xx] += 1;
    };
    list.sort((a, b) => (b.sp ? b.sp.W * b.sp.H : b.box.W * b.box.H) - (a.sp ? a.sp.W * a.sp.H : a.box.W * a.box.H));
    const zBase = { sheet: 1, mid: 200, small: 400, special: 600, thread: 650, tape: 700 };
    let z = 0;
    for (const it of list) {
      const w = it.sp ? it.sp.w : it.box.W;
      const h = it.sp ? it.sp.h : it.box.H;
      const grid = grids[it.cls] || grids.small;
      let best = null;
      let bs = -Infinity;
      for (let k = 0; k < 40; k++) {
        const cx = rng.range(-w * 0.15, W + w * 0.15);
        const cy = rng.range(-h * 0.15, H + h * 0.15);
        if (inBoard(cx, cy, -Math.min(w, h) * 0.1)) continue;
        if (it.cls !== 'sheet' && hitsCtrl(cx, cy, w, h)) continue;
        const s = score(grid, cx, cy, w, h) / Math.sqrt(1 + (w * h) / (g * g)) + rng.range(0, 0.4);
        if (s > bs) {
          bs = s;
          best = [cx, cy];
        }
      }
      if (!best) continue;
      mark(grid, best[0], best[1], w, h);
      const rot = it.cls === 'sheet' ? rng.gauss() * 7 : rng.gauss() * 18;
      this.add(it, best[0], best[1], rot, zBase[it.cls] + z++);
    }

    // tape holding some sheets and photos down
    for (const item of this.items.slice()) {
      if (item.cls === 'tape' || item.cls === 'thread') continue;
      if (!rng.chance(item.cls === 'sheet' ? 0.5 : 0.25)) continue;
      const t = tape(rng, u);
      const w = item.w;
      const h = item.h;
      const corner = rng.int(0, 3);
      const lx = (corner % 2 ? 0.5 : -0.5) * w * 0.92;
      const ly = (corner < 2 ? -0.5 : 0.5) * h * 0.92;
      const a = (item.sprite.r * Math.PI) / 180;
      const px = item.sprite.x + lx * Math.cos(a) - ly * Math.sin(a);
      const py = item.sprite.y + lx * Math.sin(a) + ly * Math.cos(a);
      if (inBoard(px, py, -u)) continue;
      const rot = item.sprite.r + (corner === 0 || corner === 3 ? -45 : 45) + rng.gauss() * 8;
      this.add(t, px, py, rot, zBase.tape + z++);
    }

    // red threads across the free space
    const nThreads = clamp(Math.round(freeArea / 2500), 1, 4);
    for (let i = 0; i < nThreads; i++) {
      const len = u * rng.range(16, 36);
      const t = thread(rng, u, len);
      for (let k = 0; k < 20; k++) {
        const cx = rng.range(0, W);
        const cy = rng.range(0, H);
        if (inBoard(cx, cy, -len * 0.3) || inCtrl(cx, cy)) continue;
        this.add(t, cx, cy, rng.range(-50, 50), zBase.thread + z++);
        break;
      }
    }

    // the pointing hand, aimed at the board
    const hd = hand(rng, u);
    const spot = this.findSpot(rng, hd.sp.w, hd.sp.h, inBoard, (cx, cy) => hitsCtrl(cx, cy, hd.sp.w * 1.2, hd.sp.h * 1.2), true);
    if (spot) {
      this.handItem = this.add(hd, spot[0], spot[1], 0, zBase.special + z++);
      this.pointAt(B.x + B.S / 2, B.y + B.S / 2, false);
    } else this.handItem = null;

    // the watching eye, in the band opposite the controls when there is room
    this.eye = null;
    const opp = L.opp;
    if (opp && Math.min(opp.w, opp.h) > u * 12) {
      const ew = Math.min(opp.w * 0.8, opp.h * 1.3, u * 34);
      const ex = opp.x + opp.w / 2 + rng.gauss() * opp.w * 0.05;
      const ey = opp.y + opp.h * (L.land ? 0.5 : 0.5) + rng.gauss() * opp.h * 0.05;
      this.makeEye(rng, ew, ex, ey, zBase.special + z++);
    }

    // the metronome (Man Ray's object to be destroyed) beats while the engine thinks
    this.metro = null;
    if (L.metronome) this.makeMetronome(rng, L.metronome);
  }

  findSpot(rng, w, h, inBoard, inCtrl, nearBoard) {
    const { W, H, board: B } = this.L;
    let best = null;
    let bd = Infinity;
    for (let k = 0; k < 60; k++) {
      const cx = rng.range(w * 0.6, W - w * 0.6);
      const cy = rng.range(h * 0.6, H - h * 0.6);
      if (inBoard(cx, cy, -Math.max(w, h) * 0.6) || inCtrl(cx, cy)) continue;
      if (this.L.metronome && Math.hypot(cx - this.L.metronome.x, cy - this.L.metronome.y) < this.L.metronome.size) continue;
      const dx = Math.max(B.x - cx, 0, cx - (B.x + B.S));
      const dy = Math.max(B.y - cy, 0, cy - (B.y + B.S));
      const d = nearBoard ? Math.hypot(dx, dy) + rng.range(0, w) : rng.next();
      if (d < bd) {
        bd = d;
        best = [cx, cy];
      }
    }
    return best;
  }

  add(it, x, y, r, z) {
    let e;
    if (it.sp) {
      e = spriteEl(it.sp);
    } else {
      e = div('sp');
      e.style.width = `${it.box.W}px`;
      e.style.height = `${it.box.H}px`;
    }
    e.style.zIndex = z;
    this.root.appendChild(e);
    const rng = this.rng;
    const k = it.cls === 'sheet' ? rng.range(45, 85) : rng.range(70, 160);
    const s = new Sprite(e, { k, zeta: rng.range(0.28, 0.42) });
    s.place(x, y, r, 1);
    const item = { sprite: s, el: e, cls: it.cls, mobility: it.mobility, home: { x, y, r }, w: it.sp ? it.sp.w : it.box.W, h: it.sp ? it.sp.h : it.box.H };
    if (it.spinner) {
      const inner = e.firstChild;
      item.spin = inner.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${it.spinner.speed > 0 ? 360 : -360}deg)` }], {
        duration: (360 / Math.abs(it.spinner.speed)) * 1000,
        iterations: Infinity,
      });
      if (motion < 1) item.spin.pause();
    }
    if (it.wheel) {
      item.angle = 0;
      item.wheel = true;
    }
    if (it.gears) {
      item.gears = it.parts.map((p) => {
        const ge = div('gear', e);
        ge.style.width = `${p.c.W}px`;
        ge.style.height = `${p.c.H}px`;
        ge.style.left = `${p.x - p.c.W / 2}px`;
        ge.style.top = `${p.y - p.c.H / 2}px`;
        p.c.canvas.className = 'fill';
        ge.appendChild(p.c.canvas);
        return { el: ge, teeth: p.teeth, dir: p.dir, angle: rng.range(0, 360) };
      });
      item.gears.forEach((gq) => (gq.el.style.transform = `rotate(${gq.angle}deg)`));
    }
    if (it.hand) item.hand = true;
    this.items.push(item);
    return item;
  }

  makeEye(rng, w, x, y, z) {
    const c = eyeComposite(rng, w);
    const e = div('sp eye');
    e.style.width = `${c.W}px`;
    e.style.height = `${c.H}px`;
    e.style.zIndex = z;
    const layer = (sp, cls) => {
      const w = div(`fill ${cls || ''}`, e);
      sp.canvas.className = 'fill';
      w.appendChild(sp.canvas);
      return w;
    };
    layer(c.back);
    const irisWrap = div('iris', e);
    irisWrap.style.width = `${c.iris.W}px`;
    irisWrap.style.height = `${c.iris.H}px`;
    c.iris.canvas.className = 'fill';
    irisWrap.appendChild(c.iris.canvas);
    const lid = layer(c.lid, 'lid');
    lid.style.transformOrigin = `50% ${(c.almondTop / c.H) * 100}%`;
    lid.style.transform = 'scaleY(0)';
    layer(c.front);
    this.root.appendChild(e);
    const s = new Sprite(e, { k: 60, zeta: 0.35 });
    s.place(x, y, rng.gauss() * 6, 1);
    const iris = new Sprite(irisWrap, { k: 90, zeta: 0.45 });
    iris.place(c.centre.x, c.centre.y, 0, 1);
    const item = { sprite: s, el: e, cls: 'special', mobility: 0.4, home: { x, y, r: s.r }, w, h: w * 0.58 };
    this.items.push(item);
    this.eye = { item, iris, centre: c.centre, range: c.range, lid, W: c.W, H: c.H };
    this.scheduleBlink();
  }

  scheduleBlink() {
    clearTimeout(this.blinkT);
    this.blinkT = setTimeout(() => {
      if (!this.eye) return;
      this.blink();
      this.scheduleBlink();
    }, this.rng.range(2500, 7500));
  }

  blink() {
    if (!this.eye) return;
    this.eye.lid.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }, { transform: 'scaleY(0)' }], { duration: 220, easing: 'ease-in-out' });
  }

  lookAt(px, py) {
    const E = this.eye;
    if (!E) return;
    const s = E.item.sprite;
    const dx = px - s.x;
    const dy = py - s.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / (this.L.u * 40));
    E.iris.moveRest(E.centre.x + (dx / d) * E.range.x * k, E.centre.y + (dy / d) * E.range.y * k);
  }

  makeMetronome(rng, m) {
    const parts = metronomeParts(m.size, rng);
    const e = div('sp metro');
    const W = parts.body.W;
    const H = parts.body.H;
    e.style.width = `${W}px`;
    e.style.height = `${H}px`;
    e.style.zIndex = 900;
    const bodyWrap = div('fill', e);
    parts.body.canvas.className = 'fill';
    bodyWrap.appendChild(parts.body.canvas);
    const arm = div('arm', e);
    arm.style.width = `${parts.arm.W}px`;
    arm.style.height = `${parts.arm.H}px`;
    const pivotY = parts.body.pad + parts.pivotY;
    arm.style.left = `${W / 2 - parts.arm.W / 2}px`;
    arm.style.top = `${pivotY - parts.arm.H + parts.arm.pad}px`;
    arm.style.transformOrigin = `50% ${((parts.arm.H - parts.arm.pad) / parts.arm.H) * 100}%`;
    parts.arm.canvas.className = 'fill';
    arm.appendChild(parts.arm.canvas);
    e.insertBefore(bodyWrap, arm);
    this.root.appendChild(e);
    const s = new Sprite(e, { k: 120, zeta: 0.3 });
    s.place(m.x, m.y, rng.gauss() * 3, 1);
    const item = { sprite: s, el: e, cls: 'special', mobility: 0.5, home: { x: m.x, y: m.y, r: s.r }, w: W, h: H };
    this.items.push(item);
    this.metro = { item, arm, anim: null };
    if (this.thinking) this.setThinking(true, true);
  }

  setThinking(on, force = false) {
    if (this.thinking === on && !force) return;
    this.thinking = on;
    const M = this.metro;
    if (M) {
      if (on) {
        if (M.anim) M.anim.cancel();
        M.anim = M.arm.animate([{ transform: 'rotate(-24deg)' }, { transform: 'rotate(24deg)' }], {
          duration: 520,
          direction: 'alternate',
          iterations: Infinity,
          easing: 'cubic-bezier(.45,0,.55,1)',
        });
        M.arm.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-24deg)' }], { duration: 200 });
      } else if (M.anim) {
        const a = M.anim;
        M.anim = null;
        a.cancel();
        M.arm.animate([{ transform: 'rotate(10deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(0deg)' }], { duration: 400, easing: 'ease-out' });
      }
    }
    if (on) this.startSaccades();
    else clearInterval(this.saccT);
  }

  startSaccades() {
    clearInterval(this.saccT);
    const B = this.L.board;
    this.saccT = setInterval(() => {
      if (!this.thinking) return;
      this.lookAt(B.x + this.rng.range(0.1, 0.9) * B.S, B.y + this.rng.range(0.1, 0.9) * B.S);
    }, 380);
  }

  pointAt(px, py, animate = true) {
    const h = this.handItem;
    if (!h) return;
    const s = h.sprite;
    let ang = (Math.atan2(py - s.y, px - s.x) * 180) / Math.PI;
    let sx = 1;
    if (Math.abs(ang) > 95) {
      // mirror rather than hang upside down
      sx = -1;
      ang = ang > 0 ? ang - 180 : ang + 180;
    }
    s.sx = sx;
    if (animate) s.moveRest(s.x, s.y, ang);
    else s.place(s.x, s.y, ang);
    h.home.r = ang;
  }

  // Everything jolts when a move lands.
  react(x, y, strength = 1, kind = '') {
    const k = strength * motion;
    const u = this.L.u;
    const rng = this.rng;
    for (const it of this.items.concat(this.extra)) {
      const s = it.sprite;
      const dx = s.x - x;
      const dy = s.y - y;
      const d = Math.hypot(dx, dy) || 1;
      const fall = Math.max(0.12, 1 - d / (this.diag * 0.75));
      const f = k * fall * (it.mobility ?? 1);
      const w = Math.sqrt(s.k);
      s.impulse((dx / d) * f * u * 0.9 * w, (dy / d) * f * u * 0.9 * w, rng.gauss() * f * 3.2 * w, f * 0.02 * w, d / 1.8);
      if (it.wheel) this.spinWheel(it, f);
      if (it.gears) this.turnGears(it, d / 1.8);
      if (it.spin) {
        const sp = it.spin;
        if (motion >= 1) {
          sp.playbackRate = 1 + 7 * Math.min(1.5, f);
          clearTimeout(it.spinT);
          it.spinT = setTimeout(() => (sp.playbackRate = 1), 700);
        }
      }
    }
    // chance re-composition: a few things drift to new spots
    if (motion >= 1) {
      for (const it of this.items) {
        if (it === this.handItem || it.cls === 'special') continue;
        if (!rng.chance(0.22 * Math.min(2, strength))) continue;
        const s = it.sprite;
        const nx = lerp(s.x, it.home.x, 0.25) + rng.gauss() * u * 1.2;
        const ny = lerp(s.y, it.home.y, 0.25) + rng.gauss() * u * 1.2;
        const nr = lerp(s.r, it.home.r, 0.25) + rng.gauss() * 3.5;
        s.moveRest(nx, ny, nr);
      }
    }
    if (kind !== 'grave') {
      this.pointAt(x, y);
      if (this.eye && !this.thinking) {
        this.lookAt(x, y);
      }
    }
  }

  spinWheel(it, f) {
    const from = it.angle;
    const to = from + 180 * Math.min(3, f * 2) * (this.rng.chance(0.8) ? 1 : -1);
    it.angle = to;
    const inner = it.el.firstChild;
    tween({
      duration: 1600,
      ease: ease.out,
      update: (t) => {
        inner.style.transform = `rotate(${from + (to - from) * t}deg)`;
      },
    });
  }

  turnGears(it, delay) {
    for (const g of it.gears) {
      const from = g.angle;
      const step = (360 / it.gears[0].teeth) * 2;
      const to = from + step * g.dir * (it.gears[0].teeth / g.teeth);
      g.angle = to;
      tween({
        delay,
        duration: 420,
        ease: ease.outBack,
        update: (t) => {
          g.el.style.transform = `rotate(${from + (to - from) * t}deg)`;
        },
      });
    }
  }

  // New game: the collage is shuffled by chance.
  recompose() {
    const rng = this.rng;
    const groups = {};
    for (const it of this.items) {
      if (it.cls === 'special') continue;
      (groups[it.cls] ||= []).push(it);
    }
    for (const list of Object.values(groups)) {
      const homes = rng.shuffle(list.map((it) => ({ ...it.home })));
      list.forEach((it, i) => {
        const h = homes[i];
        it.home = { x: h.x + rng.gauss() * this.L.u, y: h.y + rng.gauss() * this.L.u, r: it.cls === 'sheet' ? rng.gauss() * 7 : rng.gauss() * 18 };
        it.sprite.moveRest(it.home.x, it.home.y, it.home.r);
        it.sprite.impulse(0, 0, rng.gauss() * 200, 0.6, rng.range(0, 200));
      });
    }
    for (const it of this.items) if (it.wheel) this.spinWheel(it, 2);
  }

  addReactive(sprite, mobility = 0.4) {
    this.extra.push({ sprite, mobility });
  }

  intro() {
    if (motion < 1) return;
    const { W, H } = this.L;
    this.items.forEach((it, i) => {
      const s = it.sprite;
      const a = this.rng.range(0, TAU);
      s.ox = Math.cos(a) * Math.max(W, H) * 0.6;
      s.oy = Math.sin(a) * Math.max(W, H) * 0.6;
      s.or = this.rng.gauss() * 90;
      s.freeze(80 + i * 12);
    });
  }

  // Big moments: confetti handled elsewhere; here everything jumps.
  quake(strength) {
    const { W, H } = this.L;
    this.react(W / 2, H / 2, strength, 'quake');
  }

  paintWall(L, rng) {
    const { W, H } = L;
    const res = Math.min(1, P.dpr);
    const c = mkCanvas(W * res, H * res);
    const x = c.getContext('2d');
    x.scale(res, res);
    x.fillStyle = '#e6e2d9';
    x.fillRect(0, 0, W, H);
    x.save();
    x.globalCompositeOperation = 'overlay';
    x.globalAlpha = 0.1;
    x.fillStyle = x.createPattern(P.coarse, 'repeat');
    x.scale(4, 4);
    x.fillRect(0, 0, W / 4, H / 4);
    x.restore();
    for (let i = 0; i < 6; i++) {
      const px = rng.range(0, W);
      const py = rng.range(0, H);
      const r = rng.range(0.1, 0.35) * Math.max(W, H);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(150,120,80,${rng.range(0.03, 0.07)})`);
      g.addColorStop(1, 'rgba(150,120,80,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
    }
    x.save();
    x.globalCompositeOperation = 'overlay';
    x.globalAlpha = 0.08;
    x.fillStyle = x.createPattern(P.noise, 'repeat');
    x.fillRect(0, 0, W, H);
    x.restore();
    // vignette
    const v = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(60,40,20,0.18)');
    x.fillStyle = v;
    x.fillRect(0, 0, W, H);
    this.wall.innerHTML = '';
    c.className = 'fill';
    this.wall.appendChild(c);
  }
}

export { tornPoly, polyPath, mkCanvas };
