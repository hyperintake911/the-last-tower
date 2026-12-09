// Day 2 · "Two floors". Three acts:
//   HOOK        today's result: 24 moved in overnight, and the tower grew two floors
//   PREVIOUSLY  Day 1 as it was: the founder alone, an empty roof, the ask
//   NOW         "You did." Every newcomer brings a brick (new rule): 24 + 19 follows = 43.
//               Floor 2 goes up (radio room), floor 3 (bakery). First to comment,
//               first to move in. 16 still on the roof, by name. The sea. The ask.
// Every number is read from world/state/day-02.json. "Previously" and the
// build-up are that state with today's floors and move-ins taken back out.
import { cameraAt, captionAt } from '../engine/episode.js';
import { defaultActors } from '../engine/render.js';
import { WORLD, floorBottom, waterY } from '../engine/world.js';
import * as ui from '../engine/ui.js';
import { text } from '../engine/font.js';
import { P } from '../engine/palette.js';
// the day's numbers, so a fresh comment pull updates the voice and captions too
import S from '../world/state/day-02.json' with { type: 'json' };

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
const words = n => (n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '') : String(n));
const Words = n => { const w = words(n); return w[0].toUpperCase() + w.slice(1); };
const N = {
  moved: S.today.movedIn.length, follows: S.today.newFollows, carried: S.today.residentBricks,
  built: S.today.built.length, roof: S.tenants.filter(t => !t.floor).length, next: S.floors.length + 1,
  names: S.today.built.map(f => S.floors[f - 1].name.toLowerCase()),
};
N.total = N.follows + N.carried;
const floorsWord = n => `${words(n)} floor${n === 1 ? '' : 's'}`;

const { TX, IX, SLAB, WATER0, FH } = WORLD;
const DECK1 = floorBottom(2) + SLAB;      // the roof while there's one floor
const PILE = [IX + 12, DECK1 + 7];

const PREV = [5.9, 12.75];                // the "previously" act, authored time
const NOW = 12.8;                         // "You did."
const BUILD = [23.4, 25.2];               // floor 2, floor 3 go up
const inPrev = t => t >= PREV[0] && t < PREV[1];

const NAMED = [                           // still on the roof, named
  [32.65, '@idontmisssax'],    // a priest
  [33.85, '@z._.f21'],         // a pigeon man
  [35.05, '@whoss.cam_'],      // and one professional sleeper
];
const ROLL_END = 36.9;

// the world at a given number of floors: later floors' people wait on the roof
const stages = new WeakMap();
function stage(s, floors, past = false) {
  if (!stages.has(s)) stages.set(s, {});
  const memo = stages.get(s), key = `${floors}${past ? 'p' : ''}`;
  if (!memo[key]) {
    const gone = past ? new Set(s.today.movedIn) : new Set();
    const built = s.floors.length - floors;
    memo[key] = {
      ...s,
      day: past ? s.day - 1 : s.day,
      water_m: past ? s.water_m - s.today.rise : s.water_m,
      bricks: built ? 0 : s.bricks,
      floors: s.floors.slice(0, floors).map(f => ({ ...f, tenants: f.tenants.filter(id => !gone.has(id)) })),
      tenants: s.tenants.filter(t => !gone.has(t.id)).map(t => (t.floor > floors ? { ...t, floor: null } : t)),
    };
  }
  return memo[key];
}

const EP = {
  id: 'day-02',
  title: `Day 2 · ${Words(N.built)} floors`,
  fps: 30,
  duration: 49.0,
  state: 'world/state/day-02.json',
  sound: { ambience: 'sea' },

  thumb: {
    t: 2.0, camera: [TX, 318, 1.25],
    hook: [`*${N.moved}* MOVED IN.`, `THE TOWER GREW *${N.built} FLOOR${N.built === 1 ? '' : 'S'}*.`],
    highlights: [
      { t: 24.6, label: 'THE *RADIO ROOM*', at: [180, 385] },
      { t: 29.8, label: '*FIRST* IN', at: [160, 298] },
      { t: 35.6, label: '*PRO* SLEEPER', at: [140, 318] },
    ],
  },

  camera: [
    // HOOK: the taller tower, then up into the new floors
    [0, TX, 318, 1.1],
    [2.8, TX, 318, 1.1],
    [4.4, TX, 300, 1.7, 'inOut'],
    [5.85, TX, 300, 1.7],
    // PREVIOUSLY: cut to floor 1, the founder alone; then the empty roof
    [5.9, TX, 226, 3, 'linear'],
    [8.6, TX, 226, 3],
    [9.8, TX, 262, 2, 'inOut'],
    [12.75, TX, 262, 2],
    // NOW: back to one floor as everyone arrives on the roof
    [12.8, TX, 272, 2.6, 'linear'],
    [14.4, TX, 272, 2.6],
    [15.2, 150, 268, 3, 'inOut'],      // bricks fly to the pile
    [17.2, 150, 268, 3],
    [18.4, TX, 296, 1.5, 'inOut'],     // pull back for the sum
    [23.0, TX, 296, 1.5],
    [25.6, TX, 316, 1.5, 'inOut'],     // rise with the new floors
    [27.0, TX, 316, 1.5],
    [27.9, TX, 300, 2.3, 'inOut'],     // floors 2 and 3: first in
    [30.3, TX, 300, 2.3],
    [31.2, TX, 352, 2.6, 'inOut'],     // the roof, still crowded
    [36.9, TX, 352, 2.6],
    [37.9, 104, 236, 3.2, 'inOut'],    // the tide gauge
    [39.9, 104, 236, 3.2],
    [41.2, TX, 336, 1.2, 'inOut'],     // out wide for the ask
    [49.0, TX, 336, 1.2],
  ],

  vo: [
    { at: 0.3, say: `${Words(N.moved)} of you moved in overnight.`, chunks: [`${N.moved} OF YOU`, 'MOVED IN OVERNIGHT.'] },
    { at: 3.2, say: `And the tower grew ${floorsWord(N.built)}.`, chunks: ['AND THE TOWER GREW', `*${floorsWord(N.built).toUpperCase()}*.`] },
    { at: 6.0, say: 'Yesterday, it was just me.', chunks: ['YESTERDAY,', 'IT WAS JUST *ME*.'] },
    { at: 8.0, say: 'One room. An empty roof.', chunks: ['ONE ROOM.', 'AN EMPTY ROOF.'] },
    { at: 10.7, say: 'So I asked you to move in.', chunks: [] },
    { at: 12.9, say: 'You did.', chunks: ['YOU *DID*.'] },
    { at: 14.6, say: 'And every one of you brought a brick.', chunks: ['EVERY ONE OF YOU', 'BROUGHT A *BRICK*.'] },
    { at: 17.3, say: `${Words(N.carried)} bricks. Plus ${words(N.follows)} follows.`, chunks: [] },
    { at: 21.0, say: `${Words(N.total)}. That's ${floorsWord(N.built)}.`, chunks: [] },
    { at: 24.0, say: `The ${N.names[0]}.`, chunks: [`THE *${N.names[0].toUpperCase()}*.`] },
    { at: 25.3, say: `And the ${N.names[1]}.`, chunks: [`AND THE *${N.names[1].toUpperCase()}*.`] },
    { at: 27.2, say: 'First to comment, first to move in.', chunks: ['FIRST TO COMMENT,', 'FIRST TO *MOVE IN*.'] },
    { at: 30.4, say: `${Words(N.roof)} are still on the roof.`, chunks: [`*${N.roof}* ARE STILL`, 'ON THE ROOF.'] },
    { at: 32.6, say: 'A priest. A pigeon man. And one professional sleeper.', chunks: [] },
    { at: 37.2, say: 'And the sea came up a metre.', chunks: ['AND THE SEA', 'CAME UP *A METRE*.'] },
    { at: 40.6, say: 'Move in, and you bring a brick.', chunks: ['MOVE IN,', 'AND YOU BRING A *BRICK*.'] },
    { at: 43.5, say: `Floor ${words(N.next)}: lookout, or kitchen? Most-liked comment decides.`, chunks: [`FLOOR ${N.next}:`, 'LOOKOUT, OR *KITCHEN*?', 'MOST-LIKED', 'COMMENT DECIDES.'] },
  ],

  sfx: [
    // hook
    [0.2, 'thud'], [0.25, 'pop'], [0.3, 'sparkle'],
    [2.8, 'whoosh', { dur: 1.6, up: true, gain: 0.05 }], [3.2, 'brick'], [3.5, 'brick'],
    // into the past
    [5.8, 'whoosh', { dur: 0.6, up: false, gain: 0.08 }], [5.9, 'thud'], [6.0, 'tick'],
    [6.4, 'tag'], [8.6, 'whoosh', { dur: 1.2, up: true, gain: 0.04 }],
    [10.7, 'card'],
    // back to now
    [12.7, 'whoosh', { dur: 0.6, up: true, gain: 0.08 }], [12.8, 'sparkle'],
    ...Array.from({ length: 12 }, (_, i) => [12.85 + i * 0.09, 'pop', { pitch: (i * 3) % 12 }]),
    [14.4, 'whoosh', { dur: 0.8, up: false, gain: 0.05 }],
    ...Array.from({ length: 12 }, (_, i) => [15.1 + i * 0.16, 'brick', { seed: i }]),
    [17.2, 'whoosh', { dur: 1.0, up: false, gain: 0.05 }],
    [17.5, 'card'], [19.0, 'card'], [20.5, 'chime'],
    [23.4, 'thud'], [23.42, 'rumble', { dur: 0.8, gain: 0.16 }], [23.5, 'sparkle'],
    [25.2, 'thud'], [25.22, 'rumble', { dur: 0.8, gain: 0.16 }], [25.3, 'sparkle'],
    [27.4, 'tag'], [28.4, 'tag', { pitch: 4 }],
    [30.3, 'whoosh', { dur: 0.9, up: true, gain: 0.05 }],
    ...NAMED.map(([t], i) => [t, 'pop', { pitch: i * 3 }]),
    [35.2, 'tag', { pitch: 7 }],
    [36.9, 'whoosh', { dur: 1.0, up: false, gain: 0.06 }], [38.0, 'rumble', { dur: 1.8, gain: 0.14 }],
    [39.9, 'whoosh', { dur: 1.4, up: false, gain: 0.05 }],
    [40.6, 'card'], [41.4, 'brick'], [43.2, 'chime'], [43.3, 'card'],
  ],

  music: { bpm: 88, gain: 0.55 },
  pacing: { maxGap: 0.12, maxTail: 2.2, pad: 0.06, ramp: 0.12, minRate: 0.05 },

  // the cut is timed for exactly two new floors; the nightly job checks this
  builtFloors: 2,

  caption: () => `Day 2 🌊 ${N.moved} of you moved in overnight. The tower grew ${floorsWord(N.built)}.

New rule: everyone who moves in brings a brick 🧱
${N.carried} newcomers + ${N.follows} follows = ${N.total} bricks. Floor 2 is the ${N.names[0]}, floor 3 the ${N.names[1]}.
${N.roof} are still sleeping on the roof 🛏️ The sea came up 1 m.

💬 Floor ${N.next}: lookout or kitchen? Most-liked comment decides
🏠 Still want in? Comment your name, a job and one fact
👥 Mention a friend for +20 points

Find your room → link in bio

#pixelart #indiegame #worldbuilding #interactivestory #thelasttower
`,

  frame(out, t, { state: today, renderer, config, tOut = t, outDuration = this.duration }) {
    const ctx = out.getContext('2d');
    const camera = cameraAt(this.camera, t);
    const past = inPrev(t);
    const nFloors = today.floors.length, built = today.today.built;
    const floorsNow = past || (t >= NOW && t < BUILD[0]) ? nFloors - built.length
      : t >= NOW && t < BUILD[1] ? nFloors - built.length + 1 : nFloors;
    const state = past ? stage(today, nFloors - built.length, true) : floorsNow < nFloors ? stage(today, floorsNow) : today;
    const moved = today.today.movedIn;
    const roofCount = today.tenants.filter(x => !x.floor).length;
    const per = 20, follows = today.today.newFollows, carried = today.today.residentBricks, total = follows + carried;

    // ---- people ----
    const named = NAMED.map(([a, h], i) => ({ a, h, until: NAMED[i + 1]?.[0] ?? ROLL_END }));
    let actors = defaultActors(state, t).map(a => (t < HL_AT ? { ...a, wish: null } : a)).map(a => {
      if (past && a.id === 'founder') return { ...a, x: t < 8.6 ? TX - 8 : a.x, walking: t < 8.6 ? false : a.walking, flip: false };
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
    // people stand still to be counted while they hand over their bricks
    if (t >= 14.6 && t < BUILD[0]) actors = actors.map(a => (moved.includes(a.id) ? { ...a, walking: false } : a));

    // floors fade up as they're built; the next plot shows for the ask
    const ghosts = {};
    built.forEach((f, i) => { const b = BUILD[i]; if (t >= b && t < b + 0.6) ghosts[f] = (t - b) / 0.6; });

    const view = renderer.render(out, state, { t, camera, actors, extra: { ghosts } });
    const at = (wx, wy) => view.toScreen(wx, wy);

    // ---- bricks fly from the newcomers to the pile ----
    if (t >= 14.9 && t < 17.6) {
      const carriers = actors.filter(a => moved.includes(a.id) && !a.alpha);
      const [px, py] = at(PILE[0] + 3, PILE[1]);
      carriers.forEach((a, k) => {
        const t0 = 15.0 + k * 0.09, f = (t - t0) / 0.45;
        if (f < 0 || f > 1) return;
        const [sx, sy] = at(a.x + 1, a.y + 12);
        const x = sx + (px - sx) * f, y = sy + (py - sy) * f - Math.sin(f * Math.PI) * 26 * camera.z / 3;
        const s = Math.max(2, Math.round(camera.z * 1.3));
        ctx.fillStyle = P.ink; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, s * 2 + 2, s + 2);
        ctx.fillStyle = P.red[1]; ctx.fillRect(Math.round(x), Math.round(y), s * 2, s);
      });
    }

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
    // flashes at the cuts and the builds
    for (const c of [PREV[0], NOW, ...BUILD]) if (t >= c - 0.05 && t < c + 0.2) {
      ctx.save(); ctx.globalAlpha = 0.6 * (1 - (t - c + 0.05) / 0.25); ctx.fillStyle = P.white; ctx.fillRect(0, 0, out.width, out.height); ctx.restore();
    }

    // yesterday's waterline on the gauge, and how far it came up
    if (t > 37.2 && t < 40.6) {
      const a = Math.min(1, (t - 37.2) / 0.4) * (1 - Math.max(0, (t - 40.2) / 0.4));
      const [x0, y0] = at(60, WATER0), [x1] = at(150, WATER0), [, yNow] = at(0, waterY(today.water_m));
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = P.white; for (let x = Math.round(x0); x < x1; x += 6) ctx.fillRect(x, Math.round(y0), 3, 1);
      text(ctx, 'YESTERDAY', Math.round(x0) + 2, Math.round(y0) + 3, { color: P.white, outline: P.ink });
      const grow = Math.min(1, Math.max(0, (t - 37.6) / 1.2));
      const ax = Math.round(x0 + 60), top = Math.round(y0 - (y0 - yNow) * grow);
      ctx.fillStyle = P.gold; ctx.fillRect(ax, top, 2, Math.round(y0) - top);
      if (grow > 0.95) { ctx.fillRect(ax - 2, top + 2, 6, 1); ctx.fillRect(ax - 1, top + 1, 4, 1); text(ctx, `+${today.today.rise} M`, ax + 6, top - 2, { color: P.gold, outline: P.ink }); }
      ctx.restore();
    }

    // ---- overlays ----
    ui.progress(ctx, tOut / outDuration);

    // HOOK
    if (!this.cover) {
      ui.counter(ctx, 'OVERNIGHT', `+${moved.length}`, 'RESIDENTS', { t: ui.pop(t, 0.2, 3.1) });
      ui.counter(ctx, 'THE TOWER GREW', `+${built.length}`, built.length === 1 ? 'FLOOR' : 'FLOORS', { t: ui.pop(t, 3.2, 5.7) });
    }
    const hudOn = !this.cover && t > 5.8 && !(t > 17.4 && t < 23.2) && !(t > 40.5);
    if (hudOn) ui.hud(ctx, { day: state.day, floors: state.floors.length, pop: state.tenants.length, sea: state.water_m }, 1);

    // PREVIOUSLY
    if (past) {
      ui.card(ctx, ui.SAFE.cx, 132, [{ s: 'PREVIOUSLY', color: P.grey[0] }, { s: `DAY ${state.day}`, scale: 2 }], { t: ui.pop(t, 5.95, 8.6) });
      const f = actors.find(a => a.id === 'founder');
      if (f && t < 8.6) { const [x, y] = at(f.x + 1, f.y + 17); ui.tag(ctx, x, y, config.handle, 'FOUNDER · ALONE', { t: ui.pop(t, 6.4, 8.5) }); }
      if (t > 9.4 && t < 10.6) { const [x, y] = at(TX, DECK1 + 26); ui.tag(ctx, x, y, 'NOBODY UP HERE', '', { t: ui.pop(t, 9.4, 10.6), color: P.white }); }
      ui.card(ctx, ui.SAFE.cx, 132, [
        { s: 'DAY 1 ASKED', color: P.grey[0] },
        { s: 'COMMENT A JOB', scale: 2 },
        { s: '*AND MOVE IN*' },
      ], { t: ui.pop(t, 10.7, 12.7) });
    }

    // NOW
    ui.card(ctx, ui.SAFE.cx, 132, [{ s: 'TODAY', color: P.grey[0] }, { s: `*DAY ${today.day}*`, scale: 2 }], { t: ui.pop(t, NOW + 0.05, 14.4) });
    ui.card(ctx, ui.SAFE.cx, 132, [{ s: 'NEW RULE', color: P.grey[0] }, { s: 'EVERY NEWCOMER', scale: 1 }, { s: '*BRINGS A BRICK*', scale: 2 }], { t: ui.pop(t, 14.6, 17.3) });

    // the sum: newcomers + follows = bricks = floors
    const sp = ui.pop(t, 17.5, 23.2);
    if (sp) {
      const count = (a, b, n) => Math.round(Math.min(1, Math.max(0, (t - a) / (b - a))) * n);
      ui.card(ctx, ui.SAFE.cx, 120, [
        { s: `${count(17.5, 18.4, carried)} NEWCOMERS`, scale: 1 },
        { s: t > 19.0 ? `+ ${count(19.0, 19.8, follows)} FOLLOWS` : ' ', scale: 1 },
        { s: t > 20.5 ? `= *${total}* BRICKS` : ' ', scale: 2 },
        { s: t > 21.6 ? `${per} BRICKS = 1 FLOOR` : ' ', color: P.grey[0] },
      ], { t: sp });
      // the bricks, stacked into floors of 20
      if (t > 20.5) {
        ctx.save(); ctx.globalAlpha = sp.alpha;
        const cw = 8, x0 = ui.SAFE.cx - (cw * 10) / 2 - 20;
        for (let i = 0; i < total; i++) {
          if (t < 20.5 + i * 0.025) break;
          const f = Math.floor(i / per), k = i % per;
          const x = x0 + (k % 10) * cw, y = 214 + f * 18 + Math.floor(k / 10) * 6 + sp.dy;
          ctx.fillStyle = P.ink; ctx.fillRect(x, y, 7, 5);
          ctx.fillStyle = f < built.length ? P.red[1] : P.paper; ctx.fillRect(x + 1, y + 1, 5, 3);
        }
        if (t > 21.6) {
          built.forEach((n, f) => text(ctx, `FLOOR ${n}`, x0 + cw * 10 + 6, 216 + f * 18 + sp.dy, { color: P.gold, outline: P.ink }));
          if (total % per) text(ctx, `${total % per} LEFT`, x0 + cw * 10 + 6, 216 + built.length * 18 + sp.dy, { color: P.white, outline: P.ink });
        }
        ctx.restore();
      }
    }

    // the new floors get their names
    built.forEach((f, i) => {
      const fl = today.floors[f - 1];
      const [x, y] = at(TX, floorBottom(f) + FH - 4);
      ui.tag(ctx, x, y, fl.name, `FLOOR ${f} · NEW`, { t: ui.pop(t, BUILD[i] + 0.15, i ? 27.1 : 25.1) });
    });

    // first to comment, first in
    [[27.4, 3, 30.3], [28.4, 2, 30.3]].forEach(([a0, f, until]) => {
      const id = today.floors[f - 1].tenants[0]; // the floor's first commenter
      const a = actors.find(x => x.id === id); if (!a) return;
      const tn = today.tenants.find(x => x.id === id);
      const [x, y] = at(a.x + 1, a.y + 17);
      ui.tag(ctx, x, y, id, tn.job, { t: ui.pop(t, a0, until) });
    });

    if (t > 30.5 && t < 32.6) { const [x, y] = at(TX, floorBottom(nFloors + 1) + SLAB + FH + 22); ui.tag(ctx, x, y - 6, `${roofCount} ON THE ROOF`, 'NO ROOMS LEFT', { t: ui.pop(t, 30.5, 32.5), color: P.white }); }
    for (const n of named) {
      const a = actors.find(x => x.id === n.h); if (!a) continue;
      const tn = today.tenants.find(x => x.id === n.h);
      const [x, y] = at(a.x + 1, a.y + 18 + (a.lift || 0) / 3);
      ui.tag(ctx, x, y, tn.job, n.h, { t: ui.pop(t, n.a, n.until - 0.05) });
    }

    // the ask
    const toGo = per - today.bricks;
    ui.card(ctx, ui.SAFE.cx, 128, [{ s: 'MOVE IN = *1 BRICK*', scale: 2 }, { s: `FLOOR ${nFloors + 1} NEEDS ${toGo} MORE`, color: P.grey[0] }], { t: ui.pop(t, 40.6, 43.1) });
    ui.card(ctx, ui.SAFE.cx, 128, [
      { s: `FLOOR ${nFloors + 1} BECOMES...`, color: P.grey[0] },
      { s: 'LOOKOUT', scale: 2 },
      { s: 'OR', color: P.grey[0] },
      { s: '*KITCHEN*?', scale: 2 },
    ], { t: ui.pop(t, 43.2, 49.0) });
    if (t > 41.2) {
      const [x, y] = at(TX, floorBottom(nFloors + 1) + FH - 6);
      ui.tag(ctx, x, y, `FLOOR ${nFloors + 1}`, `${toGo} BRICKS TO GO`, { t: ui.pop(t, 41.2, 49.0), ghost: true });
    }

    const c = captionAt(this.captions, tOut);
    if (c) ui.caption(ctx, c.s, { t: c.t });
  },
};

// ---- wishes granted: an insert after the roof roll call ----------------------
// The camera visits each person, their comment pops up over their head, and
// what they asked for appears next to them (it stays: the wish is in the state).
// Everything authored after HL_AT plays HL_LEN later.
const HL_AT = 36.9;
const GRANTS = [   // in order; each has a quote and a wish in world/input/day-02.json
  { h: '@iamhere462012', say: 'A shield, for the guardian.' },
  { h: '@loryjabled', say: 'A water filter.' },
  { h: '@triplardl', say: 'The monster costume.' },
  { h: '@aiman.kun', say: 'A heater, for the heater manager.' },
  { h: '@mrslickbert', say: 'Steve wanted to be on top. So, a crate.' },
].map((g, i, all) => ({ ...g, at: HL_AT + 1.7 + i * 2.4, until: HL_AT + 1.7 + i * 2.4 + (i === all.length - 1 ? 3.7 : 2.4) }));
const HL_LEN = GRANTS.at(-1).until - HL_AT;
const GRANT = 1.0;                 // seconds after a callout that the wish appears
const grantedAt = h => GRANTS.find(g => g.h === h)?.at + GRANT;
const shift = t => (t > HL_AT ? t + HL_LEN : t);
EP.duration += HL_LEN;
EP.camera = EP.camera.map(([t, ...r]) => [shift(t), ...r]);
EP.camera.splice(EP.camera.findIndex(k => k[0] > HL_AT), 0, [HL_AT + HL_LEN, ...EP.camera.find(k => k[0] === HL_AT).slice(1)]);
EP.vo = EP.vo.map(l => ({ ...l, at: shift(l.at) }));
EP.vo.splice(EP.vo.findIndex(l => l.at > HL_AT), 0,
  { at: HL_AT + 0.3, say: 'And you made some wishes.', chunks: ['AND YOU MADE', 'SOME *WISHES*.'] },
  ...GRANTS.map(g => ({ at: g.at + 0.35, say: g.say, chunks: [] })));
EP.sfx = [...EP.sfx.map(([t, ...r]) => [shift(t), ...r]),
  [HL_AT + 0.05, 'whoosh', { dur: 0.6, up: false, gain: 0.06 }], [HL_AT + 0.1, 'chime'],
  ...GRANTS.flatMap((g, i) => [[g.at - 0.3, 'whoosh', { dur: 0.4, up: i % 2 === 0, gain: 0.04 }], [g.at, 'tag', { pitch: i * 2 }], [g.at + GRANT, 'sparkle'], [g.at + GRANT + 0.02, 'pop', { pitch: 5 + i }]])];
EP.thumb.highlights = EP.thumb.highlights.map(h => ({ ...h, t: shift(h.t) }));
EP.thumb.highlights[2] = { t: GRANTS[4].at + GRANT + 0.6, label: 'WISH *GRANTED*', at: [194, 286] };

// before the insert nobody has their wish yet
const frameBase = EP.frame;
EP.frame = function (out, t, opts) {
  if (t < HL_AT || t >= HL_AT + HL_LEN) return frameBase.call(this, out, t >= HL_AT + HL_LEN ? t - HL_LEN : t, { ...opts, outDuration: opts.outDuration ?? this.duration, tOut: opts.tOut ?? t });
  const { state: today, renderer, tOut = t, outDuration = this.duration } = opts;
  const ctx = out.getContext('2d');
  // people, with wishes appearing as they're granted (the cat goes last, quietly)
  const actors = defaultActors(today, t).map(a => {
    const g = GRANTS.find(x => x.h === a.id);
    const at = g ? g.at + GRANT : HL_AT + HL_LEN - 0.3;
    if (!a.wish) return a;
    if (t < at) return { ...a, wish: null, walking: g && t > g.at - 0.4 ? false : a.walking };
    return g && t < g.until ? { ...a, walking: false, pose: 'cheer', lift: Math.round(Math.abs(Math.sin((t - at) * 9)) * 2) } : a;
  });
  // camera: a wide look at the roof, then from person to person
  const wideCam = { x: TX, y: 352, z: 2.6 };
  const camOf = g => { const a = actors.find(x => x.id === g.h); return a ? { x: a.x + 1, y: a.y + 4, z: 4.4 } : wideCam; };
  const i = GRANTS.findIndex(g => t >= g.at - 0.45 && t < g.until - 0.45);
  let cam = wideCam;
  if (i >= 0) {
    const to = camOf(GRANTS[i]), from = i ? camOf(GRANTS[i - 1]) : wideCam;
    const k = Math.min(1, (t - (GRANTS[i].at - 0.45)) / 0.45), e = k * k * (3 - 2 * k);
    cam = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, z: from.z + (to.z - from.z) * e };
  } else if (t >= GRANTS.at(-1).until - 0.45) {
    const from = camOf(GRANTS.at(-1)), k = Math.min(1, (t - (GRANTS.at(-1).until - 0.45)) / 0.45), e = k * k * (3 - 2 * k);
    cam = { x: from.x + (wideCam.x - from.x) * e, y: from.y + (wideCam.y - from.y) * e, z: from.z + (wideCam.z - from.z) * e };
  }
  // the person in the spotlight is drawn last, in front of the crowd
  const cur = GRANTS.find(g => t >= g.at - 0.45 && t < g.until);
  if (cur) { const k = actors.findIndex(a => a.id === cur.h); if (k >= 0) actors.push(actors.splice(k, 1)[0]); }
  const view = renderer.render(out, today, { t, camera: cam, actors, extra: {} });
  // spotlight: everyone else dims
  if (cur) {
    const a = actors.at(-1), [px, py] = view.toScreen(a.x + 2, a.y + 9);
    const k = Math.min(1, (t - (cur.at - 0.3)) / 0.3, (cur.until - t) / 0.25);
    if (k > 0) {
      const g = ctx.createRadialGradient(px, py, 34, px, py, 74);
      g.addColorStop(0, 'rgba(12,10,24,0)'); g.addColorStop(1, `rgba(12,10,24,${0.6 * k})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, out.width, out.height);
    }
  }
  ui.progress(ctx, tOut / outDuration);
  ui.card(ctx, ui.SAFE.cx, 132, [{ s: 'YOU ASKED.', color: P.grey[0] }, { s: '*WISHES GRANTED*', scale: 2 }], { t: ui.pop(t, HL_AT + 0.1, GRANTS[0].at - 0.3) });
  for (const g of GRANTS) {
    if (t < g.at - 0.1 || t >= g.until) continue;
    const a = actors.find(x => x.id === g.h), tn = today.tenants.find(x => x.id === g.h);
    if (!a || !tn?.wish) continue;
    // their comment in a card (big enough to read on a phone), then the wish
    const wrap = (txt, n) => txt.split(' ').reduce((ls, w) => { const l = ls.at(-1); if (l && (l + ' ' + w).length <= n) ls[ls.length - 1] = l + ' ' + w; else ls.push(w); return ls; }, []);
    const asked = t < g.at + GRANT + 0.05;
    if (asked) ui.card(ctx, ui.SAFE.cx, 118, [
      { s: `*${g.h}*` },
      ...wrap(`"${tn.wish.quote}"`, 14).map(l => ({ s: l, scale: 2 })),
    ], { t: ui.pop(t, g.at, g.at + GRANT + 0.05) });
    else ui.card(ctx, ui.SAFE.cx, 118, [
      { s: 'WISH GRANTED', color: P.grey[0] },
      ...wrap(tn.wish.label, 14).map(l => ({ s: `*${l}*`, scale: 2 })),
    ], { t: ui.pop(t, g.at + GRANT + 0.05, g.until - 0.1) });
    // a burst of sparkles where the wish lands
    const st = t - (g.at + GRANT);
    if (st >= 0 && st < 0.5) {
      const [sx, sy] = view.toScreen(a.x + 4, a.y + 8);
      ctx.save(); ctx.fillStyle = P.gold;
      for (let k = 0; k < 10; k++) { const ang = k / 10 * Math.PI * 2, r = 6 + st * 70; ctx.globalAlpha = 1 - st * 2; ctx.fillRect(Math.round(sx + Math.cos(ang) * r), Math.round(sy + Math.sin(ang) * r * 0.8), 3, 3); }
      ctx.restore();
    }
  }
  const c = captionAt(this.captions, tOut);
  if (c) ui.caption(ctx, c.s, { t: c.t });
};

export default EP;
