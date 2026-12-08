// Screen-space overlays, drawn at native 360×640 (each pixel becomes 3×3 in
// the 1080×1920 video). Same pieces on the site and in every episode.
import { P } from './palette.js';
import { text, measure, LINE } from './font.js';
import { clamp, ease } from './util.js';

export const SAFE = { x0: 40, x1: 296, y0: 96, y1: 416, cx: 168 }; // combined IG/TikTok/Shorts safe area, native px

// pop-in: 0 → hidden, 1 → settled. Returns the y offset + visibility.
export function pop(t, tin, tout = Infinity, dur = 0.12) {
  if (t < tin || t > tout + dur) return null;
  const a = clamp((t - tin) / dur), b = clamp((t - tout) / dur);
  return { dy: Math.round((1 - ease.back(a)) * 6 + b * 6), alpha: Math.min(a * 1.5, 1 - b) };
}

function plate(ctx, x, y, w, h, { fill = P.ink, border = null, shadow = true } = {}) {
  x = Math.round(x); y = Math.round(y);
  if (shadow) { ctx.fillStyle = 'rgba(10,6,16,0.45)'; ctx.fillRect(x + 1, y + 2, w, h); }
  ctx.fillStyle = fill; ctx.fillRect(x + 1, y, w - 2, h); ctx.fillRect(x, y + 1, w, h - 2);
  if (border) {
    ctx.fillStyle = border;
    ctx.fillRect(x + 1, y, w - 2, 1); ctx.fillRect(x + 1, y + h - 1, w - 2, 1); ctx.fillRect(x, y + 1, 1, h - 2); ctx.fillRect(x + w - 1, y + 1, 1, h - 2);
  }
}

// top status pill: DAY 1 · FLOOR 1 · POP 1
export function hud(ctx, { day, floors, pop: people, sea }, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  const s = `DAY ${day} · FLOOR ${floors} · POP ${people}`;
  const w = measure(s) + 12;
  plate(ctx, SAFE.cx - w / 2, SAFE.y0, w, 13, { fill: 'rgba(26,20,32,0.82)', shadow: false });
  text(ctx, s, SAFE.cx, SAFE.y0 + 3, { align: 'center', color: P.white });
  if (sea != null) {
    const s2 = `SEA +${sea.toFixed(1)} M`;
    const w2 = measure(s2) + 10;
    plate(ctx, SAFE.cx - w2 / 2, SAFE.y0 + 15, w2, 11, { fill: 'rgba(16,50,71,0.85)', shadow: false });
    text(ctx, s2, SAFE.cx, SAFE.y0 + 17, { align: 'center', color: P.foam, scale: 1 });
  }
  ctx.restore();
}

// name tag over a character: big line + small line
export function tag(ctx, x, y, title, sub = '', { t = 1, color = P.gold, ghost = false } = {}) {
  if (t == null) return;
  const p = typeof t === 'object' ? t : { dy: 0, alpha: 1 };
  ctx.save(); ctx.globalAlpha = p.alpha;
  const w = Math.max(measure(title), sub ? measure(sub) : 0) + 8, h = sub ? 21 : 11;
  const bx = Math.round(x - w / 2), by = Math.round(y - h - 5 + p.dy);
  plate(ctx, bx, by, w, h, { fill: ghost ? 'rgba(223,233,245,0.92)' : P.ink, border: ghost ? P.ghostD : color });
  ctx.fillStyle = ghost ? 'rgba(223,233,245,0.92)' : P.ink;
  ctx.fillRect(Math.round(x) - 1, by + h, 3, 1); ctx.fillRect(Math.round(x), by + h + 1, 1, 1);
  text(ctx, title, x, by + 2, { align: 'center', color: ghost ? P.ink : color });
  if (sub) text(ctx, sub, x, by + 12, { align: 'center', color: ghost ? '#5a6a85' : P.grey[1] });
  ctx.restore();
}

// paper card, lines = [{ s, scale?, color? }]
export function card(ctx, cx, y, lines, { t = { dy: 0, alpha: 1 }, width = null, pad = 8 } = {}) {
  if (!t) return;
  ctx.save(); ctx.globalAlpha = t.alpha;
  const heights = lines.map(l => LINE * (l.scale || 1) + (l.gap ?? 4));
  const h = heights.reduce((a, b) => a + b, 0) - (lines.at(-1).gap ?? 4) + pad * 2;
  const w = width || Math.max(...lines.map(l => measure(l.s.replace(/\*/g, ''), l.scale || 1))) + pad * 2 + 4;
  const x = Math.round(cx - w / 2), yy = Math.round(y + t.dy);
  plate(ctx, x, yy, w, h, { fill: P.paper, border: P.ink });
  ctx.fillStyle = P.paperD; ctx.fillRect(x + 2, yy + h - 3, w - 4, 1);
  let ly = yy + pad;
  lines.forEach((l, i) => {
    text(ctx, l.s, cx, ly, { align: 'center', scale: l.scale || 1, color: l.color || P.ink, accent: l.accent || P.red[1] });
    ly += heights[i];
  });
  ctx.restore();
  return h;
}

// word-by-word captions at the bottom of the safe area
export function caption(ctx, str, { t = { dy: 0, alpha: 1 }, y = SAFE.y1 - 26, scale = 2 } = {}) {
  if (!t || !str) return;
  ctx.save(); ctx.globalAlpha = t.alpha;
  text(ctx, str, SAFE.cx, y + Math.round(t.dy / 2), { align: 'center', scale, color: P.white, accent: P.gold, outline: P.ink, shadow: P.ink });
  ctx.restore();
}

// big counter: "THIS TOWER HAS / 1 / FLOOR"
export function counter(ctx, above, value, below, { t = { dy: 0, alpha: 1 }, y = SAFE.y0 + 4 } = {}) {
  if (!t) return;
  ctx.save(); ctx.globalAlpha = t.alpha;
  const o = { align: 'center', outline: P.ink, shadow: P.ink };
  text(ctx, above, SAFE.cx, y + t.dy, { ...o, scale: 2, color: P.white });
  text(ctx, String(value), SAFE.cx, y + 20 + t.dy, { ...o, scale: 7, color: P.gold });
  text(ctx, below, SAFE.cx, y + 74 + t.dy, { ...o, scale: 2, color: P.white });
  ctx.restore();
}

// thin progress line along the top
export function progress(ctx, f) {
  ctx.fillStyle = 'rgba(26,20,32,0.5)'; ctx.fillRect(SAFE.x0, SAFE.y0 - 8, SAFE.x1 - SAFE.x0, 2);
  ctx.fillStyle = P.gold; ctx.fillRect(SAFE.x0, SAFE.y0 - 8, Math.round((SAFE.x1 - SAFE.x0) * clamp(f)), 2);
}
