// Synthesised noises: paper thumps, crumples, a bicycle bell, a gong, scissors, ticks.
let ctx = null;
let master = null;
let noiseBuf = null;
let muted = false;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);
  const len = ctx.sampleRate * 2;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05);
}

export const isMuted = () => muted;

const ok = () => ctx && !muted && ctx.state === 'running';

function noise(t, dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.4, attack = 0.002, freqEnd } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur + 0.05);
}

function tone(t, freq, dur, { type = 'sine', gain = 0.3, freqEnd, attack = 0.004 } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  place(strength = 1, kind = '') {
    if (!ok()) return;
    const t = ctx.currentTime;
    const s = Math.min(1.6, strength);
    if (kind === 'q' || kind === 'r' || kind === 'p') {
      // metal / button clack
      tone(t, kind === 'r' ? 420 : kind === 'q' ? 1900 : 1200, 0.07, { type: 'triangle', gain: 0.12 * s });
    }
    noise(t, 0.08, { type: 'lowpass', freq: 1600, gain: 0.45 * s });
    noise(t, 0.04, { type: 'bandpass', freq: 3800, q: 0.8, gain: 0.12 * s });
    tone(t, 120, 0.13, { gain: 0.32 * s, freqEnd: 55 });
  },
  slide() {
    if (!ok()) return;
    const t = ctx.currentTime;
    noise(t, 0.25, { type: 'bandpass', freq: 1800, q: 0.6, gain: 0.06, attack: 0.08, freqEnd: 2600 });
  },
  capture() {
    if (!ok()) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 12; i++) {
      noise(t + Math.random() * 0.35, 0.02 + Math.random() * 0.04, {
        type: 'bandpass',
        freq: 1200 + Math.random() * 5000,
        q: 1.5,
        gain: 0.1 + Math.random() * 0.22,
      });
    }
  },
  check() {
    if (!ok()) return;
    const t = ctx.currentTime;
    for (const dt of [0, 0.14]) {
      tone(t + dt, 2093, 0.7, { gain: 0.12 });
      tone(t + dt, 3140, 0.5, { gain: 0.06 });
      tone(t + dt, 4680, 0.3, { gain: 0.03 });
    }
  },
  gong(win) {
    if (!ok()) return;
    const t = ctx.currentTime;
    for (const [f, g] of [
      [98, 0.25],
      [147, 0.16],
      [233, 0.12],
      [311, 0.08],
      [415, 0.05],
    ]) {
      tone(t, f, 3.2, { gain: g, attack: 0.01, freqEnd: f * 0.985 });
    }
    // a slide whistle: up if you won, down if you lost
    tone(t + 0.1, win ? 500 : 1400, 0.9, { type: 'sine', gain: 0.08, freqEnd: win ? 1600 : 380, attack: 0.05 });
  },
  snip() {
    if (!ok()) return;
    const t = ctx.currentTime;
    noise(t, 0.03, { type: 'highpass', freq: 4000, gain: 0.25 });
    noise(t + 0.07, 0.035, { type: 'highpass', freq: 3200, gain: 0.3 });
  },
  tick(hi) {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, hi ? 1500 : 1100, 0.035, { type: 'square', gain: 0.035 });
    noise(t, 0.02, { type: 'bandpass', freq: hi ? 3000 : 2200, q: 3, gain: 0.08 });
  },
  rattle() {
    if (!ok()) return;
    const t = ctx.currentTime;
    let dt = 0;
    for (let i = 0; i < 7; i++) {
      dt += 0.03 + i * 0.012;
      noise(t + dt, 0.025, { type: 'bandpass', freq: 2500 + Math.random() * 1500, q: 4, gain: 0.25 - i * 0.025 });
    }
  },
  flip() {
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 2600, 0.25, { type: 'sine', gain: 0.08 });
    tone(t + 0.02, 3900, 0.18, { type: 'sine', gain: 0.04 });
    noise(t, 0.3, { type: 'bandpass', freq: 900, q: 0.7, gain: 0.08, attack: 0.05, freqEnd: 2400 });
  },
  whoosh() {
    if (!ok()) return;
    const t = ctx.currentTime;
    noise(t, 0.6, { type: 'bandpass', freq: 400, q: 0.8, gain: 0.16, attack: 0.15, freqEnd: 2600 });
  },
};
