// World geometry and rules. World units are native pixels, y points UP from
// the sea floor (canvas y is flipped only when drawing).
import { floorTheme, KITS, kitOf } from './themes.js';
import { hash, strHash } from './util.js';

export const WORLD = {
  W: 360, H: 1800,
  WATER0: 180,          // sea surface when water_m = 0
  M: 40 / 3,            // pixels per metre (a floor is 3 m)
  FH: 40,               // floor height
  TX: 180, TW: 100,     // tower centre x, outer width
  WALL: 6,              // side wall thickness
  SLAB: 4,              // floor slab thickness
  ROOM_CAP: 3,          // tenants per floor
};
WORLD.ROCK_TOP = WORLD.WATER0 + Math.round(2.5 * WORLD.M); // floor 1 sits 2.5 m above the day-1 sea
WORLD.IX = WORLD.TX - WORLD.TW / 2 + WORLD.WALL;             // interior left
WORLD.IW = WORLD.TW - WORLD.WALL * 2;                        // interior width

export const floorBottom = n => WORLD.ROCK_TOP + (n - 1) * WORLD.FH; // n is 1-based
export const waterY = m => WORLD.WATER0 + m * WORLD.M;
export const floorsBuilt = s => s.floors.length;
export const topY = s => floorBottom(floorsBuilt(s) + 1);           // roof deck
export const isFlooded = (s, n) => waterY(s.water_m) > floorBottom(n) + WORLD.SLAB;

// ---- rules: yesterday's state + today's real numbers → today's state ----
// input: { followers, comments: [{handle, job, fact, likes, shop?}], shares, topComment }
export function applyDay(prev, input, rules) {
  const s = structuredClone(prev);
  s.day += 1;
  if (input.plots) s.plots = input.plots; // a floor's plan changed (a vote, your pick)
  const newFollows = Math.max(0, input.followers - prev.stats.followers);
  s.stats = { followers: input.followers, comments: input.comments.length, shares: input.shares };
  // every newcomer brings a brick (counted before building, so they help raise their own floor)
  const seenHandles = new Set(prev.tenants.map(t => t.handle.toLowerCase()));
  const newcomers = new Set(input.comments.map(c => c.handle.toLowerCase()).filter(h => !seenHandles.has(h))).size;
  const residentBricks = newcomers * (rules.bricks_per_resident || 0);
  // bonus: a brick someone laid by hand in the story (input.bonus = { bricks, by })
  const bonusBricks = input.bonus?.bricks || 0;
  s.bricks += newFollows * rules.bricks_per_follow + residentBricks + bonusBricks;
  const built = [];
  while (s.bricks >= rules.bricks_per_floor) {
    s.bricks -= rules.bricks_per_floor;
    const n = s.floors.length + 1;
    const plot = s.plots.find(p => p.floor === n);
    s.floors.push({ n, type: plot?.type || 'rooms', name: plot?.label?.replace('?', '') || `FLOOR ${n}`, tenants: [] });
    built.push(n);
  }
  // sandbags hold the sea back
  const newBags = Math.floor(Math.max(0, input.shares - prev.stats.shares) / rules.shares_per_sandbag);
  s.sandbags += newBags;
  let rise = rules.water_rise_per_day_m * (input.storm ? rules.storm_multiplier : 1);
  const used = Math.min(s.sandbags, Math.ceil(rise / rules.sandbag_holds_m));
  s.sandbags -= used;
  rise = Math.max(0, rise - used * rules.sandbag_holds_m);
  s.water_m = +(s.water_m + rise).toFixed(2);
  // movers: every approved commenter not already living here gets a room
  const known = new Map(s.tenants.map(t => [t.handle.toLowerCase(), t]));
  const movedIn = [], housed = [];
  for (const c of input.comments) {
    if (known.has(c.handle.toLowerCase())) continue;
    // rooms are handed out below, once today's points are in
    const t = { id: c.handle, handle: c.handle, job: (c.job || 'NEIGHBOUR').toUpperCase(), fact: c.fact || '', floor: null, day: s.day, shop: c.shop || null, points: {}, week: { n: weekOf(s.day), pts: 0 } };
    if (c.sea) t.sea = true; // lives in the water (the shark)
    s.tenants.push(t); known.set(c.handle.toLowerCase(), t); movedIn.push(t);
    award(t, 'move_in', rules.points.move_in, s.day);
  }
  // points for today's comments (see rules.points)
  const P = rules.points, recruitedBy = new Set();
  const topLikes = Math.max(0, ...input.comments.map(c => c.likes || 0)); // most-liked comment of the day
  for (const c of input.comments) {
    const t = known.get(c.handle.toLowerCase());
    if (c.wish) t.wish = { ...c.wish, day: s.day }; // granted: they carry it from now on (see render.js)
    if (c.job && t.day < s.day && c.rejob) t.job = c.job.toUpperCase(); // a job change someone asked for
    award(t, 'comments', P.comment, s.day);
    award(t, 'extra', Math.min(c.replies || 0, P.extra_comment_max) * P.extra_comment, s.day);
    // likes on your comments: the crowd decides who stands out
    award(t, 'likes', Math.min(c.likes || 0, P.like_max ?? 25) * (P.like || 0), s.day);
    if (P.top_comment && c.likes >= 2 && c.likes === topLikes) award(t, 'top', P.top_comment, s.day);
    let tagged = 0;
    // mentioning friends brings new eyes: any other account counts (not yourself;
    // ig.mjs already drops tags of the tower), each once, up to tag_friend_max a post
    const seen = new Set();
    for (const h of c.tags || []) {
      const k = h.toLowerCase();
      if (k === c.handle.toLowerCase() || seen.has(k)) continue;
      seen.add(k);
      if (tagged < P.tag_friend_max) { tagged++; award(t, 'tags', P.tag_friend, s.day); }
      const friend = known.get(k); // and if they moved in today, it's a recruit
      if (friend && friend !== t && friend.day === s.day && !recruitedBy.has(friend.id)) { recruitedBy.add(friend.id); award(t, 'recruits', P.recruit, s.day); }
    }
    if (c.story) award(t, 'stories', P.story, s.day);
    award(t, 'votes', (c.votes || 0) * P.vote, s.day);
    award(t, 'shops', (c.shopTags || 0) * P.tag_shop, s.day);
  }
  // a room someone asked for (input.room), even if it means squeezing in
  for (const c of input.comments) {
    const t = known.get(c.handle.toLowerCase());
    if (!t || !c.room || !s.floors[c.room - 1] || isFlooded(s, c.room)) continue;
    if (t.floor) s.floors[t.floor - 1].tenants = s.floors[t.floor - 1].tenants.filter(id => id !== t.id);
    t.floor = c.room; s.floors[c.room - 1].tenants.push(t.id);
  }
  // flooded floors empty out onto the roof
  for (const t of s.tenants) if (!t.staff && t.floor && isFlooded(s, t.floor)) {
    s.floors[t.floor - 1].tenants = s.floors[t.floor - 1].tenants.filter(id => id !== t.id);
    t.floor = null;
  }
  // free rooms go to the roof: a themed floor takes its own trade first, then
  // the most points, then whoever has waited longest
  const waiting = () => s.tenants.filter(t => !t.floor && !t.staff && !t.sea);
  for (let i = s.floors.length; i >= 1; i--) {
    if (isFlooded(s, i)) break;
    const f = s.floors[i - 1];
    while (f.tenants.length < WORLD.ROOM_CAP) {
      const kit = KITS[f.type] ? f.type : null;
      const pick = waiting().sort((a, b) => (kit ? (kitOf(b.job) === kit) - (kitOf(a.job) === kit) : 0) || totalPoints(b) - totalPoints(a) || a.day - b.day)[0];
      if (!pick) break;
      pick.floor = i; f.tenants.push(pick.id); housed.push(pick.id);
    }
  }
  // a floor where 2+ neighbours share a trade becomes that place, for good
  s.became = [];
  for (const f of s.floors) {
    if (f.type !== 'rooms') continue;
    const th = floorTheme(f, s.tenants);
    if (th.themed) { f.type = th.key; f.name = KITS[th.key].name; s.became.push({ floor: f.n, name: f.name }); }
  }
  s.history = [...(prev.history || []), { day: s.day, followers: input.followers, residents: s.tenants.length, floors: s.floors.length, sea: s.water_m, top: +(s.floors.length * 3 + 2.5).toFixed(1) }];
  s.today = { newFollows, residentBricks, bonusBricks, bonusBy: input.bonus?.by || null, housed, built, newBags, used, rise, movedIn: movedIn.map(t => t.id), became: s.became };
  delete s.became;
  return s;
}
export const weekOf = day => Math.floor((day - 1) / 7) + 1;
function award(t, kind, pts, day) {
  if (!t || !pts) return;
  t.points = t.points || {};
  t.points[kind] = (t.points[kind] || 0) + pts;
  const w = weekOf(day);
  if (!t.week || t.week.n !== w) t.week = { n: w, pts: 0 };
  t.week.pts += pts;
}
export const totalPoints = t => Object.values(t.points || {}).reduce((a, b) => a + b, 0);
export const weekPoints = (t, day) => (t.week && t.week.n === weekOf(day) ? t.week.pts : 0);
export function roomLevel(t, rules) {
  const pts = totalPoints(t), L = rules.room_levels;
  let i = 0; while (i < L.length - 1 && pts >= L[i + 1].min) i++;
  return { index: i, level: L[i], next: L[i + 1] || null, pts };
}
// Where a tenant stands when nobody scripts them: a slow, seeded wander.
export function wander(t, seed, xmin, xmax, { period = 6, speed = 14 } = {}) {
  const k = Math.floor(t / period), local = t - k * period;
  const at = i => xmin + hash(seed * 31 + i) * (xmax - xmin);
  const a = at(k - 1), b = at(k);
  const walkT = Math.abs(b - a) / speed;
  if (local < walkT) {
    const x = a + (b - a) * (local / walkT);
    return { x, walking: true, flip: b < a, phase: local };
  }
  return { x: b, walking: false, flip: (hash(seed + k) > 0.5) };
}
export const seedOf = id => strHash(id) % 100000;
