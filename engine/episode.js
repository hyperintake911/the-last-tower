// Helpers every episode uses: camera keyframes, caption lists, loading.
import { ease, lerp, clamp } from './util.js';
import { pop } from './ui.js';

// keys: [[t, x, y, z], ...] → camera at time t (eased between keys)
export function cameraAt(keys, t) {
  if (t <= keys[0][0]) return { x: keys[0][1], y: keys[0][2], z: keys[0][3] };
  for (let i = 1; i < keys.length; i++) {
    const [t1, x1, y1, z1, e = 'inOut'] = keys[i], [t0, x0, y0, z0] = keys[i - 1];
    if (t <= t1) {
      const f = ease[e](clamp((t - t0) / (t1 - t0)));
      // zoom moves in log space so it feels even
      return { x: lerp(x0, x1, f), y: lerp(y0, y1, f), z: Math.exp(lerp(Math.log(z0), Math.log(z1), f)) };
    }
  }
  const k = keys.at(-1); return { x: k[1], y: k[2], z: k[3] };
}

// captions: [[t0, t1, 'TEXT'], ...] → { s, t } for the line on screen
export function captionAt(list, t) {
  for (const [a, b, s] of list) if (t >= a && t < b + 0.12) return { s, t: pop(t, a, b, 0.08) };
  return null;
}

// a value moving along [[t, v], ...]
export function track(keys, t, e = 'inOut') {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const f = ease[keys[i][2] || e](clamp((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
    const a = keys[i - 1][1], b = keys[i][1];
    return Array.isArray(a) ? a.map((v, j) => lerp(v, b[j], f)) : lerp(a, b, f);
  }
  return keys.at(-1)[1];
}

export async function loadJSON(url) { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); }

// Turns narration lines + their measured lengths into caption chunks.
// timing: { lines: [{ dur }] } from scripts/sound.mjs. Without it, length is
// estimated so the player still works before any voice exists.
export function buildCaptions(vo = [], timing = null, toOut = t => t) {
  const out = [];
  vo.forEach((line0, i) => {
    const line = { ...line0, at: toOut(line0.at) };
    const dur = timing?.lines?.[i]?.dur ?? line.say.length * 0.062;
    const chunks = line.chunks || [];
    const plain = chunks.map(c => c.replace(/\*/g, ''));
    const total = plain.reduce((a, c) => a + c.length, 0) || 1;
    let acc = 0;
    chunks.forEach((c, k) => {
      const start = line.at + dur * (acc / total);
      acc += plain[k].length;
      const end = k === chunks.length - 1 ? line.at + dur + 0.3 : line.at + dur * (acc / total);
      out.push([start - 0.04, end, c]);
    });
  });
  return out;
}

// ---------- voice-driven pacing ----------
// Episodes are written on an "authored" timeline. Once the real voice lengths
// are known, long silences between lines are squeezed: speech plays at real
// speed, and the picture speeds up smoothly in the gaps (raised-cosine ramps,
// so camera moves never jerk). Returns maps both ways and the new duration.
export function buildPacing(vo = [], timing = null, { maxGap = 0.3, maxTail = 2.2, pad = 0.12, minRate = 0.12, ramp = 0.25, duration } = {}) {
  const zones = vo.map((l, i) => { const dur = timing?.lines?.[i]?.dur ?? l.say.length * 0.062; return [l.at - pad, l.at + dur + pad]; });
  const gaps = [];
  for (let i = 0; i < zones.length - 1; i++) gaps.push({ a: zones[i][1], b: zones[i + 1][0], keep: maxGap });
  if (zones.length && duration > zones.at(-1)[1]) gaps.push({ a: zones.at(-1)[1], b: duration, keep: maxTail, tail: true });
  for (const g of gaps) {
    const len = g.b - g.a;
    g.ramp = Math.min(ramp, len / 2);
    const W = len - g.ramp;                         // ∫ of the window (cosine ramps at both ends)
    const want = Math.min(len, g.keep);
    g.r = len > 0 && W > 0 ? Math.max(minRate, 1 - (len - want) / W) : 1;
    if (g.tail) g.r = len > g.keep ? Math.max(minRate, 1 - (len - want) / (len - g.ramp / 2)) : 1;
  }
  const rate = tA => {
    for (const g of gaps) if (tA > g.a && tA < g.b) {
      const x = Math.min(tA - g.a, g.tail ? Infinity : g.b - tA);
      const w = x >= g.ramp ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x / g.ramp);
      return 1 - (1 - g.r) * w;
    }
    return 1;
  };
  // integrate on a fine grid
  const step = 1 / 600, n = Math.ceil(duration / step) + 1, outT = new Float64Array(n);
  for (let i = 1; i < n; i++) outT[i] = outT[i - 1] + rate((i - 0.5) * step) * step;
  const toOut = tA => { const f = Math.max(0, Math.min(n - 1, tA / step)), i = Math.floor(f); return i >= n - 1 ? outT[n - 1] : outT[i] + (outT[i + 1] - outT[i]) * (f - i); };
  const toAuthored = tO => {
    let lo = 0, hi = n - 1;
    if (tO >= outT[hi]) return duration;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (outT[m] <= tO) lo = m; else hi = m; }
    return (lo + (tO - outT[lo]) / Math.max(1e-9, outT[hi] - outT[lo])) * step;
  };
  return { toOut, toAuthored, duration: +outT[n - 1].toFixed(3) };
}
