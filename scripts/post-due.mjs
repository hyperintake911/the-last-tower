// Posts whatever is due in world/schedule.json. GitHub Actions runs this every
// 15 minutes (.github/workflows/post.yml), so nothing needs to be on at home.
//   node scripts/post-due.mjs            post the first due episode, if any
//   node scripts/post-due.mjs --dry      say what would post, post nothing
// The video comes from the episode's GitHub release (scripts/queue.mjs puts it there).
import { readFile, writeFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';

const dry = process.argv.includes('--dry');
// a manual run also proves the token still works
if (process.argv.includes('--check')) execFileSync(process.execPath, [join(ROOT, 'scripts/ig.mjs'), 'check'], { stdio: 'inherit' });
const file = join(ROOT, 'world/schedule.json');
const sched = JSON.parse(await readFile(file, 'utf8'));
const now = Date.now();
const due = sched.posts.filter(p => !p.posted && new Date(p.at) <= now).sort((a, b) => a.at.localeCompare(b.at));
const next = sched.posts.filter(p => !p.posted && new Date(p.at) > now).sort((a, b) => a.at.localeCompare(b.at))[0];
if (!due.length) { console.log(`Nothing due. Next: ${next ? `${next.id} at ${next.at}` : 'none queued'}`); process.exit(0); }

const p = due[0]; // one per run: posts stay spaced out even after a backlog
console.log(`Due: ${p.id} (scheduled ${p.at})`);
if (dry) process.exit(0);

const video = join(ROOT, 'out', `${p.id}.mp4`);
await access(video).catch(() =>
  execFileSync('gh', ['release', 'download', p.id, '--pattern', `${p.id}.mp4`, '--dir', join(ROOT, 'out'), '--clobber'], { stdio: 'inherit' }));

execFileSync(process.execPath, [join(ROOT, 'scripts/ig.mjs'), 'post', p.id, '--yes'], { stdio: 'inherit' });

const cfg = JSON.parse(await readFile(join(ROOT, 'world/config.json'), 'utf8'));
p.posted = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
p.url = cfg.latestPostUrl;
await writeFile(file, JSON.stringify(sched, null, 2) + '\n');
console.log(`Done: ${p.url}`);
