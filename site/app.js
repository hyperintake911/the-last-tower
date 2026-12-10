// The live site. Same renderer and state as the videos; everything here is
// read-only and static (it can be hosted on GitHub Pages as is).
import { createRenderer, defaultActors } from '../engine/render.js';
import { loadJSON } from '../engine/episode.js';
import { WORLD, floorBottom, floorsBuilt, topY, totalPoints, weekPoints, roomLevel } from '../engine/world.js';
import * as ui from '../engine/ui.js';
import { P } from '../engine/palette.js';
import { text as pixText } from '../engine/font.js';
import { floorTheme } from '../engine/themes.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);

// tiny safe element builder (text is always set as text, never as HTML)
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v; else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (v != null) el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast.k); toast.k = setTimeout(() => (t.style.display = 'none'), 1800); };

// ---------- data ----------
const [latest, rules, config] = await Promise.all([loadJSON('world/state/latest.json'), loadJSON('world/rules.json'), loadJSON('world/config.json')]);
const stateFile = params.get('state') === 'demo' ? 'demo.json' : latest.file;
let state = await loadJSON('world/state/' + stateFile);
const days = latest.days || [latest.day];
// a floor's own name (BAKERY, CLINIC...) or '' for plain rooms
const floorName = f => { if (!f) return ''; const th = floorTheme(f, state.tenants); return th.themed ? th.name : f.type === 'home' ? f.name : ''; };
const floorLabel = n => { const nm = floorName(state.floors[n - 1]); return `Floor ${n}${nm ? ' · ' + nm.toLowerCase() : ''}`; };
const residents = () => state.tenants.filter(t => !t.staff);
const byHandle = q => { const k = q.trim().replace(/^@?/, '@').toLowerCase(); return state.tenants.find(t => t.handle.toLowerCase() === k); };

// ---------- the canvas ----------
const canvas = $('#world'), renderer = createRenderer();
let S = 2;
function resize() {
  S = innerWidth > 1800 ? 3 : 2;   // css px per native px
  canvas.width = Math.ceil(innerWidth / S); canvas.height = Math.ceil(innerHeight / S);
}
addEventListener('resize', resize); resize();

const wide = () => innerWidth > 760;
const sheetW = () => (wide() ? $('#sheet').offsetWidth + 24 : 0);
const sheetH = () => (wide() ? 0 : $('#sheet').offsetHeight + 6);
// the camera aims a world point at the middle of the part of the screen the panel doesn't cover
let cam = { x: WORLD.TX, y: WORLD.ROCK_TOP + 40, z: 3 }, target = { ...cam }, selected = null, drag = null, pulse = 0;
const PAN = 140;                                   // how far past the world's sides you can look
const MAXZ = 6;
const minZ = () => Math.max(0.75, canvas.height / WORLD.H);
const clampTarget = () => {
  target.z = Math.max(minZ(), Math.min(MAXZ, target.z));
  target.x = Math.max(-PAN, Math.min(WORLD.W + PAN, target.x));
  target.y = Math.max(0, Math.min(WORLD.H, target.y));
};
function aim(wx, wy, z = target.z) {
  const ox = sheetW() / 2 / S, oy = sheetH() / 2 / S;          // native px offsets
  z = Math.round(z * S) / S;                                   // a crisp zoom
  target = { x: wx + 16 + ox / z, y: wy - oy / z, z };   // +16: room for the shop signs on the right
  clampTarget();
}
const flyZ = () => Math.max(1.5, Math.min(3, (canvas.height - sheetH() / S) / (WORLD.FH * 2.4)));
function wholeTower() {
  const top = topY(state) + WORLD.FH * 2, bottom = WORLD.WATER0 - 30;
  const usableH = canvas.height - sheetH() / S - 70, usableW = canvas.width - sheetW() / S;
  const z = Math.max(minZ(), Math.min(3, usableH / (top - bottom), usableW / 150));
  aim(WORLD.TX, (top + bottom) / 2, z);
}

// screen (css px) → world point, using the camera we are heading to
const toWorld = (px, py, c = target) => [c.x + (px / S - canvas.width / 2) / c.z, c.y - (py / S - canvas.height / 2) / c.z];
// zoom to z, keeping the world point under (px, py) where it is
function zoomAt(px, py, z) {
  const [wx, wy] = toWorld(px, py);
  target.z = Math.max(minZ(), Math.min(MAXZ, z));
  target.x = wx - (px / S - canvas.width / 2) / target.z;
  target.y = wy + (py / S - canvas.height / 2) / target.z;
  clampTarget();
}
// crisp pixels: once nothing is touching the view, settle on a zoom where every
// world pixel is a whole number of screen pixels (smooth while moving, sharp at rest)
let touched = 0;
const touch = () => { touched = performance.now(); };
function settle() {
  if (pts.size || performance.now() - touched < 180) return;
  const step = 1 / S, z = Math.max(Math.ceil(minZ() / step) * step, Math.round(target.z / step) * step);
  if (Math.abs(z - target.z) > 1e-3) zoomAt(innerWidth / 2, innerHeight / 2, z);
}
function zoomBy(d) { zoomAt(innerWidth / 2, innerHeight / 2, target.z * (d > 0 ? 1.4 : 1 / 1.4)); }

// one finger / mouse drags; two fingers pinch (and pan by their midpoint)
const pts = new Map();
let pinch = null;
canvas.addEventListener('pointerdown', e => {
  touch();
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size === 1) { drag = { x: e.clientX, y: e.clientY, tx: target.x, ty: target.y, moved: false }; canvas.classList.add('dragging'); }
  if (pts.size === 2) {
    const [a, b] = [...pts.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: target.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, tx: target.x, ty: target.y };
    if (drag) drag.moved = true;
  }
});
canvas.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId)) return;
  touch();
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pts.size >= 2) {
    const [a, b] = [...pts.values()];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    target.x = pinch.tx - (mx - pinch.mx) / S / target.z; target.y = pinch.ty + (my - pinch.my) / S / target.z;
    zoomAt(mx, my, pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d);
    pinch.tx = target.x; pinch.ty = target.y; pinch.mx = mx; pinch.my = my; pinch.z = target.z; pinch.d = Math.hypot(a.x - b.x, a.y - b.y);
    return;
  }
  if (!drag) return;
  const dx = (e.clientX - drag.x) / S / target.z, dy = (e.clientY - drag.y) / S / target.z;
  if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 6) drag.moved = true;
  target.x = drag.tx - dx; target.y = drag.ty + dy; clampTarget();
});
const lift = e => {
  pts.delete(e.pointerId);
  if (pts.size < 2) pinch = null;
  if (pts.size === 1) { const [p] = [...pts.values()]; drag = { x: p.x, y: p.y, tx: target.x, ty: target.y, moved: true }; return; }
  canvas.classList.remove('dragging');
  if (e.type === 'pointerup' && drag && !drag.moved) pick(e.clientX / S, e.clientY / S);
  drag = null;
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
// mouse wheel and trackpad: smooth zoom toward the cursor (trackpad pinch arrives as ctrl+wheel);
// a two-finger trackpad swipe sideways pans
canvas.addEventListener('wheel', e => {
  e.preventDefault(); touch();
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(dy)) { target.x += e.deltaX / S / target.z; clampTarget(); return; }
  zoomAt(e.clientX, e.clientY, target.z * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0022)));
}, { passive: false });
// Safari trackpad pinch
canvas.addEventListener('gesturestart', e => { e.preventDefault(); pinch = { z: target.z }; });
canvas.addEventListener('gesturechange', e => { e.preventDefault(); touch(); if (pinch) zoomAt(e.clientX, e.clientY, pinch.z * e.scale); });
canvas.addEventListener('gestureend', e => { e.preventDefault(); pinch = null; });

// who is where right now (same motion as in the videos)
let lastActors = [], lastView = null;
function pick(px, py) {
  if (!lastView) return;
  let best = null, bd = 14;
  for (const a of lastActors) {
    const [x, y] = lastView.toScreen(a.x, a.y + 8);
    const d = Math.hypot(x - px, y - py);
    if (d < bd) { bd = d; best = a; }
  }
  if (best) select(state.tenants.find(t => t.id === best.id), true);
}

const t0 = performance.now();
function frame(now) {
  const t = (now - t0) / 1000;
  settle();
  // ease toward the target at the same speed on any refresh rate
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000); frame.last = now;
  const kp = 1 - Math.exp(-dt * 14), kz = 1 - Math.exp(-dt * 16);
  cam.x += (target.x - cam.x) * kp; cam.y += (target.y - cam.y) * kp;
  cam.z = Math.exp(Math.log(cam.z) + (Math.log(target.z) - Math.log(cam.z)) * kz);
  if (Math.abs(target.z - cam.z) < 0.002) cam.z = target.z;
  const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
  lastActors = defaultActors(state, t);
  lastView = renderer.render(canvas, state, { t, camera: cam, actors: lastActors, extra: { free: true } });
  // name tags: everyone when close, the selected resident always
  const z = lastView.zoom, placed = [];
  const order = [...lastActors].sort((a, b) => (selected && b.id === selected.id) - (selected && a.id === selected.id));
  for (const a of order) {
    const isSel = selected && a.id === selected.id;
    if (!isSel && z < 1.95) continue;
    const tn = state.tenants.find(x => x.id === a.id);
    const [x, y] = lastView.toScreen(a.x + 1, a.y + 17);
    if (x < -40 || x > canvas.width + 40 || y < 0 || y > canvas.height + 30) continue;
    const w = Math.max(40, tn.handle.length * 6), box = [x - w / 2, y - 26, x + w / 2, y];
    if (placed.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    placed.push(box);
    ui.tag(ctx, x, y - (isSel ? 3 + Math.round(Math.abs(Math.sin(t * 4)) * 3) : 0), tn.handle, isSel ? tn.job : '', { color: isSel ? P.gold : P.white });
  }
  if (z >= 1.5) for (const f of state.floors) { // floor numbers on the left wall
    const [x, y] = lastView.toScreen(WORLD.TX - WORLD.TW / 2 - 4, floorBottom(f.n) + WORLD.FH / 2 + 4);
    if (y > -10 && y < canvas.height + 10) { ctx.fillStyle = 'rgba(26,20,32,0.8)'; ctx.fillRect(x - 14, y - 2, 13, 11); drawNum(ctx, f.n, x - 8, y); }
  }
  requestAnimationFrame(frame);
}
const drawNum = (ctx, n, x, y) => pixText(ctx, String(n), x, y, { align: 'center', color: P.gold });

// ---------- header ----------
function header() {
  $('#name').textContent = state.towerName ? state.towerName.toUpperCase() : 'THE TOWER';
  $('#day').textContent = `● DAY ${state.day}`;
  $('#floors').textContent = floorsBuilt(state);
  $('#pop').textContent = state.tenants.length;
  $('#sea').textContent = `+${state.water_m.toFixed(1)}`;
  $('#demo').hidden = !state.demo;
  const newest = [...residents()].sort((a, b) => b.day - a.day).slice(0, 14);
  $('#ticker').replaceChildren(...(newest.length ? newest.map(t => h('i', {}, t.handle)) : [h('i', {}, 'Nobody has moved in yet. Be the first.')]));
  $('#handle2').textContent = config.handle;
}

// ---------- tabs ----------
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => openTab(b.dataset.tab));
function openTab(name) {
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === name);
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== name;
  $('#sheet').classList.remove('min');
}
const grabArrow = () => { $('#grab').textContent = $('#sheet').classList.contains('min') ? '▴' : '▾'; };
$('#grab').addEventListener('click', () => { $('#sheet').classList.toggle('min'); grabArrow(); });
new MutationObserver(grabArrow).observe($('#sheet'), { attributes: true, attributeFilter: ['class'] });

// ---------- ranks ----------
const rankList = (list, key) => [...list].sort((a, b) => key(b) - key(a) || a.day - b.day);
const weekly = t => weekPoints(t, state.day);
function positions(t) {
  const floorMates = residents().filter(x => x.floor === t.floor);
  const fr = rankList(floorMates, weekly), tr = rankList(residents(), weekly);
  const cap = t.floor ? fr[0] : null, council = tr.slice(0, rules.council_size), last = council.at(-1); // the roof has no captain
  return {
    floor: fr.indexOf(t) + 1, floorOf: floorMates.length, tower: tr.indexOf(t) + 1, towerOf: tr.length,
    toCaptain: cap && cap !== t ? weekly(cap) - weekly(t) + 1 : 0,
    toCouncil: council.includes(t) ? 0 : (last ? weekly(last) - weekly(t) + 1 : 0),
    isCaptain: cap === t, inCouncil: council.includes(t),
  };
}

// ---------- my room ----------
const LABEL = { move_in: 'moving in', comments: 'comments', extra: 'extra comments', likes: 'likes on comments', top: 'top comment', tags: 'mentioned friends', recruits: 'recruited', stories: 'stories', votes: 'votes', shops: 'tagged shops' };
const EARN = [
  ['comment', 'Comment on a post', 'Once per post. Every new episode counts.'],
  ['extra_comment', 'Extra comment, same post', `Up to ${rules.points.extra_comment_max} per post.`],
  ['like', 'Each like on your comment', `Up to ${rules.points.like_max} likes per post. Say something worth liking.`],
  ['top_comment', 'Most-liked comment of the day', 'Bonus for the top comment (2+ likes). Ties share it.'],
  ['tag_friend', 'Mention a friend in your comment', `@ them. Up to ${rules.points.tag_friend_max} friends per post.`],
  ['recruit', 'Recruit a friend', 'Tag someone who then moves in. First tag wins.'],
  ['vote', 'Votes for you', `Someone comments "vote ${'@you'}".`],
  ['story', 'Post your room on your story', `Tag ${config.handle}. Use "Share my room" below.`],
  ['tag_shop', 'Tag a Market Floor shop', 'Once per shop.'],
];
function select(t, fly = true) {
  selected = t;
  if (t && fly) aim(t.floor ? WORLD.TX : WORLD.TX, t.floor ? floorBottom(t.floor) + 20 : topY(state) + 20, flyZ());
  if (t) history.replaceState(null, '', `?u=${encodeURIComponent(t.handle.replace(/^@/, ''))}${state.demo ? '&state=demo' : ''}`);
  renderMe();
  openTab('room');
}
function renderMe(missing) {
  const box = $('#me');
  if (missing) {
    box.replaceChildren(h('div', { class: 'card' },
      h('h2', {}, missing), h('div', { class: 'sub' }, 'Not in the tower yet.'),
      h('div', { class: 'note' }, `Comment your name, a job and one fact on ${config.handle}'s latest post. You'll move in with tomorrow's episode.`),
      config.latestPostUrl ? h('a', { class: 'action', href: config.latestPostUrl, target: '_blank', rel: 'noopener' }, 'Open the latest post') : null));
    return;
  }
  const t = selected;
  if (!t) { box.replaceChildren(h('p', { class: 'muted', style: 'font-size:12px' }, 'Type your handle to fly to your room, or tap anyone in the tower.')); return; }
  const lvl = roomLevel(t, rules), pts = totalPoints(t), wk = weekly(t);
  const floor = t.floor ? state.floors[t.floor - 1] : null;
  const pos = t.staff ? null : positions(t);
  const L = rules.room_levels;
  const title = t.staff ? 'Founder' : pos.isCaptain ? `Captain of floor ${t.floor}` : pos.inCouncil ? 'Tower council' : t.floor ? `Resident of floor ${t.floor}` : 'Sleeping on the roof';
  box.replaceChildren(h('div', { class: 'card' },
    h('div', { class: 'row', style: 'justify-content:space-between;align-items:start' },
      h('div', {}, h('h2', {}, t.handle), h('div', { class: 'sub' }, `${t.job}${t.fact ? ' · ' + t.fact : ''}`),
        h('div', { class: 'sub' }, t.floor ? floorLabel(t.floor) : 'On the roof, waiting for a floor', ` · moved in day ${t.day}`)),
      h('button', { class: 'btn ghost', 'aria-label': 'Close', onclick: () => { selected = null; renderMe(); } }, '×')),
    !t.floor ? h('div', { class: 'note' }, `No dry room free yet. The next floor needs ${rules.bricks_per_floor - state.bricks} more bricks (move-ins + follows).`) : null,
    h('button', { class: 'action', onclick: () => shareRoom(t) }, '📸', h('span', {}, h('b', {}, 'Share my room'), h('small', {}, `Post it on your story, tag ${config.handle}: +${rules.points.story} pts`))),
    h('button', { class: 'action blue', onclick: () => copyInvite(t) }, '✉', h('span', {}, h('b', {}, 'Invite a neighbour'), h('small', {}, `+${rules.points.recruit} pts when they move in`))),
    h('div', { class: 'action grey', style: 'cursor:default' }, '⌂', h('span', {}, h('b', {}, title), h('small', {}, t.staff ? 'runs the tower' : pos.toCaptain ? `${pos.toCaptain} pts this week to become captain of floor ${t.floor}` : pos.isCaptain ? 'top of the floor this week' : ''))),
    t.staff ? null : h('div', {},
      h('div', { class: 'stats2' }, h('div', {}, h('b', {}, pts), 'total points', h('br'), h('span', { class: 'sub' }, 'sets your room level')), h('div', {}, h('b', {}, wk), 'this week', h('br'), h('span', { class: 'sub' }, 'sets captains + council'))),
      h('h3', { style: 'color:var(--ink)' }, 'WHERE THE POINTS CAME FROM'),
      h('table', { class: 'break' }, Object.keys(LABEL).map(k => h('tr', {}, h('td', {}, LABEL[k]), h('td', {}, `+${t.points?.[k] || 0}`)))),
      h('h3', { style: 'color:var(--ink)' }, `ROOM LEVEL · ${lvl.index + 1} OF ${L.length}`),
      h('div', { class: 'ladder' }, L.map((l, i) => h('div', { class: i === lvl.index ? 'on' : i < lvl.index ? 'got' : '' }, l.name, h('br'), `${l.min} pts`))),
      lvl.next ? h('div', {}, h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(100 * (pts - lvl.level.min) / (lvl.next.min - lvl.level.min))}%` })), h('div', { class: 'sub' }, `${lvl.next.min - pts} more points to reach ${lvl.next.name}`)) : h('div', { class: 'sub' }, 'Top level. The penthouse is yours.'),
      h('h3', { style: 'color:var(--ink)' }, 'YOUR POSITION · THIS WEEK'),
      h('div', { class: 'ranks' },
        h('div', {}, 'FLOOR ', t.floor || '-', h('br'), h('b', {}, `#${pos.floor || '-'}`), ` of ${pos.floorOf}`, h('br'), h('span', { class: 'sub' }, pos.isCaptain ? 'you are captain' : `${pos.toCaptain} pts to captain`)),
        h('div', {}, 'TOWER', h('br'), h('b', {}, `#${pos.tower}`), ` of ${pos.towerOf}`, h('br'), h('span', { class: 'sub' }, pos.inCouncil ? 'on the council' : `${pos.toCouncil} pts to the council`))),
      h('h3', { style: 'color:var(--ink)' }, 'HOW TO EARN MORE'),
      h('div', { class: 'earn' }, EARN.flatMap(([k, a, b]) => [h('div', { class: 'pts' }, `+${rules.points[k]}`), h('div', {}, h('b', {}, a), h('br'), h('span', { class: 'sub' }, b))]))),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn ghost', onclick: () => { $('#q').value = ''; $('#q').focus(); } }, 'Look up another'))));
}

// ---------- suggestions as you type: handle (with or without @, dots, underscores), job, floor ----------
const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
let sugg = [], hi = -1;
function suggest() {
  const raw = $('#q').value.trim(), q = norm(raw), list = $('#sugg');
  sugg = [];
  if (q && !/^\d+$/.test(raw)) {
    const score = t => {
      const h = norm(t.handle), j = norm(t.job);
      if (h.startsWith(q)) return 0;
      if (h.includes(q)) return 1;
      if (j.startsWith(q)) return 2;
      if (j.includes(q)) return 3;
      return 9;
    };
    sugg = state.tenants.filter(t => !t.staff).map(t => [score(t), t]).filter(([k]) => k < 9)
      .sort((a, b) => a[0] - b[0] || a[1].handle.localeCompare(b[1].handle)).slice(0, 8).map(([, t]) => t);
  }
  hi = sugg.length ? 0 : -1;
  const where = t => t.sea ? 'IN THE SEA' : t.floor ? `FLOOR ${t.floor}` : 'ROOF';
  const mark = (txt, part) => { const i = txt.toLowerCase().indexOf(part.toLowerCase().replace(/^@/, '')); return part && i >= 0 ? [txt.slice(0, i), h('b', {}, txt.slice(i, i + part.replace(/^@/, '').length)), txt.slice(i + part.replace(/^@/, '').length)] : [txt]; };
  list.replaceChildren(...sugg.map((t, i) => h('li', { role: 'option', id: 'sg' + i, class: i === hi ? 'on' : '', 'aria-selected': String(i === hi),
    onpointerdown: e => { e.preventDefault(); pickSugg(t); } },
    h('span', { class: 'sh' }, ...mark(t.handle, raw)), h('span', { class: 'sj' }, t.job), h('span', { class: 'sw' }, where(t)))));
  list.hidden = !sugg.length;
  $('#q').setAttribute('aria-expanded', String(!!sugg.length));
}
function pickSugg(t) { $('#q').value = t.handle; closeSugg(); select(t); $('#q').blur(); }
function closeSugg() { sugg = []; hi = -1; $('#sugg').hidden = true; $('#q').setAttribute('aria-expanded', 'false'); }
$('#q').addEventListener('input', suggest);
$('#q').addEventListener('focus', () => { if ($('#q').value.trim()) suggest(); });
$('#q').addEventListener('blur', () => setTimeout(closeSugg, 120));
$('#q').addEventListener('keydown', e => {
  if ($('#sugg').hidden) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + sugg.length) % sugg.length;
    [...$('#sugg').children].forEach((li, i) => { li.classList.toggle('on', i === hi); li.setAttribute('aria-selected', String(i === hi)); });
    $('#sugg').children[hi]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter' && hi >= 0) { e.preventDefault(); pickSugg(sugg[hi]); }
  else if (e.key === 'Escape') closeSugg();
});

$('#find').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (!q) return;
  if (/^\d+$/.test(q)) { const n = +q; if (n >= 1 && n <= floorsBuilt(state)) { aim(WORLD.TX, floorBottom(n) + 20, flyZ()); selected = null; renderMe(); } else toast(`No floor ${n} yet`); return; }
  const t = byHandle(q);
  if (t) select(t); else { selected = null; renderMe(q.startsWith('@') ? q : '@' + q); }
});

function busy() {
  const top = [...state.floors].sort((a, b) => b.tenants.length - a.tenants.length).slice(0, 8).filter(f => f.tenants.length);
  $('#busy').replaceChildren(...top.map(f => h('button', { class: 'pill', onclick: () => aim(WORLD.TX, floorBottom(f.n) + 20, flyZ()) }, `Floor ${f.n} · `, h('b', {}, f.tenants.length))));
}

// ---------- share image + invite ----------
async function shareRoom(t) {
  const c = document.createElement('canvas'); c.width = 360; c.height = 640;
  const fy = t.floor ? floorBottom(t.floor) + 20 : topY(state) + 20;
  const actors = defaultActors(state, 3.2);
  renderer.render(c, state, { t: 3.2, camera: { x: WORLD.TX, y: fy - 25, z: 3 }, actors });
  const ctx = c.getContext('2d');
  ui.card(ctx, 168, 110, [{ s: t.floor ? `I LIVE ON *FLOOR ${t.floor}*` : 'I SLEEP ON *THE ROOF*', scale: 2 }, { s: t.handle }, { s: t.job }]);
  ui.card(ctx, 168, 440, [{ s: (state.towerName || 'THE TOWER').toUpperCase(), color: P.grey[0] }, { s: 'COMMENT A JOB TO *MOVE IN*' }, { s: config.handle }]);
  const big = document.createElement('canvas'); big.width = 1080; big.height = 1920;
  const b = big.getContext('2d'); b.imageSmoothingEnabled = false; b.drawImage(c, 0, 0, 1080, 1920);
  const blob = await new Promise(r => big.toBlob(r, 'image/png'));
  const file = new File([blob], `tower-${t.handle.replace(/^@/, '')}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: `My room in the tower. ${config.handle}` }); return; } catch { /* cancelled */ } }
  const a = h('a', { href: URL.createObjectURL(blob), download: file.name }); a.click(); toast('Image saved');
}
async function copyInvite(t) {
  const link = `${config.siteUrl || location.origin + location.pathname}?u=${encodeURIComponent(t.handle.replace(/^@/, ''))}`;
  const msg = `I live on floor ${t.floor || 'roof'} of a tower in the sea. Comment your name, job and one fact on ${config.handle}'s latest post and you move in. Tag me: ${t.handle}\n${link}`;
  try { await navigator.clipboard.writeText(msg); toast('Invite copied'); } catch { toast('Copy failed'); }
}

// ---------- ranking ----------
let period = 'week';
for (const b of document.querySelectorAll('#period button')) b.addEventListener('click', () => { period = b.dataset.p; for (const x of document.querySelectorAll('#period button')) x.setAttribute('aria-pressed', x === b); ranking(); });
$('#floorFilter').addEventListener('change', ranking);
function personRow(t, n, value, sub) {
  return h('li', { class: selected === t ? 'me' : '', onclick: () => select(t) }, h('span', { class: 'n' }, n), h('span', {}, t.handle, h('small', {}, sub)), h('span', { class: 'p' }, value));
}
function ranking() {
  const f = $('#floorFilter').value;
  const key = period === 'week' ? weekly : totalPoints;
  const list = rankList(residents().filter(t => !f || String(t.floor) === f), key).slice(0, 100);
  $('#ranking').replaceChildren(...(list.length ? list.map((t, i) => personRow(t, i + 1, key(t), `${t.job} · ${t.floor ? floorLabel(t.floor).toLowerCase() : 'roof'}`)) : [h('li', {}, h('span'), h('span', { class: 'muted' }, 'Nobody yet. The first comment takes #1.'), h('span'))]));
}

// ---------- council ----------
function council() {
  const founder = state.tenants.filter(t => t.staff);
  $('#founder').replaceChildren(...founder.map(t => personRow(t, '★', '', 'founder · floor 1')));
  $('#csize').textContent = rules.council_size;
  const c = rankList(residents(), weekly).slice(0, rules.council_size).filter(t => weekly(t) > 0);
  $('#council').replaceChildren(...(c.length ? c.map((t, i) => personRow(t, i + 1, weekly(t), `${t.job} · ${t.floor ? floorLabel(t.floor).toLowerCase() : 'roof'}`)) : [h('li', {}, h('span'), h('span', { class: 'muted' }, 'Empty. Seats open to the first commenters.'), h('span'))]));
  const caps = state.floors.map(f => ({ f, cap: rankList(residents().filter(t => t.floor === f.n), weekly)[0] })).filter(x => x.cap);
  $('#captains').replaceChildren(...(caps.length ? caps.map(({ f, cap }) => personRow(cap, f.n, weekly(cap), `captain · ${floorName(f).toLowerCase() || 'floor ' + f.n}`)) : [h('li', {}, h('span'), h('span', { class: 'muted' }, 'No captains yet.'), h('span'))]));
}

// ---------- data ----------
function chartLines(svg, series, W = 400, H = 180) {
  const all = series.flatMap(s => s.values), max = Math.max(1, ...all), n = Math.max(2, series[0].values.length);
  const X = i => 30 + (i / (n - 1)) * (W - 40), Y = v => H - 20 - (v / max) * (H - 36);
  const ns = 'http://www.w3.org/2000/svg', el = (t, a) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  svg.replaceChildren();
  for (let g = 0; g <= 4; g++) { const v = (max * g) / 4; svg.append(el('line', { x1: 30, x2: W - 10, y1: Y(v), y2: Y(v), stroke: '#3a3042' })); const tx = el('text', { x: 4, y: Y(v) + 4, fill: '#a59ab0', 'font-size': 10 }); tx.textContent = Math.round(v); svg.append(tx); }
  for (const s of series) {
    if (s.fill) svg.append(el('polygon', { points: `${X(0)},${Y(0)} ${s.values.map((v, i) => `${X(i)},${Y(v)}`).join(' ')} ${X(s.values.length - 1)},${Y(0)}`, fill: s.fill }));
    svg.append(el('polyline', { points: s.values.map((v, i) => `${X(i)},${Y(v)}`).join(' '), fill: 'none', stroke: s.color, 'stroke-width': 3 }));
  }
  series[0].values.forEach((_, i) => { const tx = el('text', { x: X(i), y: H - 4, fill: '#a59ab0', 'font-size': 10, 'text-anchor': 'middle' }); tx.textContent = (state.history?.[i]?.day ?? i + 1); svg.append(tx); });
}
function data() {
  $('#big3').replaceChildren(
    h('div', {}, h('b', {}, state.stats.followers), h('span', {}, 'FOLLOWERS')),
    h('div', {}, h('b', {}, state.sandbags), h('span', {}, 'SANDBAGS')),
    h('div', {}, h('b', {}, `${(floorsBuilt(state) * 3 + 2.5 - state.water_m).toFixed(1)} m`), h('span', {}, 'ABOVE THE SEA')));
  $('#nextFloor').textContent = `${state.bricks} / ${rules.bricks_per_floor} bricks · ${rules.bricks_per_floor - state.bricks} follows to floor ${floorsBuilt(state) + 1}`;
  $('#nextBar').style.width = `${Math.round((100 * state.bricks) / rules.bricks_per_floor)}%`;
  const hist = state.history?.length ? state.history : [{ day: state.day, followers: state.stats.followers, sea: state.water_m, top: floorsBuilt(state) * 3 + 2.5 }];
  chartLines($('#race'), [{ values: hist.map(d => d.top), color: '#ffcc4d', fill: 'rgba(255,204,77,0.12)' }, { values: hist.map(d => d.sea), color: '#3f8f8c', fill: 'rgba(63,143,140,0.35)' }]);
  chartLines($('#followers'), [{ values: hist.map(d => d.followers), color: '#e06a4a', fill: 'rgba(224,106,74,0.15)' }], 400, 120);
  const jobs = {}; for (const t of residents()) jobs[t.job] = (jobs[t.job] || 0) + 1;
  $('#jobs').replaceChildren(...Object.entries(jobs).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([j, n]) => h('span', { class: 'pill' }, j.toLowerCase(), h('b', {}, n))));
  if (!residents().length) $('#jobs').replaceChildren(h('span', { class: 'muted' }, 'No jobs yet: the tower has one resident.'));
  $('#log').replaceChildren(...[...(state.log || [])].reverse().map(l => h('p', {}, l)));
}

// ---------- how ----------
function how() {
  const r = rules;
  $('#rules').replaceChildren(
    h('p', {}, h('b', {}, 'Follow'), ` = ${r.bricks_per_follow} brick. ${r.bricks_per_floor} bricks build a floor.`),
    h('p', {}, h('b', {}, 'Comment'), ' your name, a job and one fact: you move in, with a room.'),
    h('p', {}, h('b', {}, 'Most-liked comment'), " decides tomorrow's choice."),
    h('p', {}, h('b', {}, 'Share'), `: every ${r.shares_per_sandbag} shares = 1 sandbag, which holds the sea back ${r.sandbag_holds_m} m.`),
    h('p', {}, 'The sea rises ', h('b', {}, `${r.water_rise_per_day_m} m a day`), '. Flooded floors move up.'));
  $('#ptsTable').replaceChildren(h('tr', {}, h('td', {}, `+${r.points.move_in}`), h('td', {}, 'Moving in (once)')), ...EARN.map(([k, a]) => h('tr', {}, h('td', {}, `+${r.points[k]}`), h('td', {}, a))));
  $('#levels').replaceChildren(...r.room_levels.map(l => h('span', { class: 'pill' }, l.name, h('b', {}, l.min))));
}

// ---------- floor filter, fabs, time machine, shop ----------
function floorFilter() {
  $('#floorFilter').replaceChildren(h('option', { value: '' }, 'All floors'), ...state.floors.map(f => h('option', { value: String(f.n) }, floorLabel(f.n))));
}
$('#whole').addEventListener('click', wholeTower);
$('#toSea').addEventListener('click', () => aim(WORLD.TX, WORLD.WATER0 + state.water_m * WORLD.M + 20, flyZ()));
$('#help').addEventListener('click', () => openTab('how'));
$('#timeBtn').addEventListener('click', () => { const open = $('#timebar').classList.toggle('open'); $('#timeBtn').setAttribute('aria-pressed', open); });
$('#dayRange').max = days.at(-1); $('#dayRange').min = days[0]; $('#dayRange').value = state.day;
$('#dayRange').addEventListener('input', async e => {
  const d = +e.target.value; $('#dayLabel').textContent = d;
  if (state.demo) return toast('Time machine needs real day files');
  if (!days.includes(d)) return;
  state = await loadJSON(`world/state/day-${String(d).padStart(2, '0')}.json`); refresh();
});
$('#dayLabel').textContent = state.day;
$('#shopBtn').addEventListener('click', () => $('#shopModal').classList.add('open'));
$('#shopModal').addEventListener('click', e => { if (e.target.matches('[data-close]') || e.target.id === 'shopModal') $('#shopModal').classList.remove('open'); });

function refresh() { header(); busy(); ranking(); council(); data(); how(); floorFilter(); if (selected) selected = byHandle(selected.handle) || null; renderMe(); }
refresh();

// arrive: ?u=handle flies to that room, otherwise show the whole tower
const u = params.get('u');
if (!wide() && !params.get('u')) $('#sheet').classList.add('min'); // phones: the tower first, the panel folded
wholeTower(); cam = { ...target };
if (u) { const t = byHandle(u); if (t) { $('#q').value = t.handle; select(t); } else renderMe('@' + u.replace(/^@/, '')); }
requestAnimationFrame(frame);
