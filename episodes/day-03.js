// Day 3 · "A shark moved in". Acts:
//   HOOK     11 moved in, and one of them is a shark. The tower grew two floors.
//   BRICKS   11 newcomers + 21 follows + 7 left over = 39. One short: the mason lays the last.
//   BUILD    floor 4 (kitchen, your pick), floor 5 (market). The cook gets the kitchen, the
//            rest of the new rooms go to the most points on the roof.
//   WISHES   the camera visits each person, their comment, then the wish appears (spotlight)
//   GAG      Steve and Lory earned rooms; Aiman "opens a window", the pigeons leave
//   ASK      21 on the roof. Tag a friend. Froinky still owes 99 bricks.
// Every number is read from world/state/day-03.json.
import { cameraAt, captionAt } from '../engine/episode.js';
import { defaultActors, sharksAt } from '../engine/render.js';
import { WORLD, floorBottom, waterY, totalPoints } from '../engine/world.js';
import { pigeon } from '../engine/sprites.js';
import * as ui from '../engine/ui.js';
import { text } from '../engine/font.js';
import { P } from '../engine/palette.js';
import S from '../world/state/day-03.json' with { type: 'json' };
import V from './day-03.vo.json' with { type: 'json' };

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
const words = n => (n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '') : String(n));
const Words = n => { const w = words(n); return w[0].toUpperCase() + w.slice(1); };
const PER = 20;
const T = S.today;
const N = {
  moved: T.movedIn.length, follows: T.newFollows, carried: T.residentBricks, bonus: T.bonusBricks || 0,
  built: T.built.length, roof: S.tenants.filter(t => !t.floor && !t.sea).length, next: S.floors.length + 1,
  names: T.built.map(f => S.floors[f - 1].name.toLowerCase()),
};
N.left = N.built * PER + S.bricks - N.follows - N.carried - N.bonus; // yesterday's leftovers
N.sum = N.left + N.follows + N.carried;                                // before the mason
N.total = N.sum + N.bonus;
const floorsWord = n => `${words(n)} floor${n === 1 ? '' : 's'}`;
const nextPlot = S.plots.find(p => p.floor === N.next);

const { TX, SLAB, FH } = WORLD;
const BEFORE = S.floors.length - N.built;  // floors before today's builds
const tn = id => S.tenants.find(x => x.id === id);
const SHARK = S.tenants.find(x => x.sea);
const SHARK_T = 15.4; // where on its lap the shark is when the video starts (open water, west)
const MASON = T.bonusBy;
const COOK = S.floors[T.built[0] - 1]?.tenants[0];
const OTHERS = T.housed.filter(id => id !== COOK);

// ---- the timeline follows the voice: each line starts when the last one ends ----
// (durations from episodes/day-03.vo.json, written by scripts/sound.mjs; estimated until then)
const dur = say => V.lines.find(l => l.say === say)?.dur ?? say.split(' ').length * 0.36 + 0.4;
const LINES = [];
let cur = 0;
function line(say, { min = 0, gap = 0.15, chunks = [] } = {}) {
  const at = Math.max(min, cur + gap), end = at + dur(say);
  cur = end; LINES.push({ at, say, chunks });
  return { at, end };
}
const H1 = line(`${Words(N.moved)} of you moved in last night.`, { min: 0.3, chunks: [`${N.moved} OF YOU`, 'MOVED IN LAST NIGHT.'] });
const H2 = line('And one of you is a shark.', { gap: 0.2, chunks: ['AND ONE OF YOU', 'IS A *SHARK*.'] });
const HOOK_OUT = H2.end + 0.2;             // the camera leaves the shark
const H3 = line(`The tower grew ${floorsWord(N.built)}.`, { min: HOOK_OUT + 0.4, chunks: ['THE TOWER GREW', `*${floorsWord(N.built).toUpperCase()}*.`] });
const CUT = H3.end + 0.4;                  // to the roof, before today's floors
const B1 = { at: CUT + 0.2 }, B2 = { at: CUT + 0.9 };   // the card counts these up without words
const B3 = line(`${Words(N.sum)}. One short.`, { min: CUT + 2.5 });
const MASON_AT = B3.end + 0.1;
const M1 = line('So our new mason laid the last one himself.', { min: MASON_AT + 0.15, chunks: ['SO OUR NEW *MASON*', 'LAID THE LAST ONE', 'HIMSELF.'] });
const DROP = M1.at + 0.9;                  // his brick lands
const BUILD = [M1.end + 0.35];
const F4 = line(`Floor ${words(T.built[0])}: the ${N.names[0]}.`, { min: BUILD[0] + 0.1, chunks: [`FLOOR ${T.built[0]}:`, `THE *${N.names[0].toUpperCase()}*.`] });
BUILD.push(F4.end + 0.1);
const F5 = line(`Floor ${words(T.built[1])}: the ${N.names[1]}.`, { min: BUILD[1] + 0.1, chunks: [`FLOOR ${T.built[1]}:`, `THE *${N.names[1].toUpperCase()}*.`] });
const COOK_AT = F5.end + 0.1;
const C1 = line('The cook got the kitchen.', { min: COOK_AT + 0.15, chunks: ['THE COOK GOT', 'THE *KITCHEN*.'] });
const R1 = line('The other rooms went to the most points.', { gap: 0.25, chunks: ['THE OTHER ROOMS', 'WENT TO THE', '*MOST POINTS*.'] });
const WISH_AT = R1.end + 0.3;
const W0 = line('And you made some wishes.', { min: WISH_AT + 0.2, chunks: ['AND YOU MADE', 'SOME *WISHES*.'] });

// ---- wishes: who, what the voice says, in order ----
const GRANT = 0.95;                         // the wish appears this long after the callout
const GRANTS = [
  { h: '@the_king_logesh_18', say: 'An electrician. Lights on every floor.', z: 2.1, cx: TX + 20 },
  { h: '@worthless_bastards_daughter', say: 'Glorbus. The alien cat.' },
  { h: '@tresejotos', say: 'An alien baby. It eats nails.' },
  { h: '@kelky_451', say: 'A nuclear reactor. A small one.' },
  { h: '@indio_jero0402', say: 'A cooler. With monsters.' },
  { h: '@j0nath4n.c4t', say: 'A radio mechanic, in the radio room.' },
  { h: '@zeffer_lh', say: 'Our second fisher. The first one is not happy.' },
  { h: '@slappinthruhighst', say: 'A rat. In his hands. As requested.' },
  { h: '@whoss.cam_', say: 'And the sleeper finally got a bed.' },
  { h: '@foidslayer2983', say: 'More cats. And the ears.' },
  { h: '@vincentciatti112', say: 'The philosopher has been thinking for two days.', then: "He still doesn't know why the sea is wet." },
].filter(g => tn(g.h)?.wish);
let at = W0.end + 0.35;
for (const g of GRANTS) {
  g.at = at;
  let end = line(g.say, { min: g.at + 0.35 }).end;
  if (g.then) end = line(g.then, { gap: 0.2 }).end;
  g.until = Math.max(g.at + 2.2, end + 0.45);
  at = g.until;
}
const WISH_END = at;
const grantAt = h => { const g = GRANTS.find(x => x.h === h); return g ? g.at + GRANT : -1; };

// ---- after the wishes ----
const SHOUT = WISH_END;                     // Steve and Lory earned their rooms
const S1 = line('Steve and Lory talked their way into rooms.', { min: SHOUT + 0.15, chunks: ['STEVE AND LORY', 'TALKED THEIR WAY', 'INTO *ROOMS*.'] });
const GAG = S1.end + 0.2;                   // Aiman opens a window, the pigeons leave
const G1 = line('Aiman said, if it gets hot, open a window.', { min: GAG + 0.3, chunks: ['AIMAN SAID:', 'IF IT GETS HOT,', 'OPEN A *WINDOW*.'] });
const FLY = G1.end + 0.1;
const G2 = line('So he did. The pigeons left.', { min: FLY + 0.1, chunks: ['SO HE DID.', 'THE PIGEONS *LEFT*.'] });
const SEA = G2.end + 0.4;
const SE1 = line('The sea came up another metre.', { min: SEA + 0.3, chunks: ['THE SEA CAME UP', 'ANOTHER *METRE*.'] });
const ASK = SE1.end + 0.3;
const A1 = line(`${Words(N.roof)} of you still sleep on the roof.`, { min: ASK + 0.2, chunks: [`*${N.roof}* OF YOU STILL`, 'SLEEP ON THE ROOF.'] });
const A2 = line('Tag a friend. More bricks, more rooms.', { gap: 0.3, chunks: ['TAG A FRIEND.', 'MORE BRICKS,', '*MORE ROOMS*.'] });
const A3 = line("Froinky, you promised a hundred bricks. We're waiting.", { gap: 0.3, chunks: ['FROINKY, YOU PROMISED', '*A HUNDRED* BRICKS.', "WE'RE WAITING."] });
const END = A3.end + 1.3;

// the world with fewer floors: later floors' people wait on the roof
const stages = {};
function stage(floors) {
  if (floors >= S.floors.length) return S;
  return (stages[floors] ||= {
    ...S, bricks: 0,
    floors: S.floors.slice(0, floors),
    tenants: S.tenants.map(t => (t.floor > floors ? { ...t, floor: null } : t)),
  });
}
const stateAt = t => (t >= CUT && t < BUILD[0] ? stage(BEFORE) : t >= CUT && t < BUILD[1] ? stage(BEFORE + 1) : S);
const posOf = (id, st, t) => defaultActors(st, t).find(a => a.id === id);

// spotlight segments: [id, from, until, zoom, state, fixed x]
const SEGS = [
  [MASON, MASON_AT, BUILD[0] - 0.1, 4.2, stage(BEFORE)],
  [COOK, COOK_AT, R1.at, 3.6, S],
  ...GRANTS.map(g => [g.h, g.at - 0.45, g.until, g.z || 4.4, S, g.cx]),
  ['@aiman.kun', GAG - 0.1, SEA, 3.0, S],
];
const frozen = new Map(SEGS.map(([id, a, , , st]) => [`${id}@${a}`, posOf(id, st, a)]));
const segAt = t => SEGS.find(([, a, b]) => t >= a && t < b);
const pigeonMan = posOf('@z._.f21', S, GAG - 0.1);
const AIMAN_X = pigeonMan.x + (pigeonMan.x < TX ? 14 : -14);  // he stands next to the pigeon man for the gag
const gagCam = { x: (AIMAN_X + pigeonMan.x) / 2 + 1, y: pigeonMan.y + 12, z: 4.0 };

const EP = {
  id: 'day-03',
  title: 'Day 3 · A shark moved in',
  fps: 30,
  duration: END,
  state: 'world/state/day-03.json',
  sound: { ambience: 'sea' },
  voiceTempo: 1.1,           // the voice a touch quicker (same pitch)
  builtFloors: 2,

  thumb: {
    t: HOOK_OUT + 1.6, camera: [TX, 352, 1.05],
    hook: [`*${N.moved}* MOVED IN.`, 'ONE OF THEM IS A *SHARK*.'],
    highlights: [
      { t: H2.at + 0.6, label: 'THE *SHARK*', at: [158, 352] },
      { t: grantAt('@worthless_bastards_daughter') + 0.6, label: '*GLORBUS*', at: [166, 306] },
      { t: grantAt('@kelky_451') + 0.6, label: 'A *REACTOR*', at: [196, 306] },
    ],
  },

  camera: [
    [HOOK_OUT + 1.4, TX, 330, 1.15], [CUT - 0.05, TX, 330, 1.15],
    [CUT, TX, 318, 1.7, 'linear'], [MASON_AT - 0.5, TX, 318, 1.7],
    [BUILD[0] - 0.2, TX, 368, 1.45, 'inOut'], [COOK_AT, TX, 368, 1.45],
    [R1.at + 0.5, TX, 372, 2.0, 'inOut'], [WISH_AT, TX, 372, 2.0],
    [W0.at + 1.0, TX, 424, 2.4, 'inOut'],
    [SHOUT + 0.5, TX, 376, 1.9, 'inOut'], [GAG - 0.2, TX, 376, 1.9],
    [SEA, 110, 214, 2.8, 'linear'], [ASK - 0.2, 110, 214, 2.8],
    [ASK + 0.6, TX, 380, 1.15, 'inOut'], [END, TX, 380, 1.15],
  ],

  vo: LINES,

  sfx: [
    [0.2, 'pop'], [0.3, 'sparkle'], [H2.at, 'tag'], [H2.at + 0.1, 'whoosh', { dur: 0.5, up: false, gain: 0.05 }],
    [HOOK_OUT, 'whoosh', { dur: 1.4, up: true, gain: 0.05 }], [H3.at, 'brick'], [H3.at + 0.3, 'brick'],
    [CUT - 0.05, 'whoosh', { dur: 0.5, up: false, gain: 0.07 }], [CUT, 'thud'],
    [B1.at, 'card'], [B2.at, 'card'], [B2.at + 1.0, 'card'], [B3.at, 'chime'], [B3.at + 0.8, 'tick'],
    [MASON_AT, 'whoosh', { dur: 0.6, up: true, gain: 0.05 }], [MASON_AT + 0.15, 'tag'], [DROP + 0.35, 'brick'], [DROP + 0.45, 'sparkle'], [DROP + 0.6, 'chime'],
    [BUILD[0], 'thud'], [BUILD[0] + 0.02, 'rumble', { dur: 0.8, gain: 0.16 }], [BUILD[0] + 0.1, 'sparkle'],
    [BUILD[1], 'thud'], [BUILD[1] + 0.02, 'rumble', { dur: 0.8, gain: 0.16 }], [BUILD[1] + 0.1, 'sparkle'],
    [C1.at, 'tag'], [R1.at, 'pop'], [R1.at + 0.15, 'pop', { pitch: 3 }], [R1.at + 0.3, 'pop', { pitch: 6 }],
    [WISH_AT - 0.1, 'whoosh', { dur: 0.8, up: true, gain: 0.06 }], [WISH_AT + 0.1, 'chime'],
    ...GRANTS.flatMap((g, i) => [[g.at - 0.3, 'whoosh', { dur: 0.4, up: i % 2 === 0, gain: 0.04 }], [g.at, 'tag', { pitch: i % 8 }], [g.at + GRANT, 'sparkle'], [g.at + GRANT + 0.02, 'pop', { pitch: 4 + (i % 6) }]]),
    [SHOUT, 'whoosh', { dur: 0.6, up: false, gain: 0.05 }], [SHOUT + 0.3, 'tag'], [SHOUT + 0.6, 'tag', { pitch: 4 }],
    [GAG - 0.1, 'whoosh', { dur: 0.6, up: true, gain: 0.05 }], [FLY, 'whoosh', { dur: 0.8, up: true, gain: 0.09 }],
    ...Array.from({ length: 6 }, (_, i) => [FLY + 0.04 + i * 0.07, 'pop', { pitch: 7 + i }]),
    [SEA - 0.1, 'whoosh', { dur: 0.9, up: false, gain: 0.06 }], [SEA + 0.3, 'rumble', { dur: 1.6, gain: 0.12 }],
    [ASK, 'whoosh', { dur: 0.9, up: true, gain: 0.05 }], [A1.at, 'card'], [A2.at, 'card'], [A3.at, 'chime'], [A3.at + 0.1, 'card'],
  ],

  music: { bpm: 92, gain: 0.55 },
  pacing: { maxGap: 0.12, maxTail: 2.2, pad: 0.06, ramp: 0.12, minRate: 0.05 },

  caption: () => `Day 3 🦈 ${N.moved} of you moved in. One of you is a shark.

${N.carried} newcomers + ${N.follows} follows + ${N.left} left over = ${N.sum} bricks. One short, so our new mason laid the last one 🧱
Floor ${T.built[0]} is the ${N.names[0]}, floor ${T.built[1]} the ${N.names[1]}. New rooms went to the most points.

✨ Wishes granted: Glorbus the alien cat, an alien baby that eats nails, a (small) nuclear reactor, a cooler with monsters, a bed for the pro sleeper…
${N.roof} of you still sleep on the roof 🛏️ The sea came up 1 m.

👥 Tag a friend: +20 points, and every newcomer brings a brick
🏠 Want in? Comment a job, one fact, and your wish

Find your room → link in bio

#pixelart #indiegame #worldbuilding #interactivestory #thelasttower
`,

  frame(out, t, { state: today = S, renderer, tOut = t, outDuration = this.duration }) {
    const ctx = out.getContext('2d');
    const st = stateAt(t);
    const seg = segAt(t);
    const built = T.built;

    // ---- people ----
    let actors = defaultActors(st, t).map(a => {
      const w = tn(a.id)?.wish;
      // today's wishes appear as they're granted (the mason arrives with his bricks)
      if (w && w.day === S.day && a.id !== MASON && t < grantAt(a.id)) a = { ...a, wish: null };
      // anyone in a spotlight segment holds still
      for (const [id, s0, s1] of SEGS) if (id === a.id && t >= s0 - 0.6 && t < s1 + 0.3) a = { ...a, x: frozen.get(`${id}@${s0}`)?.x ?? a.x, walking: false, flip: false };
      if (t >= GAG - 0.6 && t < SEA && a.id === '@z._.f21') a = { ...a, x: pigeonMan.x, walking: false, flip: AIMAN_X < pigeonMan.x };
      if (t >= GAG - 0.6 && t < SEA && a.id === '@aiman.kun') a = { ...a, x: AIMAN_X, y: pigeonMan.y, walking: false, flip: AIMAN_X > pigeonMan.x };
      const g = GRANTS.find(x => x.h === a.id);
      if (g && t >= g.at + GRANT && t < g.until) a = { ...a, pose: 'cheer', lift: Math.round(Math.abs(Math.sin((t - g.at - GRANT) * 9)) * 2) };
      if (a.id === '@aiman.kun' && t >= FLY - 0.3 && t < FLY + 1.2) a = { ...a, pose: 'cheer' };
      return a;
    });
    if (seg) { const k = actors.findIndex(a => a.id === seg[0]); if (k >= 0) actors.push(actors.splice(k, 1)[0]); }

    // ---- camera ----
    let camera = cameraAt(this.camera, t);
    const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
    const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: Math.exp(Math.log(a.z) + (Math.log(b.z) - Math.log(a.z)) * k) });
    const hookCam = { x: 52, y: waterY(S.water_m) + 11, z: 5 };  // open water, west of the tower
    if (t < HOOK_OUT) camera = hookCam;
    else if (t < HOOK_OUT + 1.4) camera = mix(hookCam, cameraAt(this.camera, HOOK_OUT + 1.4), ease((t - HOOK_OUT) / 1.4));
    const segCam = s => { const p = frozen.get(`${s[0]}@${s[1]}`); return p ? { x: s[5] ?? p.x + 1, y: p.y + 5, z: s[3] } : camera; };
    if (seg && seg[0] !== '@aiman.kun') {
      const i = SEGS.indexOf(seg), prev = SEGS[i - 1];
      const from = prev && seg[1] - prev[2] < 0.05 ? segCam(prev) : cameraAt(this.camera, seg[1]);
      camera = mix(from, segCam(seg), ease((t - seg[1]) / 0.45));
    } else if (seg) camera = mix(cameraAt(this.camera, seg[1]), gagCam, ease((t - seg[1]) / 0.5));
    // leaving a segment: ease back to the keyframed camera
    const last = SEGS.filter(s => t >= s[2] && t < s[2] + 0.5 && !SEGS.some(n => n[1] === s[2])).at(-1);
    if (!seg && last) camera = mix(last[0] === '@aiman.kun' ? gagCam : segCam(last), camera, ease((t - last[2]) / 0.5));

    const ghosts = {};
    built.forEach((f, i) => { const b = BUILD[i]; if (t >= b && t < b + 0.6) ghosts[f] = (t - b) / 0.6; });
    const view = renderer.render(out, st, { t, camera, actors, extra: { ghosts, sharkT: t + SHARK_T, hide: { wire: t < grantAt('@the_king_logesh_18') } } });
    const scr = (wx, wy) => view.toScreen(wx, wy);
    const z = view.zoom;

    // spotlight: everyone else dims
    if (seg && seg[0] !== '@aiman.kun') {
      const a = actors.at(-1), [px, py] = scr(a.x + 2, a.y + 9);
      const k = Math.min(1, (t - seg[1]) / 0.3, (seg[2] - t) / 0.25);
      if (k > 0) {
        const g = ctx.createRadialGradient(px, py, 34, px, py, 78);
        g.addColorStop(0, 'rgba(12,10,24,0)'); g.addColorStop(1, `rgba(12,10,24,${0.6 * k})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, out.width, out.height);
      }
    }

    // the mason's last brick drops onto his pile
    if (t >= DROP && t < BUILD[0]) {
      const a = actors.find(x => x.id === MASON);
      if (a) {
        const f = Math.min(1, (t - DROP) / 0.35), [bx, by] = scr(a.x + 9, a.y + 8 + (1 - f) * 22), s = Math.max(2, Math.round(z * 1.3));
        ctx.fillStyle = P.ink; ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 1, s * 2 + 2, s + 2);
        ctx.fillStyle = P.red[1]; ctx.fillRect(Math.round(bx), Math.round(by), s * 2, s);
        burst(ctx, scr(a.x + 10, a.y + 8), t - DROP - 0.35);
      }
    }

    // the pigeon man's pigeons, until Aiman opens the window
    if (t >= GAG - 0.6 && t < SEA) {
      const p = actors.find(x => x.id === '@z._.f21');
      if (p) [[-4, 17, 1], [2, 18, 0], [6, 12, 1]].forEach(([dx, dy, fl], i) => {
        const fly = t - FLY - i * 0.08;
        let wx = p.x + dx, wy = p.y + dy, pose = 'stand';
        if (fly > 0) { wx += (i - 1) * 30 * fly + (fl ? -12 : 12) * fly; wy += 46 * fly + 14 * fly * fly; pose = Math.floor(fly * 10) % 2 ? 'up' : 'down'; }
        const spr = pigeon(pose), [sx, sy] = scr(wx - spr.width / 2, wy + spr.height);
        ctx.save(); ctx.imageSmoothingEnabled = false;
        if (fl) { ctx.translate(Math.round(sx) + spr.width * z, Math.round(sy)); ctx.scale(-1, 1); ctx.drawImage(spr, 0, 0, spr.width * z, spr.height * z); }
        else ctx.drawImage(spr, Math.round(sx), Math.round(sy), spr.width * z, spr.height * z);
        ctx.restore();
      });
      // a puff of air from Aiman's open window
      const a = actors.find(x => x.id === '@aiman.kun');
      if (a && t >= FLY - 0.2 && t < FLY + 0.6) {
        const k = (t - FLY + 0.2) / 0.8, [ax, ay] = scr(a.x + 4, a.y + 12), dir = Math.sign(pigeonMan.x - a.x) || 1;
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = P.white;
        for (let j = 0; j < 4; j++) ctx.fillRect(Math.round(ax + dir * (10 + k * 70) * z / 3), Math.round(ay - 6 + j * 5 * z / 3), Math.round(14 * z / 3), Math.max(1, Math.round(z / 2)));
        ctx.restore();
      }
    }

    // flashes at the cut and the builds
    for (const c of [CUT, ...BUILD]) if (t >= c - 0.05 && t < c + 0.2) {
      ctx.save(); ctx.globalAlpha = 0.6 * (1 - (t - c + 0.05) / 0.25); ctx.fillStyle = P.white; ctx.fillRect(0, 0, out.width, out.height); ctx.restore();
    }

    // ---- overlays ----
    ui.progress(ctx, tOut / outDuration);
    const inWish = t >= WISH_AT && t < WISH_END;
    const hudOn = !this.cover && t > CUT && !(t > CUT + 0.1 && t < BUILD[0]) && !inWish && t < ASK;
    if (hudOn) ui.hud(ctx, { day: S.day, floors: st.floors.length, pop: S.tenants.length, sea: S.water_m }, 1);

    // HOOK
    if (!this.cover) {
      ui.counter(ctx, 'LAST NIGHT', `+${N.moved}`, 'RESIDENTS', { t: ui.pop(t, 0.2, H2.at - 0.05) });
      ui.counter(ctx, 'THE TOWER GREW', `+${N.built}`, N.built === 1 ? 'FLOOR' : 'FLOORS', { t: ui.pop(t, H3.at, CUT - 0.1) });
    }
    if (SHARK && t > H2.at && t < HOOK_OUT + 0.2) {
      const sh = sharksAt(S, t + SHARK_T)[0], [x, y] = scr(sh.x, waterY(S.water_m) + 10);
      ui.tag(ctx, x, y, SHARK.handle, 'SHARK · RESIDENT', { t: ui.pop(t, H2.at + 0.05, HOOK_OUT + 0.1) });
    }

    // BRICKS: the sum, counted up
    const sp = ui.pop(t, B1.at, BUILD[0] - 0.2);
    if (sp) {
      const count = (a, b, n) => Math.round(Math.min(1, Math.max(0, (t - a) / (b - a))) * n);
      const done = t > DROP + 0.6;
      ui.card(ctx, ui.SAFE.cx, 112, [
        { s: `${count(B1.at, B1.at + 0.8, N.carried)} NEWCOMERS` },
        { s: t > B2.at ? `+ ${count(B2.at, B2.at + 0.8, N.follows)} FOLLOWS` : ' ' },
        { s: t > B2.at + 1.0 ? `+ ${N.left} LEFT OVER` : ' ' },
        { s: t > B3.at ? (done ? `= *${N.total}* BRICKS` : `= ${N.sum} BRICKS`) : ' ', scale: 2 },
        { s: done ? `*${N.built} FLOORS*` : t > B3.at + 0.8 ? `NEED ${N.built * PER}. *${N.built * PER - N.sum} SHORT*` : ' ', color: done ? P.gold : P.grey[0] },
      ], { t: sp });
    }
    if (t > MASON_AT && t < BUILD[0]) {
      const a = actors.find(x => x.id === MASON);
      if (a) { const [x, y] = scr(a.x + 1, a.y + 18); ui.tag(ctx, x, y, MASON, 'MASON · NEW', { t: ui.pop(t, MASON_AT + 0.15, BUILD[0] - 0.15) }); }
    }

    // BUILD: the new floors get their names
    built.forEach((f, i) => {
      const [x, y] = scr(TX, floorBottom(f) + FH - 4);
      ui.tag(ctx, x, y, S.floors[f - 1].name, `FLOOR ${f} · NEW`, { t: ui.pop(t, BUILD[i] + 0.15, i ? COOK_AT : BUILD[1] - 0.05) });
    });
    // the cook, then points over everyone else who got a room
    if (t > C1.at - 0.05 && t < R1.at) {
      const a = actors.find(x => x.id === COOK);
      if (a) { const [x, y] = scr(a.x + 1, a.y + 18); ui.tag(ctx, x, y, COOK, tn(COOK).job, { t: ui.pop(t, C1.at, R1.at - 0.05) }); }
    }
    if (t > R1.at && t < WISH_AT - 0.1) OTHERS.forEach((id, i) => {
      const a = actors.find(x => x.id === id); if (!a) return;
      const p = ui.pop(t, R1.at + i * 0.15, WISH_AT - 0.2); if (!p) return;
      const [x, y] = scr(a.x + 1, a.y + 19);
      ctx.save(); ctx.globalAlpha = p.alpha;
      text(ctx, `${totalPoints(tn(id))} PTS`, Math.round(x), Math.round(y - 8 + p.dy), { align: 'center', color: P.gold, outline: P.ink });
      ctx.restore();
    });

    // WISHES
    ui.card(ctx, ui.SAFE.cx, 132, [{ s: 'YOU ASKED.', color: P.grey[0] }, { s: '*WISHES GRANTED*', scale: 2 }], { t: ui.pop(t, WISH_AT + 0.1, GRANTS[0].at - 0.3) });
    for (const g of GRANTS) {
      if (t < g.at - 0.1 || t >= g.until) continue;
      const a = actors.find(x => x.id === g.h), w = tn(g.h).wish;
      if (!a) continue;
      const wrap = (s, n) => s.split(' ').reduce((ls, x) => { const l = ls.at(-1); if (l && (l + ' ' + x).length <= n) ls[ls.length - 1] = l + ' ' + x; else ls.push(x); return ls; }, []);
      const asked = t < g.at + GRANT + 0.05;
      if (asked) ui.card(ctx, ui.SAFE.cx, 112, [
        { s: w.anon ? 'A NEW NEIGHBOUR' : `*${g.h}*` },
        ...wrap(`"${w.quote}"`, 14).map(l => ({ s: l, scale: 2 })),
      ], { t: ui.pop(t, g.at, g.at + GRANT + 0.05) });
      else ui.card(ctx, ui.SAFE.cx, 112, [
        { s: 'WISH GRANTED', color: P.grey[0] },
        ...wrap(w.label, 14).map(l => ({ s: `*${l}*`, scale: 2 })),
      ], { t: ui.pop(t, g.at + GRANT + 0.05, g.until - 0.1) });
      burst(ctx, scr(a.x + 4, a.y + 8), t - (g.at + GRANT));
      // the electrician's lights run up the tower
      if (g.h === '@the_king_logesh_18' && t >= g.at + GRANT) {
        const k = Math.min(1, (t - g.at - GRANT) / 0.6), [lx, ly] = scr(TX + WORLD.TW / 2, floorBottom(1) + (S.floors.length * FH + FH) * k);
        burst(ctx, [lx, ly], (t - g.at - GRANT) % 0.3);
      }
    }

    // GAG: two who earned rooms, then the window
    [['@mrslickbert', 0.3], ['@loryjabled', 0.6]].forEach(([id, d]) => {
      const a = actors.find(x => x.id === id); if (!a) return;
      const [x, y] = scr(a.x + 1, a.y + 18);
      ui.tag(ctx, x, y, id, `ROOM EARNED · ${totalPoints(tn(id))} PTS`, { t: ui.pop(t, SHOUT + d, GAG - 0.3) });
    });
    if (t > GAG && t < SEA) {
      const a = actors.find(x => x.id === '@aiman.kun');
      if (a && t < FLY) { const [x, y] = scr(a.x + 1, a.y + 18); ui.tag(ctx, x, y, '@aiman.kun', 'HEATER MANAGER', { t: ui.pop(t, GAG + 0.1, FLY - 0.05) }); }
      const p = actors.find(x => x.id === '@z._.f21');
      if (p && t > FLY + 0.9) { const [x, y] = scr(p.x + 1, p.y + 18); ui.tag(ctx, x, y, 'PIGEON MAN', 'NO PIGEONS', { t: ui.pop(t, FLY + 0.95, SEA - 0.05) }); }
    }

    // SEA
    if (t > SEA + 0.2 && t < ASK - 0.1) {
      const [x, y] = scr(150, waterY(S.water_m) + 4);
      ui.tag(ctx, x, y, `SEA +${S.water_m} M`, `+${T.rise} M TODAY`, { t: ui.pop(t, SEA + 0.25, ASK - 0.15), color: P.white });
    }

    // ASK
    ui.card(ctx, ui.SAFE.cx, 128, [{ s: `*${N.roof}* ON THE ROOF`, scale: 2 }, { s: 'NO ROOMS LEFT', color: P.grey[0] }], { t: ui.pop(t, A1.at, A2.at - 0.1) });
    ui.card(ctx, ui.SAFE.cx, 128, [{ s: 'TAG A FRIEND', scale: 2 }, { s: '*+20 PTS*', scale: 2 }, { s: 'MORE BRICKS = MORE ROOMS', color: P.grey[0] }], { t: ui.pop(t, A2.at, A3.at - 0.1) });
    ui.card(ctx, ui.SAFE.cx, 128, [{ s: `*${MASON}*`, }, { s: 'PROMISED 100', scale: 2 }, { s: `*${100 - 1}* BRICKS TO GO`, scale: 2 }], { t: ui.pop(t, A3.at, END) });
    if (t > ASK + 0.6 && nextPlot) {
      const [x, y] = scr(TX, floorBottom(N.next) + FH - 6);
      ui.tag(ctx, x, y, `FLOOR ${N.next}`, `${PER - S.bricks} BRICKS TO GO`, { t: ui.pop(t, ASK + 0.7, END), ghost: true });
    }

    const c = captionAt(this.captions, tOut);
    if (c) ui.caption(ctx, c.s, { t: c.t });
  },
};

// a burst of sparkles, for half a second
function burst(ctx, [sx, sy], st) {
  if (st < 0 || st >= 0.5) return;
  ctx.save(); ctx.fillStyle = P.gold;
  for (let k = 0; k < 10; k++) { const ang = k / 10 * Math.PI * 2, r = 6 + st * 70; ctx.globalAlpha = 1 - st * 2; ctx.fillRect(Math.round(sx + Math.cos(ang) * r), Math.round(sy + Math.sin(ang) * r * 0.8), 3, 3); }
  ctx.restore();
}

export default EP;
