// Instagram, through the official API (Instagram API with Instagram Login).
// Needs two lines in TheLastTower/.env (never commit it, never paste it anywhere):
//   IG_ACCESS_TOKEN=...   IG_USER_ID=...
//
//   node scripts/ig.mjs check                 who am I, followers, last posts
//   node scripts/ig.mjs comments [media-id]   latest post's comments → world/input/day-NN.json (draft)
//   node scripts/ig.mjs post day-01           preview the Reel + caption (posts nothing)
//   node scripts/ig.mjs post day-01 --yes     upload and publish out/day-01.mp4
//   node scripts/ig.mjs refresh               extend the token another 60 days (run monthly)
//   node scripts/ig.mjs reply day-01          preview replies in episodes/day-01.replies.json (--yes sends them)
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';
import { kitOf } from '../engine/themes.js';

try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* no .env yet */ }
const TOKEN = process.env.IG_ACCESS_TOKEN, USER = process.env.IG_USER_ID;
const V = process.env.IG_API_VERSION || 'v23.0';
// Two kinds of token work: an Instagram-login token ("IG...") talks to graph.instagram.com;
// a Unified/Facebook-login one (system-user token, "EAA...") talks to graph.facebook.com.
const FB = /^EAA/.test(TOKEN || '');
const API = `https://graph.${FB ? 'facebook' : 'instagram'}.com/${V}`;
const [cmd = 'check', arg, flag] = process.argv.slice(2);

if (!TOKEN || !USER) {
  console.log('Missing IG_ACCESS_TOKEN or IG_USER_ID in TheLastTower/.env.\nGet both from developers.facebook.com → your app → Use cases → Instagram API → API setup → Generate token.');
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

const account = () => call(`/${USER}`, { params: { fields: 'username,followers_count,follows_count,media_count' } });

// ---------- check ----------
async function check() {
  const me = await account();
  console.log(`@${me.username} · ${me.followers_count} followers · ${me.media_count} posts · via ${FB ? 'system-user token' : 'Instagram login token'}`);
  const media = await call(`/${USER}/media`, { params: { fields: 'id,caption,media_type,timestamp,permalink,comments_count,like_count', limit: 5 } });
  for (const m of media.data || []) console.log(`  ${m.timestamp.slice(0, 10)} ${m.media_type} ♥${m.like_count ?? '?'} 💬${m.comments_count ?? '?'}  ${m.permalink}  (id ${m.id})`);
  if (!media.data?.length) console.log('  no posts yet');
}

// ---------- comments → draft input for the next day ----------
// "Sam, baker, can't swim" → { job: 'BAKER', fact: "can't swim" }. Anything we can't read is kept for a human look.
function parse(text) {
  const clean = text
    .replace(/@\S+/g, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ').trim();
  const parts = clean.split(/[,\n·|–—]+/).map(s => s.trim()).filter(Boolean);
  // "Sam, baker, can't swim": the part that names a trade, else the 2nd part
  let job = parts.length >= 2 ? (parts.find(p => kitOf(p)) || parts[1]) : null;
  let fact = job ? parts.slice(parts.indexOf(job) + 1).join(', ') : '';
  if (!job) { // "let me be the baker", "I wanna be a chef", "lemme in as Steve"
    const m = clean.match(/^(?:pls |please |yo )?(?:let me be|lemm?ie be|lemme be|let me|lemme(?: in)?(?: as)?|i(?:'d| would)? (?:wanna|want to|will|would like to|could) (?:be|help(?: to)?)|i(?:'ll|'d) be|i am|i'm|gimme|give me|make me|can i be)[.,:]?\s+(?:an? |the )?(.+)$/i);
    const rest = m ? m[1] : clean;
    const [head, ...tail] = rest.split(/[.!]|\b(?:with|because|cause|so|and i|who)\b/i);
    job = head.trim();
    fact = tail.join(' ').trim();
  }
  const lead = job.match(/^(?:let me be|lemm?ie be|lemme be|i(?:'d| would)? (?:wanna|want to) be|i(?:'ll|'d) be|i'm|i am)[.,:]?\s+(.+)$/i);
  if (lead) job = lead[1];
  job = job.replace(/^(?:an? |the )/i, '').replace(/[.!?]+$/, '').trim();
  if (!job || job.split(' ').length > 5) return { job: null, fact: '' };
  return { job: job.toUpperCase(), fact: fact.slice(0, 60) };
}

async function comments() {
  const recent = (await call(`/${USER}/media`, { params: { fields: 'id', limit: 2 } })).data || [];
  const mediaId = arg || recent[0]?.id;
  if (!mediaId) throw new Error('No posts yet.');
  const fetchAll = async id => {
    const out = [];
    let page = await call(`/${id}/comments`, { params: { fields: 'id,text,username,timestamp,like_count,replies{username}', limit: 50 } });
    while (page) { out.push(...(page.data || [])); page = page.paging?.next ? await call(page.paging.next) : null; }
    return out;
  };
  const all = await fetchAll(mediaId);
  const me = await account();
  const latest = JSON.parse(await readFile(join(ROOT, 'world/state/latest.json'), 'utf8'));
  // people who commented on the previous Reel after its day was counted still
  // move in now (newcomers only: residents already got their points for it)
  const prevId = !arg && recent[1]?.id;
  if (prevId) {
    const st = JSON.parse(await readFile(join(ROOT, 'world/state', latest.file), 'utf8'));
    const living = new Set(st.tenants.map(t => t.handle.toLowerCase()));
    const late = (await fetchAll(prevId)).filter(c => c.username !== me.username && !living.has('@' + c.username.toLowerCase()));
    if (late.length) console.log(`+ ${late.length} late comments on the previous Reel`);
    all.push(...late);
  }
  const byHandle = new Map();
  for (const c of all) {
    if (c.username === me.username) continue;
    const handle = '@' + c.username, p = parse(c.text || '');
    const tags = [...(c.text || '').matchAll(/@([\w.]+)/g)].map(m => '@' + m[1]).filter(h => h.toLowerCase() !== '@' + me.username.toLowerCase()); // tagging the tower isn't a friend
    const prev = byHandle.get(handle);
    if (prev) { prev.replies = (prev.replies || 0) + 1; prev.tags.push(...tags); prev.likes += c.like_count || 0; if (!prev.job && p.job) Object.assign(prev, p); continue; }
    byHandle.set(handle, { handle, ...p, at: c.timestamp, tags, likes: c.like_count || 0, replies: 0, shop: /\bshop\b/i.test(c.text) ? c.text : undefined, text: c.text });
  }
  // replies in other people's threads count as extra comments too
  for (const c of all) for (const r of c.replies?.data || []) {
    const t = byHandle.get('@' + r.username);
    if (t && r.username !== me.username) t.replies = (t.replies || 0) + 1;
  }
  const list = [...byHandle.values()].sort((a, b) => a.at.localeCompare(b.at)); // first to comment gets the first room
  const day = Number(process.env.DAY) || latest.day + 1; // DAY=2 re-pulls a day that is already built
  const input = { day, followers: me.followers_count, shares: null, storm: false, comments: list, note: 'Draft from Instagram. Fill in shares (from the post insights), fix any job marked null, remove anything you would not air.' };
  await mkdir(join(ROOT, 'world/input'), { recursive: true });
  const file = join(ROOT, `world/input/day-${String(day).padStart(2, '0')}.json`);
  // keep anything already reviewed by hand (control room edits): job, fact, skip
  const old = JSON.parse(await readFile(file, 'utf8').catch(() => '{"comments":[]}'));
  for (const o of old.comments || []) {
    const c = input.comments.find(x => x.handle === o.handle);
    if (c && o.edited) Object.assign(c, { job: o.job, fact: o.fact, skip: o.skip, wish: o.wish, edited: true });
  }
  if (old.shares != null && input.shares == null) input.shares = old.shares;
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

  // the cover: covers/<id>.png on the live site (Instagram fetches it from there)
  const cfg0 = JSON.parse(await readFile(join(ROOT, 'world/config.json'), 'utf8'));
  const coverUrl = cfg0.siteUrl && new URL(`covers/${id}.png`, cfg0.siteUrl).href;
  const cover = !process.env.NO_COVER && coverUrl && (await fetch(coverUrl, { method: 'HEAD' }).then(r => r.ok, () => false)) ? { cover_url: coverUrl } : { thumb_offset: '2000' };
  console.log(cover.cover_url ? `Cover: ${cover.cover_url}` : 'Cover: frame at 2 s (no covers/' + id + '.png on the site)');

  // 1. a container that waits for the upload
  const box = await call(`/${USER}/media`, { method: 'POST', params: { media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: 'true', ...cover } });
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

// ---------- reply to comments ----------
// episodes/<id>.replies.json: { replies: [{ id, to, text }] }. Each reply goes once.
async function reply() {
  const id = arg;
  if (!id) throw new Error('Which episode? e.g. node scripts/ig.mjs reply day-01');
  const file = join(ROOT, 'episodes', `${id}.replies.json`);
  const doc = JSON.parse(await readFile(file, 'utf8'));
  const todo = doc.replies.filter(r => !r.sent);
  for (const r of todo) console.log(`  ${r.to.padEnd(20)} → ${r.text}`);
  if (!todo.length) { console.log('All replies already sent.'); return; }
  if (flag !== '--yes') { console.log(`\nPreview only. ${todo.length} replies, nothing sent. Add --yes to send.`); return; }
  for (const r of todo) {
    const res = await call(`/${r.id}/replies`, { method: 'POST', params: { message: r.text } });
    r.sent = res.id; console.log(`sent to ${r.to}`);
    await writeFile(file, JSON.stringify(doc, null, 2) + '\n');
    if (r === todo.at(-1)) break;
    // a random 2–3 minute gap, so it reads like a person replying, not a bot burst
    const wait = (process.env.FAST ? 20 + Math.random() * 20 : 120 + Math.random() * 60) * 1000; // FAST=1: 20–40 s
    console.log(`  next in ${Math.round(wait / 60000 * 10) / 10} min (${new Date(Date.now() + wait).toLocaleTimeString()})`);
    await pause(wait);
  }
}

// ---------- keep the token alive ----------
async function refresh() {
  if (FB) { console.log('System-user tokens set to "Never" expire: nothing to refresh.'); return; }
  const r = await call('https://graph.instagram.com/refresh_access_token', { params: { grant_type: 'ig_refresh_token' } });
  const envFile = join(ROOT, '.env');
  const env = await readFile(envFile, 'utf8');
  await writeFile(envFile, env.replace(/^IG_ACCESS_TOKEN=.*$/m, `IG_ACCESS_TOKEN=${r.access_token}`));
  console.log(`Token refreshed: good for ${Math.round(r.expires_in / 86400)} more days.`);
}

try {
  await ({ check, comments, post, reply, refresh }[cmd] || (() => { throw new Error(`Unknown command "${cmd}". Use check, comments, post, reply or refresh.`); }))();
} catch (e) { console.error(e.message); process.exit(1); }
