// Instagram, through the official API (Instagram API with Instagram Login).
// Needs two lines in tower/.env (never commit it, never paste it anywhere):
//   IG_ACCESS_TOKEN=...   IG_USER_ID=...
//
//   node scripts/ig.mjs check                 who am I, followers, last posts
//   node scripts/ig.mjs comments [media-id]   latest post's comments → world/input/day-NN.json (draft)
//   node scripts/ig.mjs post day-01           preview the Reel + caption (posts nothing)
//   node scripts/ig.mjs post day-01 --yes     upload and publish out/day-01.mp4
//   node scripts/ig.mjs refresh               extend the token another 60 days (run monthly)
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';
import { kitOf } from '../engine/themes.js';

try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* no .env yet */ }
const TOKEN = process.env.IG_ACCESS_TOKEN, USER = process.env.IG_USER_ID;
const V = process.env.IG_API_VERSION || 'v23.0';
const API = `https://graph.instagram.com/${V}`;
const [cmd = 'check', arg, flag] = process.argv.slice(2);

if (!TOKEN || !USER) {
  console.log('Missing IG_ACCESS_TOKEN or IG_USER_ID in tower/.env.\nGet both from developers.facebook.com → your app → Use cases → Instagram API → API setup → Generate token.');
  process.exit(1);
}

async function call(path, { method = 'GET', params = {} } = {}) {
  const url = new URL(path.startsWith('http') ? path : API + path);
  const body = new URLSearchParams({ ...params, access_token: TOKEN });
  const res = method === 'GET' ? await fetch(`${url}${url.search ? '&' : '?'}${body}`) : await fetch(url, { method, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const e = data.error || {};
    throw new Error(`Instagram said: ${e.message || res.status}${e.code ? ` (code ${e.code})` : ''}`);
  }
  return data;
}
const pause = ms => new Promise(r => setTimeout(r, ms));

// ---------- check ----------
async function check() {
  const me = await call('/me', { params: { fields: 'user_id,username,account_type,followers_count,follows_count,media_count' } });
  console.log(`@${me.username} · ${me.account_type} · ${me.followers_count} followers · ${me.media_count} posts`);
  if (String(me.user_id) !== String(USER)) console.log(`Note: IG_USER_ID in .env (${USER}) differs from this token's account (${me.user_id}). Use ${me.user_id}.`);
  const media = await call(`/${USER}/media`, { params: { fields: 'id,caption,media_type,timestamp,permalink,comments_count,like_count', limit: 5 } });
  for (const m of media.data || []) console.log(`  ${m.timestamp.slice(0, 10)} ${m.media_type} ♥${m.like_count ?? '?'} 💬${m.comments_count ?? '?'}  ${m.permalink}  (id ${m.id})`);
  if (!media.data?.length) console.log('  no posts yet');
}

// ---------- comments → draft input for the next day ----------
// "Sam, baker, can't swim" → { job: 'BAKER', fact: "can't swim" }. Anything we can't read is kept for a human look.
function parse(text) {
  const parts = text.replace(/@\S+/g, '').split(/[,\n·|\-–—]+/).map(s => s.trim()).filter(Boolean);
  let job = parts.find(p => kitOf(p)) || (parts.length >= 2 ? parts[1] : null);
  if (job && job.length > 24) job = null;
  const fact = job ? parts.slice(parts.indexOf(job) + 1).join(', ').slice(0, 60) : '';
  return { job: job ? job.toUpperCase() : null, fact };
}
async function comments() {
  let mediaId = arg;
  if (!mediaId) mediaId = (await call(`/${USER}/media`, { params: { fields: 'id', limit: 1 } })).data?.[0]?.id;
  if (!mediaId) throw new Error('No posts yet.');
  const all = [];
  let page = await call(`/${mediaId}/comments`, { params: { fields: 'id,text,username,timestamp,like_count,replies{username}', limit: 50 } });
  while (page) { all.push(...(page.data || [])); page = page.paging?.next ? await call(page.paging.next) : null; }
  const me = (await call('/me', { params: { fields: 'username,followers_count' } }));
  const latest = JSON.parse(await readFile(join(ROOT, 'world/state/latest.json'), 'utf8'));
  const byHandle = new Map();
  for (const c of all) {
    if (c.username === me.username) continue;
    const handle = '@' + c.username, p = parse(c.text || '');
    const tags = [...(c.text || '').matchAll(/@([\w.]+)/g)].map(m => '@' + m[1]);
    const prev = byHandle.get(handle);
    if (prev) { prev.replies = (prev.replies || 0) + 1; prev.tags.push(...tags); prev.likes += c.like_count || 0; if (!prev.job && p.job) Object.assign(prev, p); continue; }
    byHandle.set(handle, { handle, ...p, tags, likes: c.like_count || 0, replies: 0, shop: /\bshop\b/i.test(c.text) ? c.text : undefined, text: c.text });
  }
  const list = [...byHandle.values()];
  const day = latest.day + 1;
  const input = { day, followers: me.followers_count, shares: null, storm: false, comments: list, note: 'Draft from Instagram. Fill in shares (from the post insights), fix any job marked null, remove anything you would not air.' };
  await mkdir(join(ROOT, 'world/input'), { recursive: true });
  const file = join(ROOT, `world/input/day-${String(day).padStart(2, '0')}.json`);
  await writeFile(file, JSON.stringify(input, null, 2) + '\n');
  console.log(`${all.length} comments from ${list.length} people · ${me.followers_count} followers`);
  for (const c of list.sort((a, b) => b.likes - a.likes)) console.log(`  ${c.job ? '✓' : '?'} ${c.handle.padEnd(22)} ♥${String(c.likes).padEnd(3)} ${c.job || '(no job found)'}${c.fact ? ' · ' + c.fact : ''}`);
  console.log('draft →', file);
}

// ---------- post a Reel ----------
async function post() {
  const id = arg;
  if (!id) throw new Error('Which episode? e.g. node scripts/ig.mjs post day-01');
  const video = join(ROOT, 'out', `${id}.mp4`);
  const size = (await stat(video).catch(() => null))?.size;
  if (!size) throw new Error(`No ${video}. Render it first: node scripts/render.mjs ${id}`);
  const caption = (await readFile(join(ROOT, 'episodes', `${id}.caption.txt`), 'utf8').catch(() => '')).trim();
  if (!caption) throw new Error(`Write the caption first: episodes/${id}.caption.txt`);
  console.log(`Reel: out/${id}.mp4 (${(size / 1e6).toFixed(1)} MB)\nCaption:\n${caption.replace(/^/gm, '  | ')}`);
  if (flag !== '--yes') { console.log('\nPreview only. Nothing was posted. Add --yes to publish.'); return; }

  // 1. a container that waits for the upload
  const box = await call(`/${USER}/media`, { method: 'POST', params: { media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: 'true', thumb_offset: '2000' } });
  // 2. send the bytes straight from disk (no public URL needed)
  const up = await fetch(`https://rupload.facebook.com/ig-api-upload/${V}/${box.id}`, {
    method: 'POST', headers: { Authorization: `OAuth ${TOKEN}`, offset: '0', file_size: String(size) }, body: await readFile(video),
  });
  const upRes = await up.json().catch(() => ({}));
  if (!up.ok || upRes.success === false) throw new Error(`Upload failed: ${JSON.stringify(upRes.debug_info || upRes)}`);
  // 3. wait for Instagram to process it, then publish
  for (let i = 0; i < 60; i++) {
    const s = await call(`/${box.id}`, { params: { fields: 'status_code,status' } });
    process.stdout.write(`\rprocessing: ${s.status_code}   `);
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`Instagram could not process the video: ${s.status}`);
    await pause(5000);
  }
  const pub = await call(`/${USER}/media_publish`, { method: 'POST', params: { creation_id: box.id } });
  const m = await call(`/${pub.id}`, { params: { fields: 'permalink' } });
  console.log(`\nPosted: ${m.permalink}`);
  // the site's "Open the latest post" button reads this
  const cfgFile = join(ROOT, 'world/config.json');
  const cfg = JSON.parse(await readFile(cfgFile, 'utf8'));
  cfg.latestPostUrl = m.permalink;
  await writeFile(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
}

// ---------- keep the token alive ----------
async function refresh() {
  const r = await call('https://graph.instagram.com/refresh_access_token', { params: { grant_type: 'ig_refresh_token' } });
  const envFile = join(ROOT, '.env');
  const env = await readFile(envFile, 'utf8');
  await writeFile(envFile, env.replace(/^IG_ACCESS_TOKEN=.*$/m, `IG_ACCESS_TOKEN=${r.access_token}`));
  console.log(`Token refreshed: good for ${Math.round(r.expires_in / 86400)} more days.`);
}

try {
  await ({ check, comments, post, refresh }[cmd] || (() => { throw new Error(`Unknown command "${cmd}". Use check, comments, post or refresh.`); }))();
} catch (e) { console.error(e.message); process.exit(1); }
