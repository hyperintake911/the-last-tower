// Everything needed to post an episode, in one folder:
//   exports/day-02/  Day 2.mp4 · Day 2 cover.png · Day 2 caption.txt
//   node scripts/export.mjs day-02        (or no id: every episode that has a video)
// Runs by itself after a render and after a cover is made.
import { copyFile, mkdir, readdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';

const has = f => access(f).then(() => true, () => false);
const ids = process.argv[2] ? [process.argv[2]] : (await readdir(join(ROOT, 'out'))).filter(f => /^day-\d\d\.mp4$/.test(f)).map(f => f.slice(0, -4));

for (const id of ids) {
  const name = `Day ${Number(id.slice(4))}`, dir = join(ROOT, 'exports', id);
  await mkdir(dir, { recursive: true });
  const files = [
    [join(ROOT, 'out', `${id}.mp4`), `${name}.mp4`],
    [join(ROOT, 'out', 'thumbs', `${id}.png`), `${name} cover.png`],
    [join(ROOT, 'episodes', `${id}.caption.txt`), `${name} caption.txt`],
  ];
  const done = [];
  for (const [from, to] of files) if (await has(from)) { await copyFile(from, join(dir, to)); done.push(to); }
  console.log(`exports/${id}: ${done.join(' · ') || 'nothing yet'}`);
}
