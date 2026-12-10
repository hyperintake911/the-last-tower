// Draws the world from state at time t. Pure: same state + same t + same
// camera = same pixels. Used by the live site and by the video recorder.
import { P } from './palette.js';
import { WORLD as Wd, floorBottom, waterY, topY, floorsBuilt, isFlooded, wander, seedOf } from './world.js';
import { hash, h2, clamp, makeCanvas, disc, bayer, hexToRgb } from './util.js';
import { sprite, draw, person, prop, gull, lookFromHandle, FOUNDER_LOOK, GHOST_LOOK, WISH_LOOK, WISH_PROP, fin } from './sprites.js';
import { roomPlan, paintPaper, paintRoom, paintOutside, animateRoom, setSignMeasure } from './rooms.js';
import { text as pixText, measure } from './font.js';
setSignMeasure(s => measure(s));

const { W, H, TX, TW, IX, IW, FH, SLAB, WALL, WATER0, ROCK_TOP } = Wd;
const cy = wy => H - wy; // world y (up) → canvas y (down)
export const OUT_W = 360, OUT_H = 640;

// ---------- static layers (rebuilt only when the state changes) ----------
function bricks(ctx, x, y, w, h, seed, cols, mortar = P.mortar, bw = 6, bh = 3) {
  ctx.fillStyle = mortar; ctx.fillRect(x, y, w, h);
  for (let r = 0, yy = y; yy < y + h; r++, yy += bh) {
    const off = (r & 1) ? -Math.floor(bw / 2) : 0;
    for (let c = 0, xx = x + off; xx < x + w; c++, xx += bw) {
      const v = h2(seed + r * 97, c);
      ctx.fillStyle = cols[Math.min(cols.length - 1, Math.floor(v * cols.length))];
      const x0 = Math.max(x, xx), x1 = Math.min(x + w, xx + bw - 1);
      const hh = Math.min(bh - 1, y + h - yy);
      if (x1 > x0 && hh > 0) ctx.fillRect(x0, yy, x1 - x0, hh);
    }
  }
}

function skyLayer(state, sunX = 70) {
  const [c, ctx] = makeCanvas(W, H);
  const img = ctx.createImageData(W, H), d = img.data;
  const stops = P.sky.map(hexToRgb), pos = [0, 0.03, 0.1, 0.24, 0.45, 0.7, 1];
  const wl = waterY(state.water_m);
  const sea = P.sea.map(hexToRgb);
  for (let y = 0; y < H; y++) {
    const wy = H - y;
    let col;
    for (let x = 0; x < W; x++) {
      if (wy <= wl) { // deep sea base under the translucent water
        const depth = wl - wy, k = depth < 6 ? 1 : depth < 40 ? 2 : depth < 110 ? 3 : 4;
        col = sea[k];
      } else {
        const f = clamp((wy - wl) / 820); // absolute: the sky looks the same however tall the world is
        let i = 0; while (i < pos.length - 2 && f > pos[i + 1]) i++;
        const local = (f - pos[i]) / (pos[i + 1] - pos[i]);
        col = local > bayer(x, y) ? stops[i + 1] : stops[i];
      }
      const o = (y * W + x) * 4; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // stars
  for (let i = 0; i < Math.round(140 * (H - 560) / 440); i++) {
    const x = Math.floor(hash(i * 7 + 1) * W), wy = 560 + Math.floor(hash(i * 7 + 2) * (H - 560));
    ctx.fillStyle = hash(i * 7 + 3) > 0.8 ? P.lampHi : '#8a90b8';
    ctx.fillRect(x, cy(wy), 1, 1);
  }
  // low sun, cut by the horizon
  disc(ctx, sunX, cy(wl + 9), 16, P.sky[1]);
  disc(ctx, sunX, cy(wl + 9), 13, P.lamp);
  disc(ctx, sunX, cy(wl + 9), 9, P.lampHi);
  // far silhouettes on the horizon: a drowned spire, and another tower
  ctx.fillStyle = P.silhouette;
  for (let i = 0; i < 22; i++) { const w = Math.max(0, Math.floor((22 - i) / 7)); ctx.fillRect(26 - w, cy(wl + i), w * 2 + 1, 1); }
  ctx.fillRect(316, cy(wl + 13), 5, 13); ctx.fillRect(315, cy(wl + 14), 7, 2); ctx.fillRect(317, cy(wl + 16), 3, 2);
  // repaint the sea under the horizon (the sun sinks behind it)
  ctx.putImageData(img, 0, 0, 0, cy(wl) + 1, W, H - cy(wl) - 1);
  return c;
}

function rockAndRuins(ctx, state) {
  // drowned houses and a lamp post: the old world, under the sea
  const ruin = (x, w, wallTop, roofH, seed) => {
    bricks(ctx, x, cy(wallTop), w, wallTop, seed, [P.stone[0], P.stone[1]], P.rock[0], 6, 3);
    ctx.fillStyle = P.rock[0];
    for (let i = 0; i < 3; i++) ctx.fillRect(x + 6 + i * Math.floor((w - 12) / 2), cy(wallTop - 14), 5, 7);
    for (let i = 0; i < roofH; i++) { ctx.fillStyle = (i % 3 === 0) ? P.red[0] : '#5a2626'; const inset = Math.round(i * (w / 2 + 3) / roofH); ctx.fillRect(x - 3 + inset, cy(wallTop + i + 1), w + 6 - inset * 2, 1); }
    ctx.fillStyle = P.stone[0]; ctx.fillRect(x + w - 12, cy(wallTop + roofH - 4), 5, roofH - 4);
  };
  ruin(14, 54, 104, 26, 11);
  ruin(296, 50, 86, 22, 23);
  ctx.fillStyle = P.grey[0]; ctx.fillRect(272, cy(150), 2, 150); ctx.fillRect(268, cy(152), 10, 3); ctx.fillStyle = P.sea[0]; ctx.fillRect(270, cy(149), 6, 2);

  // the rock the tower stands on
  const HW = 80;
  for (let x = 0; x < W; x++) {
    const dx = x - TX, a = Math.abs(dx);
    let top;
    if (a <= HW) { const d = a / HW; top = ROCK_TOP - (d > 0.62 ? Math.pow((d - 0.62) / 0.38, 1.6) * 36 : 0); }
    else top = WATER0 - 3 - (a - HW) * 1.5;
    top = Math.round(top + (h2(x, 3) > 0.7 ? 1 : 0) - (h2(x, 5) > 0.85 ? 1 : 0));
    if (top <= 0) continue;
    for (let wy = 0; wy <= top; wy++) {
      const fromTop = top - wy, n = h2(x * 13 + 7, wy * 5 + 1);
      let col = fromTop < 1 ? P.rock[3] : fromTop < 3 ? P.rock[2] : n > 0.82 ? P.rock[2] : n < 0.12 ? P.rock[0] : P.rock[1];
      if (dx < -10 && fromTop < 6 && n > 0.5) col = P.rock[3];
      if (fromTop < 2 && a < HW * 0.6 && n > 0.35) col = n > 0.7 ? P.moss[1] : P.moss[0];
      if (wy > WATER0 - 9 && wy < WATER0 + 4 && n > 0.86) col = n > 0.95 ? P.white : P.grey[1]; // barnacles
      ctx.fillStyle = col; ctx.fillRect(x, cy(wy), 1, 1);
    }
  }
}

// a plank floor whose top surface is at world y `wy`
function slab(ctx, x, wy, w) {
  const y = cy(wy);
  ctx.fillStyle = P.wood[0]; ctx.fillRect(x, y, w, SLAB);
  ctx.fillStyle = P.wood[1]; ctx.fillRect(x, y + 1, w, SLAB - 2);
  ctx.fillStyle = P.wood[3]; ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = P.wood[0];
  for (let i = 0; x + i < x + w; i += 9) ctx.fillRect(x + i + ((wy / FH) & 1 ? 4 : 0), y + 1, 1, SLAB - 2);
}

function windowAt(ctx, x, wyBottom, state) {
  const w = 12, h = 14, y = cy(wyBottom + h);
  ctx.fillStyle = P.wood[0]; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  // the glass shows the sky at that height
  for (let i = 0; i < h - 2; i++) { ctx.fillStyle = i < 5 ? P.sky[3] : i < 9 ? P.sky[2] : P.sky[1]; ctx.fillRect(x + 1, y + 1 + i, w - 2, 1); }
  ctx.fillStyle = P.wood[2]; ctx.fillRect(x + Math.floor(w / 2) - 1, y, 1, h); ctx.fillRect(x, y + 6, w, 1);
  ctx.fillStyle = P.wood[3]; ctx.fillRect(x - 1, y + h, w + 2, 1);
}

function ladder(ctx, x, wyFrom, wyTo) {
  const y0 = cy(wyTo), y1 = cy(wyFrom);
  ctx.fillStyle = P.wood[1]; ctx.fillRect(x, y0, 1, y1 - y0); ctx.fillRect(x + 5, y0, 1, y1 - y0);
  ctx.fillStyle = P.wood[2]; for (let y = y1 - 3; y > y0; y -= 4) ctx.fillRect(x + 1, y, 4, 1);
}

// draw a prop standing on a floor whose walkable surface is world y `wyFloor`
const PROP_ON = (ctx, name, x, wyFloor) => { const s = prop(name); ctx.drawImage(s, Math.round(x), cy(wyFloor) - s.height + 1); };

function roomProps(ctx, floor, wyFloor, state) {
  const L = IX;
  if (floor.type === 'home') {
    PROP_ON(ctx, 'bed', L + 2, wyFloor);
    PROP_ON(ctx, 'table', L + 24, wyFloor);
    ctx.drawImage(prop('mug'), L + 30, cy(wyFloor + 6) - 3);
    PROP_ON(ctx, 'stove', L + 44, wyFloor);
    ctx.fillStyle = P.grey[0]; ctx.fillRect(L + 47, cy(wyFloor + FH - SLAB), 2, FH - SLAB - 9);
    PROP_ON(ctx, 'crate', L + 56, wyFloor);
    PROP_ON(ctx, 'plant', L + 64, wyFloor);
    ctx.fillStyle = P.wood[1]; ctx.fillRect(L + 54, cy(wyFloor + 22), 18, 1);
    ctx.drawImage(prop('jars'), L + 56, cy(wyFloor + 22) - 4);
  } else {
    PROP_ON(ctx, 'table', L + 20, wyFloor);
    PROP_ON(ctx, 'crate', L + 4, wyFloor);
    PROP_ON(ctx, 'barrel', L + 52, wyFloor);
    PROP_ON(ctx, 'plant', L + 64, wyFloor);
  }
}

function backLayer(state, plans) {
  const [c, ctx] = makeCanvas(W, H);
  rockAndRuins(ctx, state);
  // tide gauge in the water, one stripe per metre
  for (let m = -3; m < 6; m++) { ctx.fillStyle = (m & 1) ? P.red[1] : P.white; ctx.fillRect(86, cy(WATER0 + (m + 1) * Wd.M), 3, Math.round(Wd.M)); }
  ctx.fillStyle = P.ink; ctx.fillRect(85, cy(WATER0 + 6 * Wd.M) - 1, 5, 2);
  // pier + posts
  for (const px of [240, 256, 272]) { ctx.fillStyle = P.wood[0]; ctx.fillRect(px, cy(ROCK_TOP), 3, ROCK_TOP - 120); ctx.fillStyle = P.wood[1]; ctx.fillRect(px, cy(ROCK_TOP), 1, ROCK_TOP - 120); }
  slab(ctx, 228, ROCK_TOP + SLAB - 1, 48);

  const n = floorsBuilt(state);
  for (let i = 1; i <= n; i++) {
    const b = floorBottom(i), top = b + FH;
    const plan = plans[i - 1];
    if (plan.theme.key === 'home') bricks(ctx, IX, cy(top) + 1, IW, FH - SLAB, i * 101, P.wall, P.wall[0] === '#2c2430' ? '#211b25' : P.mortar, 8, 4);
    else paintPaper(ctx, plan, IX, cy(top) + 1, IW, FH - SLAB, bricks);
    // shadow under the ceiling
    ctx.fillStyle = 'rgba(10,6,16,0.35)'; ctx.fillRect(IX, cy(top) + 1, IW, 3);
    windowAt(ctx, IX + 31, b + SLAB + 13, state);
    if (plan.theme.key === 'home') roomProps(ctx, state.floors[i - 1], b + SLAB, state); else paintRoom(ctx, plan);
    ladder(ctx, IX + IW - 10, b + SLAB, top + SLAB);
    // lamp cord
    ctx.fillStyle = P.ink; ctx.fillRect(IX + 18, cy(top) + 1, 1, 7);
  }
  for (let i = 1; i <= n + 1; i++) slab(ctx, IX, floorBottom(i) + SLAB - 1 + (i === 1 ? 0 : 0), IW);
  for (let i = 2; i <= n + 1; i++) { ctx.fillStyle = P.ink; ctx.fillRect(IX + IW - 9, cy(floorBottom(i) + SLAB - 1), 4, SLAB - 1); }
  // roof: brick pile, scaffold, ladder up into the next (empty) floor
  const deck = topY(state);
  PROP_ON(ctx, 'bricks', IX + 6, deck + SLAB);
  PROP_ON(ctx, 'bucket', IX + 22, deck + SLAB);
  ladder(ctx, IX + IW - 10, deck + SLAB, deck + FH + SLAB);
  return c;
}

function frontLayer(state, plans) {
  const [c, ctx] = makeCanvas(W, H);
  const n = floorsBuilt(state);
  const L = TX - TW / 2, R = TX + TW / 2 - WALL;
  for (let i = 1; i <= n; i++) {
    const b = floorBottom(i);
    for (const [x, s] of [[L, 1], [R, 2]]) {
      bricks(ctx, x, cy(b + FH), WALL, FH, i * 31 + s, P.stone.slice(1), P.mortar, 6, 3);
      ctx.fillStyle = P.stone[0]; ctx.fillRect(x === L ? x : x + WALL - 1, cy(b + FH), 1, FH);
      ctx.fillStyle = P.stone[3]; ctx.fillRect(x === L ? x + WALL - 1 : x, cy(b + FH), 1, FH);
    }
    if (i === 1) { // door to the pier
      ctx.fillStyle = P.wood[0]; ctx.fillRect(R, cy(b + SLAB + 18), WALL, 18);
      ctx.fillStyle = P.wood[2]; ctx.fillRect(R + 1, cy(b + SLAB + 17), WALL - 2, 17);
      ctx.fillStyle = P.gold; ctx.fillRect(R + 1, cy(b + SLAB + 9), 1, 1);
    }
    // ivy on the left wall, more of it lower down
    for (let k = 0; k < 14; k++) if (h2(i * 9 + k, 77) > 0.45 - (i === 1 ? 0.2 : 0)) {
      ctx.fillStyle = k & 1 ? P.leaf[0] : P.leaf[1];
      ctx.fillRect(L - 1 + Math.floor(h2(k, i) * 3), cy(b + 2 + k * 2.6), 2, 2);
    }
  }
  for (const plan of plans) paintOutside(ctx, plan, pixText);
  // roof parapets
  const deck = topY(state);
  for (const x of [L, R]) {
    bricks(ctx, x, cy(deck + 8), WALL, 8, 999 + x, P.stone.slice(1), P.mortar, 6, 3);
    ctx.fillStyle = P.stone[3]; ctx.fillRect(x, cy(deck + 8), WALL, 1);
  }
  // scaffold on the roof: two poles, planks at each floor line, a pulley
  const hgt = FH * 2 + 6;
  ctx.fillStyle = P.wood[1];
  ctx.fillRect(L - 4, cy(deck + hgt), 2, hgt); ctx.fillRect(R + WALL + 2, cy(deck + hgt), 2, hgt);
  ctx.fillStyle = P.wood[2];
  ctx.fillRect(L - 6, cy(deck + FH), TW + 12, 1);
  ctx.fillRect(L - 6, cy(deck + hgt), 24, 2);
  ctx.fillStyle = P.ink; ctx.fillRect(L + 14, cy(deck + hgt) + 2, 1, hgt - 12);
  disc(ctx, L + 14, cy(deck + hgt) + 2, 2, P.grey[0]);
  return c;
}

// ---------- the renderer ----------
export function createRenderer() {
  const [wc, w] = makeCanvas(W, H);
  let stamp = '', sky, back, front, plans = [];
  const clouds = [0, 1, 2, 3].map(i => {
    const [c, ctx] = makeCanvas(60, 16);
    for (let k = 0; k < 7; k++) disc(ctx, 10 + k * 7 + hash(i * 9 + k) * 4, 9 - hash(i * 5 + k) * 3, 4 + Math.round(hash(i + k * 3) * 3), P.sky[3]);
    ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = P.sky[2]; ctx.fillRect(0, 11, 60, 5); ctx.fillStyle = P.sky[1]; ctx.fillRect(0, 14, 60, 2);
    return c;
  });

  function render(out, state, { t = 0, camera = { x: TX, y: 300, z: 1 }, actors = null, extra = {} } = {}) {
    const s = JSON.stringify([state.floors, state.water_m, state.story?.flags, state.tenants.length, extra.sunX]);
    if (s !== stamp) { stamp = s; plans = state.floors.map(f => roomPlan(f, state)); sky = skyLayer(state, extra.sunX); back = backLayer(state, plans); front = frontLayer(state, plans); }
    const wl = waterY(state.water_m) + (extra.waterLift || 0);
    w.clearRect(0, 0, W, H);
    w.drawImage(sky, 0, 0);
    // drifting clouds
    [[420, 4], [520, 7], [650, 3], [790, 5]].forEach(([wy, sp], i) => {
      const x = ((i * 97 + t * sp) % (W + 80)) - 60;
      w.drawImage(clouds[i], Math.round(x), cy(wy));
    });
    // twinkling stars
    for (let i = 0; i < 20; i++) if (hash(i * 31 + Math.floor(t * 2 + i)) > 0.6) { w.fillStyle = P.lampHi; w.fillRect(Math.floor(hash(i * 13) * W), cy(600 + hash(i * 17) * 380), 1, 1); }
    w.drawImage(back, 0, 0);

    // lamp light in each dry room
    const n = floorsBuilt(state);
    for (let i = 1; i <= n; i++) {
      if (isFlooded(state, i)) continue;
      const lx = IX + 18, ly = cy(floorBottom(i) + FH - 9), f = hash(Math.floor(t * 6) + i) > 0.85 ? 1 : 0;
      w.save(); w.globalCompositeOperation = 'lighter';
      const glow = plans[i - 1]?.light || P.lamp;
      for (const [r, a] of [[34 - f, 0.05], [24, 0.06], [14, 0.08]]) { w.globalAlpha = a; disc(w, lx, ly + 4, r, glow); }
      w.restore();
      w.fillStyle = P.ink; w.fillRect(lx - 2, ly - 1, 5, 3); w.fillStyle = P.lamp; w.fillRect(lx - 1, ly + 1, 3, 2); w.fillStyle = P.lampHi; w.fillRect(lx, ly + 2, 1, 1);
      if (plans[i - 1]) animateRoom(w, plans[i - 1], t);
    }

    // people
    for (const a of actors ?? defaultActors(state, t)) {
      const pose = a.pose || (a.walking ? (Math.floor((a.phase ?? t) / 0.15) & 1 ? 'walkA' : 'walkB') : 'stand');
      const wl = a.wish && WISH_LOOK[a.wish], wp = a.wish && WISH_PROP[a.wish];
      const spr = person(wl ? wl(a.look) : a.look, pose);
      if (wp?.bed) { // asleep in bed: the bed, a head on the pillow, z's
        const b = prop('bed'), bx = Math.round(a.x - 7), by = cy(a.y) - b.height + 1;
        draw(w, b, bx, by, { alpha: a.alpha ?? 1 });
        w.save(); w.globalAlpha *= a.alpha ?? 1; w.drawImage(spr, 0, 0, 9, 7, bx + 1, by - 2, 9, 7); w.restore();
        w.fillStyle = P.ink; w.fillRect(bx + 6, by + 3, 12, 1);
        const zt = (t * 0.7) % 1, zx = bx + 10 + Math.round(zt * 4), zy = by - 4 - Math.round(zt * 7); // a small pixel z
        w.save(); w.globalAlpha *= 1 - zt * 0.6; w.fillStyle = P.white; w.fillRect(zx, zy, 3, 1); w.fillRect(zx + 1, zy + 1, 1, 1); w.fillRect(zx, zy + 2, 3, 1); w.restore();
        continue;
      }
      if (wp?.glow) { w.save(); w.globalCompositeOperation = 'lighter'; for (const [r, al] of [[16, 0.06], [9, 0.1]]) { w.globalAlpha = al * (0.8 + 0.2 * Math.sin(t * 6)); disc(w, a.x + wp.dx + 3, cy(a.y) - 4, r, wp.glow); } w.restore(); }
      const lift = (a.lift || 0) + (wp?.lift || 0), alpha = a.alpha ?? 1;
      if (wp?.pet && a.pet && Math.abs(a.pet.x - a.x) < 24) { // (a person a script moved elsewhere keeps the pet at heel) // a pet walks on its own, along its owner's path a moment later
        const ps = prop(wp.prop), left = a.pet.flip; // flip = heading left
        const hop = a.pet.walking && Math.floor(t / 0.12) % 2 ? 1 : 0;
        const px = left ? a.pet.x + 10 : a.pet.x - ps.width - 1; // just behind where the owner was
        draw(w, ps, Math.round(px), cy(a.y) - ps.height + 1 - hop, { alpha, flip: !left }); // pet sprites face left
      } else if (wp?.under || (wp && !wp.hand)) { const ps = prop(wp.prop); draw(w, ps, a.x + wp.dx, cy(a.y) - ps.height + 1 - (a.lift || 0), { alpha }); }
      draw(w, spr, a.x - 4, cy(a.y) - 16 + 1 - lift, { flip: a.flip, alpha });
      if (wp?.hand) { const ps = prop(wp.prop); draw(w, ps, a.x + (a.flip ? -8 : wp.dx), cy(a.y) - 10 - lift - (wp.up || 0), { alpha, flip: a.flip }); }
    }

    w.drawImage(front, 0, 0);
    // the electrician's string of lights, up the outside of every floor
    if (!extra.hide?.wire && state.tenants.some(x => x.wish?.item === 'wire')) {
      const wx = TX + TW / 2, y0 = cy(floorBottom(1)), y1 = cy(topY(state) + 4), cols = ['#ffd84d', '#ff6a5a', '#7de0ff', '#9dff6a'];
      w.fillStyle = P.ink; w.fillRect(wx, y1, 1, y0 - y1);
      for (let y = y1 + 3, k = 0; y < y0; y += 7, k++) {
        const on = Math.floor(t * 3 + k) % 4 !== 0;
        w.fillStyle = P.ink; w.fillRect(wx - 1, y - 1, 3, 3);
        w.fillStyle = on ? cols[k % 4] : P.grey[0]; w.fillRect(wx, y, 1, 1);
        if (on) { w.save(); w.globalCompositeOperation = 'lighter'; w.globalAlpha = 0.12; disc(w, wx, y, 4, cols[k % 4]); w.restore(); }
      }
    }
    // a stolen brick in flight, the pile's missing brick
    if (extra.brickGone) { w.fillStyle = P.mortar; w.fillRect(IX + 10, cy(topY(state) + SLAB) - 6, 6, 2); }
    // flag on the roof
    const deck = topY(state), fx = TX - TW / 2 + 1, fy = cy(deck + 30);
    w.fillStyle = P.wood[0]; w.fillRect(fx, fy, 1, 22);
    for (let i = 0; i < 9; i++) { const o = Math.round(Math.sin(t * 5 - i * 0.7) * 1); w.fillStyle = i < 2 ? P.red[0] : P.red[1]; w.fillRect(fx + 1 + i, fy + o, 1, 6 - Math.floor(i / 4)); }

    // ghost floors: empty plots waiting for people
    for (const p of state.plots || []) {
      if (p.floor <= n) continue;
      const alpha = extra.ghosts?.[p.floor] ?? 1;
      if (alpha <= 0) continue;
      const b = floorBottom(p.floor), x0 = TX - TW / 2, y0 = cy(b + FH);
      w.save(); w.globalAlpha = alpha;
      w.fillStyle = 'rgba(223,233,245,0.07)'; w.fillRect(x0, y0, TW, FH);
      w.fillStyle = P.ghost;
      const per = 2 * (TW + FH), off = Math.floor(t * 8);
      for (let k = 0; k < per; k++) {
        if (((k + off) % 6) >= 3) continue;
        let x, y;
        if (k < TW) { x = x0 + k; y = y0; } else if (k < TW + FH) { x = x0 + TW - 1; y = y0 + k - TW; }
        else if (k < 2 * TW + FH) { x = x0 + TW - 1 - (k - TW - FH); y = y0 + FH - 1; } else { x = x0; y = y0 + FH - 1 - (k - 2 * TW - FH); }
        w.fillRect(x, y, 1, 1);
      }
      w.restore();
    }

    // gull
    if (extra.gull) { const g = extra.gull; draw(w, gull(g.pose), g.x - 5, cy(g.y) - 5, { flip: g.flip }); if (g.carry) w.drawImage(prop('brick'), Math.round(g.x + (g.flip ? -6 : 3)), cy(g.y) + 1); }

    // the sea, in front of everything below the surface
    for (let x = 0; x < W; x++) {
      const s0 = wl + Math.sin(x * 0.11 + t * 1.6) * 1.2 + Math.sin(x * 0.037 - t * 0.9) * 1.4;
      const top = Math.round(s0);
      const y0 = cy(top);
      w.globalAlpha = 0.82;
      w.fillStyle = P.sea[0]; w.fillRect(x, y0, 1, 2);
      w.fillStyle = P.sea[1]; w.fillRect(x, y0 + 2, 1, 10);
      w.fillStyle = P.sea[2]; w.fillRect(x, y0 + 12, 1, 34);
      w.fillStyle = P.sea[3]; w.fillRect(x, y0 + 46, 1, 80);
      w.fillStyle = P.sea[4]; w.fillRect(x, y0 + 126, 1, H);
      w.globalAlpha = 1;
      if (h2(x, Math.floor(t * 3)) > 0.93 || (Math.sin(x * 0.11 + t * 1.6) > 0.95)) { w.fillStyle = P.foam; w.fillRect(x, y0, 1, 1); }
    }
    // the shark: a fin circling the tower
    for (const sh of extra.hide?.shark ? [] : sharksAt(state, extra.sharkT ?? t)) {
      // its shadow under the water, then the fin
      w.save(); w.globalAlpha = 0.35; w.fillStyle = '#0e1a2a';
      for (let i = -14; i <= 14; i++) { const hh = Math.round(3.2 * Math.sqrt(1 - (i / 15) ** 2)); w.fillRect(Math.round(sh.x + (sh.flip ? i : -i) - 1), cy(wl) + 3, 1, hh); }
      w.restore();
      draw(w, fin(), sh.x - 4, cy(wl) - 7 + Math.round(Math.sin(t * 2 + sh.x * 0.05)), { flip: sh.flip });
      w.fillStyle = P.foam; w.fillRect(Math.round(sh.x + (sh.flip ? 3 : -5)), cy(wl) + 1, 4, 1);
    }
    // moving light streaks on the water, brighter under the sun
    for (let i = 0; i < 60; i++) {
      const row = 2 + Math.floor(hash(i * 3) * 60), sp = 4 + hash(i * 5) * 8;
      const x = Math.floor((hash(i * 7) * W + t * sp * (i & 1 ? 1 : -1)) % W + W) % W;
      const len = 2 + Math.floor(hash(i * 11) * 5);
      w.fillStyle = row < 14 ? P.sea[0] : P.sea[1];
      w.fillRect(x, cy(wl) + row, len, 1);
    }
    for (let i = 0; i < 18; i++) {
      const row = 1 + Math.floor(hash(i * 13 + Math.floor(t * 4)) * 26);
      const x = (extra.sunX ?? 70) - 10 + Math.floor(hash(i * 17 + Math.floor(t * 4)) * 20) - Math.floor(row / 4);
      w.fillStyle = row < 8 ? P.lampHi : P.lamp; w.fillRect(x, cy(wl) + row, 2 + (i % 3), 1);
    }
    // foam where the sea meets the rock and the posts
    for (const fx of [99, 100, 101, 259, 260, 261, 240, 241, 243, 256, 257, 259, 272, 273, 275, 86, 89]) {
      if (h2(fx, Math.floor(t * 5)) > 0.4) { w.fillStyle = P.foam; w.fillRect(fx + Math.round(Math.sin(t * 3 + fx)), cy(wl) - 1 + (fx & 1), 1, 1); }
    }
    // rowboat on the swell, tied to the pier
    const by = wl + Math.sin(t * 1.4) * 1.5 - 1;
    w.drawImage(prop('boat'), 282, cy(by) - 3);
    w.fillStyle = P.wood[3]; for (let i = 0; i < 9; i++) w.fillRect(274 + i, cy(ROCK_TOP - 6 - i * 1.2), 1, 1);

    // camera
    const OW = out.width, OH = out.height;
    // free (the website): any zoom, and the camera may leave the world sideways;
    // the sky and sea carry on past the edges. Videos keep the clamped camera.
    const free = !!extra.free;
    const z = free ? Math.max(camera.z, OH / H) : Math.max(camera.z, OW / W, OH / H), sw = OW / z, sh = OH / z;
    const sx = free ? Math.round(camera.x - sw / 2) : Math.round(clamp(camera.x - sw / 2, 0, W - sw)), sy = Math.round(clamp(cy(camera.y) - sh / 2, 0, H - sh));
    const o = out.getContext('2d'); o.imageSmoothingEnabled = false;
    if (free && (sx < 0 || sx + sw > W)) {
      // tile a 16 px strip of open sky and sea from each edge outwards
      const strip = 16;
      for (let x = -strip; x + strip > sx; x -= strip) o.drawImage(wc, 0, sy, strip, sh, (x - sx) * z, 0, strip * z, OH);
      for (let x = W; x < sx + sw; x += strip) o.drawImage(wc, W - strip, sy, strip, sh, (x - sx) * z, 0, strip * z, OH);
    }
    if (free) {
      const a = Math.max(0, sx), b = Math.min(W, sx + sw);
      if (b > a) o.drawImage(wc, a, sy, b - a, sh, (a - sx) * z, 0, (b - a) * z, OH);
    } else o.drawImage(wc, sx, sy, sw, sh, 0, 0, OW, OH);
    return { toScreen: (wx, wy) => [Math.round((wx - sx) * z), Math.round((cy(wy) - sy) * z)], toWorld: (px, py) => [px / z + sx, H - (py / z + sy)], zoom: z };
  }
  return { render };
}

// a pet walks the owner's path a moment later, so it trails instead of sticking to them
const PETS = new Set(['cat', 'catboy', 'glorbus', 'alienbaby']);
function petOf(tn, go, t, m) {
  if (!PETS.has(tn.wish?.item)) return null;
  const p = go(t - 0.7), dx = m.x - p.x;
  // standing still: sit on the side they last came from
  return { x: p.x, walking: p.walking, flip: Math.abs(dx) > 0.5 ? dx < 0 : p.flip };
}
// residents who live in the sea (the shark), at time t: a slow lap around the tower
export function sharksAt(state, t) {
  return (state.tenants || []).filter(x => x.sea).map(x => {
    const k = seedOf(x.id), a = t * 0.32 + k;
    return { id: x.id, x: TX + Math.sin(a) * 150, flip: Math.cos(a) < 0 };
  });
}
// Everyone living here, going about their day.
export function defaultActors(state, t) {
  const list = [], roof = [];
  for (const tn of state.tenants || []) {
    const look = tn.id === 'founder' ? FOUNDER_LOOK : lookFromHandle(tn.handle);
    const seed = seedOf(tn.id);
    if (tn.sea) continue; // drawn as a fin, see sharksAt
    if (tn.floor && !isFlooded(state, tn.floor)) {
      const go = tt => wander(tt + seed % 7, seed, IX + 14, IX + IW - 26); // keep clear of the walls and the ladder
      const m = go(t);
      if (tn.wish?.item === 'bed') { m.x = IX + IW - 32; m.walking = false; m.flip = false; }
      list.push({ id: tn.id, look, wish: tn.wish?.item, x: m.x, y: floorBottom(tn.floor) + SLAB, walking: m.walking, flip: m.flip, phase: m.phase, pet: petOf(tn, go, t, m) });
    } else roof.push({ tn, look, seed });
  }
  // the roof: a few people wander; a crowd gets a spot each, and the overflow
  // stands on the scaffold plank one floor up
  const deck = topY(state) + SLAB;
  if (roof.length <= 4) for (const { tn, look, seed } of roof) {
    const go = tt => wander(tt + seed % 5, seed, IX + 30, IX + IW - 26), m = go(t);
    list.push({ id: tn.id, look, wish: tn.wish?.item, x: m.x, y: deck, walking: m.walking, flip: m.flip, phase: m.phase, pet: petOf(tn, go, t, m) });
  } else {
    const onDeck = Math.min(roof.length, 12), L = TX - TW / 2;
    roof.forEach(({ tn, look, seed }, i) => {
      const row = i < onDeck ? 0 : 1, k = row ? i - onDeck : i, n = row ? roof.length - onDeck : onDeck;
      const x0 = row ? L + 8 : IX + 10, x1 = row ? L + TW - 18 : IX + IW - 24; // nobody at the very edge
      const home = x0 + (n > 1 ? (k * (x1 - x0)) / (n - 1) : (x1 - x0) / 2);
      const go = tt => wander(tt + seed % 9, seed, home - 3, home + 3, { period: 7 + (seed % 5), speed: 6 }), m = go(t);
      list.push({ id: tn.id, look, wish: tn.wish?.item, x: m.x, y: row ? topY(state) + FH + 1 : deck, walking: m.walking, flip: m.flip, phase: m.phase, pet: petOf(tn, go, t, m) });
    });
  }
  return list;
}
export { FOUNDER_LOOK, GHOST_LOOK, lookFromHandle };
