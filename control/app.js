// The Control Room page. Reads everything from the local server (scripts/control.mjs);
// every action that goes public asks first. Text from Instagram is only ever set
// as textContent, never as HTML.
import { createRenderer, defaultActors } from '/engine/render.js';
import { WORLD, floorBottom, waterY, topY } from '/engine/world.js';

const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
let O = null, PL = null, INBOX = null, tab = location.hash.slice(1) || 'overview', inboxFilter = 'open';

// ---------- tiny DOM builder ----------
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

// ---------- server calls ----------
async function api(path, body) {
  const r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-tower': '1' }, body: JSON.stringify(body) } : {});
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.statusText);
  return j;
}
function toast(msg, err) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(t._h); t._h = setTimeout(() => (t.className = ''), 2600);
}
function confirmBox(title, text, ok = 'Yes, do it') {
  return new Promise(res => {
    const m = $('#modal'); m.hidden = false;
    m.replaceChildren(h('div', { class: 'box' }, h('h3', {}, title), h('p', { class: 'muted' }, text),
      h('div', { class: 'row' },
        h('button', { class: 'btn sec', onclick: () => { m.hidden = true; res(false); } }, 'Cancel'),
        h('button', { class: 'btn', onclick: () => { m.hidden = true; res(true); } }, ok))));
  });
}

// ---------- jobs (scripts running on the Mac) ----------
const watching = new Set();
async function runTask(task, id, at, label) {
  try {
    const j = await api('run', { task, id, at });
    watch(j.id, label || `${task} ${id || ''}`);
  } catch (e) { toast(e.message, true); }
}
function watch(jobId, label) {
  if (watching.has(jobId)) return; watching.add(jobId);
  const pre = h('pre'), box = h('div', { class: 'job running' },
    h('header', {}, h('b', {}, label), h('button', { class: 'ghost', onclick: () => box.remove() }, '×')), pre);
  $('#jobs').prepend(box);
  const tick = async () => {
    const j = await api('jobs/' + jobId).catch(() => null);
    if (!j) return;
    pre.textContent = j.log.split('\n').filter(Boolean).slice(-40).join('\n'); pre.scrollTop = 1e9;
    box.className = 'job ' + j.status;
    if (j.status === 'running') setTimeout(tick, 1000);
    else { watching.delete(jobId); toast(j.status === 'done' ? `${label}: done` : `${label}: failed`, j.status !== 'done'); load(); if (j.status === 'done') setTimeout(() => box.remove(), 8000); }
  };
  tick();
}

// ---------- numbers ----------
const fmtAgo = iso => { const s = (Date.now() - new Date(iso)) / 1000; return s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`; };
const fmtIn = iso => { let s = (new Date(iso) - Date.now()) / 1000; if (s < 0) return 'due now'; const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60); return hh ? `${hh}h ${mm}m` : `${mm}m`; };
const local = iso => new Date(iso).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
function floodIn(state, rules) {
  // days until the lowest dry floor goes under at today's rise rate
  const rise = rules.water_rise_per_day_m || 1;
  for (let n = 1; n <= state.floors.length; n++) {
    const gap = floorBottom(n) + WORLD.SLAB - waterY(state.water_m);
    if (gap >= 0) return { floor: n, days: Math.max(1, Math.ceil(gap / (WORLD.M * rise))) };
  }
  return null;
}

// ---------- what needs you ----------
function todos() {
  const out = [], latest = O.latest.day;
  for (const d of PL.days) {
    const N = `Day ${d.day}`, prevPosted = d.day === 1 || O.schedule.posts.some(p => p.id === `day-${pad(d.day - 1)}` && p.posted);
    if (d.posted) continue;
    if (d.queued) { out.push({ kind: 'info', t: `${N} posts automatically in ${fmtIn(d.queued)}`, s: local(d.queued) + ' · GitHub posts it, your Mac can be off', btn: ['Cancel', () => cancel(d)] }); continue; }
    if (!d.input && !d.state) {
      if (!prevPosted) continue;
      // comments keep coming all day: they close at the cutoff (10 PM), then the video gets made
      const pullAt = new Date(O.best.cutoff);
      if (Date.now() < pullAt) out.push({ kind: 'info', t: `${N}: comments are still coming in`, s: `They close ${local(pullAt)} (in ${fmtIn(pullAt)}). Then pull, make the video, and it posts ${local(O.best.at)}`, btn: ['Pull now anyway', () => runTask('comments', null, null, 'Pull comments')] });
      else out.push({ t: `Pull the comments for ${N}`, s: `Comments closed. Make the video, it posts ${local(O.best.at)} (in ${fmtIn(O.best.at)})`, btn: ['Pull comments', () => runTask('comments', null, null, 'Pull comments')] });
      continue;
    }
    if (d.input && !d.state) {
      const r = d.review;
      out.push({ t: `Review ${r.total} new residents for ${N}`, s: r.nojob ? `${r.nojob} have no job yet` : 'Check jobs, leave anyone out, then advance the world', btn: ['Review', () => go('episode')] });
      continue;
    }
    if (!d.episode) { out.push({ t: `${N} needs its episode`, s: 'Ask Claude: "Build the Day ' + d.day + ' episode"', btn: ['Copy request', () => copy(`Build the Day ${d.day} episode for The Last Tower`)] }); continue; }
    if (!d.voice) { out.push({ t: `Make the voice and sound for ${N}`, s: 'ElevenLabs voice + sound mix', btn: ['Make sound', () => runTask('sound', d.id, null, `Sound ${d.id}`)] }); continue; }
    if (!d.video || d.video.stale) { out.push({ t: `${d.video ? 'Re-render' : 'Render'} ${N}`, s: d.video ? 'The episode changed since the last render' : 'About a minute', btn: ['Render', () => runTask('render', d.id, null, `Render ${d.id}`)] }); continue; }
    if (!d.cover) { out.push({ t: `Make the ${N} cover`, btn: ['Make cover', () => runTask('thumb', d.id, null, `Cover ${d.id}`)] }); continue; }
    if (!d.caption) { out.push({ t: `Write the ${N} caption`, btn: ['Write', () => go('episode')] }); continue; }
    out.push({ t: `${N} is ready. Approve it to post`, s: `Posts ${local(O.best.at)} (${O.best.why})`, btn: ['Watch & approve', () => go('episode')] });
  }
  const wd = WISHES?.at(-1), wopen = wd?.items.filter(i => !i.decision).length;
  if (wopen) out.unshift({ t: `${wopen} wish proposals for ${wd.title?.replace(' wishes', '') || wd.id} need your OK`, s: 'Approve or reject each one', btn: ['Review wishes', () => go('wishes')] });
  for (const d of PL.drafts) out.push({ t: `${d.replies.filter(r => !r.sent).length} reply drafts for ${d.id} are waiting`, s: 'Read them, edit, then send (spaced out)', btn: ['Review', () => go('inbox')] });
  const open = INBOX?.comments.filter(c => !c.mine && !c.answered && !c.hidden).length;
  if (open) out.push({ kind: 'info', t: `${open} comments without a reply`, s: 'Replying early helps the Reel spread', btn: ['Open', () => go('inbox')] });
  if (O.account.error) out.unshift({ t: 'Instagram is not answering', s: O.account.error });
  return out;
}
async function cancel(d) {
  if (await confirmBox(`Cancel ${d.id}?`, `It won't post at ${local(d.queued)}. You can approve it again any time.`, 'Cancel the post')) runTask('unqueue', d.id, null, `Cancel ${d.id}`);
}
function copy(s) { navigator.clipboard?.writeText(s).then(() => toast('Copied. Paste it to Claude'), () => toast(s)); }
function go(t) { tab = t; location.hash = t; render(); }

// ---------- views ----------
function viewOverview() {
  const s = O.state, a = O.account, prev = O.prev, best = O.best;
  const roof = s.tenants.filter(t => !t.floor).length;
  const per = O.rules.bricks_per_floor || 20;
  const fol = a.followers_count ?? s.stats.followers, dFol = prev ? fol - prev.stats.followers : null;
  const flood = floodIn(s, O.rules);
  const next = O.schedule.posts.filter(p => !p.posted).sort((x, y) => x.at.localeCompare(y.at))[0];
  const last = a.media?.[0];

  const stats = h('div', { class: 'stats' },
    h('div', { class: 'stat gold' }, h('span', {}, 'FOLLOWERS'), h('b', {}, fol), h('small', {}, dFol != null ? h('span', { class: dFol >= 0 ? 'up' : 'down' }, `${dFol >= 0 ? '+' : ''}${dFol}`) : '', ' since Day ' + (s.day - 1 || 1))),
    h('div', { class: 'stat' }, h('span', {}, 'DAY'), h('b', {}, s.day), h('small', {}, s.towerName || 'tower unnamed')),
    h('div', { class: 'stat' }, h('span', {}, 'RESIDENTS'), h('b', {}, s.tenants.length), h('small', {}, roof ? `${roof} sleeping on the roof` : 'everyone has a room')),
    h('div', { class: 'stat' }, h('span', {}, `FLOOR ${s.floors.length + 1}`), h('b', {}, `${s.bricks}/${per}`), h('div', { class: 'meter' }, h('i', { style: `width:${Math.min(100, (s.bricks / per) * 100)}%` })), h('small', {}, `${per - s.bricks} bricks to go (move-ins + follows)`)),
    h('div', { class: 'stat sea' + (flood && flood.days <= 3 ? ' alert' : '') }, h('span', {}, 'SEA'), h('b', {}, `+${s.water_m} m`), h('small', {}, flood ? `floor ${flood.floor} floods in ~${flood.days} days` : 'all floors under')),
    h('div', { class: 'stat' }, h('span', {}, 'NEXT POST'), h('b', {}, next ? fmtIn(next.at) : '—'), h('small', {}, next ? `${next.id} · ${local(next.at)}` : 'nothing scheduled')),
  );

  const list = todos();
  const needs = h('div', { class: 'panel' }, h('h2', {}, 'NEEDS YOU'),
    list.length ? h('div', { class: 'todo' }, list.map(i => h('div', { class: 'item ' + (i.kind || '') },
      h('div', { class: 't' }, i.t, i.s && h('small', {}, i.s)),
      i.btn && h('button', { class: 'btn' + (i.kind === 'info' ? ' sec' : ''), onclick: i.btn[1] }, i.btn[0]))))
      : h('div', { class: 'empty' }, 'Nothing waiting on you. The next post goes out by itself.'));

  const posts = h('div', { class: 'panel' }, h('h2', {}, 'RECENT POSTS'),
    a.media?.length ? h('div', { class: 'posts' }, a.media.slice(0, 4).map(m => h('a', { class: 'post', href: m.permalink, target: '_blank' },
      h('img', { src: m.thumbnail_url || '', alt: '', referrerPolicy: 'no-referrer' }),
      h('div', {}, h('b', {}, (m.caption || '').split(/[.\n]/)[0].slice(0, 26)), h('br'), `♥ ${m.like_count ?? 0}  💬 ${m.comments_count ?? 0}`, h('br'), h('span', { class: 'muted' }, fmtAgo(m.timestamp))))))
      : h('div', { class: 'empty' }, a.error || 'No posts yet'));

  const canvas = h('canvas', { class: 'tower', width: 360, height: 640 });
  drawTower(canvas, s);
  const side = h('div', {},
    h('div', { class: 'panel' }, h('h2', {}, `THE TOWER · DAY ${s.day}`), canvas,
      h('p', { class: 'muted', style: 'margin:8px 0 0;font-size:11px' }, 'As it looks on the site. ', h('a', { href: O.config.siteUrl, target: '_blank' }, 'Open the site ↗'))),
    h('div', { class: 'panel' }, h('h2', {}, 'LATEST REEL'), last ? h('dl', { class: 'kv' },
      h('dt', {}, 'posted'), h('dd', {}, fmtAgo(last.timestamp)),
      h('dt', {}, 'likes'), h('dd', {}, last.like_count ?? 0),
      h('dt', {}, 'comments'), h('dd', {}, last.comments_count ?? 0),
      h('dt', {}, 'per follower'), h('dd', {}, fol ? ((last.like_count + last.comments_count) / fol).toFixed(1) + ' interactions' : '—')) : h('div', { class: 'empty' }, '—')),
    h('div', { class: 'panel' }, h('h2', {}, 'STORY SO FAR'), h('ol', { class: 'log' }, (s.log || []).slice(-8).map(l => h('li', {}, l)))));
  return h('div', {}, stats, h('div', { class: 'grid' }, h('div', {}, needs, posts), side));
}

let towerRAF = 0;
function drawTower(canvas, state) {
  const r = createRenderer();
  const top = topY(state) + WORLD.FH, bottom = WORLD.WATER0 - 40;
  const z = Math.min(2.2, 560 / (top - bottom + 120));
  const cam = { x: WORLD.TX, y: (top + bottom) / 2 + 20, z };
  cancelAnimationFrame(towerRAF);
  const loop = now => {
    if (!canvas.isConnected) return;
    const t = now / 1000;
    r.render(canvas, state, { t, camera: cam, actors: defaultActors(state, t) });
    towerRAF = requestAnimationFrame(loop);
  };
  towerRAF = requestAnimationFrame(loop);
}

// the day being made: first one not posted yet
function viewEpisode() {
  const d = PL.days.find(x => !x.posted) || PL.days.at(-1);
  if (!d) return h('div', { class: 'panel' }, 'No days yet.');
  const prevPosted = d.day === 1 || O.schedule.posts.some(p => p.id === `day-${pad(d.day - 1)}` && p.posted);
  const locked = !!(d.queued || d.posted);
  const step = (n, done, title, sub, act, wait) => h('div', { class: 'step ' + (done ? 'done' : wait ? 'wait' : 'now') },
    h('div', { class: 'n' }, done ? '✓' : n), h('div', {}, title, sub && h('small', {}, sub)), act || '');
  const B = (label, fn, cls = 'btn small') => h('button', { class: cls, onclick: fn, disabled: locked }, label);

  const steps = h('div', { class: 'steps' },
    step(1, d.input || d.state, 'Pull comments', d.input ? 'Draft saved. Pulling again keeps your edits.' : prevPosted ? 'From the latest Reel' : `Waits for Day ${d.day - 1} to post`,
      prevPosted && B(d.input ? 'Pull again' : 'Pull', () => runTask('comments', null, null, 'Pull comments'), d.input ? 'btn sec small' : 'btn small'), !prevPosted),
    step(2, d.state, 'Review the new residents', d.review ? `${d.review.total} comments · ${d.review.skipped} left out${d.review.nojob ? ` · ${d.review.nojob} without a job` : ''}` : 'After pulling', null, !d.input),
    step(3, d.state, 'Advance the world', d.state ? 'World saved for Day ' + d.day : 'Applies follows, move-ins and the sea',
      d.input && B(d.state ? 'Redo' : 'Advance', async () => { if (await confirmBox(`Advance to Day ${d.day}?`, 'Moves everyone in, adds the bricks and raises the sea, from the reviewed list.')) runTask('advance', null, null, `Advance to Day ${d.day}`); }, d.state ? 'btn sec small' : 'btn small'), !d.input),
    step(4, d.episode, 'Write the episode', d.episode ? `episodes/${d.id}.js` : 'Claude writes it from the day\'s events',
      !d.episode && d.state && h('button', { class: 'btn small', onclick: () => copy(`Build the Day ${d.day} episode for The Last Tower`) }, 'Copy request'), !d.state),
    step(5, d.voice, 'Voice and sound', d.voice ? 'Mixed' : '', d.episode && B(d.voice ? 'Redo' : 'Make', () => runTask('sound', d.id, null, `Sound ${d.id}`), d.voice ? 'btn sec small' : 'btn small'), !d.episode),
    step(6, d.video && !d.video.stale, 'Render the video', d.video ? (d.video.stale ? 'Out of date: the episode changed' : `${(d.video.size / 1e6).toFixed(1)} MB · ${fmtAgo(new Date(d.video.mtime).toISOString())}`) : '',
      d.voice && B(d.video && !d.video.stale ? 'Redo' : 'Render', () => runTask('render', d.id, null, `Render ${d.id}`), d.video && !d.video.stale ? 'btn sec small' : 'btn small'), !d.voice),
    step(7, d.cover, 'Cover', '', d.episode && B(d.cover ? 'Redo' : 'Make', () => runTask('thumb', d.id, null, `Cover ${d.id}`), d.cover ? 'btn sec small' : 'btn small'), !d.episode),
    step(8, !!d.caption, 'Caption', d.caption ? d.caption.split('\n')[0] : 'Write it below', null, !d.episode),
    step(9, d.queued || d.posted, 'Approve and schedule', d.posted ? `Posted ${fmtAgo(d.posted.at)}` : d.queued ? `Posts ${local(d.queued)} (in ${fmtIn(d.queued)})` : `Posts ${local(O.best.at)} · ${O.best.why}`,
      d.queued ? h('button', { class: 'btn sec small', onclick: () => cancel(d) }, 'Cancel')
        : !d.posted && h('button', { class: 'btn', disabled: !(d.video && !d.video.stale && d.cover && d.caption), onclick: () => approve(d) }, 'Approve'), !(d.video && d.cover && d.caption)),
  );

  const left = [h('div', { class: 'panel' }, h('h2', {}, `DAY ${d.day} · STEP BY STEP`), steps)];
  if (d.input && !d.state) left.push(reviewPanel(d));
  if (d.episode) {
    const ta = h('textarea', { rows: 12, value: d.caption || '', disabled: locked });
    left.push(h('div', { class: 'panel' }, h('h2', {}, 'CAPTION'), ta, h('div', { style: 'display:flex;gap:8px;margin-top:8px;align-items:center' },
      h('button', { class: 'btn small', disabled: locked, onclick: async () => { await api('caption/' + d.id, { text: ta.value }); toast('Caption saved'); load(); } }, 'Save caption'),
      h('small', { class: 'muted' }, `${ta.value.length}/2200`))));
  }
  const right = h('div', {}, h('div', { class: 'panel' }, h('h2', {}, 'PREVIEW'),
    d.video ? h('video', { src: `/out/${d.id}.mp4?${d.video.mtime}`, controls: true, playsInline: true, style: 'width:100%;border-radius:4px;background:#000' }) : h('div', { class: 'empty' }, 'No video yet'),
    d.cover ? h('img', { src: `/out/thumbs/${d.id}.png?${d.cover.mtime}`, style: 'width:100%;margin-top:10px;border-radius:4px' }) : ''));
  return h('div', { class: 'grid' }, h('div', {}, left), right);
}

async function approve(d) {
  const at = O.best.at;
  const ok = await confirmBox(`Post Day ${d.day} to Instagram?`,
    `It will post by itself at ${local(at)} your time (${O.best.why}).\n\nIt uploads the video, puts the cover and the day's world on the site, and GitHub posts it on time. Your Mac can be off.`, 'Approve & schedule');
  if (ok) runTask('queue', d.id, null, `Schedule ${d.id}`);
}

function reviewPanel(d) {
  const box = h('div', { class: 'panel' }, h('h2', {}, 'NEW RESIDENTS · REVIEW'), h('div', { class: 'empty' }, 'Loading…'));
  api('input/' + d.id).then(inp => {
    const rows = inp.comments.map(c => {
      const job = h('input', { type: 'text', value: c.job || '', placeholder: 'JOB' }), fact = h('input', { type: 'text', value: c.fact || '', placeholder: 'fact (optional)' });
      const skip = h('input', { type: 'checkbox', checked: !!c.skip });
      const tr = h('tr', { class: c.skip ? 'skip' : '' },
        h('td', {}, h('a', { href: `https://instagram.com/${c.handle.slice(1)}`, target: '_blank' }, c.handle)),
        h('td', { class: 'muted' }, c.text), h('td', {}, job), h('td', {}, fact), h('td', {}, c.likes ? `♥${c.likes}` : ''),
        h('td', {}, h('label', {}, skip, ' leave out')));
      skip.onchange = () => tr.className = skip.checked ? 'skip' : '';
      return { c, job, fact, skip, tr };
    });
    const shares = h('input', { type: 'number', value: inp.shares ?? 0, min: 0, style: 'width:90px' });
    box.replaceChildren(h('h2', {}, `NEW RESIDENTS · ${inp.comments.length} COMMENTS · ${inp.followers} FOLLOWERS`),
      h('p', { class: 'muted', style: 'margin-top:0' }, 'First to comment gets the first room. Fix jobs so they read well on screen; tick "leave out" for anything you would not air.'),
      h('table', {}, h('thead', {}, h('tr', {}, ['HANDLE', 'THEIR COMMENT', 'JOB', 'FACT', '', ''].map(x => h('th', {}, x)))), h('tbody', {}, rows.map(r => r.tr))),
      h('div', { style: 'display:flex;gap:10px;align-items:center;margin-top:12px' },
        h('label', { class: 'muted' }, 'Shares ', shares),
        h('button', { class: 'btn', onclick: async () => {
          await api('input/' + d.id, { shares: shares.value, comments: rows.map(r => ({ handle: r.c.handle, job: r.job.value, fact: r.fact.value, skip: r.skip.checked })) });
          toast('Saved'); load();
        } }, 'Save review')));
  }).catch(e => box.replaceChildren(h('div', { class: 'empty' }, e.message)));
  return box;
}

// ---------- wishes: approve or reject each proposal ----------
let WISHES = null;
function viewWishes() {
  if (!WISHES) return h('div', { class: 'panel' }, 'Loading…');
  if (!WISHES.length) return h('div', { class: 'panel empty' }, 'No wish proposals yet. Ask Claude to read the comments and propose wishes.');
  const doc = WISHES.at(-1);                         // the newest day
  const set = async (it, change) => {
    Object.assign(it, change); render();
    try { Object.assign(it, await api(`wishes/${doc.id}`, { id: it.id, ...change })); } catch (e) { toast(e.message, true); }
    render();
  };
  const n = { yes: 0, no: 0, open: 0 };
  for (const it of doc.items) n[it.decision || 'open']++;
  const card = it => h('div', { class: 'wish ' + (it.decision || '') },
    h('div', { class: 'wtop' }, h('b', {}, it.who), it.flag ? h('span', { class: 'pill red' }, '⚠ ' + it.flag) : ''),
    h('div', { class: 'asked' }, '“' + it.asked + '”'),
    h('div', { class: 'grant' }, h('span', { class: 'muted' }, 'Plan: '), it.grant),
    it.options ? h('div', { class: 'opts' }, it.options.map((o, i) => h('button', { class: 'opt' + (it.choice === i ? ' on' : ''), onclick: () => set(it, { choice: i }) },
      h('span', { class: 'dot' }, it.choice === i ? '●' : '○'), o))) : '',
    h('div', { class: 'wact' },
      h('button', { class: 'btn small ' + (it.decision === 'yes' ? 'yes' : 'sec'), onclick: () => set(it, { decision: it.decision === 'yes' ? null : 'yes' }) }, it.decision === 'yes' ? '✓ Approved' : 'Approve'),
      h('button', { class: 'btn small ' + (it.decision === 'no' ? 'red' : 'sec'), onclick: () => set(it, { decision: it.decision === 'no' ? null : 'no' }) }, it.decision === 'no' ? '✕ Rejected' : 'Reject'),
      h('input', { class: 'wnote', placeholder: 'Note for Claude (optional)', value: it.note || '', onchange: e => set(it, { note: e.target.value }) })));
  const groups = [...new Set(doc.items.map(i => i.group))];
  return h('div', {},
    h('div', { class: 'panel wsum' },
      h('h2', {}, doc.title || doc.id),
      h('p', { class: 'muted' }, 'Tick what you approve. It saves as you click. When you are done, tell Claude: "wishes are done".'),
      h('div', { class: 'row' },
        h('span', { class: 'pill green' }, `${n.yes} approved`), h('span', { class: 'pill red' }, `${n.no} rejected`), h('span', { class: 'pill gold' }, `${n.open} to decide`),
        n.open ? h('button', { class: 'btn small sec', onclick: async () => { for (const it of doc.items.filter(i => !i.decision)) await set(it, { decision: 'yes' }); toast('All the rest approved'); } }, 'Approve all the rest') : '')),
    groups.map(g => h('div', { class: 'panel' }, h('h2', {}, g.toUpperCase()), h('div', { class: 'wishes' }, doc.items.filter(i => i.group === g).map(card)))));
}

function viewInbox() {
  const panel = h('div', { class: 'panel' });
  const wrap = h('div', { class: 'grid' }, h('div', {}, panel), h('div', {}, draftsPanel(), newCommentPanel()));
  if (!INBOX) { panel.append(h('div', { class: 'empty' }, 'Loading comments…')); return wrap; }
  const all = INBOX.comments.filter(c => !c.mine);
  const list = inboxFilter === 'open' ? all.filter(c => !c.answered && !c.hidden) : inboxFilter === 'hidden' ? all.filter(c => c.hidden) : all;
  const f = (k, label) => h('button', { class: 'ghost' + (inboxFilter === k ? ' on' : ''), onclick: () => { inboxFilter = k; render(); } }, label);
  panel.append(h('div', {}, h('h2', {}, 'COMMENTS ON YOUR LAST 3 REELS'), h('div', { class: 'filters' }, f('open', `Not replied (${all.filter(c => !c.answered && !c.hidden).length})`), f('all', `All (${all.length})`), f('hidden', 'Hidden')),
    list.length ? list.map(c => {
      const input = h('input', { type: 'text', placeholder: `Reply to @${c.username}…`, maxLength: 300 });
      const send = async () => {
        if (!input.value.trim()) return;
        if (!(await confirmBox(`Reply to @${c.username}?`, `"${input.value.trim()}"\n\nPosts publicly from @${INBOX.username}.`, 'Send reply'))) return;
        try { await api('reply', { id: c.id, text: input.value }); toast('Replied'); INBOX = await api('inbox'); render(); } catch (e) { toast(e.message, true); }
      };
      input.onkeydown = e => { if (e.key === 'Enter') send(); };
      return h('div', { class: 'comment' },
        h('div', { class: 'who' }, h('b', {}, '@' + c.username), h('small', {}, `${fmtAgo(c.at)} · ${c.post}`), c.likes ? h('span', { class: 'pill' }, '♥ ' + c.likes) : '', c.hidden ? h('span', { class: 'pill red' }, 'hidden') : '',
          h('span', { class: 'acts' }, h('a', { href: c.permalink, target: '_blank', class: 'muted' }, 'open ↗'),
            h('button', { class: 'ghost', title: c.hidden ? 'Show it again' : 'Hide from everyone but them', onclick: async () => { try { await api('hide', { id: c.id, hide: !c.hidden }); toast(c.hidden ? 'Shown' : 'Hidden'); INBOX = await api('inbox'); render(); } catch (e) { toast(e.message, true); } } }, c.hidden ? 'unhide' : 'hide'))),
        h('div', {}, c.text),
        c.ourReply && h('div', { class: 'ours' }, c.ourReply),
        !c.answered && h('div', { class: 'reply' }, input, h('button', { class: 'btn small', onclick: send }, 'Reply')));
    }) : h('div', { class: 'empty' }, inboxFilter === 'open' ? 'All caught up.' : 'None.')));
  return wrap;
}

function draftsPanel() {
  const p = h('div', { class: 'panel' }, h('h2', {}, 'REPLY DRAFTS'));
  if (!PL.drafts.length) { p.append(h('div', { class: 'empty' }, 'No drafts waiting. Ask Claude to draft replies for the latest comments.')); return p; }
  for (const d of PL.drafts) {
    const rows = d.replies.filter(r => !r.sent).map(r => ({ r, ta: h('textarea', { rows: 2, value: r.text, style: 'min-height:44px' }), keep: h('input', { type: 'checkbox', checked: true }) }));
    p.append(h('div', {}, h('h3', { style: 'margin:6px 0' }, d.id),
      rows.map(x => h('div', { style: 'margin-bottom:10px' }, h('label', { class: 'muted' }, x.keep, ' ', x.r.to), x.ta)),
      h('button', { class: 'btn', onclick: async () => {
        const keep = rows.filter(x => x.keep.checked).map(x => ({ id: x.r.id, text: x.ta.value }));
        if (!keep.length) return;
        if (!(await confirmBox(`Send ${keep.length} replies?`, `They go out from your account 2–6 minutes apart (about ${keep.length * 4} minutes in all), so it doesn't look like a bot. Unticked drafts are dropped. Keep this Mac awake until it finishes.`, 'Send them'))) return;
        await api('drafts/' + d.id, { replies: keep });
        runTask('replies', d.id, null, `Replies ${d.id}`);
      } }, 'Approve & send')));
  }
  return p;
}

function newCommentPanel() {
  const m = O.account.media?.[0];
  const ta = h('textarea', { rows: 3, placeholder: 'e.g. The website is live, find your room: link in bio', maxLength: 300 });
  return h('div', { class: 'panel' }, h('h2', {}, 'COMMENT ON THE LATEST REEL'), ta,
    h('button', { class: 'btn', style: 'margin-top:8px', disabled: !m, onclick: async () => {
      if (!ta.value.trim()) return;
      if (!(await confirmBox('Post this comment?', `"${ta.value.trim()}"\n\nOn your latest Reel, from your account. Pin it in the app if you want it on top.`, 'Post comment'))) return;
      try { await api('comment', { media: m.id, text: ta.value }); toast('Commented'); ta.value = ''; INBOX = await api('inbox'); } catch (e) { toast(e.message, true); }
    } }, 'Post comment'));
}

function viewResidents() {
  const s = O.state, q = h('input', { type: 'search', placeholder: 'Search a handle or a job…' });
  const total = t => Object.values(t.points || {}).reduce((a, b) => a + b, 0);
  const body = h('tbody');
  const fill = () => {
    const k = q.value.toLowerCase();
    body.replaceChildren(...s.tenants.filter(t => !k || (t.handle + ' ' + t.job).toLowerCase().includes(k)).sort((a, b) => total(b) - total(a)).map(t => h('tr', {},
      h('td', {}, t.id === 'founder' ? O.config.handle : h('a', { href: `https://instagram.com/${t.handle.slice(1)}`, target: '_blank' }, t.handle)),
      h('td', {}, t.job || 'FOUNDER'), h('td', {}, t.floor ? `floor ${t.floor}` : h('span', { class: 'pill gold' }, 'roof')),
      h('td', {}, total(t)), h('td', { class: 'muted' }, `Day ${t.day || 1}`), h('td', { class: 'muted' }, t.fact || ''))));
  };
  q.oninput = fill; fill();
  const floors = h('div', { class: 'panel' }, h('h2', {}, 'FLOORS'), h('table', {}, h('tbody', {}, s.floors.map(f => h('tr', {}, h('td', {}, `Floor ${f.n}`), h('td', {}, f.name || f.type), h('td', { class: 'muted' }, `${f.tenants.length} living here`))))));
  return h('div', { class: 'grid' }, h('div', { class: 'panel' }, h('h2', {}, `${s.tenants.length} RESIDENTS`), q, h('table', { style: 'margin-top:10px' },
    h('thead', {}, h('tr', {}, ['HANDLE', 'JOB', 'WHERE', 'POINTS', 'SINCE', 'FACT'].map(x => h('th', {}, x)))), body)), floors);
}

function viewSchedule() {
  const posts = [...O.schedule.posts].sort((a, b) => b.at.localeCompare(a.at));
  const b = O.best, max = Math.max(1, ...b.hist);
  const hours = h('div', { class: 'hours' }, b.hist.map((n, i) => h('i', { class: i === b.hour ? 'post' : n === max ? 'peak' : '', style: `height:${Math.max(3, (n / max) * 100)}%`, title: `${i}:00 UTC · ${n} comments` })));
  const runs = O.actions;
  return h('div', { class: 'grid' }, h('div', {},
    h('div', { class: 'panel' }, h('h2', {}, 'POSTS'), h('table', {}, h('thead', {}, h('tr', {}, ['EPISODE', 'WHEN', 'STATUS', ''].map(x => h('th', {}, x)))),
      h('tbody', {}, posts.map(p => h('tr', {}, h('td', {}, p.id), h('td', {}, local(p.posted || p.at)),
        h('td', {}, p.posted ? h('span', { class: 'pill green' }, 'posted') : h('span', { class: 'pill gold' }, `in ${fmtIn(p.at)}`)),
        h('td', {}, p.url ? h('a', { href: p.url, target: '_blank' }, 'open ↗') : h('button', { class: 'btn sec small', onclick: () => cancel({ id: p.id, queued: p.at }) }, 'Cancel'))))))),
    h('div', { class: 'panel' }, h('h2', {}, 'WHEN YOUR AUDIENCE COMMENTS (UTC)'), hours,
      h('div', { class: 'hourlabels' }, [0, 6, 12, 18, 23].map(x => h('span', {}, x + ':00'))),
      h('p', { class: 'muted' }, `Gold: busiest hour. Blue: when new posts go out, ${local(b.at)} your time. From ${b.comments} comments; it updates as more come in.`))),
    h('div', { class: 'panel' }, h('h2', {}, 'AUTO-POSTER (GITHUB)'),
      runs ? h('ol', { class: 'log' }, runs.map(r => h('li', {}, h('b', {}, r.conclusion || r.status), ` · ${r.event === 'schedule' ? 'timer' : 'manual'} · ${fmtAgo(r.createdAt)} `, h('a', { href: r.url, target: '_blank' }, '↗'))))
        : h('div', { class: 'empty' }, 'Could not read GitHub'),
      h('p', { class: 'muted', style: 'font-size:11px' }, 'Checks every 15 minutes and posts whatever is due.')));
}

// ---------- shell ----------
function health() {
  const a = O.account, runs = O.actions || [], lastRun = runs[0];
  const items = [
    [a.error ? 'bad' : 'ok', a.error ? 'Instagram: error' : `@${a.username}`],
    (() => {
      const timer = runs.find(r => r.event === 'schedule');
      if (lastRun?.conclusion === 'failure') return ['bad', 'Auto-poster failed'];
      if (!timer) return ['warn', 'Auto-poster: timer not started yet'];
      const late = Date.now() - new Date(timer.createdAt) > 75 * 60e3;
      return [late ? 'warn' : 'ok', late ? `Auto-poster: last tick ${fmtAgo(timer.createdAt)}` : 'Auto-poster OK'];
    })(),
    [O.site.ok ? (O.site.day === O.latest.day ? 'ok' : 'warn') : 'bad', O.site.ok ? `Site: Day ${O.site.day}` : 'Site down'],
  ];
  $('#health').replaceChildren(...items.map(([c, t]) => h('span', { class: c }, t)));
  const open = INBOX?.comments.filter(c => !c.mine && !c.answered && !c.hidden).length;
  $('#inboxCount').textContent = open || '';
  const undecided = WISHES?.at(-1)?.items.filter(i => !i.decision).length;
  $('#wishCount').textContent = undecided || '';
}
function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'wishes' && (!O || !PL)) { $('#main').replaceChildren(viewWishes()); return; } // wishes don't wait for Instagram
  if (!O || !PL) return;
  health();
  const v = { overview: viewOverview, wishes: viewWishes, episode: viewEpisode, inbox: viewInbox, residents: viewResidents, schedule: viewSchedule }[tab] || viewOverview;
  const keepScroll = scrollY;
  $('#main').replaceChildren(v());
  scrollTo(0, keepScroll);
}
async function load() {
  try {
    [O, PL] = await Promise.all([api('overview'), api('pipeline')]);
    render();
    api('inbox').then(x => { INBOX = x; render(); }).catch(() => {});
    api('wishes').then(x => { WISHES = x; render(); }).catch(() => { WISHES = []; render(); });
    for (const j of O.jobs) if (j.status === 'running') watch(j.id, `${j.task} ${j.ep || ''}`);
  } catch (e) { $('#main').replaceChildren(h('div', { class: 'panel' }, 'The Control Room server is not answering: ', e.message, h('p', { class: 'muted' }, 'Start it with: node scripts/control.mjs'))); }
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
$('#refresh').onclick = async () => { await api('refresh', {}); INBOX = null; toast('Refreshing'); load(); };
setInterval(() => { if (!document.hidden && $('#modal').hidden && !document.activeElement?.matches('input,textarea')) load(); }, 60000);
render(); // highlight the tab from the URL before the data arrives
api('wishes').then(x => { WISHES = x; render(); }).catch(() => {});
load();
