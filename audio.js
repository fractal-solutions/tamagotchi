/* ============================================================
   audio.js — tiny WebAudio synth for UI/pet sounds.
   No asset files; everything is generated. Lazily created on
   first user gesture so browsers don't block it.
   ============================================================ */

const A = {
  ctx: null,
  master: null,
  muted: false,
};

function ensure() {
  if (A.ctx) {
    if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
    return A.ctx;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    A.ctx = new Ctx();
    A.master = A.ctx.createGain();
    A.master.gain.value = 0.22;
    A.master.connect(A.ctx.destination);
  } catch (_) {
    A.ctx = null;
  }
  return A.ctx;
}

/* One shaped tone. */
function tone({ freq = 440, to = null, dur = 0.12, type = 'sine', gain = 0.5, delay = 0, glide = 'linear' }) {
  if (A.muted) return;
  const ctx = ensure();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to && to !== freq) {
    if (glide === 'exp') osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
    else osc.frequency.linearRampToValueAtTime(Math.max(1, to), t0 + dur);
  }
  // quick attack, smooth decay (avoids clicks)
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(A.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/* Short noise burst — for "bloop"/splash textures. */
function noise({ dur = 0.15, gain = 0.25, delay = 0, hp = 400 }) {
  if (A.muted) return;
  const ctx = ensure();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filt = ctx.createBiquadFilter();
  filt.type = 'highpass';
  filt.frequency.value = hp;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filt).connect(g).connect(A.master);
  src.start(t0);
}

/* ---------------- public sounds ---------------- */
export const sfx = {
  tap() {
    tone({ freq: 660, to: 880, dur: 0.07, type: 'triangle', gain: 0.25 });
  },
  feed() {
    tone({ freq: 300, to: 480, dur: 0.09, type: 'square', gain: 0.22 });
    tone({ freq: 420, to: 620, dur: 0.09, type: 'square', gain: 0.18, delay: 0.1 });
    noise({ dur: 0.08, gain: 0.1, delay: 0.05, hp: 900 });
  },
  happy() {
    tone({ freq: 523, dur: 0.1, type: 'sine', gain: 0.4 });
    tone({ freq: 659, dur: 0.1, type: 'sine', gain: 0.4, delay: 0.08 });
    tone({ freq: 784, dur: 0.16, type: 'sine', gain: 0.38, delay: 0.16 });
  },
  play() {
    tone({ freq: 440, to: 990, dur: 0.22, type: 'triangle', gain: 0.3, glide: 'exp' });
  },
  sleep() {
    tone({ freq: 620, to: 220, dur: 0.5, type: 'sine', gain: 0.3, glide: 'exp' });
  },
  wake() {
    tone({ freq: 240, to: 760, dur: 0.35, type: 'sine', gain: 0.3, glide: 'exp' });
  },
  clean() {
    noise({ dur: 0.3, gain: 0.22, hp: 1600 });
    tone({ freq: 880, to: 1400, dur: 0.2, type: 'sine', gain: 0.2, delay: 0.05 });
  },
  coin() {
    tone({ freq: 988, dur: 0.07, type: 'square', gain: 0.2 });
    tone({ freq: 1319, dur: 0.14, type: 'square', gain: 0.18, delay: 0.07 });
  },
  evolution() {
    [523, 659, 784, 1047].forEach((f, i) => {
      tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.32, delay: i * 0.11 });
    });
    noise({ dur: 0.5, gain: 0.1, delay: 0.1, hp: 2000 });
  },
  sick() {
    tone({ freq: 320, to: 200, dur: 0.3, type: 'sawtooth', gain: 0.18, glide: 'exp' });
  },
  heal() {
    tone({ freq: 400, to: 1000, dur: 0.3, type: 'sine', gain: 0.3, glide: 'exp' });
    tone({ freq: 800, to: 1400, dur: 0.25, type: 'sine', gain: 0.2, delay: 0.12 });
  },
  error() {
    tone({ freq: 220, to: 160, dur: 0.16, type: 'square', gain: 0.2 });
  },
  catchHit() {
    tone({ freq: 700 + Math.random() * 260, dur: 0.07, type: 'triangle', gain: 0.3 });
  },
  catchMiss() {
    tone({ freq: 200, to: 130, dur: 0.18, type: 'sawtooth', gain: 0.2 });
  },
  win() {
    [660, 880, 1100, 1320].forEach((f, i) => {
      tone({ freq: f, dur: 0.18, type: 'square', gain: 0.22, delay: i * 0.08 });
    });
  },
  lose() {
    [520, 420, 320].forEach((f, i) => {
      tone({ freq: f, dur: 0.24, type: 'triangle', gain: 0.24, delay: i * 0.12 });
    });
  },
};

export function setMuted(v) {
  A.muted = !!v;
  if (A.master) A.master.gain.value = A.muted ? 0 : 0.22;
}
export function isMuted() {
  return A.muted;
}
/* Call once on a user gesture to unlock audio on iOS/Safari. */
export function unlockAudio() {
  ensure();
}
