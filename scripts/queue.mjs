// Queues a finished episode to post itself from GitHub (no computer needed then).
//   node scripts/queue.mjs day-03                      → next 23:00 UTC (6 PM US east)
//   node scripts/queue.mjs day-03 2026-12-10T23:00Z    → that exact time
//   node scripts/queue.mjs day-03 --cancel
// It uploads out/<id>.mp4 as a GitHub release, puts the cover on the site
// (covers/<id>.png), adds the time to world/schedule.json, and pushes.
// Needs: the episode rendered, its caption written, and the cover made.
import { readFile, writeFile, copyFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';

const POST_HOUR_UTC = 23;
const [id, when] = process.argv.slice(2);
if (!id) throw new Error('Usage: node scripts/queue.mjs day-03 [2026-12-10T23:00Z | --cancel]');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const gh = (...a) => execFileSync('gh', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const file = join(ROOT, 'world/schedule.json');
const sched = JSON.parse(await readFile(file, 'utf8').catch(() => '{"posts":[]}'));

// pushes go out as the tower's GitHub account, then the Mac's own account comes back
function asTower(fn) {
  const prev = (() => { try { return gh('api', 'user', '-q', '.login'); } catch { return ''; } })();
  gh('auth', 'switch', '-u', 'hyperintake911');
  try { return fn(); } finally { if (prev && prev !== 'hyperintake911') gh('auth', 'switch', '-u', prev); }
}

if (when === '--cancel') {
  sched.posts = sched.posts.filter(p => p.id !== id || p.posted);
} else {
  const at = when ? new Date(when) : (() => {
    const d = new Date(); d.setUTCHours(POST_HOUR_UTC, 0, 0, 0);
    if (d <= new Date()) d.setUTCDate(d.getUTCDate() + 1);
    return d;
  })();
  if (isNaN(at) || at <= new Date()) throw new Error(`${when} is not a time in the future`);
  if (sched.posts.some(p => p.id === id && p.posted)) throw new Error(`${id} was already posted.`);
  for (const f of [`out/${id}.mp4`, `episodes/${id}.caption.txt`, `out/thumbs/${id}.png`])
    await access(join(ROOT, f)).catch(() => { throw new Error(`Missing ${f}`); });
  await copyFile(join(ROOT, `out/thumbs/${id}.png`), join(ROOT, `covers/${id}.png`));
  asTower(() => {
    try { gh('release', 'view', id); gh('release', 'upload', id, join(ROOT, `out/${id}.mp4`), '--clobber'); }
    catch { gh('release', 'create', id, join(ROOT, `out/${id}.mp4`), '--title', id, '--notes', `The Last Tower · ${id}`); }
  });
  sched.posts = [...sched.posts.filter(p => p.id !== id), { id, at: at.toISOString().replace('.000', '') }]
    .sort((a, b) => a.at.localeCompare(b.at));
  console.log(`${id} posts at ${at.toLocaleString()} your time (${at.toISOString().replace('.000', '')}), give or take ~15 min.`);
}
await writeFile(file, JSON.stringify(sched, null, 2) + '\n');
git('add', 'world/schedule.json', 'covers', `episodes/${id}.caption.txt`);
try { git('commit', '-q', '-m', when === '--cancel' ? `Unqueue ${id}` : `Queue ${id}`); } catch { /* nothing new */ }
asTower(() => { git('pull', '-q', '--rebase'); git('push', '-q'); });
console.log(when === '--cancel' ? `Cancelled ${id}.` : 'Queued on GitHub. Nothing needs to be on at home now.');
