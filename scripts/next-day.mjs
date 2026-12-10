// Moves the world forward one day from a checked input file.
//   node scripts/ig.mjs comments          → world/input/day-NN.json (draft; check it by hand)
//   node scripts/next-day.mjs             → world/state/day-NN.json + latest.json
// Re-running it for the same day rebuilds that day from the day before.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';
import { applyDay } from '../engine/world.js';

const read = async f => JSON.parse(await readFile(join(ROOT, f), 'utf8'));
const pad = n => String(n).padStart(2, '0');
const latest = await read('world/state/latest.json');
const days = latest.days || [latest.day];
const day = Number(process.argv[2]) || (await read(`world/input/day-${pad(latest.day + 1)}.json`).then(() => latest.day + 1, () => latest.day));
const prev = await read(`world/state/day-${pad(day - 1)}.json`);
const input = await read(`world/input/day-${pad(day)}.json`);
if (input.shares == null) throw new Error(`Fill in "shares" in world/input/day-${pad(day)}.json first (0 if unknown).`);
const rules = await read('world/rules.json');

const s = applyDay(prev, { followers: input.followers, shares: input.shares, storm: !!input.storm, bonus: input.bonus, plots: input.plots, comments: input.comments.filter(c => !c.skip) }, rules); // skip = left out on review
const d = s.today;
const line = [`Day ${day}.`, `${d.movedIn.length} moved in.`, d.built.length ? `Built floor ${d.built.join(', ')}.` : `${s.bricks}/${rules.bricks_per_floor} bricks.`,
  `The sea rose ${d.rise} m.`, ...(d.became || []).map(b => `Floor ${b.floor} became the ${b.name}.`)].join(' ');
s.log = [...(prev.log || []), line];
s.date = new Date().toISOString().slice(0, 10);
await writeFile(join(ROOT, `world/state/day-${pad(day)}.json`), JSON.stringify(s, null, 2) + '\n');
await writeFile(join(ROOT, 'world/state/latest.json'), JSON.stringify({ day, file: `day-${pad(day)}.json`, days: [...new Set([...days, day])].sort((a, b) => a - b) }) + '\n');
console.log(line);
console.log(`${s.tenants.length} residents · ${s.floors.length} floor(s) · ${s.tenants.filter(t => !t.floor).length} on the roof · sea +${s.water_m} m`);
