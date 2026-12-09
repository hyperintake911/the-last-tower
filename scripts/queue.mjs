// Queues a finished episode to post itself from GitHub (no computer needed then).
//   node scripts/queue.mjs day-03                      → the daily slot, 4 AM PKT (best-time.mjs)
//   node scripts/queue.mjs --when                      → just show that time
//   node scripts/queue.mjs day-03 2026-12-10T23:00Z    → that exact time
//   node scripts/queue.mjs day-03 --cancel
// It uploads out/<id>.mp4 as a GitHub release, puts the cover on the site
// (covers/<id>.png), adds the time to world/schedule.json, and pushes.
// Needs: the episode rendered, its caption written, and the cover made.
import { readFile, writeFile, copyFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';

import { bestTime as pick, lastPost } from './best-time.mjs';

async function bestTime(except) {
  try { process.loadEnvFile(join(ROOT, '.env')); } catch {}
  const sched = JSON.parse(await readFile(join(ROOT, 'world/schedule.json'), 'utf8').catch(() => '{}'));
  const b = await pick({ token: process.env.IG_ACCESS_TOKEN, user: process.env.IG_USER_ID, after: lastPost(sched, except) });
  console.log(`Post time: ${b.at.toLocaleString()} · ${b.why}`);
  return b.at;
}
const [id, when] = process.argv.slice(2);
if (id === '--when') { console.log((await bestTime()).toString()); process.exit(0); } // just show the pick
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
  const at = when ? new Date(when) : await bestTime(id);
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
if (when !== '--cancel') { // the day's world goes to the site with it
  const n = id.replace('day-', '');
  for (const f of [`world/state/day-${n}.json`, 'world/state/latest.json', `episodes/${id}.js`, `episodes/${id}.vo.json`]) try { git('add', f); } catch {}
}
try { git('commit', '-q', '-m', when === '--cancel' ? `Unqueue ${id}` : `Queue ${id}`); } catch { /* nothing new */ }
asTower(() => { git('pull', '-q', '--rebase', '--autostash'); git('push', '-q'); });

// Two timers on this Mac, both one-shot, both removed when cancelled or re-queued:
//  - the nightly cut, at the comment cutoff (10 PM PKT): re-pulls the comments and
//    rebuilds, re-renders and re-queues the episode (scripts/nightly.mjs)
//  - a backup nudge 5 minutes after post time, poking GitHub to run now (its own
//    timer can lag). It can't double-post: runs queue one at a time and each checks the schedule.
{
  const { homedir } = await import('node:os');
  const { rm } = await import('node:fs/promises');
  const { PREP_HOURS } = await import('./best-time.mjs');
  const uid = process.getuid();
  const timer = async (kind, t, cmd) => {
    const label = `com.thelasttower.${kind}-${id}`, plist = join(homedir(), 'Library/LaunchAgents', `${label}.plist`);
    try { execFileSync('launchctl', ['bootout', `gui/${uid}/${label}`], { stdio: 'ignore' }); } catch {}
    await rm(plist, { force: true });
    if (!t || t <= Date.now()) return;
    const full = `${cmd}; launchctl bootout gui/${uid}/${label}; rm -f '${plist}'`;
    await writeFile(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array><string>/bin/zsh</string><string>-lc</string><string>${full.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</string></array>
  <key>StartCalendarInterval</key><dict><key>Month</key><integer>${t.getMonth() + 1}</integer><key>Day</key><integer>${t.getDate()}</integer><key>Hour</key><integer>${t.getHours()}</integer><key>Minute</key><integer>${t.getMinutes()}</integer></dict>
</dict></plist>
`);
    execFileSync('launchctl', ['bootstrap', `gui/${uid}`, plist]);
  };
  const entry = sched.posts.find(p => p.id === id && !p.posted);
  const at = entry && new Date(entry.at);
  // nightly cut only for episodes whose numbers come from their state (they declare builtFloors)
  const ep = entry && (await import(join(ROOT, 'episodes', `${id}.js`)).catch(() => null))?.default;
  // the 10 PM rebuild runs when you say the comments are done (node scripts/nightly.mjs day-NN);
  // AUTO_NIGHTLY=1 sets a timer for it instead
  if (process.env.AUTO_NIGHTLY && !process.env.NIGHTLY) await timer('nightly', ep?.builtFloors != null && new Date(at - PREP_HOURS * 3600e3), `cd '${ROOT}' && caffeinate -i node scripts/nightly.mjs ${id} >> out/nightly-run.log 2>&1`);
  await timer('nudge', at && new Date(+at + 5 * 60e3), 'GH_TOKEN=$(gh auth token -u hyperintake911) gh workflow run post.yml -R hyperintake911/the-last-tower');
}
console.log(when === '--cancel' ? `Cancelled ${id}.` : 'Queued on GitHub. Nothing needs to be on at home now.');
