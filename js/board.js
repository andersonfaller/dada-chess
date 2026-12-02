// The board: an Arp-like "collage arranged according to the laws of chance",
// with found-object pieces that hop, slide, spin and get knocked off the table.
import { Sprite, PieceSprite, tween, ease, wait, motion } from './anim.js';
import { P, TAU, RED, INK, scrap, blank, ink, clamp, mkCanvas, imgify } from './paint.js';
import { pieceSprite } from './pieces.js';
import { makeRng } from './rng.js';

const FILES = 'abcdefgh';
const LIGHT = [
  ['cream', 4],
  ['news', 3],
  ['crumple', 2],
  ['white', 2],
  ['grid', 1],
  ['music', 1],
  ['news2', 1],
];
const DARK = [
  ['kraft', 4],
  ['kraft2', 3],
  ['card', 2],
  ['dark', 1],
];

function el(cls, parent) {
  const e = document.createElement('div');
  e.className = cls;
  if (parent) parent.appendChild(e);
  return e;
}

function canvasEl(sprite, cls = 'sp') {
  const e = el(cls);
  e.style.width = `${sprite.W}px`;
  e.style.height = `${sprite.H}px`;
  sprite.canvas.className = 'fill';
  e.appendChild(sprite.canvas);
  return e;
}

export class BoardView {
  constructor(root, hooks) {
    this.root = root;
    this.hooks = hooks;
    this.orient = 'w';
    this.views = [];
    this.squares = [];
    this.extras = [];
    this.selected = null;
    this.legal = [];
    this.hints = [];
    this.drag = null;
    this.grave = { w: [], b: [] };
    this.rng = makeRng();
    this.lastMove = null;
    this.checkSq = null;
    this.picker = null;
    root.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onPointerMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e, true));
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ------------------------------------------------------------ building */

  build(L, seed) {
    this.L = L;
    const { x, y, S } = L.board;
    this.S = S;
    this.m = S * 0.028;
    this.sq = (S - 2 * this.m) / 8;
    this.rng = makeRng(seed);
    const rng = this.rng;
    const root = this.root;
    root.innerHTML = '';
    root.style.left = `${x}px`;
    root.style.top = `${y}px`;
    root.style.width = `${S}px`;
    root.style.height = `${S}px`;
    this.views = [];
    this.squares = [];
    this.extras = [];
    this.hints = [];
    this.selected = null;
    this.picker = null;

    // newspaper strips peeking out from under the board
    for (let i = 0; i < 5; i++) {
      const horiz = rng.chance(0.5);
      const w = horiz ? S * rng.range(0.3, 0.6) : S * rng.range(0.07, 0.14);
      const h = horiz ? S * rng.range(0.07, 0.14) : S * rng.range(0.3, 0.6);
      const sp = scrap(w, h, rng.pick(['news', 'news2', 'cream', 'kraft']), rng);
      const e = canvasEl(sp);
      e.style.zIndex = 0;
      root.appendChild(e);
      const s = new Sprite(e, { k: rng.range(60, 110), zeta: 0.3 });
      const side = rng.int(0, 3);
      const along = rng.range(0.15, 0.85) * S;
      const out = S * 0.025;
      const pos = [
        [along, -out + h * 0.2],
        [S + out - w * 0.2, along],
        [along, S + out - h * 0.2],
        [-out + w * 0.2, along],
      ][side];
      s.home = { x: pos[0], y: pos[1], r: rng.range(-6, 6) };
      s.place(s.home.x, s.home.y, s.home.r);
      this.extras.push(s);
    }

    // the cardboard sheet holding everything
    const base = scrap(S * 1.01, S * 1.01, rng.pick(['card', 'kraft2']), rng, {
      torn: [true, true, true, true],
      amp: S * 0.004,
      shadeK: 0.6,
    });
    const be = canvasEl(base);
    be.style.zIndex = 1;
    root.appendChild(be);
    this.base = new Sprite(be, { k: 90, zeta: 0.4 });
    this.base.home = { x: S / 2, y: S / 2, r: rng.range(-0.6, 0.6) };
    this.base.place(S / 2, S / 2, this.base.home.r);

    // 64 squares of chance
    const order = rng.shuffle([...Array(64).keys()]);
    for (let i = 0; i < 64; i++) {
      const col = i % 8;
      const row = Math.floor(i / 8);
      const light = (col + row) % 2 === 0; // top-left (a8 / h1) is light
      const kind = rng.weighted(light ? LIGHT : DARK);
      const sq = this.sq;
      const w = sq * rng.range(1.0, 1.08);
      const h = sq * rng.range(1.0, 1.08);
      const sp = scrap(w, h, kind, rng, { pad: Math.ceil(sq * 0.12), shadeK: 0.7 });
      const e = canvasEl(sp);
      e.style.zIndex = 2 + order[i];
      root.appendChild(e);
      const s = new Sprite(e, { k: rng.range(150, 210), zeta: rng.range(0.22, 0.32) });
      s.col = col;
      s.row = row;
      this.squares.push(s);
    }
    this.scatterSquares(0, false);

    // overlay for the thread of the last move
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'thread');
    this.svg.setAttribute('width', S);
    this.svg.setAttribute('height', S);
    this.svg.style.zIndex = 80;
    root.appendChild(this.svg);

    this.makeMarks();
  }

  scatterSquares(strength, animate = true) {
    const rng = this.rng;
    for (const s of this.squares) {
      const sq = this.sq;
      const x = this.m + (s.col + 0.5) * sq + rng.gauss() * sq * 0.022;
      const y = this.m + (s.row + 0.5) * sq + rng.gauss() * sq * 0.022;
      const r = clamp(rng.gauss() * 1.6, -3.5, 3.5);
      if (animate) s.moveRest(x, y, r);
      else s.place(x, y, r);
    }
    if (animate) {
      for (const s of this.extras) {
        s.moveRest(s.home.x + this.rng.gauss() * this.sq * 0.2, s.home.y + this.rng.gauss() * this.sq * 0.2, s.home.r + this.rng.gauss() * 3);
      }
    }
    void strength;
  }

  makeMarks() {
    const sq = this.sq;
    const rng = this.rng;
    // charcoal dot
    const d = sq * 0.36;
    const dot = blank(d, d, { pad: 2 });
    ink(
      dot.ctx,
      (c) => {
        const g = c.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, d / 2);
        g.addColorStop(0, 'rgba(25,20,16,0.95)');
        g.addColorStop(0.6, 'rgba(25,20,16,0.8)');
        g.addColorStop(1, 'rgba(25,20,16,0)');
        c.fillStyle = g;
        c.beginPath();
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * TAU;
          const rr = (d / 2) * (0.85 + rng.next() * 0.15);
          c.lineTo(d / 2 + Math.cos(a) * rr, d / 2 + Math.sin(a) * rr);
        }
        c.fill();
      },
      { wear: 0.45, mode: 'source-over', alpha: 0.85 },
    );
    this.dotURL = dot.canvas.toDataURL();
    this.dotSize = dot.W;
    // red pencil loop for captures
    const R = sq * 0.98;
    const ring = blank(R, R, { pad: 3 });
    ink(
      ring.ctx,
      (c) => {
        c.strokeStyle = RED;
        c.lineCap = 'round';
        for (let k = 0; k < 2; k++) {
          c.lineWidth = sq * (0.035 - k * 0.012);
          c.beginPath();
          const a0 = rng.range(0, TAU);
          for (let i = 0; i <= 60; i++) {
            const a = a0 + (i / 60) * TAU * 1.08;
            const rr = R * (0.44 + Math.sin(a * 2 + k) * 0.015 + k * 0.02);
            c.lineTo(R / 2 + Math.cos(a) * rr, R / 2 + Math.sin(a) * rr * 0.96);
          }
          c.stroke();
        }
      },
      { wear: 0.4, mode: 'source-over', alpha: 0.9 },
    );
    this.ringURL = ring.canvas.toDataURL();
    this.ringSize = ring.W;
    // red ink splash for check
    const sz = sq * 1.25;
    const sp = blank(sz, sz, { pad: 2 });
    ink(
      sp.ctx,
      (c) => {
        c.fillStyle = RED;
        c.beginPath();
        const n = 34;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU;
          const spike = rng.chance(0.25) ? rng.range(0.42, 0.5) : rng.range(0.28, 0.36);
          c.lineTo(sz / 2 + Math.cos(a) * sz * spike, sz / 2 + Math.sin(a) * sz * spike);
        }
        c.fill();
        for (let i = 0; i < 14; i++) {
          const a = rng.range(0, TAU);
          const dd = rng.range(0.36, 0.49) * sz;
          c.beginPath();
          c.arc(sz / 2 + Math.cos(a) * dd, sz / 2 + Math.sin(a) * dd, rng.range(0.008, 0.03) * sz, 0, TAU);
          c.fill();
        }
      },
      { wear: 0.3, mode: 'source-over', alpha: 0.78 },
    );
    this.splatURL = sp.canvas.toDataURL();
    this.splatSize = sp.W;
  }

  /* ------------------------------------------------------------ geometry */

  center(square) {
    const f = FILES.indexOf(square[0]);
    const r = +square[1] - 1;
    const col = this.orient === 'w' ? f : 7 - f;
    const row = this.orient === 'w' ? 7 - r : r;
    return { x: this.m + (col + 0.5) * this.sq, y: this.m + (row + 0.5) * this.sq, row, col };
  }

  squareAt(lx, ly) {
    const col = Math.floor((lx - this.m) / this.sq);
    const row = Math.floor((ly - this.m) / this.sq);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const f = this.orient === 'w' ? col : 7 - col;
    const r = this.orient === 'w' ? 7 - row : row;
    return FILES[f] + (r + 1);
  }

  local(e) {
    const rect = this.root.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  // board-local → stage coordinates
  toStage(x, y) {
    return { x: x + this.L.board.x, y: y + this.L.board.y };
  }

  viewAt(square) {
    return this.views.find((v) => !v.captured && v.square === square);
  }

  zFor(v) {
    if (v.captured) return 60;
    const c = this.center(v.square);
    return 100 + c.row * 2;
  }

  restRot() {
    return clamp(this.rng.gauss() * 3.5, -8, 8);
  }

  /* --------------------------------------------------------------- views */

  makeView(type, color) {
    const spr = pieceSprite(type, color, this.sq, this.rng);
    const e = el('pc');
    e.style.width = `${spr.W}px`;
    e.style.height = `${spr.H}px`;
    const sh = el('sh', e);
    const bd = el('bd', e);
    spr.shadow.className = 'fill';
    spr.body.className = 'fill';
    sh.appendChild(spr.shadow);
    bd.appendChild(spr.body);
    this.root.appendChild(e);
    imgify(spr.shadow);
    imgify(spr.body);
    const sprite = new PieceSprite(e, bd, sh, { k: 230, zeta: 0.28 });
    sprite.unit = this.sq;
    return { el: e, sprite, type, color, square: null, captured: false };
  }

  reskin(v, type) {
    const spr = pieceSprite(type, v.color, this.sq, this.rng);
    spr.body.className = 'fill';
    spr.shadow.className = 'fill';
    v.sprite.body.replaceChildren(spr.body);
    v.sprite.shadow.replaceChildren(spr.shadow);
    imgify(spr.body);
    imgify(spr.shadow);
    v.type = type;
  }

  setGrave(slots) {
    this.grave = slots; // { w: [{x,y}], b: [{x,y}], scale }
  }

  graveSlot(color, except) {
    const used = this.views.filter((v) => v.captured && v.color === color && v !== except).length;
    const list = this.grave[color] || [];
    const slot = list[used % Math.max(1, list.length)] || { x: -this.sq, y: -this.sq };
    return slot;
  }

  // Bring the views in line with a position. captured: {w:[types], b:[types]}
  sync(pieces, captured, { animate = true, from = 'auto' } = {}) {
    this.clearSelection();
    const pool = [...this.views];
    const assign = [];
    const take = (v) => pool.splice(pool.indexOf(v), 1);
    const targets = pieces.map((p) => ({ ...p, c: this.center(p.square) }));
    // exact matches stay
    for (const t of targets) {
      const v = pool.find((q) => !q.captured && q.square === t.square && q.type === t.type && q.color === t.color);
      if (v) {
        take(v);
        assign.push([t, v]);
        t.done = true;
      }
    }
    // nearest piece of the same kind flies over
    for (const t of targets) {
      if (t.done) continue;
      let best = null;
      let bd = Infinity;
      for (const v of pool) {
        if (v.type !== t.type || v.color !== t.color) continue;
        const d = Math.hypot(v.sprite.x - t.c.x, v.sprite.y - t.c.y);
        if (d < bd) {
          bd = d;
          best = v;
        }
      }
      if (best) {
        take(best);
        assign.push([t, best]);
        t.done = true;
      }
    }
    // new pieces drop in from outside
    for (const t of targets) {
      if (t.done) continue;
      const v = this.makeView(t.type, t.color);
      const a = this.rng.range(0, TAU);
      const R = this.S * 0.9;
      v.sprite.place(this.S / 2 + Math.cos(a) * R, this.S / 2 + Math.sin(a) * R, this.rng.range(-180, 180));
      if (!animate) v.sprite.place(t.c.x, t.c.y);
      assign.push([t, v]);
    }
    // leftovers are thrown away
    for (const v of pool) this.throwAway(v, animate);

    // captured pieces into the graveyard
    const keep = assign.map(([, v]) => v);
    this.views = keep;
    for (const [t, v] of assign) {
      v.square = t.square;
      v.captured = false;
    }
    const capViews = [];
    for (const color of ['w', 'b']) {
      for (const type of (captured && captured[color]) || []) {
        const v = this.makeView(type, color);
        v.captured = true;
        v.square = null;
        this.views.push(v);
        capViews.push(v);
      }
    }
    for (const color of ['w', 'b']) {
      let i = 0;
      for (const v of capViews.filter((q) => q.color === color)) {
        const slot = (this.grave[color] || [])[i++] || { x: -50, y: -50 };
        v.sprite.place(slot.x, slot.y, slot.r ?? this.rng.range(-40, 40), this.grave.scale || 0.7);
        v.el.style.zIndex = 60;
      }
    }

    const order = this.rng.shuffle(assign.slice());
    const jobs = order.map(([t, v], i) => {
      v.el.style.zIndex = this.zFor(v);
      const rot = this.restRot();
      if (!animate) {
        v.sprite.place(t.c.x, t.c.y, rot, 1);
        v.sprite.lift = 0;
        v.sprite.spin = 0;
        v.sprite.render();
        return Promise.resolve();
      }
      const moved = Math.hypot(v.sprite.x - t.c.x, v.sprite.y - t.c.y) > 1;
      if (!moved) {
        v.sprite.moveRest(t.c.x, t.c.y, rot, 1);
        v.sprite.impulse(0, 0, this.rng.gauss() * 80, 1.2, i * 12);
        return Promise.resolve();
      }
      return this.fly(v, t.c.x, t.c.y, {
        delay: i * 22 * motion,
        duration: 650 + this.rng.range(0, 250),
        lift: this.sq * this.rng.range(0.6, 1.4),
        spin: this.rng.sign() * 360 * this.rng.int(0, 2),
        rot,
        scale: 1,
      });
    });
    void from;
    return Promise.all(jobs);
  }

  throwAway(v, animate) {
    const remove = () => v.el.remove();
    if (!animate) return remove();
    const a = this.rng.range(0, TAU);
    const R = this.S * 1.2;
    v.el.style.zIndex = 450;
    this.fly(v, this.S / 2 + Math.cos(a) * R, this.S / 2 + Math.sin(a) * R, {
      duration: 700,
      lift: this.sq,
      spin: 540,
      rot: 0,
      scale: 0.6,
    }).then(remove);
  }

  // Generic ballistic flight from current spot to (x, y)
  fly(v, x, y, { delay = 0, duration = 600, lift = 0, spin = 0, rot = 0, scale = 1, e = ease.inOut } = {}) {
    const s = v.sprite;
    const x0 = s.x + s.ox;
    const y0 = s.y + s.oy;
    const r0 = s.r + s.or;
    const s0 = s.s + s.os;
    s.ox = s.oy = s.or = s.os = 0;
    s.vx = s.vy = s.vr = s.vs = 0;
    s.place(x0, y0, r0, s0);
    s.hold++;
    return tween({
      delay,
      duration: duration * (motion < 1 ? 0.6 : 1),
      ease: ease.linear,
      update: (t) => {
        const k = e(t);
        s.x = x0 + (x - x0) * k;
        s.y = y0 + (y - y0) * k;
        s.r = r0 + (rot - r0) * k;
        s.spin = spin * k;
        s.s = s0 + (scale - s0) * k;
        s.lift = Math.sin(Math.PI * t) * lift;
        s.wake();
      },
    }).then(() => {
      s.hold--;
      s.spin = 0;
      s.lift = 0;
      s.r = rot;
      s.wake();
    });
  }

  /* --------------------------------------------------------------- moves */

  // Animate a chess.js verbose move. Resolves when everything has landed.
  async playMove(m, { dragged = false } = {}) {
    this.clearSelection();
    const v = this.viewAt(m.from);
    if (!v) return;
    let victim = null;
    if (m.captured) {
      const capSq = m.flags.includes('e') ? m.to[0] + m.from[1] : m.to;
      victim = this.viewAt(capSq);
    }
    const to = this.center(m.to);
    v.square = m.to;
    v.el.style.zIndex = 400;
    const dist = Math.hypot(to.x - v.sprite.x, to.y - v.sprite.y) / this.sq;
    const duration = dragged ? 140 : clamp(300 + dist * 75, 320, 820) * (motion < 1 ? 0.6 : 1);
    if (victim) {
      victim.captured = true;
      victim.square = null;
      setTimeout(() => this.knockOut(victim, to, v.color), duration * 0.82);
    }
    let rook = null;
    if (m.flags.includes('k') || m.flags.includes('q')) {
      const rank = m.from[1];
      const [rf, rt] = m.flags.includes('k') ? ['h' + rank, 'f' + rank] : ['a' + rank, 'd' + rank];
      rook = this.viewAt(rf);
      if (rook) {
        rook.square = rt;
        const rc = this.center(rt);
        rook.el.style.zIndex = 390;
        wait(duration * 0.45).then(() =>
          this.motionFor(rook, rc, 'r', 380).then(() => {
            rook.el.style.zIndex = this.zFor(rook);
            this.land(rook, 0.6);
          }),
        );
      }
    }
    if (dragged) {
      await this.fly(v, to.x, to.y, { duration, rot: this.restRot(), e: ease.out });
    } else {
      await this.motionFor(v, to, v.type, duration);
    }
    v.el.style.zIndex = this.zFor(v);
    if (m.promotion) await this.promote(v, m.promotion);
    const strength = (victim ? 1.5 : 1) * (v.type === 'r' || v.type === 'q' ? 1.15 : 1);
    this.land(v, strength);
    if (rook) await wait(400);
  }

  // Each kind of piece moves in its own manner.
  motionFor(v, to, type, duration) {
    const rot = this.restRot();
    const sq = this.sq;
    const dir = Math.sign(to.x - v.sprite.x) || 1;
    switch (type) {
      case 'n':
        return this.fly(v, to.x, to.y, { duration: duration * 1.15, lift: sq * 1.1, spin: 360 * dir, rot });
      case 'b':
        return this.wobbleSlide(v, to, duration, rot);
      case 'r':
        return this.fly(v, to.x, to.y, { duration: duration * 1.05, lift: sq * 0.06, rot, e: ease.inOut });
      case 'q': {
        const d = Math.hypot(to.x - v.sprite.x, to.y - v.sprite.y) / sq;
        return this.fly(v, to.x, to.y, { duration, lift: sq * 0.18, spin: 360 * Math.max(1, Math.round(d / 2.5)) * dir, rot });
      }
      case 'k':
        return this.fly(v, to.x, to.y, { duration: duration * 1.1, lift: sq * 0.35, rot, spin: 0 });
      default:
        return this.fly(v, to.x, to.y, { duration, lift: sq * 0.32, rot });
    }
  }

  wobbleSlide(v, to, duration, rot) {
    const s = v.sprite;
    const x0 = s.x;
    const y0 = s.y;
    const r0 = s.r;
    s.hold++;
    return tween({
      duration: duration * 1.1,
      ease: ease.linear,
      update: (t) => {
        const k = ease.inOut(t);
        s.x = x0 + (to.x - x0) * k;
        s.y = y0 + (to.y - y0) * k;
        s.r = r0 + (rot - r0) * k;
        s.spin = Math.sin(t * Math.PI * 4) * 22 * (1 - t);
        s.lift = Math.sin(Math.PI * t) * this.sq * 0.14;
        s.wake();
      },
    }).then(() => {
      s.hold--;
      s.spin = 0;
      s.lift = 0;
      s.r = rot;
      s.wake();
    });
  }

  land(v, strength = 1) {
    const s = v.sprite;
    s.impulse(0, 0, this.rng.gauss() * 40, -1.4 * strength);
    const c = this.center(v.square);
    this.ripple(c.col, c.row, strength, v);
    const st = this.toStage(c.x, c.y);
    this.hooks.onImpact?.(st.x, st.y, strength, v.type);
  }

  ripple(col, row, strength, mover) {
    const k = strength * motion;
    for (const s of this.squares) {
      const d = Math.hypot(s.col - col, s.row - row);
      const f = k * Math.max(0, 1 - d / 7);
      if (f <= 0) continue;
      const dx = s.col - col;
      const dy = s.row - row;
      const n = d || 1;
      s.impulse((dx / n) * f * this.sq * 0.35, (dy / n) * f * this.sq * 0.35, this.rng.gauss() * f * 28, f * (d < 0.5 ? -0.9 : 0.65), d * 38);
    }
    for (const v of this.views) {
      if (v === mover || v.captured) continue;
      const c = this.center(v.square);
      const d = Math.hypot(c.col - col, c.row - row);
      const f = k * Math.max(0, 1 - d / 6) * 0.8;
      if (f <= 0) continue;
      v.sprite.impulse(0, 0, this.rng.gauss() * f * 70, f * 0.5, d * 45);
    }
    this.base.impulse(0, 0, this.rng.gauss() * k * 3, k * 0.05);
    for (const s of this.extras) s.impulse(this.rng.gauss() * k * 12, this.rng.gauss() * k * 12, this.rng.gauss() * k * 12, 0, 120);
  }

  knockOut(victim, from, byColor) {
    const slot = this.graveSlot(victim.color, victim);
    victim.el.style.zIndex = 450;
    this.hooks.onKnock?.();
    const spin = this.rng.sign() * this.rng.range(300, 720);
    void byColor;
    void from;
    this.fly(victim, slot.x, slot.y, {
      duration: 760,
      lift: this.sq * 1.6,
      spin,
      rot: slot.r ?? this.rng.range(-40, 40),
      scale: this.grave.scale || 0.7,
      e: ease.out,
    }).then(() => {
      victim.el.style.zIndex = 60;
      victim.sprite.impulse(0, 0, this.rng.gauss() * 120, -1.2);
      const st = this.toStage(slot.x, slot.y);
      this.hooks.onImpact?.(st.x, st.y, 0.6, 'grave');
    });
  }

  async promote(v, type) {
    const s = v.sprite;
    await tween({
      duration: 220,
      ease: ease.in,
      update: (t) => {
        s.sx = 1 - t;
        s.lift = t * this.sq * 0.3;
        s.wake();
      },
    });
    this.reskin(v, type);
    await tween({
      duration: 320,
      ease: ease.outBack,
      update: (t) => {
        s.sx = t;
        s.lift = (1 - t) * this.sq * 0.3;
        s.wake();
      },
    });
    s.sx = 1;
    s.lift = 0;
    s.wake();
  }

  /* -------------------------------------------------------------- marks */

  showLastMove(from, to, animate = true) {
    this.lastMove = from && to ? [from, to] : null;
    this.svg.innerHTML = '';
    if (!this.lastMove) return;
    const a = this.center(from);
    const b = this.center(to);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = -(b.y - a.y) / (len || 1);
    const ny = (b.x - a.x) / (len || 1);
    const bend = this.rng.range(-0.22, 0.22) * len;
    const ns = 'http://www.w3.org/2000/svg';
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', `M${a.x},${a.y} Q${mx + nx * bend},${my + ny * bend} ${b.x},${b.y}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#a3261c');
    path.setAttribute('stroke-width', Math.max(1.2, this.sq * 0.028));
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('opacity', '0.85');
    this.svg.appendChild(path);
    for (const p of [a, b]) {
      const k = document.createElementNS(ns, 'circle');
      k.setAttribute('cx', p.x);
      k.setAttribute('cy', p.y);
      k.setAttribute('r', Math.max(1.6, this.sq * 0.045));
      k.setAttribute('fill', '#8e1f17');
      k.setAttribute('opacity', '0.85');
      this.svg.appendChild(k);
    }
    if (animate && path.getTotalLength) {
      const L = path.getTotalLength();
      path.style.strokeDasharray = `${L}`;
      path.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' });
    }
  }

  showCheck(square) {
    if (this.checkEl) {
      const old = this.checkEl;
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).onfinish = () => old.remove();
      this.checkEl = null;
    }
    this.checkSq = square;
    if (!square) return;
    const img = document.createElement('img');
    img.src = this.splatURL;
    img.className = 'mark';
    img.alt = '';
    img.style.width = img.style.height = `${this.splatSize}px`;
    const c = this.center(square);
    img.style.transform = `translate(${c.x}px,${c.y}px) translate(-50%,-50%)`;
    img.style.zIndex = 70;
    this.root.appendChild(img);
    img.animate(
      [
        { transform: `translate(${c.x}px,${c.y}px) translate(-50%,-50%) scale(1.8) rotate(-20deg)`, opacity: 0 },
        { transform: `translate(${c.x}px,${c.y}px) translate(-50%,-50%) scale(1) rotate(0deg)`, opacity: 1 },
      ],
      { duration: 260, easing: 'cubic-bezier(.2,1.6,.4,1)' },
    );
    this.checkEl = img;
    const k = this.viewAt(square);
    if (k) {
      for (let i = 0; i < 6; i++) k.sprite.impulse((i % 2 ? -1 : 1) * this.sq * 3, 0, (i % 2 ? -1 : 1) * 90, 0, i * 60);
    }
  }

  showHints(moves) {
    this.clearHints();
    const seen = new Set();
    for (const m of moves) {
      if (seen.has(m.to)) continue;
      seen.add(m.to);
      const cap = !!m.captured;
      const img = document.createElement('img');
      img.src = cap ? this.ringURL : this.dotURL;
      img.alt = '';
      img.className = 'mark';
      const size = cap ? this.ringSize : this.dotSize;
      img.style.width = img.style.height = `${size}px`;
      const c = this.center(m.to);
      const r = this.rng.range(-30, 30);
      img.style.transform = `translate(${c.x}px,${c.y}px) translate(-50%,-50%) rotate(${r}deg)`;
      img.style.zIndex = cap ? 85 : 82;
      this.root.appendChild(img);
      img.animate(
        [
          { transform: `translate(${c.x}px,${c.y}px) translate(-50%,-50%) rotate(${r - 40}deg) scale(0.3)`, opacity: 0 },
          { transform: `translate(${c.x}px,${c.y}px) translate(-50%,-50%) rotate(${r}deg) scale(1)`, opacity: 1 },
        ],
        { duration: 220, easing: 'cubic-bezier(.2,1.4,.4,1)', delay: this.hints.length * 14 },
      );
      this.hints.push(img);
    }
  }

  clearHints() {
    for (const h of this.hints) h.remove();
    this.hints = [];
  }

  /* -------------------------------------------------------------- input */

  select(v) {
    if (this.selected === v) return;
    this.clearSelection();
    this.selected = v;
    this.legal = this.hooks.legalFrom(v.square);
    this.showHints(this.legal);
    v.el.style.zIndex = 300;
    tween({
      duration: 160,
      ease: ease.out,
      update: (t) => {
        v.sprite.lift = t * this.sq * 0.14;
        v.sprite.wake();
      },
    });
    v.sprite.impulse(0, 0, this.rng.gauss() * 60, 0.6);
    this.hooks.onSelect?.();
  }

  clearSelection() {
    const v = this.selected;
    this.selected = null;
    this.legal = [];
    this.clearHints();
    if (v && !v.captured) {
      v.el.style.zIndex = this.zFor(v);
      const l0 = v.sprite.lift;
      if (l0 > 0)
        tween({
          duration: 140,
          update: (t) => {
            v.sprite.lift = l0 * (1 - t);
            v.sprite.wake();
          },
        });
    }
  }

  onDown(e) {
    if (this.picker) return;
    if (e.button && e.button !== 0) return;
    if (!this.hooks.canMove()) return;
    const p = this.local(e);
    const sq = this.squareAt(p.x, p.y);
    if (!sq) {
      this.clearSelection();
      return;
    }
    const v = this.viewAt(sq);
    if (this.selected && this.legal.some((m) => m.to === sq)) {
      this.commit(this.selected.square, sq, false);
      return;
    }
    if (v && v.color === this.hooks.playerColor()) {
      const again = this.selected === v;
      this.select(v);
      this.drag = { v, x0: p.x, y0: p.y, moved: false, id: e.pointerId, again, touch: e.pointerType !== 'mouse' };
      e.preventDefault();
    } else {
      this.clearSelection();
    }
  }

  onPointerMove(e) {
    const d = this.drag;
    if (!d) {
      if (e.pointerType === 'mouse' && this.hooks.canMove() && e.target && this.root.contains(e.target)) {
        const p = this.local(e);
        const sq = this.squareAt(p.x, p.y);
        const v = sq && this.viewAt(sq);
        const own = v && v.color === this.hooks.playerColor();
        const tgt = this.selected && sq && this.legal.some((m) => m.to === sq);
        this.root.style.cursor = own ? 'grab' : tgt ? 'pointer' : '';
      }
      return;
    }
    if (e.pointerId !== d.id) return;
    const p = this.local(e);
    if (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) < 5) return;
    d.moved = true;
    this.root.style.cursor = 'grabbing';
    const s = d.v.sprite;
    d.v.el.style.zIndex = 600;
    s.x = p.x;
    s.y = p.y - (d.touch ? this.sq * 0.55 : 0);
    s.lift = this.sq * 0.2;
    s.wake();
  }

  onUp(e, cancel = false) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    this.root.style.cursor = '';
    if (!d.moved) {
      if (d.again) this.clearSelection();
      return;
    }
    const p = this.local(e);
    const sq = cancel ? null : this.squareAt(p.x, p.y - (d.touch ? this.sq * 0.55 : 0));
    if (sq && this.legal.some((m) => m.to === sq)) {
      this.commit(d.v.square, sq, true);
    } else {
      const c = this.center(d.v.square);
      this.fly(d.v, c.x, c.y, { duration: 220, rot: d.v.sprite.r, e: ease.out }).then(() => {
        d.v.el.style.zIndex = this.zFor(d.v);
      });
      d.v.sprite.lift = 0;
      this.clearSelection();
    }
  }

  async commit(from, to, dragged) {
    const options = this.legal.filter((m) => m.to === to);
    let promo;
    if (options.some((m) => m.promotion)) {
      promo = await this.pickPromotion(to, options[0].color);
      if (!promo) {
        const v = this.viewAt(from);
        if (v) {
          const c = this.center(from);
          this.fly(v, c.x, c.y, { duration: 200, rot: v.sprite.r });
        }
        this.clearSelection();
        return;
      }
    }
    this.hooks.onUserMove(from, to, promo, dragged);
  }

  pickPromotion(square, color) {
    return new Promise((resolve) => {
      const c = this.center(square);
      const layer = el('picker', this.root);
      layer.style.zIndex = 700;
      el('backdrop', layer);
      this.picker = layer;
      const types = ['q', 'n', 'r', 'b'];
      const dirY = c.row < 4 ? 1 : -1;
      const views = types.map((t, i) => {
        const v = this.makeView(t, color);
        layer.appendChild(v.el);
        v.el.classList.add('choice');
        v.sprite.place(c.x, c.y, 0, 0.3);
        const tx = clamp(c.x + (i - 1.5) * this.sq * 0.25, this.sq * 0.5, this.S - this.sq * 0.5);
        const ty = c.y + dirY * (i + 0.6) * this.sq * 1.02;
        v.target = { x: c.x, y: ty };
        void tx;
        v.sprite.moveRest(c.x, ty, this.rng.range(-8, 8), 1.15);
        v.el.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
          done(t);
        });
        return v;
      });
      const done = (t) => {
        layer.removeEventListener('pointerdown', cancel);
        views.forEach((v) => v.sprite.moveRest(c.x, c.y, 0, 0.2));
        setTimeout(() => layer.remove(), 220);
        this.picker = null;
        resolve(t);
      };
      const cancel = () => done(null);
      setTimeout(() => layer.addEventListener('pointerdown', cancel), 50);
    });
  }

  /* --------------------------------------------------------- big events */

  topple(color) {
    const k = this.views.find((v) => !v.captured && v.type === 'k' && v.color === color);
    if (!k) return;
    const s = k.sprite;
    const r0 = s.r;
    const x0 = s.x;
    const dir = this.rng.sign();
    tween({
      duration: 900,
      ease: ease.linear,
      update: (t) => {
        const e = t < 0.7 ? ease.in(t / 0.7) : 1;
        s.r = r0 + dir * 88 * e;
        s.x = x0 + dir * this.sq * 0.22 * e;
        s.wake();
      },
    }).then(() => {
      s.impulse(0, 0, dir * -120, -1.6);
      const c = this.center(k.square);
      this.ripple(c.col, c.row, 2.2, k);
    });
  }

  // the winning side hops about
  celebrate(color) {
    if (motion < 1) return;
    const vs = this.views.filter((v) => !v.captured && v.color === color);
    vs.forEach((v, i) => {
      const c = this.center(v.square);
      for (let k = 0; k < 3; k++) {
        setTimeout(() => {
          if (v.captured || !v.el.isConnected) return;
          this.fly(v, c.x, c.y, { duration: 380, lift: this.sq * this.rng.range(0.3, 0.7), spin: this.rng.chance(0.3) ? 360 * this.rng.sign() : 0, rot: this.restRot() });
        }, i * 60 + k * 450);
      }
    });
  }

  tiltKings() {
    for (const v of this.views) {
      if (v.captured || v.type !== 'k') continue;
      v.sprite.moveRest(v.sprite.x, v.sprite.y, (v.color === 'w' ? -1 : 1) * 18);
    }
  }

  shuffleAll() {
    this.scatterSquares(1, true);
    this.base.moveRest(this.base.x, this.base.y, this.base.home.r + this.rng.gauss() * 0.6);
    for (const s of this.squares) s.impulse(this.rng.gauss() * 60, this.rng.gauss() * 60, this.rng.gauss() * 80, 1.5, this.rng.range(0, 260));
  }

  intro() {
    if (motion < 1) return;
    const all = [this.base, ...this.extras, ...this.squares];
    all.forEach((s, i) => {
      s.ox = this.rng.gauss() * this.S * 0.4;
      s.oy = -this.S * this.rng.range(0.6, 1.3);
      s.or = this.rng.gauss() * 60;
      s.freeze(i * 9 + this.rng.range(0, 80));
    });
  }
}

export { mkCanvas, INK };
