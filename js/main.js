// Dada Chess — play Stockfish inside a collage that never sits still.
import { Chess } from '../vendor/chess/chess.js';
import { setupPaint, clamp, TAU, imgifyAll, newImgGeneration } from './paint.js';
import { BoardView } from './board.js';
import { ArtView } from './art.js';
import { Controls, fullscreenSupported, isFullscreen, toggleFullscreen } from './controls.js';
import { Engine, LEVELS } from './engine.js';
import { initAudio, setMuted, sfx } from './sound.js';
import { wait, motion, busyCount } from './anim.js';
import { makeRng } from './rng.js';
import { lockZoom } from './nozoom.js';

lockZoom();

const STORE = 'dada-chess-v1';
const $ = (id) => document.getElementById(id);

const stage = $('stage');

// The size of the stage itself (the layout viewport). Unlike innerWidth/innerHeight
// on iOS, it does not shrink when the page is pinch-zoomed.
function viewSize() {
  const d = document.documentElement;
  return { W: stage.clientWidth || d.clientWidth || window.innerWidth, H: stage.clientHeight || d.clientHeight || window.innerHeight };
}
const board = new BoardView($('board'), {
  canMove: () => canPlayerMove(),
  playerColor: () => state.color,
  legalFrom: (sq) => chess.moves({ square: sq, verbose: true }),
  onUserMove: (from, to, promo, dragged) => userMove(from, to, promo, dragged),
  onImpact: (x, y, strength, type) => impact(x, y, strength, type),
  onKnock: () => sfx.capture(),
  onSelect: () => sfx.snip(),
});
const art = new ArtView($('art'), $('wall'));
const controls = new Controls($('controls'), {
  onRestart: () => newGame(state.color),
  onColor: (c) => newGame(c),
  onLevel: (n) => {
    state.level = n;
    sfx.rattle();
    save();
  },
  onSound: (m) => {
    state.muted = m;
    setMuted(m);
    save();
  },
  onFullscreen: () => toggleFullscreen(),
});
const engine = new Engine('vendor/stockfish/stockfish-18-lite-single.js');
const chess = new Chess();

const state = loadState();
setMuted(state.muted);
let L = null;
let seed = (Math.random() * 2 ** 32) >>> 0;
let gameId = 0;
let busy = false;
let thinkingNow = false;
let tickTimer = 0;
const rng = makeRng(seed ^ 0x9e3779b9);

/* ---------------------------------------------------------------- state */

function loadState() {
  const def = { level: 3, color: 'w', muted: false, moves: [] };
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return def;
    const s = JSON.parse(raw);
    return {
      level: clamp(+s.level || 3, 1, 6),
      color: s.color === 'b' ? 'b' : 'w',
      muted: !!s.muted,
      moves: Array.isArray(s.moves) ? s.moves.slice(0, 600) : [],
    };
  } catch {
    return def;
  }
}

function save() {
  state.moves = chess.history();
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
  } catch {
    /* private mode: no memory, no matter */
  }
}

function restore() {
  try {
    for (const san of state.moves) chess.move(san);
  } catch {
    chess.reset();
  }
}

/* --------------------------------------------------------------- layout */

function computeLayout() {
  const { W, H } = viewSize();
  const land = W >= H;
  const short = Math.min(W, H);
  const long = Math.max(W, H);
  const u = short / 100;
  const margin = Math.max(6, short * 0.018);
  const band = clamp(short * 0.13, 60, 170);
  const S = Math.floor(Math.max(160, Math.min(short - 2 * margin, long - band - 2 * margin)));
  const c = (long - S) / 2;
  const pos = c >= band + margin ? c : Math.max(margin, long - S - band - margin);
  const board = land ? { x: Math.round(pos), y: Math.round((H - S) / 2), S } : { x: Math.round((W - S) / 2), y: Math.round(pos), S };
  const end = pos + S;
  const region = land ? { x: end, y: 0, w: W - end, h: H } : { x: 0, y: end, w: W, h: H - end };
  const opp = land ? { x: 0, y: 0, w: pos, h: H } : { x: 0, y: 0, w: W, h: pos };

  const ids = ['metro', 'restart', 'color', 'level', 'sound'];
  if (fullscreenSupported()) ids.push('full');
  const n = ids.length;
  const across = land ? region.w : region.h;
  const along = land ? H : W;
  const sizeFor = (lines) => {
    const per = Math.ceil(n / lines);
    return Math.min((across * 0.74) / (lines + (lines - 1) * 0.3), (along * 0.92) / (per + (per - 1) * 0.32), short * 0.15, 128);
  };
  const s1 = sizeFor(1);
  const s2 = sizeFor(2);
  const lines = s2 > s1 * 1.15 ? 2 : 1;
  const size = Math.max(36, lines === 2 ? s2 : s1);
  const per = Math.ceil(n / lines);
  const gap = size * 0.32;
  const items = [];
  ids.forEach((id, i) => {
    const line = Math.floor(i / per);
    const idx = i % per;
    const count = Math.min(per, n - line * per);
    const total = count * size + (count - 1) * gap;
    const a = (along - total) / 2 + size / 2 + idx * (size + gap);
    const midAcross = (land ? region.x + region.w / 2 : region.y + region.h / 2) + (line - (lines - 1) / 2) * size * 1.3;
    items.push(land ? { id, x: midAcross, y: a, size } : { id, x: a, y: midAcross, size });
  });
  const xs = items.map((i) => i.x);
  const ys = items.map((i) => i.y);
  const ctrl = {
    x: Math.min(...xs) - size * 0.7,
    y: Math.min(...ys) - size * 0.7,
    w: Math.max(...xs) - Math.min(...xs) + size * 1.4,
    h: Math.max(...ys) - Math.min(...ys) + size * 1.4,
    items,
  };
  const m = items.find((i) => i.id === 'metro');
  return {
    W,
    H,
    u,
    land,
    board,
    ctrl,
    opp: Math.min(opp.w, opp.h) > u * 6 ? opp : null,
    region,
    metronome: m ? { x: m.x, y: m.y, size: m.size * 1.15 } : null,
  };
}

// Where the captured pieces end up: little heaps in the free bands.
function graveSlots(L, sq) {
  const r = makeRng(seed ^ 0x51ed);
  const B = L.board;
  let zones;
  const eyeR = L.opp ? Math.min(L.opp.w * 0.8, L.opp.h * 1.3, L.u * 34) * 0.4 : 0;
  if (L.opp && Math.min(L.opp.w, L.opp.h) > sq * 0.9) {
    const o = L.opp;
    zones = L.land
      ? [
          { x: o.x, y: o.y, w: o.w, h: o.h / 2 },
          { x: o.x, y: o.y + o.h / 2, w: o.w, h: o.h / 2 },
        ]
      : [
          { x: o.x, y: o.y, w: o.w / 2, h: o.h },
          { x: o.x + o.w / 2, y: o.y, w: o.w / 2, h: o.h },
        ];
  } else {
    const g = L.region;
    const c = L.ctrl;
    zones = L.land
      ? [
          { x: g.x, y: 0, w: g.w, h: Math.max(sq, c.y) },
          { x: g.x, y: Math.min(L.H - sq, c.y + c.h), w: g.w, h: Math.max(sq, L.H - c.y - c.h) },
        ]
      : [
          { x: 0, y: g.y, w: Math.max(sq, c.x), h: g.h },
          { x: Math.min(L.W - sq, c.x + c.w), y: g.y, w: Math.max(sq, L.W - c.x - c.w), h: g.h },
        ];
  }
  const area = Math.min(zones[0].w * zones[0].h, zones[1].w * zones[1].h);
  const scale = clamp(Math.sqrt(area / 16) / (sq * 0.82), 0.32, 0.72);
  const piece = sq * 0.82 * scale;
  const eye = L.opp ? { x: L.opp.x + L.opp.w / 2, y: L.opp.y + L.opp.h / 2, r: eyeR } : null;
  const make = (z) => {
    const pts = [];
    const pad = piece * 0.55;
    for (let i = 0; i < 16; i++) {
      let best = null;
      let bs = -1;
      for (let k = 0; k < 30; k++) {
        const x = r.range(z.x + pad, Math.max(z.x + pad, z.x + z.w - pad));
        const y = r.range(z.y + pad, Math.max(z.y + pad, z.y + z.h - pad));
        let d = Infinity;
        for (const p of pts) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
        if (eye && Math.hypot(eye.x - x, eye.y - y) < eye.r + piece * 0.3) d *= 0.2;
        if (L.metronome && Math.hypot(L.metronome.x - x, L.metronome.y - y) < L.metronome.size * 0.7) d *= 0.2;
        if (d > bs) {
          bs = d;
          best = { x, y };
        }
      }
      pts.push(best);
    }
    return pts.map((p) => ({ x: p.x - B.x, y: p.y - B.y, r: r.range(-45, 45) }));
  };
  // the side nearer the top/left holds what the engine took from you
  const near = make(zones[0]);
  const far = make(zones[1]);
  const you = state.color;
  const them = you === 'w' ? 'b' : 'w';
  return { [you]: near, [them]: far, scale };
}

function piecesOf(c) {
  const out = [];
  for (const row of c.board()) for (const p of row) if (p) out.push({ square: p.square, type: p.type, color: p.color });
  return out;
}

function capturedOf(c) {
  const cap = { w: [], b: [] };
  for (const m of c.history({ verbose: true })) if (m.captured) cap[m.color === 'w' ? 'b' : 'w'].push(m.captured);
  return cap;
}

function kingSquare(color) {
  for (const row of chess.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}

/* ---------------------------------------------------------------- build */

function build(intro) {
  const t0 = performance.now();
  L = computeLayout();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  newImgGeneration();
  const T = [];
  const lap = (n) => T.push(`${n}:${Math.round(performance.now() - t0)}`);
  setupPaint(L.u, dpr, seed);
  art.build(L, seed);
  lap('art');
  board.orient = state.color;
  board.build(L, seed + 1);
  lap('board');
  board.setGrave(graveSlots(L, board.sq));
  controls.build(L, { level: state.level, color: state.color, muted: state.muted, full: isFullscreen() }, seed + 2, art);
  lap('ctrl');
  controls.setFullscreen(isFullscreen());
  board.sync(piecesOf(chess), capturedOf(chess), { animate: false });
  lap('pieces');
  const hist = chess.history({ verbose: true });
  const last = hist[hist.length - 1];
  if (last) board.showLastMove(last.from, last.to, false);
  if (chess.inCheck() && !chess.isGameOver()) board.showCheck(kingSquare(chess.turn()));
  if (chess.isGameOver()) {
    controls.invite(true);
    if (chess.isCheckmate()) setTimeout(() => board.topple(chess.turn()), 50);
  }
  art.setThinking(thinkingNow, true);
  resizeFx();
  setTimeout(() => imgifyAll(stage), intro ? 1800 : 200);
  if (location.hash === '#debug') console.log(`build ${Math.round(performance.now() - t0)}ms`, T.join(' '));
  if (intro && motion >= 1) {
    art.intro();
    board.intro();
    for (const v of board.views) {
      const s = v.sprite;
      s.ox = rng.gauss() * L.board.S * 0.3;
      s.oy = -L.board.S * rng.range(0.8, 1.5);
      s.or = rng.gauss() * 120;
      s.freeze(500 + rng.range(0, 600));
    }
  }
}

/* ----------------------------------------------------------------- play */

function canPlayerMove() {
  return !busy && !thinkingNow && chess.turn() === state.color && !chess.isGameOver();
}

function impact(x, y, strength, type) {
  art.react(x, y, strength, type);
  if (type !== 'grave') sfx.place(strength, type);
}

function announce(text) {
  const el = $('sr-status');
  if (el) el.textContent = text;
}

function describe(m) {
  return `${m.color === 'w' ? 'Brancas' : 'Pretas'}: ${m.san}`;
}

async function userMove(from, to, promo, dragged) {
  if (!canPlayerMove()) return;
  let mv;
  try {
    mv = chess.move({ from, to, promotion: promo });
  } catch {
    return;
  }
  await afterMove(mv, dragged);
}

async function afterMove(mv, dragged) {
  const gid = gameId;
  busy = true;
  save();
  announce(describe(mv));
  await board.playMove(mv, { dragged });
  if (gid !== gameId) return;
  board.showLastMove(mv.from, mv.to);
  const check = chess.inCheck();
  board.showCheck(check && !chess.isCheckmate() ? kingSquare(chess.turn()) : null);
  if (check && !chess.isCheckmate()) {
    sfx.check();
    announce(`${describe(mv)} — xeque`);
  }
  busy = false;
  if (chess.isGameOver()) {
    gameOver();
    return;
  }
  if (chess.turn() !== state.color) engineMove();
}

function setThinking(on) {
  thinkingNow = on;
  art.setThinking(on);
  clearInterval(tickTimer);
  if (on) {
    let hi = false;
    sfx.tick((hi = !hi));
    tickTimer = setInterval(() => sfx.tick((hi = !hi)), 520);
  }
}

function randomMove() {
  const ms = chess.moves({ verbose: true });
  const m = ms[Math.floor(Math.random() * ms.length)];
  return m ? m.from + m.to + (m.promotion || '') : null;
}

function greedyMove() {
  const val = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const ms = chess.moves({ verbose: true });
  let best = null;
  let bs = -Infinity;
  for (const m of ms) {
    const s = (m.captured ? val[m.captured] * 10 - val[m.piece] : 0) + (m.promotion ? 80 : 0) + (m.san.includes('+') ? 2 : 0) + Math.random();
    if (s > bs) {
      bs = s;
      best = m;
    }
  }
  return best ? best.from + best.to + (best.promotion || '') : null;
}

async function engineMove() {
  const gid = gameId;
  setThinking(true);
  const t0 = performance.now();
  const cfg = LEVELS[state.level];
  let uci = null;
  if (cfg.chaos && Math.random() < cfg.chaos) {
    uci = randomMove();
  } else {
    uci = await engine.bestMove(chess.fen(), state.level);
    if (gid !== gameId) return;
    if (!uci) uci = engine.failed ? greedyMove() : null;
  }
  const minThink = (motion < 1 ? 300 : 700) + Math.random() * 500;
  const spent = performance.now() - t0;
  if (spent < minThink) await wait(minThink - spent);
  if (gid !== gameId) return;
  setThinking(false);
  if (!uci) uci = greedyMove();
  if (!uci) return;
  let mv;
  try {
    mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    mv = chess.move(greedyMove().slice(0, 4));
  }
  await afterMove(mv, false);
}

function gameOver() {
  controls.invite(true);
  art.setThinking(false);
  if (chess.isCheckmate()) {
    const loser = chess.turn();
    const youWon = loser !== state.color;
    board.topple(loser);
    setTimeout(() => art.quake(2.6), 500);
    setTimeout(() => board.celebrate(loser === 'w' ? 'b' : 'w'), 700);
    sfx.gong(youWon);
    confetti(youWon ? 'win' : 'loss');
    announce(youWon ? 'Xeque-mate. Você venceu.' : 'Xeque-mate. O Stockfish venceu.');
  } else {
    board.tiltKings();
    art.quake(1.6);
    sfx.gong(false);
    confetti('draw');
    announce('Empate.');
  }
}

async function newGame(color) {
  gameId++;
  const gid = gameId;
  engine.newGame();
  setThinking(false);
  stopConfetti();
  const flip = color !== state.color;
  state.color = color;
  chess.reset();
  save();
  controls.invite(false);
  board.showLastMove(null);
  board.showCheck(null);
  board.orient = color;
  if (flip) board.setGrave(graveSlots(L, board.sq));
  sfx.whoosh();
  art.recompose();
  board.shuffleAll();
  busy = true;
  await board.sync(piecesOf(chess), { w: [], b: [] }, { animate: true });
  if (gid !== gameId) return;
  busy = false;
  announce(color === 'w' ? 'Nova partida. Você joga de brancas.' : 'Nova partida. Você joga de pretas.');
  if (color === 'b') engineMove();
}

/* ------------------------------------------------------------ confetti */

const fx = $('fx');
const fxc = fx.getContext('2d');
let parts = [];
let fxRaf = 0;
let fxScale = 1;

function resizeFx() {
  fxScale = Math.min(window.devicePixelRatio || 1, 1.5);
  const { W, H } = viewSize();
  fx.width = Math.round(W * fxScale);
  fx.height = Math.round(H * fxScale);
}

function confetti(kind) {
  if (motion < 1) return;
  const { W, H } = viewSize();
  const u = Math.min(W, H) / 100;
  const pal = {
    win: ['#ad271d', '#e9dfc7', '#b4885b', '#1c1916', '#c49641', '#7d93a0', '#f1ede3', '#ad271d'],
    loss: ['#1c1916', '#2b2824', '#4a4540', '#6d665e', '#3a3530', '#857c72'],
    draw: ['#cdc8bd', '#e9dfc7', '#a59d90', '#b4885b'],
  }[kind];
  const n = kind === 'win' ? 220 : 140;
  for (let i = 0; i < n; i++) {
    parts.push({
      x: Math.random() * W,
      y: -Math.random() * H * 0.35 - 10,
      vx: (Math.random() - 0.5) * 80,
      vy: Math.random() * 120 + (kind === 'loss' ? 40 : 90),
      s: u * (0.7 + Math.random() * 1.4),
      a: Math.random() * TAU,
      va: (Math.random() - 0.5) * 6,
      f: Math.random() * TAU,
      vf: 3 + Math.random() * 6,
      sway: Math.random() * TAU,
      c: pal[Math.floor(Math.random() * pal.length)],
      shape: Math.floor(Math.random() * 3),
      g: kind === 'loss' ? 30 : 80,
    });
  }
  if (!fxRaf) {
    let last = performance.now();
    const loop = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      fxc.setTransform(fxScale, 0, 0, fxScale, 0, 0);
      fxc.clearRect(0, 0, W, H);
      parts = parts.filter((p) => p.y < H + 40);
      for (const p of parts) {
        p.vy += p.g * dt;
        p.vy *= 0.985;
        p.vx *= 0.985;
        p.sway += dt * 2;
        p.x += (p.vx + Math.sin(p.sway) * 30) * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
        p.f += p.vf * dt;
        fxc.save();
        fxc.translate(p.x, p.y);
        fxc.rotate(p.a);
        fxc.scale(1, Math.cos(p.f));
        fxc.fillStyle = p.c;
        if (p.shape === 0) fxc.fillRect(-p.s / 2, -p.s * 0.35, p.s, p.s * 0.7);
        else if (p.shape === 1) {
          fxc.beginPath();
          fxc.moveTo(-p.s / 2, p.s / 2);
          fxc.lineTo(p.s / 2, p.s / 2);
          fxc.lineTo(0, -p.s / 2);
          fxc.fill();
        } else {
          fxc.beginPath();
          fxc.arc(0, 0, p.s * 0.4, 0, TAU);
          fxc.fill();
        }
        fxc.restore();
      }
      if (parts.length) fxRaf = requestAnimationFrame(loop);
      else {
        fxRaf = 0;
        fxc.clearRect(0, 0, fx.width, fx.height);
      }
    };
    fxRaf = requestAnimationFrame(loop);
  }
}

function stopConfetti() {
  parts = [];
}

/* --------------------------------------------------------------- events */

let resizeT = 0;
let lastSize = '';
function onResize() {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    const { W, H } = viewSize();
    const key = `${W}x${H}`;
    if (key === lastSize) return;
    lastSize = key;
    build(false);
  }, 160);
}

window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', onResize);
document.addEventListener('fullscreenchange', () => controls.setFullscreen(isFullscreen()));
document.addEventListener('webkitfullscreenchange', () => controls.setFullscreen(isFullscreen()));
window.addEventListener('pointermove', (e) => {
  if (!thinkingNow) art.lookAt(e.clientX, e.clientY);
});
const unlock = () => initAudio();
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);
stage.addEventListener('contextmenu', (e) => e.preventDefault());

/* ---------------------------------------------------------------- start */

restore();
lastSize = `${viewSize().W}x${viewSize().H}`;
build(true);
setTimeout(() => {
  sfx.whoosh();
  if (!chess.isGameOver() && chess.turn() !== state.color) engineMove();
}, motion < 1 ? 100 : 1300);
// handy for poking at the collage from the console
window.__dada = {
  chess,
  board,
  art,
  controls,
  engine,
  state,
  newGame,
  busyCount,
  loadFen(fen) {
    gameId++;
    engine.newGame();
    setThinking(false);
    chess.load(fen);
    board.showLastMove(null);
    board.showCheck(null);
    board.sync(piecesOf(chess), { w: [], b: [] }, { animate: true });
  },
};
