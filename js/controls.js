// Controls without words: a red circular arrow on a paper disc (new game), a two-faced
// button (your colour), a die (difficulty), a gramophone horn (sound) and photo corners
// (full screen). They are objects in the collage like everything else.
import { Sprite, tween, ease, motion } from './anim.js';
import { P, TAU, INK, RED, clamp, scrap, blank, ink, halftone, IMAGES, withShadow, rgbaGrain } from './paint.js';
import { drawButton, BUTTONS_W, BUTTONS_B, stampGlyph } from './pieces.js';
import { makeRng } from './rng.js';

function div(cls, parent) {
  const e = document.createElement('div');
  e.className = cls;
  if (parent) parent.appendChild(e);
  return e;
}

function restartIcon(s, rng) {
  const r = s * 0.46;
  return scrap(r * 2, r * 2, 'cream', rng, {
    shape: 'circle',
    pad: Math.ceil(s * 0.08),
    decorate: (x, w) => {
      ink(
        x,
        (c) => {
          const cx = w / 2;
          const R = r * 0.52;
          const a0 = -Math.PI * 0.35;
          const a1 = Math.PI * 1.3;
          c.strokeStyle = RED;
          c.fillStyle = RED;
          c.lineWidth = r * 0.17;
          c.lineCap = 'butt';
          c.beginPath();
          c.arc(cx, cx, R, a0, a1);
          c.stroke();
          const ex = cx + Math.cos(a1) * R;
          const ey = cx + Math.sin(a1) * R;
          const tx = -Math.sin(a1);
          const ty = Math.cos(a1);
          const nx = Math.cos(a1);
          const ny = Math.sin(a1);
          const hl = r * 0.36;
          const hw = r * 0.27;
          c.beginPath();
          c.moveTo(ex + tx * hl * 0.85, ey + ty * hl * 0.85);
          c.lineTo(ex + nx * hw, ey + ny * hw);
          c.lineTo(ex - nx * hw, ey - ny * hw);
          c.closePath();
          c.fill();
        },
        { wear: 0.3, alpha: 0.95 },
      );
    },
  });
}

function coinFace(s, white, rng) {
  const r = s * 0.44;
  const b = blank(r * 2, r * 2, { pad: Math.ceil(s * 0.08) });
  const x = b.ctx;
  x.translate(r, r);
  withShadow(x, b.res, 1, (x) => {
    x.fillStyle = '#777';
    x.beginPath();
    x.arc(0, 0, r * 0.98, 0, TAU);
    x.fill();
  });
  drawButton(x, r, white ? BUTTONS_W[1] : BUTTONS_B[0], rng);
  stampGlyph(x, 'k', white, 0, r * 0.02, r * 1.25, { color: white ? RED : INK, wear: 0.25, weight: 5.5 });
  return b;
}

const PIPS = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
};

function dieFace(s, n, rng) {
  const d = s * 0.72;
  const b = blank(d, d, { pad: Math.ceil(s * 0.1) });
  const x = b.ctx;
  const p = new Path2D();
  if (p.roundRect) p.roundRect(0, 0, d, d, d * 0.18);
  else p.rect(0, 0, d, d);
  withShadow(x, b.res, 1, (x) => {
    x.fillStyle = '#e9e1cd';
    x.fill(p);
  });
  x.save();
  x.clip(p);
  const g = x.createLinearGradient(0, 0, d, d);
  g.addColorStop(0, '#fbf7ec');
  g.addColorStop(0.6, '#e6dcc3');
  g.addColorStop(1, '#b9ab8a');
  x.fillStyle = g;
  x.fillRect(0, 0, d, d);
  rgbaGrain(x, d, d, 0.18);
  // bone has little dark flecks
  for (let i = 0; i < 12; i++) {
    x.fillStyle = `rgba(90,70,40,${rng.range(0.08, 0.2)})`;
    x.beginPath();
    x.arc(rng.range(0, d), rng.range(0, d), rng.range(0.3, 1.2), 0, TAU);
    x.fill();
  }
  const ig = x.createRadialGradient(d * 0.5, d * 0.5, d * 0.3, d * 0.5, d * 0.5, d * 0.75);
  ig.addColorStop(0, 'rgba(0,0,0,0)');
  ig.addColorStop(1, 'rgba(60,40,20,0.25)');
  x.fillStyle = ig;
  x.fillRect(0, 0, d, d);
  x.restore();
  const step = d * 0.26;
  for (const [px, py] of PIPS[n]) {
    const cx = d / 2 + px * step;
    const cy = d / 2 + py * step;
    const pr = n === 1 ? d * 0.13 : d * 0.085;
    const pg = x.createRadialGradient(cx - pr * 0.3, cy - pr * 0.3, pr * 0.1, cx, cy, pr);
    const red = n === 1 || (n === 6 && false);
    pg.addColorStop(0, red ? '#7a1610' : '#000');
    pg.addColorStop(0.75, red ? '#b0281d' : '#2a221c');
    pg.addColorStop(1, red ? '#d9a08f' : '#7d705e');
    x.fillStyle = pg;
    x.beginPath();
    x.arc(cx, cy, pr, 0, TAU);
    x.fill();
  }
  return b;
}

function hornIcon(s, on, rng) {
  const w = s * 0.82;
  return scrap(w, w * 0.86, 'kraft', rng, {
    pad: Math.ceil(s * 0.08),
    decorate: (x, W, H) => {
      ink(
        x,
        (c) => {
          c.fillStyle = INK;
          c.strokeStyle = INK;
          c.lineJoin = 'round';
          c.fillRect(W * 0.12, H * 0.44, W * 0.2, H * 0.12);
          c.beginPath();
          c.moveTo(W * 0.3, H * 0.42);
          c.quadraticCurveTo(W * 0.48, H * 0.36, W * 0.6, H * 0.16);
          c.lineTo(W * 0.6, H * 0.84);
          c.quadraticCurveTo(W * 0.48, H * 0.64, W * 0.3, H * 0.58);
          c.closePath();
          c.fill();
          c.beginPath();
          c.ellipse(W * 0.6, H * 0.5, W * 0.07, H * 0.34, 0, 0, TAU);
          c.fill();
          c.fillStyle = RED;
          c.beginPath();
          c.ellipse(W * 0.61, H * 0.5, W * 0.04, H * 0.27, 0, 0, TAU);
          c.fill();
          c.lineWidth = Math.max(1.2, W * 0.05);
          c.lineCap = 'round';
          if (on) {
            for (let i = 0; i < 3; i++) {
              c.beginPath();
              c.arc(W * 0.64, H * 0.5, W * (0.14 + i * 0.09), -0.55, 0.55);
              c.stroke();
            }
          } else {
            c.strokeStyle = RED;
            c.lineWidth = Math.max(1.4, W * 0.06);
            c.beginPath();
            c.moveTo(W * 0.74, H * 0.32);
            c.lineTo(W * 0.92, H * 0.68);
            c.moveTo(W * 0.92, H * 0.32);
            c.lineTo(W * 0.74, H * 0.68);
            c.stroke();
          }
        },
        { wear: 0.3, alpha: 0.95 },
      );
    },
  });
}

function photoIcon(s, rng) {
  const p = s * 0.6;
  return scrap(p, p, 'grey', rng, {
    torn: [false, false, false, false],
    pad: Math.ceil(s * 0.08),
    decorate: (x, w, h, rr) => {
      x.fillStyle = '#f2eee4';
      x.fillRect(0, 0, w, h);
      const m = w * 0.08;
      halftone(x, m, m, w - m * 2, h - m * 2, Math.max(1.6, w * 0.05), IMAGES[rr.pick(['sphere', 'moon', 'gradient'])](rr), 'rgba(28,24,20,0.85)');
    },
  });
}

function cornerCanvas(t) {
  const b = blank(t, t, { pad: Math.ceil(t * 0.25) });
  const x = b.ctx;
  withShadow(x, b.res, 0.6, (x) => {
    x.fillStyle = '#1e1b18';
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(t, 0);
    x.lineTo(0, t);
    x.closePath();
    x.fill();
  });
  x.strokeStyle = 'rgba(255,255,255,0.18)';
  x.lineWidth = Math.max(0.6, t * 0.04);
  x.beginPath();
  x.moveTo(t * 0.9, t * 0.05);
  x.lineTo(t * 0.05, t * 0.9);
  x.stroke();
  return b;
}

export class Controls {
  constructor(root, hooks) {
    this.root = root;
    this.hooks = hooks;
    this.state = { level: 3, color: 'w', muted: false, full: false };
  }

  build(L, state, seed, art) {
    this.L = L;
    this.state = { ...this.state, ...state };
    const rng = (this.rng = makeRng(seed));
    this.root.innerHTML = '';
    this.items = {};
    for (const it of L.ctrl.items) {
      if (it.id === 'metro') continue;
      if (it.id === 'full' && !fullscreenSupported()) continue;
      const btn = document.createElement('button');
      btn.className = 'ctl';
      btn.type = 'button';
      btn.style.left = `${it.x - it.size / 2}px`;
      btn.style.top = `${it.y - it.size / 2}px`;
      btn.style.width = btn.style.height = `${it.size}px`;
      const face = div('sp face', btn);
      this.root.appendChild(btn);
      const sprite = new Sprite(face, { k: rng.range(110, 170), zeta: 0.3 });
      sprite.place(it.size / 2, it.size / 2, rng.gauss() * 6, 1);
      art?.addReactive(sprite, 0.35);
      const item = { btn, face, sprite, size: it.size };
      this.items[it.id] = item;
      this[`make_${it.id}`](item, it.size, rng);
    }
    this.refreshLabels();
  }

  layer(item, sp, cls = 'fill') {
    const holder = div(`layer ${cls}`, item.face);
    holder.style.width = `${sp.W}px`;
    holder.style.height = `${sp.H}px`;
    sp.canvas.className = 'fill';
    holder.appendChild(sp.canvas);
    item.face.style.width = `${Math.max(sp.W, parseFloat(item.face.style.width) || 0)}px`;
    item.face.style.height = `${Math.max(sp.H, parseFloat(item.face.style.height) || 0)}px`;
    return holder;
  }

  make_restart(item, s, rng) {
    this.layer(item, restartIcon(s, rng));
    item.btn.addEventListener('click', () => {
      item.sprite.moveRest(item.sprite.x, item.sprite.y, item.sprite.r - 360);
      item.btn.classList.remove('invite');
      this.hooks.onRestart();
    });
  }

  make_color(item, s, rng) {
    const front = this.layer(item, coinFace(s, true, rng));
    const back = this.layer(item, coinFace(s, false, rng));
    item.front = front;
    item.back = back;
    this.showColor(this.state.color);
    item.btn.addEventListener('click', () => {
      const next = this.state.color === 'w' ? 'b' : 'w';
      this.flipTo(next);
      this.hooks.onColor(next);
    });
  }

  showColor(c) {
    const it = this.items.color;
    if (!it) return;
    it.front.style.display = c === 'w' ? '' : 'none';
    it.back.style.display = c === 'w' ? 'none' : '';
  }

  flipTo(c) {
    const it = this.items.color;
    this.state.color = c;
    this.refreshLabels();
    if (!it) return;
    const s = it.sprite;
    let swapped = false;
    tween({
      duration: motion < 1 ? 200 : 520,
      ease: ease.linear,
      update: (t) => {
        const turns = 1.5;
        const a = t * Math.PI * 2 * turns;
        s.sx = Math.cos(a);
        s.lift = Math.sin(Math.PI * t) * it.size * 0.25;
        if (!swapped && t > 0.5) {
          swapped = true;
          this.showColor(c);
        }
        s.wake();
      },
    }).then(() => {
      s.sx = 1;
      s.lift = 0;
      s.impulse(0, 0, 0, -1.2);
    });
  }

  make_level(item, s, rng) {
    item.faces = [];
    for (let n = 1; n <= 6; n++) {
      const l = this.layer(item, dieFace(s, n, rng));
      item.faces.push(l);
    }
    this.showLevel(this.state.level);
    const bump = (d) => {
      const next = ((this.state.level - 1 + d + 6) % 6) + 1;
      this.rollTo(next);
      this.hooks.onLevel(next);
    };
    item.btn.addEventListener('click', () => bump(1));
    item.btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      bump(-1);
    });
    item.btn.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (Math.abs(e.deltaY) < 4) return;
        const now = performance.now();
        if (now - (item.lastWheel || 0) < 260) return;
        item.lastWheel = now;
        bump(e.deltaY < 0 ? 1 : -1);
      },
      { passive: false },
    );
    item.btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
        e.preventDefault();
        bump(1);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
        e.preventDefault();
        bump(-1);
      }
    });
  }

  showLevel(n) {
    const it = this.items.level;
    if (!it) return;
    it.faces.forEach((f, i) => (f.style.display = i === n - 1 ? '' : 'none'));
  }

  rollTo(n) {
    this.state.level = n;
    this.refreshLabels();
    const it = this.items.level;
    if (!it) return;
    const s = it.sprite;
    let lastSwap = 0;
    tween({
      duration: motion < 1 ? 150 : 620,
      ease: ease.linear,
      update: (t) => {
        s.spin = ease.out(t) * 540 * (it.dir = it.dir || 1);
        s.lift = Math.sin(Math.PI * t) * it.size * 0.3;
        if (t < 0.8 && t - lastSwap > 0.09) {
          lastSwap = t;
          this.showLevel(1 + Math.floor(this.rng.next() * 6));
        } else if (t >= 0.8) this.showLevel(n);
        s.wake();
      },
    }).then(() => {
      s.spin = 0;
      s.lift = 0;
      s.r = this.rng.gauss() * 8;
      s.impulse(0, 0, this.rng.gauss() * 100, -1.5);
      this.showLevel(n);
      it.dir = -it.dir;
    });
  }

  make_sound(item, s, rng) {
    item.on = this.layer(item, hornIcon(s, true, rng));
    item.off = this.layer(item, hornIcon(s, false, rng));
    this.showMuted(this.state.muted);
    item.btn.addEventListener('click', () => {
      this.state.muted = !this.state.muted;
      this.showMuted(this.state.muted);
      item.sprite.impulse(0, 0, this.rng.gauss() * 200, 1.5);
      this.refreshLabels();
      this.hooks.onSound(this.state.muted);
    });
  }

  showMuted(m) {
    const it = this.items.sound;
    if (!it) return;
    it.on.style.display = m ? 'none' : '';
    it.off.style.display = m ? '' : 'none';
  }

  make_full(item, s, rng) {
    this.layer(item, photoIcon(s, rng));
    const t = s * 0.24;
    const p = s * 0.6;
    item.corners = [0, 1, 2, 3].map((k) => {
      const cv = cornerCanvas(t);
      const e = div('corner', item.face);
      e.style.width = `${cv.W}px`;
      e.style.height = `${cv.H}px`;
      cv.canvas.className = 'fill';
      e.appendChild(cv.canvas);
      return { e, k, cv };
    });
    item.cornerGeom = { t, p };
    this.placeCorners(false);
    item.btn.addEventListener('click', () => this.hooks.onFullscreen());
  }

  placeCorners(full) {
    const it = this.items.full;
    if (!it) return;
    const { t, p } = it.cornerGeom;
    const fw = parseFloat(it.face.style.width);
    const c = fw / 2;
    for (const { e, k, cv } of it.corners) {
      // k: 0 TL, 1 TR, 2 BR, 3 BL. The canvas holds a top-left triangle.
      const sx = k === 1 || k === 2 ? 1 : -1;
      const sy = k >= 2 ? 1 : -1;
      const o = t * 0.18;
      const g = p * 0.08;
      // centre of the corner element
      const nx = c + sx * (p / 2 + o - t / 2);
      const ny = c + sy * (p / 2 + o - t / 2);
      const fx = c + sx * (g + t / 2);
      const fy = c + sy * (g + t / 2);
      const x = full ? fx : nx;
      const y = full ? fy : ny;
      const rot = k * 90 + (full ? 180 : 0);
      e.style.transform = `translate(${x - cv.W / 2}px,${y - cv.H / 2}px) rotate(${rot}deg)`;
    }
  }

  setFullscreen(on) {
    this.state.full = on;
    this.placeCorners(on);
    this.refreshLabels();
  }

  invite(on) {
    const it = this.items.restart;
    if (it) it.btn.classList.toggle('invite', on);
  }

  setThinkingCursor(on) {
    this.root.classList.toggle('thinking', on);
  }

  refreshLabels() {
    const st = this.state;
    const set = (id, label, extra) => {
      const it = this.items?.[id];
      if (!it) return;
      it.btn.setAttribute('aria-label', label);
      if (extra) for (const [k, v] of Object.entries(extra)) it.btn.setAttribute(k, v);
    };
    set('restart', 'Nova partida');
    set('color', st.color === 'w' ? 'Jogando de brancas — trocar para pretas' : 'Jogando de pretas — trocar para brancas');
    set('level', `Dificuldade ${st.level} de 6`);
    set('sound', st.muted ? 'Som desligado' : 'Som ligado', { 'aria-pressed': String(!st.muted) });
    set('full', st.full ? 'Sair da tela cheia' : 'Tela cheia');
  }
}

export function fullscreenSupported() {
  const d = document;
  return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
}

export function isFullscreen() {
  const d = document;
  return !!(d.fullscreenElement || d.webkitFullscreenElement);
}

export function toggleFullscreen() {
  const d = document;
  const el = d.documentElement;
  if (isFullscreen()) (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
  else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI: 'hide' });
}

export { clamp, P };
