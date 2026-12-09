// Day 2 · "One short". Three acts:
//   HOOK        today's result: 24 moved in overnight, and we have one floor
//   PREVIOUSLY  Day 1 as it was: the founder alone, an empty roof, the ask
//   NOW         "You did." The last two rooms, the roof crowd by name,
//               19/20 bricks, the sea up a metre, and the ask for floor 2
// Every number is read from world/state/day-02.json. "Previously" is that
// state with today's move-ins and today's rise taken back out.
import { cameraAt, captionAt, track } from '../engine/episode.js';
import { defaultActors } from '../engine/render.js';
import { WORLD, floorBottom, waterY } from '../engine/world.js';
import * as ui from '../engine/ui.js';
import { text } from '../engine/font.js';
import { P } from '../engine/palette.js';

const { TX, IX, SLAB, WATER0, FH } = WORLD;
const DECK = floorBottom(2) + SLAB;       // the roof deck
const PILE = [IX + 12, DECK + 7];

const PREV = [5.9, 12.75];                // the "previously" act, authored time
const NOW = 12.8;                         // "You did."
const inPrev = t => t >= PREV[0] && t < PREV[1];

// who gets a moment (handles from the state)
const ROOMS = ['@emil.zehet', '@whati.freels'];
const NAMED = [
  [20.45, '@notsozamari'],     // a chef
  [21.65, '@idontmisssax'],    // a priest
  [22.85, '@alden_z542'],      // a fisherman
  [24.1, '@z._.f21'],          // a pigeon man
  [25.35, '@whoss.cam_'],      // and one professional sleeper
];
const ROLL_END = 27.1;

// yesterday's world, rebuilt from today's
const before = new WeakMap();
function yesterday(s) {
  if (!before.has(s)) {
    const gone = new Set(s.today.movedIn);
    const keep = x => !gone.has(x.id ?? x);
    before.set(s, {
      ...s, day: s.day - 1, water_m: s.water_m - s.today.rise, bricks: Math.max(0, (s.bricks || 0) - (s.today.newFollows || 0)),
      tenants: s.tenants.filter(keep),
      floors: s.floors.map(f => ({ ...f, tenants: (f.tenants || []).filter(keep) })),
    });
  }
  return before.get(s);
}

export default {
  id: 'day-02',
  title: 'Day 2 · One short',
  fps: 30,
  duration: 43.5,
  state: 'world/state/day-02.json',
  sound: { ambience: 'sea' },

  thumb: {
    t: 2.0, camera: [TX, 262, 1.6],
    hook: ['*24* MOVED IN.', 'WE HAVE ONE FLOOR.'],
    highlights: [
      { t: 16.4, label: 'THE LAST ROOMS', at: [98, 298] },
      { t: 25.8, label: '*PRO* SLEEPER', at: [238, 314] },
      { t: 31.2, label: '*ONE* SHORT', at: [170, 214] },
    ],
  },

  camera: [
    // HOOK: the crowded tower, then up into the crowd
    [0, TX, 300, 1.3],
    [2.8, TX, 300, 1.3],
    [4.4, TX, 272, 2.6, 'inOut'],
    [5.85, TX, 272, 2.6],
    // PREVIOUSLY: cut to floor 1, the founder alone; then the empty roof
    [5.9, TX, 226, 3, 'linear'],
    [8.6, TX, 226, 3],
    [9.8, TX, 262, 2, 'inOut'],
    [12.75, TX, 262, 2],
    // NOW: cut back to the roof as everyone arrives
    [12.8, TX, 272, 2.6, 'linear'],
    [14.4, TX, 272, 2.6],
    [15.2, TX, 226, 3, 'inOut'],      // the last two rooms
    [17.2, TX, 226, 3],
    [18.2, TX, 272, 2.6, 'inOut'],    // the roof and the scaffold, by name
    [27.2, TX, 272, 2.6],
    [28.2, 152, 280, 3.2, 'inOut'],   // the brick pile
    [32.4, 152, 280, 3.2],
    [33.6, 104, 236, 3.2, 'inOut'],   // the tide gauge
    [35.6, 104, 236, 3.2],
    [37.0, TX, 312, 1.3, 'inOut'],    // out wide for the ask
    [43.5, TX, 312, 1.3],
  ],

  vo: [
    { at: 0.3, say: 'Twenty-four of you moved in overnight.', chunks: ['24 OF YOU', 'MOVED IN OVERNIGHT.'] },
    { at: 3.4, say: 'We have one floor.', chunks: ['WE HAVE', '*ONE* FLOOR.'] },
    { at: 6.0, say: 'Yesterday, it was just me.', chunks: ['YESTERDAY,', 'IT WAS JUST *ME*.'] },
    { at: 8.0, say: 'One room. An empty roof.', chunks: ['ONE ROOM.', 'AN EMPTY ROOF.'] },
    { at: 10.7, say: 'So I asked you to move in.', chunks: [] },
    { at: 12.9, say: 'You did.', chunks: ['YOU *DID*.'] },
    { at: 14.6, say: 'Two of you got the last rooms.', chunks: ['TWO OF YOU GOT', 'THE LAST *ROOMS*.'] },
    { at: 17.4, say: 'The other twenty-two are sleeping on the roof.', chunks: ['THE OTHER *22*', 'SLEEP ON THE ROOF.'] },
    { at: 20.4, say: 'A chef. A priest. A fisherman. A pigeon man. And one professional sleeper.', chunks: [] },
    { at: 27.4, say: 'Nineteen bricks.', chunks: ['*19* BRICKS.'] },
    { at: 29.25, say: 'Floor two needs twenty.', chunks: ['FLOOR 2', 'NEEDS *20*.'] },
    { at: 31.0, say: 'One short.', chunks: ['ONE. *SHORT*.'] },
    { at: 32.6, say: 'And the sea came up a metre.', chunks: ['AND THE SEA', 'CAME UP *A METRE*.'] },
    { at: 36.0, say: 'One follow builds floor two.', chunks: ['*ONE FOLLOW*', 'BUILDS FLOOR 2.'] },
    { at: 38.75, say: 'Radio room, or kitchen? Most-liked comment decides.', chunks: ['RADIO ROOM', 'OR *KITCHEN*?', 'MOST-LIKED', 'COMMENT DECIDES.'] },
  ],

  sfx: [
    // hook
    [0.2, 'thud'], [0.25, 'pop'], [0.3, 'sparkle'],
    [2.8, 'whoosh', { dur: 1.6, up: true, gain: 0.05 }], [3.4, 'tag'],
    // into the past
    [5.8, 'whoosh', { dur: 0.6, up: false, gain: 0.08 }], [5.9, 'thud'], [6.0, 'tick'],
    [6.4, 'tag'], [8.6, 'whoosh', { dur: 1.2, up: true, gain: 0.04 }],
    [10.7, 'card'],
    // back to now
    [12.7, 'whoosh', { dur: 0.6, up: true, gain: 0.08 }], [12.8, 'sparkle'],
    ...Array.from({ length: 12 }, (_, i) => [12.85 + i * 0.09, 'pop', { pitch: (i * 3) % 12 }]),
    [14.4, 'whoosh', { dur: 0.8, up: false, gain: 0.05 }],
    [15.0, 'tag'], [15.6, 'tag', { pitch: 3 }],
    [17.2, 'whoosh', { dur: 1.0, up: true, gain: 0.05 }],
    ...NAMED.map(([t], i) => [t, 'pop', { pitch: i * 2 }]),
    [25.5, 'tag', { pitch: 7 }],
    [27.2, 'whoosh', { dur: 1.0, up: false, gain: 0.05 }],
    [27.4, 'card'], ...Array.from({ length: 6 }, (_, i) => [27.5 + i * 0.12, 'brick']),
    [29.25, 'tick'],
    ...[29.8, 30.05, 30.3, 30.55].map((t, i) => [t, 'flap', { seed: i + 3 }]), [30.8, 'squawk'],
    [32.4, 'whoosh', { dur: 1.2, up: false, gain: 0.06 }], [33.4, 'rumble', { dur: 1.8, gain: 0.14 }],
    [35.6, 'whoosh', { dur: 1.4, up: false, gain: 0.05 }],
    [36.0, 'card'], [38.6, 'chime'], [38.7, 'card'],
  ],

  music: { bpm: 88, gain: 0.55 },
  pacing: { maxGap: 0.12, maxTail: 2.2, pad: 0.06, ramp: 0.12, minRate: 0.05 },

  frame(out, t, { state: today, renderer, config, tOut = t, outDuration = this.duration }) {
    const ctx = out.getContext('2d');
    const camera = cameraAt(this.camera, t);
    const past = inPrev(t);
    const state = past ? yesterday(today) : today;
    const pop = today.tenants.length, moved = today.today.movedIn;
    const roofCount = today.tenants.filter(x => !x.floor).length;

    // ---- people ----
    const named = NAMED.map(([a, h], i) => ({ a, h, until: NAMED[i + 1]?.[0] ?? ROLL_END }));
    let actors = defaultActors(state, t).map(a => {
      if (past && a.id === 'founder') return { ...a, x: t < 8.6 ? TX - 8 : a.x, walking: t < 8.6 ? false : a.walking, flip: false };
      const r = ROOMS.indexOf(a.id);
      if (r >= 0 && t > 14.4 && t < 17.4) return { ...a, x: IX + 14 + r * 40, walking: false, flip: r === 1 };
      const n = named.find(x => x.h === a.id && t >= x.a && t < x.until);
      if (n) return { ...a, walking: false, pose: 'cheer', lift: Math.round(Math.abs(Math.sin((t - n.a) * 9)) * 2) };
      return a;
    });
    // "You did.": everyone drops in, one after another
    if (!past && t >= PREV[1] && t < 14.6) actors = actors.flatMap(a => {
      const k = moved.indexOf(a.id);
      if (k < 0) return [a];
      const at = NOW + 0.05 + k * 0.05;
      if (t < at) return [];
      const f = Math.min(1, (t - at) / 0.25);
      return [{ ...a, walking: false, lift: Math.round((1 - f) * 10), alpha: f }];
    });

    // ---- the gull comes to look at the pile ----
    let gull = null;
    if (t >= 29.7 && t < 32.4) {
      const flap = Math.floor(t / 0.12) & 1 ? 'up' : 'down';
      if (t < 30.7) { const [x, y] = track([[29.7, [80, 320]], [30.7, [PILE[0] + 14, DECK]]], t, 'out'); gull = { x, y, pose: flap, flip: false }; }
      else gull = { x: PILE[0] + 14, y: DECK, pose: 'stand', flip: true };
    }

    const view = renderer.render(out, state, {
      t, camera, actors,
      extra: { gull, ghosts: { 2: t > 36.0 ? Math.min(1, (t - 36.0) / 0.5) : 0 } },
    });
    const at = (wx, wy) => view.toScreen(wx, wy);

    // ---- the past looks like the past: faded, warm, vignetted ----
    if (past) {
      const k = Math.min(1, (t - PREV[0]) / 0.15, (PREV[1] - t) / 0.15);
      ctx.save();
      ctx.globalAlpha = 0.75 * k; ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, out.width, out.height);
      ctx.globalAlpha = 0.22 * k; ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#e8b878'; ctx.fillRect(0, 0, out.width, out.height);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = k;
      const v = ctx.createRadialGradient(out.width / 2, out.height / 2, out.height * 0.3, out.width / 2, out.height / 2, out.height * 0.7);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,6,16,0.55)');
      ctx.fillStyle = v; ctx.fillRect(0, 0, out.width, out.height);
      ctx.restore();
    }
    // flashes at the cuts
    for (const c of [PREV[0], NOW]) if (t >= c - 0.05 && t < c + 0.2) {
      ctx.save(); ctx.globalAlpha = 0.6 * (1 - (t - c + 0.05) / 0.25); ctx.fillStyle = P.white; ctx.fillRect(0, 0, out.width, out.height); ctx.restore();
    }

    // yesterday's waterline on the gauge, and how far it came up
    if (t > 32.6 && t < 36.0) {
      const a = Math.min(1, (t - 32.6) / 0.4) * (1 - Math.max(0, (t - 35.6) / 0.4));
      const [x0, y0] = at(60, WATER0), [x1] = at(150, WATER0), [, yNow] = at(0, waterY(today.water_m));
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = P.white; for (let x = Math.round(x0); x < x1; x += 6) ctx.fillRect(x, Math.round(y0), 3, 1);
      text(ctx, 'YESTERDAY', Math.round(x0) + 2, Math.round(y0) + 3, { color: P.white, outline: P.ink });
      const grow = Math.min(1, Math.max(0, (t - 33.0) / 1.2));
      const ax = Math.round(x0 + 60), top = Math.round(y0 - (y0 - yNow) * grow);
      ctx.fillStyle = P.gold; ctx.fillRect(ax, top, 2, Math.round(y0) - top);
      if (grow > 0.95) { ctx.fillRect(ax - 2, top + 2, 6, 1); ctx.fillRect(ax - 1, top + 1, 4, 1); text(ctx, `+${today.today.rise} M`, ax + 6, top - 2, { color: P.gold, outline: P.ink }); }
      ctx.restore();
    }

    // ---- overlays ----
    ui.progress(ctx, tOut / outDuration);

    // HOOK
    if (!this.cover) ui.counter(ctx, 'OVERNIGHT', `+${moved.length}`, 'RESIDENTS', { t: ui.pop(t, 0.2, 3.3) });
    if (!past && t > 3.3 && !this.cover) ui.hud(ctx, { day: today.day, floors: today.floors.length, pop, sea: today.water_m }, Math.min(1, (t - 3.3) / 0.3));

    // PREVIOUSLY
    if (past) {
      const s = yesterday(today);
      ui.hud(ctx, { day: s.day, floors: s.floors.length, pop: s.tenants.length, sea: s.water_m }, 1);
      ui.card(ctx, ui.SAFE.cx, 132, [{ s: 'PREVIOUSLY', color: P.grey[0] }, { s: `DAY ${s.day}`, scale: 2 }], { t: ui.pop(t, 5.95, 8.6) });
      const f = actors.find(a => a.id === 'founder');
      if (f && t < 8.6) { const [x, y] = at(f.x + 1, f.y + 17); ui.tag(ctx, x, y, config.handle, 'FOUNDER · ALONE', { t: ui.pop(t, 6.4, 8.5) }); }
      if (t > 9.4 && t < 10.6) { const [x, y] = at(TX, DECK + 26); ui.tag(ctx, x, y, 'NOBODY UP HERE', '', { t: ui.pop(t, 9.4, 10.6), color: P.white }); }
      ui.card(ctx, ui.SAFE.cx, 132, [
        { s: 'DAY 1 ASKED', color: P.grey[0] },
        { s: 'COMMENT A JOB', scale: 2 },
        { s: '*AND MOVE IN*' },
      ], { t: ui.pop(t, 10.7, 12.7) });
    }

    // NOW
    ui.card(ctx, ui.SAFE.cx, 132, [{ s: 'TODAY', color: P.grey[0] }, { s: `*DAY ${today.day}*`, scale: 2 }], { t: ui.pop(t, NOW + 0.05, 14.4) });
    ROOMS.forEach((h, i) => {
      const a = actors.find(x => x.id === h); if (!a) return;
      const tn = today.tenants.find(x => x.id === h);
      const [x, y] = at(a.x + 1, a.y + 17);
      ui.tag(ctx, x, y - (i ? 0 : 12), h, tn.job, { t: ui.pop(t, 15.0 + i * 0.6, 17.3) });
    });
    if (t > 17.6 && t < 20.3) { const [x, y] = at(TX, DECK + FH + 22); ui.tag(ctx, x, y - 6, `${roofCount} ON THE ROOF`, 'NO ROOMS LEFT', { t: ui.pop(t, 17.7, 20.3), color: P.white }); }
    for (const n of named) {
      const a = actors.find(x => x.id === n.h); if (!a) continue;
      const tn = today.tenants.find(x => x.id === n.h);
      const [x, y] = at(a.x + 1, a.y + 18 + (a.lift || 0) / 3);
      ui.tag(ctx, x, y, tn.job, n.h, { t: ui.pop(t, n.a, n.until - 0.05) });
    }

    // the bricks: 19 laid out, one gap
    const bp = ui.pop(t, 27.4, 32.4);
    if (bp) {
      const per = 20, have = today.bricks, cw = 10, x0 = ui.SAFE.cx - (cw * 10) / 2;
      ui.card(ctx, ui.SAFE.cx, 130, [{ s: 'FLOOR 2', color: P.grey[0] }, { s: `*${have}* / ${per} BRICKS`, scale: 2 }], { t: bp });
      ctx.save(); ctx.globalAlpha = bp.alpha;
      for (let i = 0; i < per; i++) {
        const x = x0 + (i % 10) * cw, y = 176 + Math.floor(i / 10) * 7 + bp.dy;
        if (t <= 27.5 + i * 0.06) continue;
        if (i < have) { ctx.fillStyle = P.ink; ctx.fillRect(x, y, 9, 6); ctx.fillStyle = P.red[1]; ctx.fillRect(x + 1, y + 1, 7, 4); ctx.fillStyle = P.red[2]; ctx.fillRect(x + 1, y + 1, 7, 1); }
        else if (Math.floor(t * 3) & 1) { ctx.fillStyle = P.white; for (const [dx, dy] of [[0, 0], [2, 0], [4, 0], [6, 0], [8, 0], [0, 5], [2, 5], [4, 5], [6, 5], [8, 5], [0, 2], [8, 2]]) ctx.fillRect(x + dx, y + dy, 1, 1); }
      }
      ctx.restore();
    }
    if (gull && t > 30.8) { const [x, y] = at(gull.x, gull.y + 8); ui.tag(ctx, x, y, 'GULL', 'UNHELPFUL', { t: ui.pop(t, 30.9, 32.4), color: P.white }); }

    // the ask
    ui.card(ctx, ui.SAFE.cx, 128, [{ s: '*1 FOLLOW* = FLOOR 2', scale: 2 }], { t: ui.pop(t, 36.0, 38.5) });
    ui.card(ctx, ui.SAFE.cx, 128, [
      { s: 'FLOOR 2 BECOMES...', color: P.grey[0] },
      { s: 'RADIO ROOM', scale: 2 },
      { s: 'OR', color: P.grey[0] },
      { s: '*KITCHEN*?', scale: 2 },
    ], { t: ui.pop(t, 38.6, 43.5) });
    if (t > 36.6) {
      const [x, y] = at(TX, floorBottom(2) + FH + 10);
      ui.tag(ctx, x, y - 30, 'FLOOR 2', 'ONE FOLLOW AWAY', { t: ui.pop(t, 36.6, 38.5), ghost: true });
    }

    const c = captionAt(this.captions, tOut);
    if (c) ui.caption(ctx, c.s, { t: c.t });
  },
};
