// Every sprite is a small text grid. A letter is a colour slot, '.' is empty.
// The same grid is reused with different colour maps (palette swaps), so one
// body makes every tenant, and one crate makes every crate.
import { P, LOOKS } from './palette.js';
import { makeCanvas, strHash } from './util.js';

const cache = new Map();
export function sprite(key, grid, map) {
  if (cache.has(key)) return cache.get(key);
  const h = grid.length, w = Math.max(...grid.map(r => r.length));
  const [c, ctx] = makeCanvas(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < grid[y].length; x++) {
    const col = map[grid[y][x]];
    if (col) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); }
  }
  cache.set(key, c);
  return c;
}
export function draw(ctx, spr, x, y, { flip = false, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (flip) { ctx.translate(Math.round(x) + spr.width, Math.round(y)); ctx.scale(-1, 1); ctx.drawImage(spr, 0, 0); }
  else ctx.drawImage(spr, Math.round(x), Math.round(y));
  ctx.restore();
}

// ---------- people (9 × 16) ----------
const HEAD = {
  short: ['...ooo...', '..ohhho..', '.ohhhhho.', '.ohsssho.', '.oseseso.', '.ossssso.', '..ossso..'],
  long: ['...ooo...', '..ohhho..', '.ohhhhho.', 'ohhssshho', 'ohsesesho', 'ohsssssho', 'oh.sss.ho'],
  beanie: ['...ooo...', '..ohhho..', '.ohhhhho.', '.oHHHHHo.', '.oseseso.', '.ossssso.', '..ossso..'],
  bald: ['.........', '...ooo...', '..ossso..', '.ossssso.', '.oseseso.', '.ossssso.', '..ossso..'],
  ears: ['o.......o', 'oHo...oHo', 'ohhhhhhho', '.ohsssho.', '.oseseso.', '.ossssso.', '..ossso..'],
  horns: ['.o.....o.', 'oho...oho', '.ohhhhho.', '.ohhhhho.', '.oseseso.', '.ossssso.', '..ossso..'],
};
const BODY = ['..occco..', '.occCcco.', 'occcCccco', 'osccCccso', '.occCcco.'];
const LEGS = {
  stand: ['.opp.ppo.', '.opp.ppo.', '.okk.kko.', '.ooo.ooo.'],
  walkA: ['.opp.ppo.', 'opp...ppo', 'okk...kko', 'oo.....oo'],
  walkB: ['.opp.ppo.', '..opppo..', '..okkko..', '..ooooo..'],
};
const ARMS_UP = ['s.occco.s', 'socCCCcos', '.occCcco.', '.occCcco.', '.occCcco.']; // climbing / cheering

// A "look" is everything needed to dress the shared body.
export function lookFromHandle(handle) {
  const h = strHash(handle);
  const pick = (arr, salt) => arr[(h >>> salt) % arr.length];
  const [shirt, shirtD] = pick(LOOKS.shirt, 3);
  const [skin, skinD] = pick(LOOKS.skin, 7);
  const [hair, hairD] = pick(LOOKS.hair, 11);
  return { style: pick(LOOKS.hairStyle, 15), skin, skinD, hair, hairD, shirt, shirtD, pants: pick(LOOKS.pants, 19), boots: '#2a2228' };
}
export const FOUNDER_LOOK = { style: 'beanie', skin: '#f0c2a0', skinD: '#c98a68', hair: P.red[1], hairD: P.red[0], shirt: '#e8b04a', shirtD: '#b07a22', pants: '#33405a', boots: '#2a2228' };
export const GHOST_LOOK = { style: 'short', skin: P.ghost, skinD: P.ghost, hair: P.ghost, hairD: P.ghost, shirt: P.ghost, shirtD: P.ghostD, pants: P.ghostD, boots: P.ghostD, ink: P.ghostD };

export function person(look, pose = 'stand') {
  const key = 'p:' + JSON.stringify(look) + pose;
  const legs = LEGS[pose === 'climbA' ? 'walkA' : pose === 'climbB' ? 'walkB' : pose] || LEGS.stand;
  const body = pose.startsWith('climb') || pose === 'cheer' ? ARMS_UP : BODY;
  const grid = [...HEAD[look.style] || HEAD.short, ...body, ...legs];
  const ink = look.ink || P.ink;
  return sprite(key, grid, { o: ink, e: ink, h: look.hair, H: look.hairD, s: look.skin, S: look.skinD, c: look.shirt, C: look.shirtD, p: look.pants, k: look.boots });
}

// ---------- animals ----------
const GULL = {
  up: ['w.........w', 'ww.......ww', '.www...www.', '..wwwwwwwgy', '....ggg....'],
  down: ['...........', '..wwwwwwwgy', '.www.ggg.ww', 'ww.......ww', 'w.........w'],
  stand: ['..ww.', '.wwwy', 'gwww.', 'ggww.', '.y.y.'],
};
export const gull = pose => sprite('gull:' + pose, GULL[pose], { w: P.white, g: P.grey[1], y: P.gold });
export const pigeon = pose => sprite('pigeon:' + pose, GULL[pose], { w: '#9aa3b8', g: '#6d6f8a', y: '#e07a5a' });
export const fin = () => sprite('fin', ['......o.', '.....oo.', '....ogo.', '...oggo.', '..oGggo.', '.oGgggo.', 'oGggggo.', 'oooooooo'], { o: P.ink, g: '#8a95a8', G: '#c3ccd8' });

// ---------- props ----------
const W = { o: P.ink, n: P.wood[0], N: P.wood[1], t: P.wood[2], T: P.wood[3], r: P.red[1], R: P.red[0], w: P.white, G: P.grey[0], g: P.grey[1], y: P.lamp, Y: P.gold, l: P.leaf[1], L: P.leaf[0], b: P.blue[1], B: P.blue[0] };
const PROPS = {
  bed: ['oooo..............', 'oNNo..............', 'oNNooooooooooooooo', 'oNNwwwrrrrrrrrrrro', 'oNNwwrrRrrrRrrrRro', 'oNNooooooooooooooo', 'oNNNNNNNNNNNNNNNNo', 'oo..............oo'],
  stove: ['oooooooo', 'oGGGGGGo', 'oGooooGo', 'oGoyyoGo', 'oGoYyoGo', 'oGooooGo', 'oGGGGGGo', 'oooooooo', 'oo....oo'],
  table: ['oooooooooooooo', 'oTTTTTTTTTTTTo', 'oooooooooooooo', '.on........no.', '.on........no.', '.oo........oo.'],
  crate: ['oooooooo', 'onttttno', 'otnttnto', 'ottnntto', 'otnttnto', 'onttttno', 'oooooooo'],
  barrel: ['.ooooo.', 'otTtTto', 'oGGGGGo', 'otTtTto', 'otTtTto', 'oGGGGGo', 'otTtTto', '.ooooo.'],
  plant: ['.l..l.', 'lLllLl', '.lLLl.', '..lL..', 'oRRRRo', 'oRRRRo', '.oRRo.', '.oooo.'],
  bricks: ['....oooooo..', '....orrRro..', '..oooooooooo', '..orrRrorrRo', 'oooooooooooo', 'orrRrorrRrro', 'oooooooooooo'],
  brick: ['oooo', 'orro', 'oooo'],
  mug: ['ooo.', 'owoo', 'owo.', 'ooo.'],
  boat: ['o..................o', 'onnnnnnnnnnnnnnnnnno', '.otttttttttttttttto.', '..onnnnnnnnnnnnnno..', '...oooooooooooooo...'],
  jars: ['.oo..oo..ooo', 'obbo.oyo.oro', 'obbo.oyo.oro', 'oooo.ooo.ooo'],
  bucket: ['o....o', 'oGGGGo', '.oggo.', '.oooo.'],
  // wishes granted
  heater: ['.oooo.', 'oRRRRo', 'oryryo', 'oRRRRo', 'oryryo', 'oRRRRo', 'oooooo', 'o....o'],
  cat: ['o..o....', 'oyoyo..o', 'oGGGo..o', '.oGGGooo', '.oGGGGGo', '.oo..oo.'],
  shield: ['oooooo', 'obbYbo', 'obYYbo', 'oYYYYo', 'obYYbo', '.obbo.', '..oo..'],
  rat: ['.oo.....', 'oggo....', 'oggggoo.', 'oyggggo.', '.oooooRR'],
  book: ['oooooo', 'obbwbo', 'obbwbo', 'obbwbo', 'oooooo'],
  rod: ['......o', '.....o.', '....o.w', '...o..w', '..o...w', '.o....y', 'o......'],
  wrench: ['o.o', 'ooo', '.o.', '.o.', '.o.'],
  glorbus: ['..Y.....', '..o.....', 'o..o....', 'oyoyo..o', 'olllo..o', '.olllooo', '.olllllo', '.oo..oo.'],
  alienbaby: ['.o.o.....', '.lll.....', 'lylyl..G.', '.lll...G.', '.l.l..GGG'],
  reactor: ['.ooooo.', 'oLlLlLo', 'oyyyyyo', 'oLoyoLo', 'oLyoyLo', 'oyyyyyo', 'oLlLlLo', '.ooooo.'],
  cooler: ['oooooooo', 'oGGGGGGo', 'oooooooo', 'owlwwrwo', 'owLwwRwo', 'owwwwwwo', 'oooooooo'],
  cats2: ['o..o.........o..o....', 'oyoyo..o.....oyoyo..o', 'oGGGo..o.....oYYYo..o', '.oGGGooo......oYYYooo', '.oGGGGGo......oYYYYYo', '.oo..oo.......oo..oo.'],
  filter: ['.ooooo..', 'oGGGGGo.', 'obbbbboo', 'obBbbbGo', 'obbbbboo', 'obbBbbo.', 'oGGGGGo.', '.ooooo..'],
};
export const prop = name => sprite('prop:' + name, PROPS[name], W);

// a wish someone was granted, carried with them (see render.js)
export const WISH_LOOK = {
  catboy: look => ({ ...look, style: 'ears' }),
  monster: look => ({ ...look, style: 'horns', skin: '#7ab85a', skinD: '#4f8a3a', hair: '#3f6e2e', hairD: '#2a4a1e', shirt: '#5a9a48', shirtD: '#3f6e2e' }),
};
export const WISH_PROP = {        // prop, x offset from the person, lift for the person
  heater: { prop: 'heater', dx: 7 },
  cat: { prop: 'cat', dx: -11, pet: true },
  shield: { prop: 'shield', dx: 4, hand: true },
  filter: { prop: 'filter', dx: 7 },
  crate: { prop: 'crate', dx: -4, lift: 7, under: true },
  catboy: { prop: 'cats2', dx: -24, pet: true },
  glorbus: { prop: 'glorbus', dx: -11, pet: true },
  alienbaby: { prop: 'alienbaby', dx: 7, pet: true },
  bricks: { prop: 'bricks', dx: 7 },
  reactor: { prop: 'reactor', dx: 7, glow: '#7dff6a' },
  cooler: { prop: 'cooler', dx: 7 },
  rat: { prop: 'rat', dx: 3, hand: true },
  book: { prop: 'book', dx: 4, hand: true },
  rod: { prop: 'rod', dx: 5, hand: true, up: 4 },
  radio: { prop: 'wrench', dx: 6, hand: true },
  bed: { prop: 'bed', bed: true },
};
