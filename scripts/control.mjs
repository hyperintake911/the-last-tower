// The Control Room: one local page to see how the tower is doing and approve
// what goes out.   node scripts/control.mjs   →  http://127.0.0.1:4190/control/
// It only listens on this Mac. The Instagram token stays here in the server;
// the page never sees it. Nothing posts unless you press its button.
import http from 'node:http';
import { readFile, writeFile, stat, readdir } from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { ROOT } from './serve.mjs';
import { bestTime, lastPost } from './best-time.mjs';

try { process.loadEnvFile(join(ROOT, '.env')); } catch {}
const PORT = Number(process.env.PORT || process.argv[2] || 4190);
const REPO = 'hyperintake911/the-last-tower';
const TOKEN = process.env.IG_ACCESS_TOKEN, USER = process.env.IG_USER_ID;
const V = process.env.IG_API_VERSION || 'v23.0';
const API = `https://graph.${/^EAA/.test(TOKEN || '') ? 'facebook' : 'instagram'}.com/${V}`;
const pad = n => String(n).padStart(2, '0');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.mp4': 'video/mp4', '.svg': 'image/svg+xml', '.wav': 'audio/wav' };

// ---------- helpers ----------
const readJSON = (f, fallback) => readFile(join(ROOT, f), 'utf8').then(JSON.parse, () => fallback);
const exists = f => stat(join(ROOT, f)).then(s => s, () => null);
async function ig(path, { method = 'GET', params = {} } = {}) {
  if (!TOKEN || !USER) throw new Error('No Instagram token in .env');
  const url = new URL(API + path), body = new URLSearchParams({ ...params, access_token: TOKEN });
  if (method === 'GET') url.search = body;
  const r = await fetch(url, method === 'GET' ? {} : { method, body });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j;
}
const cache = new Map();
async function cached(key, ms, fn) {
  const c = cache.get(key);
  if (c && Date.now() - c.t < ms) return c.v;
  const v = await fn(); cache.set(key, { t: Date.now(), v }); return v;
}
const sh = (cmd, args) => new Promise(r => execFile(cmd, args, { cwd: ROOT, timeout: 20000 }, (e, out) => r(e ? null : out)));

// ---------- jobs: the scripts you'd run by hand, run from a button ----------
const TASKS = {
  comments: () => ['scripts/ig.mjs', 'comments'],
  advance: () => ['scripts/next-day.mjs'],
  sound: id => ['scripts/sound.mjs', id],
  render: id => ['scripts/render.mjs', id],
  thumb: id => ['scripts/thumb.mjs', id],
  queue: (id, at) => ['scripts/queue.mjs', id, ...(at ? [at] : [])],
  unqueue: id => ['scripts/queue.mjs', id, '--cancel'],
  replies: id => ['scripts/ig.mjs', 'reply', id, '--yes'],
};
const jobs = [];
function run(task, id, at) {
  const args = TASKS[task]?.(id, at);
  if (!args) throw new Error(`Unknown task ${task}`);
  if (id && !/^day-\d\d$/.test(id)) throw new Error('Bad episode id');
  if (jobs.some(j => j.status === 'running' && j.task === task)) throw new Error(`${task} is already running`);
  const job = { id: jobs.length + 1, task, ep: id, status: 'running', log: '', started: Date.now() };
  jobs.push(job);
  const p = spawn(process.execPath, args, { cwd: ROOT, env: process.env });
  const add = d => { job.log = (job.log + d.toString().replace(/\r/g, '\n')).slice(-20000); };
  p.stdout.on('data', add); p.stderr.on('data', add);
  p.on('close', code => { job.status = code === 0 ? 'done' : 'failed'; job.ended = Date.now(); cache.clear(); });
  return job;
}

// ---------- what the page asks for ----------
async function overview() {
  const latest = await readJSON('world/state/latest.json', { day: 0 });
  const state = await readJSON(`world/state/${latest.file}`, null);
  const prev = latest.day > 1 ? await readJSON(`world/state/day-${pad(latest.day - 1)}.json`, null) : null;
  const [config, schedule, rules] = await Promise.all([readJSON('world/config.json', {}), readJSON('world/schedule.json', { posts: [] }), readJSON('world/rules.json', {})]);
  const account = await cached('account', 60e3, async () => {
    const me = await ig(`/${USER}`, { params: { fields: 'username,followers_count,follows_count,media_count,profile_picture_url' } });
    const media = await ig(`/${USER}/media`, { params: { fields: 'id,caption,timestamp,permalink,like_count,comments_count,thumbnail_url,media_type', limit: 8 } });
    return { ...me, media: media.data };
  }).catch(e => ({ error: e.message }));
  const actions = await cached('actions', 60e3, async () => {
    const out = await sh('gh', ['run', 'list', '-R', REPO, '-w', 'post.yml', '-L', '6', '--json', 'status,conclusion,createdAt,event,url,displayTitle']);
    return out ? JSON.parse(out) : null;
  });
  const site = await cached('site', 120e3, async () => {
    try { const r = await fetch(new URL('world/state/latest.json', config.siteUrl) + '?' + Date.now()); return { ok: r.ok, day: r.ok ? (await r.json()).day : null }; }
    catch { return { ok: false }; }
  });
  const best = await cached('best', 600e3, () => bestTime({ token: TOKEN, user: USER, after: lastPost(schedule) }));
  return { latest, state, prev: prev && { stats: prev.stats, tenants: prev.tenants.length }, config, schedule, rules, account, actions, site, best, jobs: jobs.slice(-8).map(({ log, ...j }) => ({ ...j, tail: log.split('\n').filter(Boolean).slice(-2).join(' · ') })) };
}

// Where each upcoming day stands, step by step
async function pipeline() {
  const latest = await readJSON('world/state/latest.json', { day: 0 });
  const schedule = await readJSON('world/schedule.json', { posts: [] });
  const days = [];
  for (const d of [latest.day, latest.day + 1]) {
    if (d < 1) continue;
    const id = `day-${pad(d)}`, s = schedule.posts.find(p => p.id === id);
    const [input, state, ep, vo, mp4, thumb, caption] = await Promise.all([
      exists(`world/input/${id}.json`), exists(`world/state/${id}.json`), exists(`episodes/${id}.js`), exists(`episodes/${id}.vo.json`),
      exists(`out/${id}.mp4`), exists(`out/thumbs/${id}.png`), readFile(join(ROOT, `episodes/${id}.caption.txt`), 'utf8').catch(() => null)]);
    const inp = input && await readJSON(`world/input/${id}.json`, null);
    days.push({
      day: d, id,
      input: !!input, review: inp ? { total: inp.comments.length, skipped: inp.comments.filter(c => c.skip).length, nojob: inp.comments.filter(c => !c.job && !c.skip).length, shares: inp.shares } : null,
      state: !!state, episode: !!ep, voice: !!vo, video: mp4 ? { mtime: mp4.mtimeMs, size: mp4.size, stale: ep && ep.mtimeMs > mp4.mtimeMs } : null,
      cover: thumb ? { mtime: thumb.mtimeMs } : null, caption, queued: s && !s.posted ? s.at : null, posted: s?.posted ? { at: s.posted, url: s.url } : null,
    });
  }
  // reply drafts not sent yet
  const drafts = [];
  for (const f of (await readdir(join(ROOT, 'episodes'))).filter(f => f.endsWith('.replies.json'))) {
    const doc = await readJSON(`episodes/${f}`, { replies: [] });
    const todo = doc.replies.filter(r => !r.sent);
    if (todo.length) drafts.push({ id: f.replace('.replies.json', ''), replies: doc.replies });
  }
  return { days, drafts };
}

async function inbox() {
  return cached('inbox', 45e3, async () => {
    const me = await ig(`/${USER}`, { params: { fields: 'username' } });
    const media = (await ig(`/${USER}/media`, { params: { fields: 'id,caption,timestamp,permalink', limit: 3 } })).data;
    const out = [];
    for (const m of media) {
      const c = await ig(`/${m.id}/comments`, { params: { fields: 'id,username,text,timestamp,like_count,hidden,replies{username,text,timestamp}', limit: 100 } });
      for (const x of c.data) {
        const ours = (x.replies?.data || []).filter(r => r.username === me.username);
        out.push({ id: x.id, media: m.id, post: (m.caption || '').split('\n')[0].slice(0, 40), permalink: m.permalink, mine: x.username === me.username, username: x.username, text: x.text, at: x.timestamp, likes: x.like_count, hidden: x.hidden, replies: (x.replies?.data || []).length, answered: ours.length > 0, ourReply: ours.at(-1)?.text });
      }
    }
    return { username: me.username, comments: out.sort((a, b) => b.at.localeCompare(a.at)) };
  });
}

// ---------- server ----------
const send = (res, code, data) => res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(data));
const body = req => new Promise((r, j) => { let b = ''; req.on('data', d => { b += d; if (b.length > 2e6) j(new Error('too big')); }); req.on('end', () => { try { r(b ? JSON.parse(b) : {}); } catch (e) { j(e); } }); });

http.createServer(async (req, res) => {
  // only this Mac, only this page (no other site can drive it)
  const host = (req.headers.host || '').split(':')[0];
  if (!['127.0.0.1', 'localhost'].includes(host)) return send(res, 403, { error: 'local only' });
  const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname);
  try {
    if (p.startsWith('/api/')) {
      if (req.method === 'POST' && req.headers['x-tower'] !== '1') return send(res, 403, { error: 'missing header' });
      const [, , what, arg] = p.split('/');
      if (what === 'overview') return send(res, 200, await overview());
      if (what === 'pipeline') return send(res, 200, await pipeline());
      if (what === 'inbox') return send(res, 200, await inbox());
      if (what === 'jobs' && arg) return send(res, 200, jobs.find(j => j.id === Number(arg)) || {});
      if (what === 'input' && /^day-\d\d$/.test(arg)) {
        const f = join(ROOT, `world/input/${arg}.json`);
        if (req.method === 'GET') return send(res, 200, JSON.parse(await readFile(f, 'utf8')));
        const b = await body(req), doc = JSON.parse(await readFile(f, 'utf8'));
        if (b.shares != null) doc.shares = Number(b.shares) || 0;
        for (const e of b.comments || []) {
          const c = doc.comments.find(x => x.handle === e.handle); if (!c) continue;
          Object.assign(c, { job: String(e.job || '').toUpperCase().slice(0, 24) || null, fact: String(e.fact || '').slice(0, 60), skip: !!e.skip, edited: true });
        }
        await writeFile(f, JSON.stringify(doc, null, 2) + '\n');
        return send(res, 200, { ok: true });
      }
      // wish proposals for a day: you tick approve / reject (and pick an option), Claude builds from it
      if (what === 'wishes') {
        const dir = join(ROOT, 'world/input');
        if (!arg) {
          const days = (await readdir(dir).catch(() => [])).filter(f => /^day-\d\d\.wishes\.json$/.test(f)).sort();
          return send(res, 200, await Promise.all(days.map(async f => ({ id: f.slice(0, 6), ...JSON.parse(await readFile(join(dir, f), 'utf8')) }))));
        }
        if (!/^day-\d\d$/.test(arg)) return send(res, 400, { error: 'bad day' });
        const f = join(dir, `${arg}.wishes.json`), doc = JSON.parse(await readFile(f, 'utf8'));
        if (req.method === 'GET') return send(res, 200, doc);
        const b = await body(req), it = doc.items.find(x => x.id === b.id);
        if (!it) return send(res, 404, { error: 'no such wish' });
        if ('decision' in b) it.decision = b.decision === 'yes' || b.decision === 'no' ? b.decision : null;
        if ('choice' in b && it.options) it.choice = Math.max(0, Math.min(it.options.length - 1, Number(b.choice) || 0));
        if ('note' in b) it.note = String(b.note || '').slice(0, 300);
        doc.updated = new Date().toISOString();
        await writeFile(f, JSON.stringify(doc, null, 2) + '\n');
        return send(res, 200, it);
      }
      if (what === 'caption' && /^day-\d\d$/.test(arg) && req.method === 'POST') {
        const b = await body(req);
        await writeFile(join(ROOT, `episodes/${arg}.caption.txt`), String(b.text).trim().slice(0, 2200) + '\n');
        return send(res, 200, { ok: true });
      }
      if (what === 'drafts' && /^day-\d\d$/.test(arg) && req.method === 'POST') {
        const b = await body(req), f = join(ROOT, `episodes/${arg}.replies.json`), doc = JSON.parse(await readFile(f, 'utf8'));
        doc.replies = doc.replies.filter(r => r.sent || (b.replies || []).some(x => x.id === r.id)).map(r => r.sent ? r : { ...r, text: String((b.replies.find(x => x.id === r.id) || r).text).slice(0, 300) });
        await writeFile(f, JSON.stringify(doc, null, 2) + '\n');
        return send(res, 200, { ok: true });
      }
      if (what === 'run' && req.method === 'POST') { const b = await body(req); return send(res, 200, run(b.task, b.id, b.at)); }
      if (what === 'reply' && req.method === 'POST') {
        const b = await body(req); if (!b.id || !b.text?.trim()) throw new Error('Nothing to send');
        const r = await ig(`/${b.id}/replies`, { method: 'POST', params: { message: b.text.trim().slice(0, 300) } });
        cache.delete('inbox'); return send(res, 200, r);
      }
      if (what === 'comment' && req.method === 'POST') {
        const b = await body(req); if (!b.media || !b.text?.trim()) throw new Error('Nothing to send');
        const r = await ig(`/${b.media}/comments`, { method: 'POST', params: { message: b.text.trim().slice(0, 300) } });
        cache.delete('inbox'); return send(res, 200, r);
      }
      if (what === 'hide' && req.method === 'POST') {
        const b = await body(req);
        const r = await ig(`/${b.id}`, { method: 'POST', params: { hide: b.hide ? 'true' : 'false' } });
        cache.delete('inbox'); return send(res, 200, r);
      }
      if (what === 'refresh' && req.method === 'POST') { cache.clear(); return send(res, 200, { ok: true }); }
      return send(res, 404, { error: 'no such api' });
    }
    // static: the page, the engine (for the live tower), and the episode outputs
    let f = p === '/' ? '/control/index.html' : p.endsWith('/') ? p + 'index.html' : p;
    if (!/^\/(control|engine|world\/state|world\/config|world\/rules|out|episodes|covers)/.test(f) || f.includes('.env')) return send(res, 404, { error: 'not found' });
    const file = normalize(join(ROOT, f));
    if (!file.startsWith(ROOT)) return send(res, 403, {});
    const st = await stat(file);
    // video needs byte ranges to scrub
    const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    const type = TYPES[extname(file)] || 'application/octet-stream';
    if (range) {
      const start = Number(range[1] || 0), end = range[2] ? Number(range[2]) : st.size - 1;
      const { createReadStream } = await import('node:fs');
      res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${start}-${end}/${st.size}`, 'accept-ranges': 'bytes', 'content-length': end - start + 1 });
      return createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', 'accept-ranges': 'bytes' }).end(await readFile(file));
  } catch (e) { send(res, 500, { error: e.message }); }
}).listen(PORT, '127.0.0.1', () => console.log(`Control Room → http://127.0.0.1:${PORT}/`));
