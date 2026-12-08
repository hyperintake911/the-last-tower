// Every sound in the show, made from code: 8-bit SFX, a chiptune bed, and
// the sea. No sample files, nothing to license, same sound every render.
export const SR = 44100;

// ---------- primitives ----------
function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const buf = sec => new Float32Array(Math.max(1, Math.round(sec * SR)));

// oscillator with a frequency that may change over time: f(t) → Hz
export function tone(type, f, dur, { duty = 0.5, gain = 0.5, attack = 0.004, decay = null, seed = 1 } = {}) {
  const out = buf(dur), r = rng(seed); let ph = 0, n = 0, held = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, hz = typeof f === 'function' ? f(t) : f;
    ph = (ph + hz / SR) % 1;
    let v;
    if (type === 'square') v = ph < duty ? 1 : -1;
    else if (type === 'triangle') v = 4 * Math.abs(ph - 0.5) - 1;
    else if (type === 'sine') v = Math.sin(ph * 2 * Math.PI);
    else { if (++n >= Math.max(1, SR / hz)) { n = 0; held = r() * 2 - 1; } v = held; } // stepped noise, pitch = rate
    const env = Math.min(1, t / attack) * (decay ? Math.exp(-t / decay) : Math.min(1, (dur - t) / 0.01));
    out[i] = v * env * gain;
  }
  return out;
}
export function noise(dur, { gain = 0.5, seed = 7, decay = null, shape = null } = {}) {
  const out = buf(dur), r = rng(seed);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, env = shape ? shape(t / dur) : decay ? Math.exp(-t / decay) : 1;
    out[i] = (r() * 2 - 1) * env * gain;
  }
  return out;
}
// one-pole low/high pass; cutoff may be a function of time
export function lowpass(x, fc) {
  const y = new Float32Array(x.length); let p = 0;
  for (let i = 0; i < x.length; i++) { const c = typeof fc === 'function' ? fc(i / SR) : fc; const a = 1 - Math.exp(-2 * Math.PI * c / SR); p += a * (x[i] - p); y[i] = p; }
  return y;
}
export function highpass(x, fc) { const l = lowpass(x, fc); return x.map((v, i) => v - l[i]); }
export function mix(...parts) { const n = Math.max(...parts.map(p => p.length)); const o = new Float32Array(n); for (const p of parts) for (let i = 0; i < p.length; i++) o[i] += p[i]; return o; }
export function seq(...parts) { const n = parts.reduce((a, p) => a + p.length, 0); const o = new Float32Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; }
const silence = sec => buf(sec);
const midi = m => 440 * Math.pow(2, (m - 69) / 12);

// ---------- SFX ----------
export const SFX = {
  pop: ({ pitch = 0 } = {}) => mix(tone('square', t => 700 * Math.pow(2, pitch / 12) * (1 + t * 8), 0.07, { duty: 0.25, gain: 0.22, decay: 0.03 }), lowpass(noise(0.03, { gain: 0.12, decay: 0.008 }), 4000)),
  tag: ({ pitch = 0 } = {}) => seq(tone('triangle', midi(84 + pitch), 0.045, { gain: 0.3, decay: 0.03 }), tone('triangle', midi(91 + pitch), 0.09, { gain: 0.3, decay: 0.04 })),
  card: () => seq(tone('square', midi(76), 0.05, { duty: 0.25, gain: 0.16, decay: 0.04 }), tone('square', midi(83), 0.12, { duty: 0.25, gain: 0.16, decay: 0.06 })),
  tick: () => highpass(noise(0.015, { gain: 0.25, decay: 0.004, seed: 3 }), 3000),
  step: ({ seed = 1 } = {}) => lowpass(noise(0.05, { gain: 0.35, decay: 0.012, seed }), 900 + (seed % 3) * 150),
  rung: ({ seed = 1 } = {}) => mix(tone('triangle', 260 + (seed % 2) * 40, 0.06, { gain: 0.3, decay: 0.02 }), lowpass(noise(0.04, { gain: 0.2, decay: 0.01, seed }), 1500)),
  flap: ({ seed = 1 } = {}) => lowpass(noise(0.09, { gain: 0.35, seed, shape: x => Math.sin(Math.PI * x) ** 2 }), 1800),
  squawk: () => {
    const call = (f0, f1, d) => lowpass(tone('square', t => (f0 + (f1 - f0) * (t / d)) * (1 + 0.04 * Math.sin(t * 2 * Math.PI * 28)), d, { duty: 0.3, gain: 0.18, attack: 0.01 }), 2600);
    return seq(call(1500, 1250, 0.09), silence(0.04), call(1350, 900, 0.2));
  },
  brick: () => mix(tone('square', 2300, 0.06, { duty: 0.5, gain: 0.08, decay: 0.015 }), lowpass(noise(0.06, { gain: 0.3, decay: 0.015, seed: 9 }), 2500), tone('sine', t => 140 - t * 300, 0.12, { gain: 0.35, decay: 0.05 })),
  thud: () => tone('sine', t => 95 - t * 260, 0.2, { gain: 0.6, decay: 0.08 }),
  whoosh: ({ dur = 0.8, up = true, gain = 0.35 } = {}) => lowpass(noise(dur, { gain, seed: Math.round(dur * 100) + (up ? 1 : 2), shape: x => Math.sin(Math.PI * x) ** 1.5 }), t => up ? 300 + 2200 * (t / dur) : 2500 - 2200 * (t / dur)),
  rumble: ({ dur = 1.8, gain = 0.3 } = {}) => lowpass(noise(dur, { gain, seed: 21, shape: x => Math.sin(Math.PI * x) }), 260),
  sparkle: () => seq(...[0, 7, 12, 19].map((s, i) => tone('square', midi(88 + s), 0.035, { duty: 0.125, gain: 0.09, decay: 0.03 + i * 0.01 }))),
  chime: () => seq(...[72, 76, 79, 84].map((m, i) => tone('triangle', midi(m), i === 3 ? 0.5 : 0.08, { gain: 0.28, decay: i === 3 ? 0.25 : 0.06 }))),
};

// ---------- sea ambience: low swell + slow wave washes ----------
export function sea(dur, seed = 5) {
  const base = lowpass(noise(dur, { gain: 0.5, seed }), 420);
  const r = rng(seed + 1);
  for (let i = 0; i < base.length; i++) base[i] *= 0.45 + 0.25 * Math.sin(2 * Math.PI * (i / SR) / 6.5);
  for (let w = 0.5; w < dur; w += 3.5 + r() * 3) {
    const d = 2.2 + r() * 1.5, wave = lowpass(noise(d, { gain: 0.22, seed: Math.round(w * 10), shape: x => Math.sin(Math.PI * Math.min(1, x * 1.6)) ** 2 }), 1400);
    place(base, wave, w);
  }
  return base;
}

// ---------- music: a quiet chiptune bed (Am F C G) ----------
export function chiptune(dur, { bpm = 88, gain = 0.5 } = {}) {
  const out = buf(dur), beat = 60 / bpm, bar = beat * 4;
  const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  for (let b = 0; b * bar < dur; b++) {
    const c = chords[b % 4], t0 = b * bar;
    place(out, tone('triangle', midi(c[0] - 12), beat * 1.8, { gain: 0.32 * gain, decay: 0.9 }), t0);
    place(out, tone('triangle', midi(c[0] - 12), beat * 1.8, { gain: 0.24 * gain, decay: 0.9 }), t0 + beat * 2);
    const arp = [c[0], c[1], c[2], c[1] + 12, c[2], c[1], c[0] + 12, c[2]];
    arp.forEach((m, i) => { const t = t0 + i * beat / 2; if (t < dur) place(out, lowpass(tone('square', midi(m + 12), beat / 2, { duty: 0.125, gain: 0.07 * gain, decay: 0.18 }), 3200), t); });
    if (b % 2 === 1) place(out, tone('triangle', midi(c[2] + 24), beat * 2, { gain: 0.07 * gain, decay: 0.6, attack: 0.05 }), t0 + beat * 2.5);
  }
  return out;
}

// ---------- mixing helpers ----------
export function place(into, src, at, gain = 1) {
  const o = Math.round(at * SR);
  for (let i = 0; i < src.length && o + i < into.length; i++) if (o + i >= 0) into[o + i] += src[i] * gain;
}
export function wav16(samples) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  return b;
}
