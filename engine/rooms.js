// Room personality: what each job brings into a floor, all drawn from text
// grids like every other sprite. roomPlan() decides what goes where;
// the renderer paints the plan once (static) and animates the few moving
// bits every frame (oven fire, radio light, fish, notes, steam, heartbeat).
import { P } from './palette.js';
import { WORLD as Wd } from './world.js';
import { floorTheme } from './themes.js';
import { sprite, prop } from './sprites.js';
import { hash, h2 } from './util.js';

const { H, IX, IW, FH, SLAB, TX, TW, WALL } = Wd;
const cy = wy => H - wy;

const C = {
  o: P.ink, z: '#2a2228', n: P.wood[0], N: P.wood[1], t: P.wood[2], T: P.wood[3],
  R: P.red[0], r: P.red[1], e: P.red[2], w: P.white, k: P.paper, K: P.paperD,
  G: P.grey[0], g: P.grey[1], y: P.lamp, Y: P.gold, D: P.goldD,
  L: P.leaf[0], l: P.leaf[1], m: P.leaf[2], B: P.blue[0], b: P.blue[1], s: P.sea[0], S: P.sea[1],
  p: '#c94f6d', q: '#8a2f48', v: '#8a6ac0', V: '#5a4490', x: P.stone[1], c: P.stone[2],
};

// ---------- the grids ----------
const G = {
  // bakery
  oven: ['....oooooo....', '...oRRrRRRo...', '..oRrRRrRRRo..', '.oRRRRRRrRRRo.', '.oRrRooooRRRo.', 'oRRRoyyyyoRrRo', 'oRRoyYeyYyoRRo', 'oRRoeyYeyeoRRo', 'oRRooooooooRRo', 'oxxxxxxxxxxxxo', 'oxccxccxccxcxo', 'oxxxxxxxxxxxxo', 'oxcxccxccxccxo', 'oooooooooooooo'],
  sacks: ['..o..o..', '.okkkko.', 'okkkkkko', 'okKkkkko', 'okkKKkko', 'okkkkkko', 'okkkkKko', '.okkkko.', '..oooo..'],
  loaves: ['.ooo..oooo..oo', 'oDYYo.oDYYYooY', 'oDDDo.oDDDDooD', 'TTTTTTTTTTTTTT', '.N..........N.'],
  // kitchen
  range: ['...oooooo...', '..oGGGGGGo..', '..oGggggGo..', '..oGGGGGGo..', 'oooooooooooo', 'oGGGGGGGGGGo', 'oGooooooooGo', 'oGoyyyeyyoGo', 'oGoeyyyyeoGo', 'oGooooooooGo', 'oGGGGGGGGGGo', 'oooooooooooo', 'oo........oo'],
  basket: ['..r.m.r.', '.rrmmrrr', 'oooooooo', 'onttttno', 'otnttnto', 'onttttno', 'oooooooo'],
  pans: ['nnnnnnnnnnnn', '.o...o....o.', '.o...o....o.', 'ooo.ooo..ooo', 'oGo.oDo.oGGGo', 'oGo.oDo.oGGGo', 'ooo.ooo..ooo.'],
  // radio
  radioDesk: ['.......o........', '.......o........', '..oooooooooooo..', '..oGGGGGGGGGGo..', '..oGbbGrGgGyGo..', '..oGbbGGGGGGGo..', '..oGGGGoGoGoGo..', '..oooooooooooo..', 'oooooooooooooooo', 'oTTTTTTTTTTTTTTo', 'oooooooooooooooo', '.on..........no.', '.on..........no.', '.oo..........oo.'],
  mic: ['.ooo.', 'oGgGo', 'oGGGo', '.ooo.', '..o..', '..o..', '..o..', '..o..', '..o..', '..o..', '.ooo.', 'ooooo'],
  waves: ['oooooooooooo', 'okkkkkkkkkko', 'okkbkkkkbkko', 'okbkbkkbkbko', 'obkkkbbkkkbo', 'okkkkkkkkkko', 'okRRRkkkkkko', 'okkkkkkkkkko', 'oooooooooooo'],
  // music
  speaker: ['oooooooo', 'ozzzzzzo', 'ozzoozzo', 'ozoggozo', 'ozzoozzo', 'ozzzzzzo', 'ozzoozzo', 'ozoggozo', 'ozoggozo', 'ozzoozzo', 'ozzzzzzo', 'oooooooo'],
  decks: ['oooooooooooooooooo', 'ozzzzzzzzzzzzzzzzo', 'ozooozzVzzzooozzVo', 'ozopozzzzzzopozzzo', 'ozooozzVzzzooozzVo', 'oooooooooooooooooo', 'oo..............oo', 'oo..............oo', 'oo..............oo', 'oo..............oo', 'oooo..........oooo'],
  guitar: ['..o..', '.ogo.', '..o..', '..o..', '..n..', '..n..', '.oto.', 'otTto', 'otoTo', 'otTto', '.ooo.'],
  poster: ['oooooooooo', 'opppppvvpo', 'oppvvpppvo', 'opvYYvpppo', 'oppYYppvpo', 'opppppvppo', 'okkkkkkkko', 'okzkzzkzko', 'oooooooooo'],
  // fishery
  fishBarrel: ['..g.s....', '.ogsgo.s.', '.ooooooo.', 'otTtTtTto', 'oGGGGGGGo', 'otTtTtTto', 'otTtTtTto', 'oGGGGGGGo', 'otTtTtTto', '.ooooooo.'],
  netPile: ['...o.o.o....', '..ogogogo...', '.ogogogogo..', 'ogogogogogo.', 'ooooooooooo.'],
  fishLine: ['nnnnnnnnnnnnnn', '.o...o....o...', '.o...o....o...', 'oso.ogo..oSo..', 'oSo.ogo..oso..', 'oso.ogo..oSo..', '.o...o....o...', 'o.o.o.o..o.o..'],
  // dock
  anchor: ['.....oo.....', '....oggo....', '.....oo.....', '...oooooo...', '.....og.....', '.....og.....', '.....og.....', 'o....og....o', 'og...og...go', '.og..og..go.', '..ogggggggo.', '...ooooooo..'],
  rope: ['..ooooo..', '.otTtTto.', 'otToooTto', '.otTtTto.', '..ooooo..'],
  ring: ['...oooo...', '..owwrro..', '.owoooowo.', 'orwo..owwo', 'orro..orro', 'owwo..owro', '.owoooowo.', '..orrwwo..', '...oooo...'],
  // clinic
  medCab: ['oooooooooo', 'owwwwwwwwo', 'owwwrrwwwo', 'owwrrrrwwo', 'owwwrrwwwo', 'owwwwwwwwo', 'oooooooooo', 'owwwwwwwwo', 'owgggggggo', 'owwwwwwwwo', 'owgggggggo', 'owwwwwwwwo', 'oooooooooo', 'oo......oo'],
  monitor: ['oooooooo', 'ozzzzzzo', 'ozzzzzzo', 'ozzzzzzo', 'oooooooo', '...oo...', '...oo...', '...oo...', '...oo...', '..oooo..', '.oo..oo.', '.o....o.'],
  cross: ['ooooooooo', 'owwwwwwwo', 'owwwrwwwo', 'owwrrrwwo', 'owrrrrrwo', 'owwrrrwwo', 'owwwrwwwo', 'owwwwwwwo', 'ooooooooo'],
  cot: ['ooooooooooooooooo', 'owwkkkkkkkkkkkkko', 'oooooooooooooooo', '.oG..........Go.', '.oG..........Go.', '.oo..........oo.'],
  // lookout
  telescope: ['...........oo.', '.........ooggo', '.......oogggo.', '.....oogggoo..', '...oogggoo....', '..oGggoo......', '..oGGo........', '...oo.........', '...oo.........', '...oo.........', '..o..o........', '.o....o.......', 'o......o......'],
  binoculars: ['.oo..oo.', 'oGgooGgo', 'oGGooGGo', '.oo..oo.', 'oooooooo', 'oTTTTTTo', '.o....o.', '.o....o.'],
  seaChart: ['oooooooooooo', 'okKkkkbbbkko', 'okkbbkbbkkko', 'okbbbkkkKkko', 'okkkkkRkkkko', 'okKkkRkRkbko', 'okkkkkRkkbbo', 'okkbkkkkkkko', 'oooooooooooo'],
  // dive
  tank: ['oooooooooooooo', 'obbbbbbbbbbbbo', 'obsbbbbbbbbbbo', 'obbbbbbbbbsbbo', 'obbbbbbbbbbbbo', 'obbmbbbbbbbbbo', 'oblmbbbblbbbbo', 'oyyyyyyyyyyyyo', 'oooooooooooooo', '.oNo......oNo.', '.oNo......oNo.', '.oNo......oNo.', '.ooo......ooo.'],
  airTanks: ['.oo..oo.', 'oGGooGGo', 'oYYooYYo', 'oYDooYDo', 'oYDooYDo', 'oYDooYDo', 'oYDooYDo', 'oYDooYDo', 'oYDooYDo', '.oo..oo.'],
  helmet: ['...oooo...', '..oYYYYo..', '.oYDDDDYo.', 'oYDobbDDYo', 'oYDobsoDYo', 'oYDoooDDYo', '.oYDDDDYo.', '..oYYYYo..', '.oooooooo.', '.oGGGGGGo.'],
  // tailor
  dummy: ['...ooo...', '..oKKKo..', '...oKo...', '.ooooooo.', 'opppqpppo', 'opppqpppo', '.oppqppo.', '.oppqppo.', '.opppppo.', '..ooooo..', '....o....', '....o....', '..ooooo..'],
  rolls: ['..ooo.ooo..', '.oppooobbo.', '.oppqoobBo.', '..ooooooo..', '.ooYYYYYoo.', '.oYYYYYYYo.', '..ooooooo..'],
  spools: ['nnn..nnn..nnn', 'rrr..bbb..YYY', 'rRr..bBb..YDY', 'nnn..nnn..nnn', 'TTTTTTTTTTTTT', '.N.........N.'],
  // school
  desk: ['.........r..', '........oro.', 'oooooooooooo', 'oTTTTTTTTTTo', 'oooooooooooo', '.on......no.', '.on......no.', '.oo......oo.'],
  globe: ['.oooo.', 'obblbo', 'oblllo', 'obbblo', '.oooo.', '..oo..', '..oo..', '.oooo.'],
  board: ['oooooooooooooo', 'onLLLLLLLLLLno', 'onLwLwwLLLLLno', 'onLLLLLLwwLLno', 'onLwwLwLLLLLno', 'onLLLLLLLwLwno', 'onLLLLLLLLLLno', 'onnnnnnnnnnnno', 'oooooooooooooo'],
  // workshop
  toolbox: ['....oooo....', '....o..o....', 'oooooooooooo', 'orrrrrrrrrro', 'oRRRRRRRRRRo', 'orrrrGGrrrro', 'orrrrrrrrrro', 'oRRRRRRRRRRo', 'oooooooooooo'],
  tyre: ['..ooooo..', '.ozzzzzo.', 'ozzoooozo', 'ozoGGGozo', 'ozoGgGozo', 'ozoGGGozo', 'ozzoooozo', '.ozzzzzo.', '..ooooo..'],
  pegboard: ['oooooooooooo', 'oKKKKKKKKKKo', 'oKGKKKnKKGKo', 'oGGGKKnKKGKo', 'oKGKKnnnKGKo', 'oKGKKKgKKGKo', 'oKGKKKgKKGGo', 'oKGKKKgKKGKo', 'oKKKKKKKKKKo', 'oooooooooooo'],
  // garden
  planter: ['.m..l...m.l..m..', 'lml.mlm.lml.mlm.', '.l...l...l...l..', '.L...L...L...L..', 'oooooooooooooooo', 'otnttnttnttnttno', 'otttttttttttttto', '.oooooooooooooo.'],
  hanging: ['....o....', '....o....', '...ooo...', '.ooooooo.', '.oRRRRRo.', '..oRRRo..', '.lLooolm.', '.l.....l.', '.m.....L.', '.l.....l.', '.......m.'],
  // library
  bookcase: ['oooooooooooooo', 'onnnnnnnnnnnno', 'onrbbYvrrbYbno', 'onrbbYvrrbYbno', 'onrbbYvrrbYbno', 'onnnnnnnnnnnno', 'onYvrrbbYvo.no', 'onYvrrbbYvo.no', 'onYvrrbbYvoono', 'onnnnnnnnnnnno', 'onbrYYvbrrYvno', 'onbrYYvbrrYvno', 'onnnnnnnnnnnno', 'oooooooooooooo'],
  books: ['.oooooooo.', '.obbbbbbo.', 'oooooooooo', 'orrrrrrrro', 'oooooooooo', '..oooooooo', '..oYYYYYYo', '.ooooooooo', '.ovvvvvvvo', '.ooooooooo'],
  shelf: ['.r.bY..v.b..', '.rbbY.rv.bY.', '.rbbYvrv.bY.', '.rbbYvrvobY.', 'TTTTTTTTTTTT', '.N........N.'],
  // studio
  easel: ['....oo.....', '.ooooooooo.', '.okkkkkkko.', '.okbbkkYko.', '.okbbpkkko.', '.okkpplkko.', '.okkkllkko.', '.ooooooooo.', '..o..o..o..', '..o..o..o..', '.o...o...o.', '.o...o...o.', 'o....o....o'],
  pots: ['.......o....', '.......o....', 'ooo.oooo....', 'orr.obbo.ooo', 'oRr.oBbo.oYo', 'ooo.oooo.ooo'],
  painting: ['oooooooooooo', 'oDDDDDDDDDDo', 'oDbbbbbbbbDo', 'oDbbYbbbbbDo', 'oDbbbbbllbDo', 'oDmllmlLLlDo', 'oDLLLLLLLLDo', 'oDDDDDDDDDDo', 'oooooooooooo'],
  // woodshop
  bench: ['.....oo.........', '....oggoooooo...', 'oooooooooooooooo', 'oTTTTTTTTTTTTTTo', 'oNNNNNNNNNNNNNNo', 'oooooooooooooooo', '.on.........no..', '.onooooooooono..', '.on.........no..', '.oo.........oo..'],
  planks: ['oooooooooooo', 'oTTTTTTTTTTo', 'otttttttttto', 'oooooooooooo'],
  saw: ['nnnnnnnnnnnn', '.o.......n..', 'oggggggo.n..', 'ogggggggonn.', 'o.g.g.g.onn.', '.........n..', '.........n..'],
  // market
  counter: ['.r.r.y.m.l.Y.r.y.', 'orrryyymmlllYYrryo', 'oooooooooooooooooo', 'oTTTTTTTTTTTTTTTTo', 'onnnnnnnnnnnnnnnno', 'onkkkkkkkkkkkkkkno', 'onkrrkkrrkkrrkkkno', 'onnnnnnnnnnnnnnnno', 'oooooooooooooooooo'],
  fruit: ['.rem.yYr', 'remmyyYr', 'oooooooo', 'onttttno', 'otnttnto', 'onttttno', 'oooooooo'],
  bunting: ['oooooooooooooo', '.rr.ww.rr.ww..', '.rr.ww.rr.ww..', '..r..w..r..w..'],
  // personal things for jobs without a kit
  armchair: ['..oooooo..', '..oppppo..', '..oppppo..', 'oooooooooo', 'oqoppppoqo', 'oqooooooqo', 'oqqqqqqqqo', '.o......o.'],
  photo: ['oooooooo', 'okkkkkko', 'okbbbbko', 'okbhbbko', 'okbbbbko', 'okkkkkko', 'oooooooo'],
  rug: ['.oooooooooooo.', 'orerererererero', '.oooooooooooo.'],
  // empty floor
  sheet: ['....ooooo...', '..oowwwwwoo.', '.owwwwgwwwwo', 'owwwgwwwwwwo', 'owwwwwwwgwwo', 'owgwwwwwwwwo', 'owwwwwwwwwwo', 'oooooooooooo'],
};
C.h = '#f0c2a0';
export const roomSprite = name => sprite('room:' + name, G[name], C);

// what each kit brings: main (floor, ≤16 wide), small (floor, ≤12 tall: it
// sits under the window), wall (hung on the wall), extra (third slot when the
// whole floor is that place), and the moving bits.
const K = {
  bakery:   { main: 'oven', small: 'sacks', wall: 'loaves', extra: 'counter', paper: 'tiles', light: '#ffb45a', out: 'chimney', bits: ['sacks', 'basket'], top: 'herbs' },
  kitchen:  { main: 'range', small: 'basket', wall: 'pans', extra: 'basket', paper: 'tiles', out: 'chimney', bits: ['basket', 'sacks'], top: 'herbs' },
  radio:    { main: 'radioDesk', small: 'mic', wall: 'waves', extra: 'speaker', paper: 'planks', out: 'mast', bits: ['crate', 'mic'], top: 'cables' },
  music:    { main: 'decks', small: 'guitar', wall: 'poster', extra: 'speaker', paper: 'night', light: '#ff7ad9', bits: ['guitar', 'speaker'], top: 'disco' },
  fishery:  { main: 'fishBarrel', small: 'netPile', wall: 'fishLine', extra: 'fishBarrel', paper: 'planks', out: 'nets', bits: ['bucket', 'barrel'], top: 'net' },
  dock:     { main: 'anchor', small: 'rope', wall: 'ring', extra: 'rope', paper: 'planks', out: 'nets', bits: ['barrel', 'rope'], top: 'flags' },
  clinic:   { main: 'medCab', small: 'monitor', wall: 'cross', extra: 'cot', paper: 'tiles', light: '#d8f4ff', bits: ['plant', 'monitor'], top: 'curtain' },
  lookout:  { main: 'telescope', small: 'binoculars', wall: 'seaChart', extra: 'desk', paper: 'plaster', out: 'balcony', bits: ['globe', 'binoculars'], top: 'lanterns' },
  dive:     { main: 'tank', small: 'airTanks', wall: 'helmet', extra: 'airTanks', paper: 'plaster', light: '#9fe8ff', bits: ['bucket', 'airTanks'], top: 'net' },
  tailor:   { main: 'dummy', small: 'rolls', wall: 'spools', extra: 'dummy', paper: 'stripes', bits: ['rolls', 'crate'], top: 'laundry' },
  school:   { main: 'desk', small: 'globe', wall: 'board', extra: 'desk', paper: 'plaster', bits: ['books', 'globe'], top: 'chain' },
  workshop: { main: 'toolbox', small: 'tyre', wall: 'pegboard', extra: 'bench', paper: 'brick', bits: ['tyre', 'barrel'], top: 'hoist' },
  garden:   { main: 'planter', small: 'plant', wall: 'hanging', extra: 'planter', paper: 'green', out: 'boxes', bits: ['plant', 'bucket'], top: 'vines' },
  library:  { main: 'bookcase', small: 'books', wall: 'shelf', extra: 'armchair', paper: 'planks', bits: ['books', 'plant'], top: 'chain' },
  studio:   { main: 'easel', small: 'pots', wall: 'painting', extra: 'easel', paper: 'plaster', bits: ['pots', 'crate'], top: 'frames' },
  woodshop: { main: 'bench', small: 'planks', wall: 'saw', extra: 'planks', paper: 'planks', bits: ['crate', 'barrel'], top: 'hoist' },
  market:   { main: 'counter', small: 'fruit', wall: 'bunting', extra: 'fruit', paper: 'stripes', out: 'awning', bits: ['crate', 'fruit'], top: 'bunting' },
};
// animated spots, in sprite pixels from the sprite's top-left
const ANIM = {
  oven: [{ type: 'fire', dx: 5, dy: 5, w: 4, h: 3 }],
  range: [{ type: 'steam', dx: 6, dy: -1 }, { type: 'fire', dx: 3, dy: 7, w: 6, h: 2 }],
  radioDesk: [{ type: 'blink', dx: 7, dy: 4 }, { type: 'blink2', dx: 9, dy: 4 }],
  monitor: [{ type: 'beat', dx: 1, dy: 1, w: 6, h: 3 }],
  tank: [{ type: 'fish', dx: 1, dy: 1, w: 12, h: 6 }],
  speaker: [{ type: 'notes', dx: 3, dy: -2 }],
  decks: [{ type: 'spin', dx: 3, dy: 3 }, { type: 'spin', dx: 12, dy: 3 }],
};

const PERSONAL = [['armchair', 'photo'], ['rug', 'photo'], ['armchair', 'painting'], ['books', 'photo']];
const spr = name => (G[name] ? roomSprite(name) : prop(name));

// The plan for one floor, in world-canvas pixels.
export function roomPlan(floor, state) {
  const theme = floorTheme(floor, state.tenants);
  const wyFloor = Wd.ROCK_TOP + (floor.n - 1) * FH + SLAB;
  const plan = { theme, paper: 'brick', items: [], anims: [], light: null, out: null, sign: null, wyFloor };
  if (theme.key === 'home') return plan;
  const put = (name, x, onWall = false) => {
    if (!name) return;
    const s = spr(name);
    const px = Math.round(IX + x), py = onWall ? cy(wyFloor + 17) - s.height + 1 : cy(wyFloor) - s.height + 1;
    plan.items.push({ name, x: px, y: py });
    for (const a of ANIM[name] || []) plan.anims.push({ ...a, x: px + a.dx, y: py + a.dy, seed: floor.n * 7 + plan.anims.length });
  };
  const centreSmall = name => 37 - Math.floor(spr(name).width / 2);
  if (theme.themed) {
    const k = K[theme.key];
    plan.paper = k.paper; plan.light = k.light || null; plan.out = k.out || null; plan.sign = theme.name;
    plan.top = k.top;
    if (k.top === 'disco') plan.anims.push({ type: 'disco', x: IX + 52, y: cy(wyFloor + 30), seed: floor.n });
    put(k.main, 2); put(k.bits[0], Math.max(18, 30 - spr(k.bits[0]).width)); put(k.small, centreSmall(k.small));
    put(k.extra, 50 + Math.max(0, 16 - spr(k.extra).width)); put(k.bits[1], 77 - spr(k.bits[1]).width);
    put(k.wall, 3, true); put(k.wall, 58, true);
    return plan;
  }
  if (theme.key === 'vacant') {
    plan.paper = 'plaster';
    put('sheet', 3); put('crate', centreSmall('crate')); put('sheet', 54);
    plan.sign = null; plan.forRent = true;
    return plan;
  }
  // mixed: one corner per resident
  const papers = ['brick', 'plaster', 'stripes', 'planks'];
  plan.paper = papers[Math.floor(h2(floor.n, 5) * papers.length)];
  const slot = (i, kit) => {
    const id = floor.tenants[i];
    const k = kit ? K[kit] : null;
    const mine = PERSONAL[Math.floor(hash((id || '').length * 13 + floor.n) * PERSONAL.length)];
    if (i === 0) { put(k ? k.main : mine[0], 2); put(k ? k.wall : mine[1], 3, true); }
    if (i === 1) { const s = k ? k.small : 'plant'; put(s, centreSmall(s)); }
    if (i === 2) { const m = k ? k.main : mine[0]; put(m, 52 + Math.max(0, 16 - spr(m).width)); put(k ? k.wall : mine[1], 60, true); }
  };
  theme.kits.forEach((kit, i) => slot(i, kit));
  if (floor.tenants.length === 1) put('crate', 60); // half-unpacked
  return plan;
}

// ---------- wall coverings ----------
export function paintPaper(ctx, plan, x, y, w, h, bricks) {
  const seed = plan.wyFloor;
  switch (plan.paper) {
    case 'plaster': {
      ctx.fillStyle = '#4a3c44'; ctx.fillRect(x, y, w, h);
      for (let i = 0; i < 40; i++) { ctx.fillStyle = hash(seed + i) > 0.5 ? '#54444c' : '#40343b'; ctx.fillRect(x + Math.floor(hash(seed + i * 3) * w), y + Math.floor(hash(seed + i * 5) * h), 2, 1); }
      ctx.fillStyle = '#2c2430'; ctx.fillRect(x, y + h - 3, w, 3); // skirting
      break;
    }
    case 'stripes': {
      const cols = [['#3e3448', '#463a52'], ['#3a3a34', '#44443a'], ['#40303a', '#4c3843']][Math.floor(hash(seed) * 3)];
      for (let i = 0; i < w; i++) { ctx.fillStyle = cols[Math.floor(i / 3) & 1]; ctx.fillRect(x + i, y, 1, h); }
      ctx.fillStyle = '#2c2430'; ctx.fillRect(x, y + h - 3, w, 3);
      break;
    }
    case 'planks': {
      for (let i = 0; i < w; i += 7) { ctx.fillStyle = h2(seed, i) > 0.5 ? '#4f3426' : '#46301f'; ctx.fillRect(x + i, y, 7, h); ctx.fillStyle = '#2e1d15'; ctx.fillRect(x + i, y, 1, h); }
      break;
    }
    case 'tiles': {
      bricks(ctx, x, y, w, h, seed, P.wall, P.mortar, 8, 4);
      const th = 14;
      ctx.fillStyle = '#b9b0a2'; ctx.fillRect(x, y + h - th, w, th);
      ctx.fillStyle = '#d8d0c2'; for (let i = 0; i < w; i += 5) for (let j = 0; j < th; j += 5) ctx.fillRect(x + i + 1, y + h - th + j + 1, 3, 3);
      ctx.fillStyle = '#6a6058'; ctx.fillRect(x, y + h - th - 1, w, 1);
      break;
    }
    case 'green': {
      ctx.fillStyle = '#2a3a30'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#34483a'; for (let i = 0; i < w; i += 8) ctx.fillRect(x + i, y, 1, h); for (let j = 0; j < h; j += 8) ctx.fillRect(x, y + j, w, 1);
      break;
    }
    case 'night': {
      ctx.fillStyle = '#241c36'; ctx.fillRect(x, y, w, h);
      for (let i = 0; i < 16; i++) { ctx.fillStyle = ['#ff7ad9', '#7ad9ff', '#ffd36b'][i % 3]; ctx.fillRect(x + Math.floor(hash(seed + i) * w), y + Math.floor(hash(seed + i * 9) * (h - 6)), 1, 1); }
      break;
    }
    default: bricks(ctx, x, y, w, h, seed, P.wall, P.mortar, 8, 4);
  }
}

// ---------- static paint ----------
export function paintRoom(ctx, plan) {
  if (plan.top) paintTop(ctx, plan);
  for (const it of plan.items) ctx.drawImage(spr(it.name), it.x, it.y);
  if (plan.forRent) { // a little paper sign taped to the wall
    const x = IX + 50, y = cy(plan.wyFloor + 28);
    ctx.fillStyle = P.ink; ctx.fillRect(x - 1, y - 1, 15, 10); ctx.fillStyle = P.paper; ctx.fillRect(x, y, 13, 8);
    ctx.fillStyle = P.red[1]; for (const [a, b] of [[2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [2, 5], [4, 5], [6, 5]]) ctx.fillRect(x + a, y + b, 1, 1);
  }
}

// under the ceiling: what hangs from it says the most from far away
function paintTop(ctx, plan) {
  const y0 = cy(plan.wyFloor + 33), x0 = IX + 24, x1 = IX + IW - 12; // clear of the lamp and the ladder
  const px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
  const line = (c = P.ink) => { ctx.fillStyle = c; ctx.fillRect(x0, y0, x1 - x0, 1); };
  switch (plan.top) {
    case 'bunting': line(); for (let x = x0; x < x1 - 3; x += 5) { const c = [P.red[1], P.white, P.lamp, P.blue[1]][(x / 5) & 3]; ctx.fillStyle = c; ctx.fillRect(x + 1, y0 + 1, 3, 2); px(x + 2, y0 + 3, c); } break;
    case 'flags': line(); for (let x = x0; x < x1 - 4; x += 6) { const [a, b] = [[P.red[1], P.lamp], [P.blue[1], P.white], [P.lamp, P.blue[0]], [P.white, P.red[1]]][(x / 6) & 3]; ctx.fillStyle = a; ctx.fillRect(x + 1, y0 + 1, 4, 4); ctx.fillStyle = b; ctx.fillRect(x + 1, y0 + 1, 2, 2); ctx.fillRect(x + 3, y0 + 3, 2, 2); } break;
    case 'herbs': line(P.wood[0]); for (let x = x0 + 2; x < x1; x += 7) { px(x, y0 + 1, P.ink); const c = (x / 7) & 1 ? P.leaf[1] : P.white; ctx.fillStyle = c; ctx.fillRect(x - 1, y0 + 2, 3, 3); px(x, y0 + 5, c); } break;
    case 'cables': for (let x = x0; x < x1; x++) { const sag = Math.round(Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * 3); px(x, y0 + sag, P.ink); px(x, y0 + 1 + Math.round(sag * 0.5), P.red[0]); } break;
    case 'disco': { const cx0 = IX + 52; ctx.fillStyle = P.ink; ctx.fillRect(cx0, y0 - 2, 1, 3); ctx.fillStyle = P.grey[1]; ctx.fillRect(cx0 - 2, y0 + 1, 5, 5); ctx.fillStyle = P.white; ctx.fillRect(cx0 - 1, y0 + 2, 1, 1); ctx.fillRect(cx0 + 1, y0 + 4, 1, 1); ctx.fillStyle = P.grey[0]; ctx.fillRect(cx0 - 2, y0 + 5, 5, 1); break; }
    case 'net': for (let x = x0; x < x1; x++) for (let j = 0; j < 4; j++) { const sag = Math.round(Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * 2); if ((x + j) % 3 === 0) px(x, y0 + j + sag, P.grey[1]); } px(x0 + 20, y0 + 5, P.sea[0]); px(x0 + 21, y0 + 5, P.sea[0]); px(x0 + 34, y0 + 5, P.lamp); break;
    case 'curtain': line(P.grey[1]); ctx.fillStyle = '#9fd0c8'; ctx.fillRect(IX + 58, y0 + 1, 16, 14); ctx.fillStyle = '#6aa89e'; for (let x = IX + 59; x < IX + 74; x += 3) ctx.fillRect(x, y0 + 1, 1, 14); break;
    case 'lanterns': line(P.wood[0]); for (const x of [x0 + 4, x0 + 26, x0 + 40]) { px(x + 1, y0 + 1, P.ink); ctx.fillStyle = P.ink; ctx.fillRect(x, y0 + 2, 3, 4); px(x + 1, y0 + 3, P.lamp); px(x + 1, y0 + 4, P.lampHi); } break;
    case 'laundry': line(P.grey[1]); for (const [x, c, h] of [[x0 + 2, P.blue[1], 7], [x0 + 12, '#c94f6d', 5], [x0 + 22, P.white, 8], [x0 + 32, '#8a6ac0', 6], [x0 + 42, P.lamp, 5]]) { ctx.fillStyle = c; ctx.fillRect(x, y0 + 1, 6, h); ctx.fillStyle = P.ink; ctx.fillRect(x + 1, y0, 1, 2); ctx.fillRect(x + 4, y0, 1, 2); } break;
    case 'chain': for (let x = x0; x < x1; x += 2) { const sag = Math.round(Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * 3); ctx.fillStyle = [P.red[1], P.lamp, P.blue[1], P.leaf[1]][(x / 2) & 3]; ctx.fillRect(x, y0 + sag, 2, 2); } break;
    case 'hoist': { const hx = IX + 56; ctx.fillStyle = P.grey[0]; ctx.fillRect(x0, y0, x1 - x0, 2); for (let j = 2; j < 12; j += 2) px(hx, y0 + j, P.grey[1]); ctx.fillStyle = P.ink; ctx.fillRect(hx - 2, y0 + 12, 5, 3); px(hx, y0 + 15, P.grey[1]); break; }
    case 'vines': for (let x = IX + 2; x < x1; x += 3) { const len = 2 + Math.floor(h2(x, plan.wyFloor) * 9); for (let j = 0; j < len; j++) px(x + (j & 1), y0 + j, j % 3 ? P.leaf[1] : P.leaf[2]); } break;
    case 'frames': for (const [x, c] of [[x0 + 2, P.blue[1]], [x0 + 12, P.red[1]], [x0 + 22, P.leaf[1]], [x0 + 34, P.lamp]]) { ctx.fillStyle = P.goldD; ctx.fillRect(x, y0, 7, 6); ctx.fillStyle = c; ctx.fillRect(x + 1, y0 + 1, 5, 4); } break;
  }
}

// things outside the walls (front layer): sign, chimney, mast, nets...
export function paintOutside(ctx, plan, text) {
  const L = TX - TW / 2, R = TX + TW / 2, wy = plan.wyFloor;
  if (plan.sign) { // hanging sign off the right wall
    const tw = Math.max(20, measureSign(plan.sign)), x = R + 3, y = cy(wy + 26);
    ctx.fillStyle = P.wood[0]; ctx.fillRect(R, y - 3, tw + 6, 2);
    ctx.fillStyle = P.ink; ctx.fillRect(x + 1, y - 1, 1, 2); ctx.fillRect(x + tw, y - 1, 1, 2);
    ctx.fillStyle = P.ink; ctx.fillRect(x - 1, y + 1, tw + 4, 11);
    ctx.fillStyle = P.wood[1]; ctx.fillRect(x, y + 2, tw + 2, 9);
    text(ctx, plan.sign, x + 1 + Math.floor((tw + 1) / 2), y + 3, { align: 'center', color: P.lampHi });
  }
  switch (plan.out) {
    case 'chimney': { // a pipe up the left wall
      ctx.fillStyle = P.ink; ctx.fillRect(L - 5, cy(wy + FH + 4), 4, FH - 6);
      ctx.fillStyle = P.grey[0]; ctx.fillRect(L - 4, cy(wy + FH + 4), 2, FH - 6);
      ctx.fillStyle = P.ink; ctx.fillRect(L - 6, cy(wy + FH + 5), 6, 2);
      break;
    }
    case 'mast': {
      ctx.fillStyle = P.grey[0]; ctx.fillRect(L - 3, cy(wy + FH + 14), 1, 26);
      ctx.fillRect(L - 6, cy(wy + FH + 8), 7, 1); ctx.fillRect(L - 5, cy(wy + FH + 3), 5, 1);
      ctx.fillStyle = P.ink; ctx.fillRect(L - 3, cy(wy + 12), 3, 1);
      break;
    }
    case 'nets': {
      for (let i = 0; i < 14; i++) for (let j = 0; j < 7; j++) if ((i + j) & 1) { ctx.fillStyle = h2(i, j) > 0.7 ? P.grey[0] : P.grey[1]; ctx.fillRect(L - 3 - Math.floor(j / 3), cy(wy + 28 - i * 2), 1, 1); }
      ctx.fillStyle = P.sea[0]; ctx.fillRect(L - 4, cy(wy + 12), 2, 3);
      break;
    }
    case 'balcony': {
      ctx.fillStyle = P.wood[0]; ctx.fillRect(L - 14, cy(wy), 14, 2);
      ctx.fillStyle = P.wood[1]; ctx.fillRect(L - 14, cy(wy + 8), 14, 1);
      for (let x = L - 14; x < L; x += 3) ctx.fillRect(x, cy(wy + 8), 1, 8);
      ctx.fillStyle = P.wood[0]; ctx.fillRect(L - 13, cy(wy) + 2, 1, 4); ctx.fillRect(L - 12, cy(wy) + 5, 10, 1);
      break;
    }
    case 'boxes': {
      for (const dy of [0]) {
        const y = cy(wy + 6 + dy);
        ctx.fillStyle = P.ink; ctx.fillRect(L - 9, y, 9, 4); ctx.fillStyle = P.wood[1]; ctx.fillRect(L - 8, y + 1, 7, 2);
        for (let i = 0; i < 7; i++) { ctx.fillStyle = [P.leaf[1], P.red[2], P.leaf[2], P.lamp][i % 4]; ctx.fillRect(L - 8 + i, y - 1 - (i & 1), 1, 1 + (i & 1)); }
      }
      break;
    }
    case 'awning': {
      const y = cy(wy + 30);
      for (let i = 0; i < 14; i++) { ctx.fillStyle = (Math.floor(i / 2) & 1) ? P.white : P.red[1]; ctx.fillRect(L - 14 + i, y + Math.floor(i / 3), 1, 6 - Math.floor(i / 3)); }
      ctx.fillStyle = P.ink; ctx.fillRect(L - 15, y + 5, 2, 1);
      break;
    }
  }
}
let measureSign = s => s.length * 6;
export const setSignMeasure = fn => (measureSign = fn);

// ---------- moving bits (every frame) ----------
export function animateRoom(w, plan, t) {
  const L = TX - TW / 2;
  for (const a of plan.anims) {
    const k = Math.floor(t * 8 + a.seed);
    switch (a.type) {
      case 'fire':
        for (let i = 0; i < a.w; i++) for (let j = 0; j < a.h; j++) { const v = hash(k * 31 + i * 7 + j * 3 + a.seed); w.fillStyle = v > 0.7 ? P.lampHi : v > 0.35 ? P.lamp : P.red[2]; w.fillRect(a.x + i, a.y + j, 1, 1); }
        break;
      case 'blink': if (k % 6 < 3) { w.fillStyle = P.red[2]; w.fillRect(a.x, a.y, 1, 1); } break;
      case 'blink2': if ((k + 2) % 5 < 2) { w.fillStyle = P.leaf[2]; w.fillRect(a.x, a.y, 1, 1); } break;
      case 'beat': {
        const p = Math.floor(t * 6 + a.seed) % (a.w + 4);
        w.fillStyle = P.leaf[2];
        for (let i = 0; i < a.w; i++) { const d = i - p; const yy = d === 0 ? 0 : d === -1 ? 2 : 1; if (Math.abs(d) < 4) w.fillRect(a.x + i, a.y + yy, 1, 1); }
        break;
      }
      case 'fish': for (let f = 0; f < 2; f++) {
        const ph = t * (0.6 + f * 0.25) + a.seed + f * 2, fx = Math.round((Math.sin(ph) * 0.5 + 0.5) * (a.w - 3)), fy = a.y + 1 + f * 3;
        w.fillStyle = f ? P.red[2] : P.lamp; w.fillRect(a.x + fx, fy, 2, 1); w.fillRect(a.x + fx + (Math.cos(ph) > 0 ? -1 : 2), fy, 1, 1);
      } break;
      case 'notes': for (let n = 0; n < 2; n++) {
        const life = ((t * 0.7 + n * 0.5 + a.seed * 0.13) % 1);
        const x = a.x + Math.round(Math.sin(life * 6 + n) * 3) + n * 3, y = a.y - Math.round(life * 12);
        w.globalAlpha = 1 - life; w.fillStyle = n ? '#ff7ad9' : P.lampHi;
        w.fillRect(x, y, 2, 1); w.fillRect(x + 1, y - 3, 1, 3); w.fillRect(x + 1, y - 3, 2, 1);
        w.globalAlpha = 1;
      } break;
      case 'disco': for (let n = 0; n < 7; n++) {
        const ang = t * 0.8 + n * 0.9, x = a.x + Math.round(Math.cos(ang) * (14 + n * 3)), y = a.y + 6 + Math.round(Math.abs(Math.sin(ang * 1.3 + n)) * 16);
        if (x > IX && x < IX + IW - 12) { w.fillStyle = ['#ff7ad9', '#7ad9ff', P.lampHi][n % 3]; w.fillRect(x, y, 2, 1); }
      } break;
      case 'spin': { const s = Math.floor(t * 10) % 4; w.fillStyle = P.grey[1]; w.fillRect(a.x + [0, 1, 1, 0][s] - 1 + 1, a.y + [0, 0, 1, 1][s] - 1 + 1, 1, 1); break; }
      case 'steam': for (let n = 0; n < 3; n++) {
        const life = ((t * 0.5 + n / 3 + a.seed * 0.1) % 1);
        w.globalAlpha = 0.7 * (1 - life); w.fillStyle = P.white;
        w.fillRect(a.x + Math.round(Math.sin(life * 7 + n) * 2), a.y - Math.round(life * 10), 1, 1);
        w.globalAlpha = 1;
      } break;
    }
  }
  if (plan.out === 'chimney') for (let n = 0; n < 4; n++) {
    const life = ((t * 0.35 + n / 4 + plan.wyFloor * 0.01) % 1);
    w.globalAlpha = 0.55 * (1 - life); w.fillStyle = P.grey[1];
    const r = 1 + Math.round(life * 2), x = L - 4 + Math.round(Math.sin(life * 5 + n) * 2 + life * -6), y = cy(plan.wyFloor + FH + 6) - Math.round(life * 18);
    w.fillRect(x - r + 1, y - r + 1, r * 2, r * 2);
    w.globalAlpha = 1;
  }
  if (plan.out === 'mast' && Math.floor(t * 2) % 2) { w.fillStyle = P.red[2]; w.fillRect(TX - TW / 2 - 3, cy(plan.wyFloor + FH + 15), 1, 1); }
}
