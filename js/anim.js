// A tiny animation core: springy sprites + tweens on a single rAF loop.
const active = new Set();
const tweens = new Set();
const cooling = new Set();
let coolTimer = 0;

function coolDown() {
  coolTimer = 0;
  const now = performance.now();
  for (const s of cooling) {
    if (active.has(s)) cooling.delete(s);
    else if (now - s.settledAt > 600) {
      s.layer(false);
      cooling.delete(s);
    }
  }
  if (cooling.size) coolTimer = setTimeout(coolDown, 400);
}
let raf = 0;
let last = 0;

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const motion = reducedMotion ? 0.2 : 1;

export const ease = {
  linear: (t) => t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  outBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
};

function loop(now) {
  let dt = last ? (now - last) / 1000 : 1 / 60;
  last = now;
  dt = Math.min(dt, 1 / 30);
  for (const tw of tweens) {
    if (now < tw.start) continue;
    const p = Math.min(1, (now - tw.start) / tw.duration);
    tw.update(tw.ease(p), p);
    if (p >= 1) {
      tweens.delete(tw);
      tw.resolve(true);
    }
  }
  for (const s of active) {
    if (!s.step(dt, now)) active.delete(s);
  }
  // raf still holds this frame's id while we run, so wake() calls above can't
  // schedule a second loop; schedule the next frame exactly once, here.
  if (active.size || tweens.size) raf = requestAnimationFrame(loop);
  else {
    raf = 0;
    last = 0;
  }
}

function kick() {
  if (!raf) raf = requestAnimationFrame(loop);
}

export function tween({ duration = 400, ease: e = ease.inOut, update, delay = 0 }) {
  let tw;
  const promise = new Promise((resolve) => {
    tw = { start: performance.now() + delay, duration: Math.max(1, duration), ease: e, update, resolve };
    tweens.add(tw);
    kick();
  });
  promise.cancel = () => {
    if (tweens.delete(tw)) tw.resolve(false);
  };
  return promise;
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const busyCount = (detail) =>
  detail
    ? [...active].slice(0, 6).map((s) => ({ cls: s.el.className, ox: s.ox, oy: s.oy, or: s.or, os: s.os, vx: s.vx, vr: s.vr, vs: s.vs, k: s.k, pend: s.pending.length, fr: s.frozenUntil, x: s.x, r: s.r }))
    : { sprites: active.size, tweens: tweens.size };

export class Sprite {
  constructor(el, { k = 140, zeta = 0.35 } = {}) {
    this.el = el;
    this.x = 0;
    this.y = 0;
    this.r = 0;
    this.s = 1;
    this.ox = 0;
    this.oy = 0;
    this.or = 0;
    this.os = 0;
    this.vx = 0;
    this.vy = 0;
    this.vr = 0;
    this.vs = 0;
    this.lift = 0;
    this.sx = 1;
    this.spin = 0; // extra rotation driven by tweens
    this.pending = [];
    this.frozenUntil = 0;
    this.hold = 0; // >0 while a tween drives this sprite
    this.layered = false;
    this.settledAt = 0;
    this.setSpring(k, zeta);
  }

  setSpring(k, zeta) {
    this.k = k;
    this.c = 2 * Math.sqrt(k) * zeta;
  }

  place(x, y, r = this.r, s = this.s) {
    this.x = x;
    this.y = y;
    this.r = r;
    this.s = s;
    this.wake();
  }

  // Move the resting point but keep the current visual position: the spring carries it over.
  moveRest(x, y, r = this.r, s = this.s) {
    this.ox += this.x - x;
    this.oy += this.y - y;
    this.or += this.r - r;
    this.os += this.s - s;
    this.x = x;
    this.y = y;
    this.r = r;
    this.s = s;
    this.wake();
  }

  impulse(vx, vy, vr = 0, vs = 0, delay = 0) {
    if (delay > 0) this.pending.push({ t: performance.now() + delay, vx, vy, vr, vs });
    else {
      this.vx += vx;
      this.vy += vy;
      this.vr += vr;
      this.vs += vs;
    }
    this.wake();
  }

  freeze(ms) {
    this.frozenUntil = performance.now() + ms;
    this.wake();
  }

  wake() {
    if (!active.has(this)) {
      active.add(this);
      cooling.delete(this);
      if (!this.layered) this.layer(true);
    }
    kick();
  }

  // Promote to a compositor layer only while moving.
  layer(on) {
    this.layered = on;
    this.el.style.willChange = on ? 'transform' : '';
  }

  step(dt, now) {
    if (now < this.frozenUntil) {
      this.render();
      return true;
    }
    if (this.pending.length) {
      this.pending = this.pending.filter((p) => {
        if (p.t > now) return true;
        this.vx += p.vx;
        this.vy += p.vy;
        this.vr += p.vr;
        this.vs += p.vs;
        return false;
      });
    }
    const k = this.k;
    const c = this.c;
    this.vx += (-k * this.ox - c * this.vx) * dt;
    this.vy += (-k * this.oy - c * this.vy) * dt;
    this.vr += (-k * this.or - c * this.vr) * dt;
    this.vs += (-k * this.os - c * this.vs) * dt;
    this.ox += this.vx * dt;
    this.oy += this.vy * dt;
    this.or += this.vr * dt;
    this.os += this.vs * dt;
    this.render();
    const e =
      Math.abs(this.ox) + Math.abs(this.oy) + Math.abs(this.or) + Math.abs(this.vx) * 0.05 + Math.abs(this.vy) * 0.05 + Math.abs(this.vr) * 0.05;
    const es = Math.abs(this.os) + Math.abs(this.vs) * 0.05;
    if (e < 0.15 && es < 0.0015 && !this.pending.length && !this.hold) {
      this.ox = this.oy = this.or = this.os = 0;
      this.vx = this.vy = this.vr = this.vs = 0;
      this.render();
      this.settledAt = now;
      cooling.add(this);
      if (!coolTimer) coolTimer = setTimeout(coolDown, 400);
      return false;
    }
    return true;
  }

  render() {
    const x = this.x + this.ox;
    const y = this.y + this.oy - this.lift;
    const r = this.r + this.or + this.spin;
    const s = Math.max(0.01, this.s + this.os);
    this.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-50%) rotate(${r.toFixed(2)}deg) scale(${(s * this.sx).toFixed(4)},${s.toFixed(4)})`;
  }
}

// A piece: container translates, the body rotates/lifts, the shadow stays on the table.
export class PieceSprite extends Sprite {
  constructor(el, body, shadow, opts) {
    super(el, opts);
    this.body = body;
    this.shadow = shadow;
    this.unit = 50; // square size, for lift scaling
    this.fade = 1;
  }

  layer(on) {
    this.layered = on;
    const v = on ? 'transform' : '';
    this.el.style.willChange = v;
    this.body.style.willChange = v;
    this.shadow.style.willChange = on ? 'transform, opacity' : '';
  }

  render() {
    const x = this.x + this.ox;
    const y = this.y + this.oy;
    const r = this.r + this.or + this.spin;
    const lift = this.lift;
    const lk = lift / this.unit;
    const s = Math.max(0.01, (this.s + this.os) * (1 + lk * 0.22));
    this.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-50%)`;
    this.body.style.transform = `translateY(${(-lift).toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${(s * this.sx).toFixed(4)},${s.toFixed(4)})`;
    const so = this.unit * 0.04 + lift * 0.35;
    this.shadow.style.transform = `translate(${(so * 0.5).toFixed(2)}px,${so.toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${((this.s + this.os) * (1 + lk * 0.12) * Math.abs(this.sx)).toFixed(4)},${((this.s + this.os) * (1 + lk * 0.12)).toFixed(4)})`;
    this.shadow.style.opacity = (Math.max(0.15, 0.9 - lk * 0.9) * this.fade).toFixed(3);
  }
}
