// Day 1 · "One floor". The setup episode: the tower, the sea, the rules,
// the empty floors, and the first ask (a job, and a name for the tower).
import { cameraAt, captionAt, track } from '../engine/episode.js';
import { defaultActors, FOUNDER_LOOK, GHOST_LOOK } from '../engine/render.js';
import { WORLD, floorBottom, topY } from '../engine/world.js';
import * as ui from '../engine/ui.js';
import { P } from '../engine/palette.js';

const { TX, IX, IW, SLAB, ROCK_TOP } = WORLD;
const F1 = floorBottom(1) + SLAB;          // floor 1 walking surface
const DECK = floorBottom(2) + SLAB;        // roof = floor 2 plot
const LADDER = IX + IW - 7;                // centre of the ladder
const PILE = [IX + 12, DECK + 7];

export default {
  id: 'day-01',
  title: 'Day 1 · One floor',
  fps: 30,
  duration: 38.5,
  state: 'world/state/day-01.json',
  sound: { ambience: 'sea' },

  // the cover (scripts/thumb.mjs): main shot + the day's highlight moments
  thumb: {
    t: 19.6, camera: [TX, 297, 1],                    // the empty floors, labelled, pulled back
    hook: ['ONE FLOOR.', 'THE SEA IS *RISING*.'],
    highlights: [
      { t: 8.6, label: 'THE FOUNDER', at: [250, 262] },
      { t: 14.9, label: '*@YOU?*', at: [194, 256] },
      { t: 23.6, label: 'A THIEF', at: [132, 252] },
    ],
  },

  // [t, x, y, zoom]. Close-ups put the subject in the upper middle so the
  // captions at the bottom of the safe area never cover anyone.
  camera: [
    [0, TX, 380, 1],
    [3.0, TX, 380, 1],
    [5.2, 150, 205, 2, 'inOut'],      // down to the waterline and the gauge
    [6.6, TX, 212, 3, 'inOut'],       // into floor 1
    [12.6, TX, 214, 3],
    [14.2, TX, 250, 3, 'inOut'],      // follow @you? up to floor 2
    [15.0, TX, 250, 3],
    [16.6, TX, 276, 1.6, 'inOut'],    // up through the empty floors
    [20.6, TX, 280, 1.6],
    [21.6, 168, 246, 3, 'inOut'],     // roof, the gull
    [24.6, 160, 256, 3],
    [26.0, TX, 380, 1, 'inOut'],      // all the way out
    [38.5, TX, 380, 1],
  ],

  // The narration. `at` is when the line starts; captions are the chunks
  // shown word-group by word-group, timed from the real voice length
  // (scripts/sound.mjs writes day-01.vo.json). No chunks = no captions
  // (a card on screen says it instead).
  vo: [
    { at: 0.3, say: 'This tower has one floor.', chunks: ['THIS TOWER', 'HAS *ONE* FLOOR.'] },
    { at: 2.9, say: 'And the sea is rising.', chunks: ['AND THE *SEA*', 'IS RISING.'] },
    { at: 5.5, say: "That's me. The only one living here.", chunks: ["THAT'S ME.", 'THE ONLY ONE', 'LIVING HERE.'] },
    { at: 9.0, say: 'Everyone else comes from you.', chunks: ['EVERYONE ELSE', 'COMES FROM *YOU*.'] },
    { at: 11.15, say: 'Comment, and you move in. With a job, and a room.', chunks: [] },
    { at: 15.35, say: 'Up here, empty floors.', chunks: ['UP HERE,', 'EMPTY FLOORS.'] },
    { at: 17.5, say: 'A radio room? A bakery? A little shop?', chunks: ['A *RADIO ROOM*?', 'A *BAKERY*?', 'A LITTLE *SHOP*?'] },
    { at: 21.2, say: 'Our only visitor, so far.', chunks: ['OUR ONLY VISITOR', 'SO FAR.'] },
    { at: 23.5, say: 'A thief.', chunks: ['...A *THIEF*.'] },
    { at: 25.2, say: 'Every follow is a brick.', chunks: ['EVERY *FOLLOW*', 'IS A BRICK.'] },
    { at: 27.9, say: "The sea doesn't wait.", chunks: ['THE SEA', "DOESN'T *WAIT*."] },
    { at: 30.9, say: "Comment the job you'd do up here.", chunks: ['COMMENT THE JOB', "YOU'D DO UP HERE."] },
    { at: 34.2, say: 'And the tower needs a name.', chunks: ['AND THE TOWER', 'NEEDS A *NAME*.'] },
  ],

  // [time, sound, options]. Sounds are made in audio/synth.mjs.
  sfx: [
    [0.2, 'thud'], [0.25, 'pop'],
    [3.0, 'whoosh', { dur: 2.0, up: false, gain: 0.06 }], [3.1, 'rumble', { dur: 2.2, gain: 0.18 }],
    [5.0, 'tick'], [5.3, 'whoosh', { dur: 1.2, up: true, gain: 0.05 }],
    [6.0, 'tag'],
    [11.15, 'card'],
    ...[12.45, 12.75].map((t, i) => [t, 'step', { seed: i + 1 }]),
    ...[13.05, 13.3, 13.55, 13.8, 14.05].map((t, i) => [t, 'rung', { seed: i }]),
    ...[14.25, 14.55, 14.85].map((t, i) => [t, 'step', { seed: i + 4 }]),
    [13.9, 'sparkle'], [13.95, 'tag', { pitch: 3 }],
    [15.0, 'whoosh', { dur: 1.6, up: true, gain: 0.06 }],
    [15.3, 'pop', { pitch: 0 }], [15.9, 'pop', { pitch: 3 }], [16.5, 'pop', { pitch: 5 }], [17.1, 'pop', { pitch: 8 }],
    [20.6, 'whoosh', { dur: 1.0, up: false, gain: 0.05 }],
    ...[20.85, 21.1, 21.35, 21.6, 21.85].map((t, i) => [t, 'flap', { seed: i + 2 }]),
    [21.3, 'tag'], [21.95, 'squawk'], [22.5, 'brick'],
    [22.95, 'squawk'], ...[23.0, 23.25, 23.5, 23.75, 24.0].map((t, i) => [t, 'flap', { seed: i + 9 }]),
    [24.6, 'whoosh', { dur: 1.4, up: false, gain: 0.07 }],
    [25.2, 'card'], [26.4, 'brick'], [26.6, 'card'], [28.0, 'card'],
    [30.9, 'chime'], [31.2, 'tag', { pitch: 3 }],
    [34.2, 'sparkle'], [34.25, 'tag', { pitch: 5 }],
  ],

  music: { bpm: 88, gain: 0.55 },

  // squeeze silences between lines down to this (seconds); the picture speeds up in the gaps
  pacing: { maxGap: 0.12, maxTail: 2.2, pad: 0.06, ramp: 0.12, minRate: 0.05 },

  frame(out, t, { state, renderer, config, tOut = t, outDuration = this.duration }) {
    const ctx = out.getContext('2d');
    const camera = cameraAt(this.camera, t);

    // ---- people ----
    const actors = defaultActors(state, t).map(a => {
      if (a.id !== 'founder') return a;
      if (t >= 12.3 && t < 15.5) return { ...a, x: 176, walking: false, flip: false }; // watches the newcomer
      if (t < 6.6) return { ...a, x: 168, walking: false, flip: false };
      return a;
    });
    // @you? walks in the door, climbs the ladder, stands on floor 2
    if (t >= 12.4) {
      const alpha = Math.min(1, (t - 12.4) / 0.4) * 0.85;
      let x, y, pose, flip = true;
      if (t < 13.0) { x = track([[12.4, 228], [13.0, LADDER]], t, 'linear'); y = F1; pose = Math.floor(t / 0.15) & 1 ? 'walkA' : 'walkB'; }
      else if (t < 14.1) { x = LADDER; y = track([[13.0, F1], [14.1, DECK]], t, 'linear'); pose = Math.floor(t / 0.12) & 1 ? 'climbA' : 'climbB'; }
      else if (t < 14.9) { x = track([[14.1, LADDER], [14.9, TX + 6]], t, 'linear'); y = DECK; pose = Math.floor(t / 0.15) & 1 ? 'walkA' : 'walkB'; }
      else { x = TX + 6; y = DECK; pose = t > 30.9 ? 'cheer' : 'stand'; flip = false; }
      actors.push({ id: 'you', look: GHOST_LOOK, x, y, pose, flip, alpha });
    }

    // ---- the gull steals a brick ----
    let gull = null;
    if (t >= 20.8 && t < 24.6) {
      const flap = Math.floor(t / 0.12) & 1 ? 'up' : 'down';
      if (t < 22.0) { const [x, y] = track([[20.8, [250, 330]], [22.0, PILE]], t, 'out'); gull = { x, y, pose: flap, flip: true }; }
      else if (t < 22.9) gull = { x: PILE[0], y: PILE[1] - 3, pose: 'stand', flip: true, carry: t > 22.5 };
      else { const [x, y] = track([[22.9, PILE], [24.6, [70, 360]]], t, 'in'); gull = { x, y, pose: flap, flip: true, carry: true }; }
    }

    // ---- empty floors fade in as we climb past them ----
    const ghosts = { 2: t < 12.4 ? 0 : Math.min(1, (t - 12.4) / 0.5) };
    [[3, 15.6], [4, 16.2], [5, 16.8]].forEach(([f, at]) => { ghosts[f] = Math.min(1, Math.max(0, (t - at) / 0.4)); });

    const view = renderer.render(out, state, {
      t, camera, actors,
      extra: { ghosts, gull, brickGone: t > 22.5, waterLift: track([[3.0, 0], [5.0, 2]], t) },
    });
    const at = (wx, wy) => view.toScreen(wx, wy);

    // ---- overlays ----
    ui.progress(ctx, tOut / outDuration);
    ui.counter(ctx, 'THIS TOWER HAS', 1, 'FLOOR', { t: ui.pop(t, 0.2, 4.4) });
    // HUD steps aside while the empty-floor labels fill the top of the frame
    const hudA = Math.min(1, (t - 5.0) / 0.3) * (1 - Math.min(1, Math.max(0, (t - 15.0) / 0.3)) + Math.min(1, Math.max(0, (t - 20.9) / 0.3)));
    if (t > 5.0) ui.hud(ctx, { day: 1, floors: 1, pop: 1, sea: 0 }, Math.min(1, hudA));

    const founder = actors.find(a => a.id === 'founder');
    if (t > 6.0 && t < 11.15) { const [x, y] = at(founder.x + 1, founder.y + 17); ui.tag(ctx, x, y, config.handle, 'FOUNDER', { t: ui.pop(t, 6.0, 11.05) }); }

    // the how-it-works card replaces the captions while it's up
    ui.card(ctx, ui.SAFE.cx, 128, [
      { s: 'HOW IT WORKS', color: P.grey[0] },
      { s: 'COMMENT ON ANY EPISODE', scale: 1 },
      { s: '*YOU MOVE IN*', scale: 2 },
      { s: 'WITH A JOB AND A ROOM' },
    ], { t: ui.pop(t, 11.15, 15.0) });

    const you = actors.find(a => a.id === 'you');
    if (you && t > 13.9 && t < 15.4) { const [x, y] = at(you.x + 1, you.y + 17); ui.tag(ctx, x, y, '@YOU?', 'NEW TENANT', { t: ui.pop(t, 13.9, 15.3), ghost: true }); }

    // plot labels, one per empty floor
    [[2, 15.3, 'RADIO ROOM?'], [3, 15.9, 'BAKERY?'], [4, 16.5, 'LOOKOUT?'], [5, 17.1, 'SHOP?']].forEach(([f, a, label]) => {
      const p = ui.pop(t, a, 20.6);
      if (!p) return;
      const [x, y] = at(TX - 14 + (f & 1) * 28, floorBottom(f) + 30);
      ui.tag(ctx, x, y, label, f === 5 ? 'MARKET FLOOR' : 'OPEN FLOOR', { t: p, color: P.white });
    });

    if (gull && t < 24.2) { const [x, y] = at(gull.x, gull.y + 6); ui.tag(ctx, x, y, 'GULL', 'RESIDENT THIEF', { t: ui.pop(t, 21.3, 24.0), color: P.white }); }

    // the rules, one line at a time
    [[25.2, '1 FOLLOW = *1 BRICK*'], [26.6, '20 BRICKS = *1 FLOOR*'], [28.0, 'THE SEA RISES *1 M* A DAY']].forEach(([a, s], i) => {
      ui.card(ctx, ui.SAFE.cx, 140 + i * 24, [{ s, accent: P.red[1] }], { t: ui.pop(t, a, 30.6), pad: 5 });
    });

    // the asks
    ui.card(ctx, ui.SAFE.cx, 136, [
      { s: 'COMMENT THE JOB', scale: 2 },
      { s: "YOU'D DO *UP HERE*", scale: 1 },
    ], { t: ui.pop(t, 30.9, 38.5) });
    if (t > 34.2) {
      const [x, y] = at(250, ROCK_TOP - 26);
      ui.tag(ctx, x, y, 'WELCOME TO _____', 'NAME IT BELOW', { t: ui.pop(t, 34.2, 38.5), color: P.gold });
    }
    if (you && t > 31.2) { const [x, y] = at(you.x + 1, you.y + 17); ui.tag(ctx, x, y, '@YOU?', '', { t: ui.pop(t, 31.2, 38.5), ghost: true }); }

    const c = captionAt(this.captions, tOut); // captions live on the output (voice) timeline
    if (c) ui.caption(ctx, c.s, { t: c.t });
  },
};
