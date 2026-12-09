// The nightly cut: comments close, the day is rebuilt from them, and the
// episode is re-voiced, re-rendered and re-queued for its slot.
//   node scripts/nightly.mjs day-02          do it
//   node scripts/nightly.mjs day-02 --dry    pull + rebuild + check only (no sound, render or queue)
// It needs an episode whose numbers come from its state file (see day-02.js)
// and that already sits in world/schedule.json. If anything fails, or the day
// no longer fits the cut (a different number of new floors), it stops and the
// version already queued posts unchanged.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';

const [id, flag] = process.argv.slice(2);
if (!/^day-\d\d$/.test(id || '')) throw new Error('Which day? e.g. node scripts/nightly.mjs day-02');
const day = Number(id.slice(4)), dry = flag === '--dry';
const logFile = join(ROOT, 'out', 'nightly.log');
const log = async s => { const line = `${new Date().toLocaleString()}  ${s}`; console.log(line); await appendFile(logFile, line + '\n'); };
const notify = s => { try { execFileSync('osascript', ['-e', `display notification ${JSON.stringify(s)} with title "The Last Tower"`]); } catch {} };
const run = (script, args, env = {}) => execFileSync(process.execPath, [join(ROOT, 'scripts', script), ...args], { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).toString();

const before = JSON.parse(await readFile(join(ROOT, `world/state/${id}.json`), 'utf8'));
const sched = JSON.parse(await readFile(join(ROOT, 'world/schedule.json'), 'utf8'));
const slot = sched.posts.find(p => p.id === id);
// snapshot what gets rebuilt, so a failed or dry run leaves things as they were
const kept = [`world/state/${id}.json`, 'world/state/latest.json', `world/input/${id}.json`];
const snap = Object.fromEntries(await Promise.all(kept.map(async f => [f, await readFile(join(ROOT, f), 'utf8')])));
const restore = () => Promise.all(kept.map(f => writeFile(join(ROOT, f), snap[f])));

try {
  if (!slot || slot.posted) throw new Error(`${id} is not waiting in the schedule`);
  await log(`${id}: comments close. Pulling.`);
  await log(run('ig.mjs', ['comments'], { DAY: String(day) }).trim().split('\n')[0]);
  run('next-day.mjs', [String(day)]);
  const after = JSON.parse(await readFile(join(ROOT, `world/state/${id}.json`), 'utf8'));
  await log(`${id}: ${before.today.movedIn.length} → ${after.today.movedIn.length} moved in, floors built ${before.today.built.length} → ${after.today.built.length}, bricks left ${after.bricks}`);

  const ep = (await import(join(ROOT, 'episodes', `${id}.js`) + `?${Date.now()}`)).default;
  if (ep.builtFloors != null && ep.builtFloors !== after.today.built.length)
    throw new Error(`the cut is made for ${ep.builtFloors} new floors, today built ${after.today.built.length}. It needs a re-edit`);
  if (dry) {
    await restore();
    await log(`${id}: dry run OK, files put back, nothing re-rendered`); process.exit(0);
  }

  const same = before.today.movedIn.length === after.today.movedIn.length && before.today.newFollows === after.today.newFollows;
  if (same) await log(`${id}: no new residents or follows. Re-rendering anyway for fresh points.`);
  if (ep.caption) await writeFile(join(ROOT, 'episodes', `${id}.caption.txt`), ep.caption());
  run('sound.mjs', [id]); await log(`${id}: voice and sound done`);
  run('render.mjs', [id]); await log(`${id}: video rendered`);
  run('thumb.mjs', [id]); await log(`${id}: cover made`);
  execFileSync('git', ['add', `episodes/${id}.caption.txt`], { cwd: ROOT });
  run('queue.mjs', [id, slot.at], { NIGHTLY: '1' }); // don't let it cancel the timer we're running under
  await log(`${id}: re-queued for ${new Date(slot.at).toLocaleString()} with ${after.today.movedIn.length} new residents`);
  notify(`Day ${day} is rebuilt: ${after.today.movedIn.length} moved in. Posts ${new Date(slot.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`);
} catch (e) {
  // put the day back as it was so the site matches the video that's queued
  await restore();
  await log(`${id}: STOPPED. ${e.message.split('\n')[0]}. The version already queued still posts.`);
  notify(`Day ${day} nightly cut stopped: ${e.message.split('\n')[0]}`);
  process.exit(1);
}
