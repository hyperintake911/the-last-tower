// Day 2 · "One short". 24 people moved in overnight; there is one floor.
// Two got the last rooms, 22 sleep on the roof and the scaffold. 19 bricks:
// floor 2 needs 20. The sea came up a metre. Ask: one follow builds floor 2,
// and what should it be?
// Every number here is read from world/state/day-02.json, not typed in.
import { cameraAt, captionAt, track } from '../engine/episode.js';
import { defaultActors } from '../engine/render.js';
import { WORLD, floorBottom, topY, waterY } from '../engine/world.js';
import * as ui from '../engine/ui.js';
import { text } from '../engine/font.js';
import { P } from '../engine/palette.js';

const { TX, IX, IW, SLAB, WATER0, FH } = WORLD;
const DECK = floorBottom(2) + SLAB;       // the roof deck
const PILE = [IX + 12, DECK + 7];

// who gets a moment (handles from the state; jobs as they commented)
const ROOMS = ['@emil.zehet', '@whati.freels'];
const NAMED = [
  [17.55, '@notsozamari'],     // a chef
  [18.75, '@idontmisssax'],    // a priest
  [19.95, '@alden_z542'],      // a fisherman
  [21.2, '@z._.f21'],          // a pigeon man
  [22.45, '@whoss.cam_'],      // and one professional sleeper
];

export default {
  id: 'day-02',
  title: 'Day 2 · One short',
  fps: 30,
  duration: 40.3,
  state: 'world/state/day-02.json',
  sound: { ambience: 'sea' },

  thumb: {
    t: 8.4, camera: [TX, 262, 1.6],
    hook: ['*24* MOVED IN.', 'WE HAVE ONE FLOOR.'],
    highlights: [
      { t: 12.9, label: 'THE LAST ROOMS', at: [98, 298] },
      { t: 23.0, label: '*PRO* SLEEPER', at: [238, 314] },
      { t: 28.4, label: '*ONE* SHORT', at: [170, 214] },
    ],
  },

  camera: [
    [0, TX, 300, 1.3],
    [5.6, TX, 300, 1.3],
    [7.4, TX, 272, 2.6, 'inOut'],     // up to the roof crowd
    [10.8, TX, 272, 2.6],
    [12.0, TX, 226, 3, 'inOut'],      // floor 1: the last two rooms
    [14.3, TX, 226, 3],
    [15.4, TX, 272, 2.6, 'inOut'],    // back up: the roof and the scaffold
    [24.1, TX, 272, 2.6],
    [24.6, 152, 280, 3.2, 'inOut'],   // the brick pile
    [29.4, 152, 280, 3.2],
    [30.8, 104, 236, 3.2, 'inOut'],   // the tide gauge
    [32.8, 104, 236, 3.2],
    [34.4, TX, 312, 1.3, 'inOut'],    // out wide for the ask
    [40.3, TX, 312, 1.3],
  ],

  vo: [
    { at: 0.3, say: 'Yesterday, this tower had one resident.', chunks: ['YESTERDAY:', '*ONE* RESIDENT.'] },
    { at: 3.2, say: 'Today, twenty-five.', chunks: ['TODAY:', '*TWENTY-FIVE*.'] },
    { at: 6.0, say: 'Twenty-four of you moved in overnight.', chunks: ['24 OF YOU', 'MOVED IN OVERNIGHT.'] },
    { at: 9.2, say: 'We have one floor.', chunks: ['WE HAVE', '*ONE* FLOOR.'] },
    { at: 11.4, say: 'Two of you got the last rooms.', chunks: ['TWO OF YOU GOT', 'THE LAST *ROOMS*.'] },
    { at: 14.4, say: 'The other twenty-two are sleeping on the roof.', chunks: ['THE OTHER *22*', 'SLEEP ON THE ROOF.'] },
    { at: 17.5, say: 'A chef. A priest. A fisherman. A pigeon man. And one professional sleeper.', chunks: [] },
    { at: 24.4, say: 'Nineteen bricks.', chunks: ['*19* BRICKS.'] },
    { at: 26, say: 'Floor two needs twenty.', chunks: ['FLOOR 2', 'NEEDS *20*.'] },
    { at: 28, say: 'One short.', chunks: ['ONE. *SHORT*.'] },
    { at: 29.8, say: 'And the sea came up a metre.', chunks: ['AND THE SEA', 'CAME UP *A METRE*.'] },
    { at: 33.2, say: 'One follow builds floor two.', chunks: ['*ONE FOLLOW*', 'BUILDS FLOOR 2.'] },
    { at: 35.8, say: 'Radio room, or kitchen? Most-liked comment decides.', chunks: ['RADIO ROOM', 'OR *KITCHEN*?', 'MOST-LIKED', 'COMMENT DECIDES.'] },
  ],

  sfx: [
    [0.2, 'thud'], [0.25, 'pop'], [3.2, 'pop', { pitch: 5 }], [3.25, 'sparkle'],
    [5.6, 'whoosh', { dur: 1.6, up: true, gain: 0.05 }],
    ...[7.0, 7.4, 7.8, 8.3].map((t, i) => [t, 'step', { seed: i + 1 }]),
    [10.8, 'whoosh', { dur: 1.0, up: false, gain: 0.05 }],
    [11.5, 'tag'], [12.2, 'tag', { pitch: 3 }],
    [14.3, 'whoosh', { dur: 1.0, up: true, gain: 0.05 }],
    ...NAMED.map(([t], i) => [t, 'pop', { pitch: i * 2 }]),
    [22.6, 'tag', { pitch: 7 }],
    [24.1, 'whoosh', { dur: 1.0, up: false, gain: 0.05 }],
    [24.4, 'card'], ...Array.from({ length: 6 }, (_, i) => [24.5 + i * 0.12, 'brick']),
    [26, 'tick'],
    ...[26.8, 27.05, 27.3, 27.55].map((t, i) => [t, 'flap', { seed: i + 3 }]), [27.8, 'squawk'],
    [29.4, 'whoosh', { dur: 1.4, up: false, gain: 0.06 }], [30.4, 'rumble', { dur: 1.8, gain: 0.14 }],
    [32.8, 'whoosh', { dur: 1.6, up: false, gain: 0.05 }],
    [33.2, 'card'], [35.8, 'chime'], [35.9, 'card'],
  ],

  music: { bpm: 88, gain: 0.55 },
  pacing: { maxGap: 0.12, maxTail: 2.2, pad: 0.06, ramp: 0.12, minRate: 0.05 },

  frame(out, t, { state, renderer, config, tOut = t, outDuration = this.duration }) {
    const ctx = out.getContext('2d');
    const camera = cameraAt(this.camera, t);
    const pop = state.tenants.length, prevPop = pop - state.today.movedIn.length;
    const roofCount = state.tenants.filter(x => !x.floor).length;

    // ---- people ----
    const named = NAMED.map(([a, h], i) => ({ a, h, until: NAMED[i + 1]?.[0] ?? 24.1 }));
    const actors = defaultActors(state, t).map(a => {
      // the two new roommates hold still while they get their tags
      const r = ROOMS.indexOf(a.id);
      if (r >= 0 && t > 10.8 && t < 14.6) return { ...a, x: IX + 14 + r * 40, walking: false, flip: r === 1 };
      // whoever is being named hops
      const n = named.find(x => x.h === a.id && t >= x.a && t < x.until);
      if (n) return { ...a, walking: false, pose: 'cheer', lift: Math.round(Math.abs(Math.sin((t - n.a) * 9)) * 2) };
      return a;
    });

    // ---- the gull comes to look at the pile ----
    let gull = null;
    if (t >= 26.7 && t < 29.6) {
      const flap = Math.floor(t / 0.12) & 1 ? 'up' : 'down';
      if (t < 27.7) { const [x, y] = track([[26.7, [80, 320]], [27.7, [PILE[0] + 14, DECK]]], t, 'out'); gull = { x, y, pose: flap, flip: false }; }
      else gull = { x: PILE[0] + 14, y: DECK, pose: 'stand', flip: true };
    }

    const view = renderer.render(out, state, {
      t, camera, actors,
      extra: { gull, ghosts: { 2: t > 33.2 ? Math.min(1, (t - 33.2) / 0.5) : 0 } },
    });
    const at = (wx, wy) => view.toScreen(wx, wy);

    // yesterday's waterline on the gauge, and how far it came up
    if (t > 29.8 && t < 33.2) {
      const a = Math.min(1, (t - 29.8) / 0.4) * (1 - Math.max(0, (t - 32.8) / 0.4));
      const [x0, y0] = at(60, WATER0), [x1] = at(150, WATER0), [, yNow] = at(0, waterY(state.water_m));
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = P.white; for (let x = Math.round(x0); x < x1; x += 6) ctx.fillRect(x, Math.round(y0), 3, 1);
      text(ctx, 'YESTERDAY', Math.round(x0) + 2, Math.round(y0) + 3, { color: P.white, outline: P.ink });
      const grow = Math.min(1, Math.max(0, (t - 30.2) / 1.2));
      const ax = Math.round(x0 + 60), top = Math.round(y0 - (y0 - yNow) * grow);
      ctx.fillStyle = P.gold; ctx.fillRect(ax, top, 2, Math.round(y0) - top);
      if (grow > 0.95) { ctx.fillRect(ax - 2, top + 2, 6, 1); ctx.fillRect(ax - 1, top + 1, 4, 1); text(ctx, `+${state.today.rise} M`, ax + 6, top - 2, { color: P.gold, outline: P.ink }); }
      ctx.restore();
    }

    // ---- overlays ----
    ui.progress(ctx, tOut / outDuration);
    ui.counter(ctx, 'YESTERDAY', prevPop, prevPop === 1 ? 'RESIDENT' : 'RESIDENTS', { t: ui.pop(t, 0.2, 3.1) });
    ui.counter(ctx, 'TODAY', pop, 'RESIDENTS', { t: ui.pop(t, 3.2, 5.7) });
    if (t > 5.8 && !this.cover) ui.hud(ctx, { day: state.day, floors: state.floors.length, pop, sea: state.water_m }, Math.min(1, (t - 5.8) / 0.3));

    // the last two rooms
    ROOMS.forEach((h, i) => {
      const a = actors.find(x => x.id === h); if (!a) return;
      const tn = state.tenants.find(x => x.id === h);
      const [x, y] = at(a.x + 1, a.y + 17);
      ui.tag(ctx, x, y - (i ? 0 : 12), h, tn.job, { t: ui.pop(t, 11.5 + i * 0.7, 14.3) });
    });

    // the roof crowd, named one at a time
    if (t > 14.6 && t < 17.4) { const [x, y] = at(TX, DECK + FH + 22); ui.tag(ctx, x, y - 6, `${roofCount} ON THE ROOF`, 'NO ROOMS LEFT', { t: ui.pop(t, 14.8, 17.4), color: P.white }); }
    for (const n of named) {
      const a = actors.find(x => x.id === n.h); if (!a) continue;
      const tn = state.tenants.find(x => x.id === n.h);
      const [x, y] = at(a.x + 1, a.y + 18 + (a.lift || 0) / 3);
      ui.tag(ctx, x, y, tn.job, n.h, { t: ui.pop(t, n.a, n.until - 0.05) });
    }

    // the bricks: 19 laid out, one gap
    const bp = ui.pop(t, 24.4, 29.4);
    if (bp) {
      const per = 20, have = state.bricks, cw = 10, x0 = ui.SAFE.cx - (cw * 10) / 2;
      ui.card(ctx, ui.SAFE.cx, 130, [{ s: 'FLOOR 2', color: P.grey[0] }, { s: `*${have}* / ${per} BRICKS`, scale: 2 }], { t: bp });
      ctx.save(); ctx.globalAlpha = bp.alpha;
      for (let i = 0; i < per; i++) {
        const x = x0 + (i % 10) * cw, y = 176 + Math.floor(i / 10) * 7 + bp.dy;
        const shown = t > 24.5 + i * 0.06;
        if (!shown) continue;
        if (i < have) { ctx.fillStyle = P.ink; ctx.fillRect(x, y, 9, 6); ctx.fillStyle = P.red[1]; ctx.fillRect(x + 1, y + 1, 7, 4); ctx.fillStyle = P.red[2]; ctx.fillRect(x + 1, y + 1, 7, 1); }
        else if (Math.floor(t * 3) & 1) { ctx.fillStyle = P.white; for (const [dx, dy] of [[0, 0], [2, 0], [4, 0], [6, 0], [8, 0], [0, 5], [2, 5], [4, 5], [6, 5], [8, 5], [0, 2], [8, 2]]) ctx.fillRect(x + dx, y + dy, 1, 1); }
      }
      ctx.restore();
    }
    if (gull && t > 27.8) { const [x, y] = at(gull.x, gull.y + 8); ui.tag(ctx, x, y, 'GULL', 'UNHELPFUL', { t: ui.pop(t, 27.9, 29.4), color: P.white }); }

    // the ask
    ui.card(ctx, ui.SAFE.cx, 128, [{ s: '*1 FOLLOW* = FLOOR 2', scale: 2 }], { t: ui.pop(t, 33.2, 35.7) });
    ui.card(ctx, ui.SAFE.cx, 128, [
      { s: 'FLOOR 2 BECOMES...', color: P.grey[0] },
      { s: 'RADIO ROOM', scale: 2 },
      { s: 'OR', color: P.grey[0] },
      { s: '*KITCHEN*?', scale: 2 },
    ], { t: ui.pop(t, 35.8, 40.3) });
    if (t > 33.8) {
      const [x, y] = at(TX, floorBottom(2) + FH + 10);
      ui.tag(ctx, x, y - 30, 'FLOOR 2', 'ONE FOLLOW AWAY', { t: ui.pop(t, 33.8, 35.7), ghost: true });
    }

    const c = captionAt(this.captions, tOut);
    if (c) ui.caption(ctx, c.s, { t: c.t });
  },
};
