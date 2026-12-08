// Builds world/state/demo.json: a fake week of growth for testing the site.
// It is flagged `demo: true` and the site shows a DEMO DATA banner for it.
// Never point latest.json at it.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';
import { applyDay } from '../engine/world.js';

const rules = JSON.parse(await readFile(join(ROOT, 'world/rules.json'), 'utf8'));
let s = JSON.parse(await readFile(join(ROOT, 'world/state/day-01.json'), 'utf8'));
let seed = 42; const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const JOBS = ['baker', 'radio operator', 'fisher', 'painter', 'carpenter', 'nurse', 'lookout', 'cook', 'mechanic', 'gardener', 'teacher', 'diver', 'DJ', 'tailor', 'sailor', 'librarian'];
const FACTS = ['hates boats', 'can whistle', 'owns 3 cats', 'never been to sea', 'collects shells', 'afraid of gulls', 'sings at night', 'reads maps'];
const pool = Array.from({ length: 90 }, (_, i) => `@demo_${JOBS[i % JOBS.length].replace(/\s/g, '')}_${String(i + 1).padStart(2, '0')}`);
let followers = 1, shares = 0, next = 0;
for (let day = 2; day <= 9; day++) {
  followers += Math.round(15 + r() * 40 * day / 3);
  shares += Math.round(r() * 30);
  const comments = [];
  const newcomers = Math.round(3 + r() * 9);
  for (let i = 0; i < newcomers && next < pool.length; i++, next++) comments.push({ handle: pool[next], job: (r() < 0.3 && comments.length ? comments.at(-1).job : JOBS[next % JOBS.length]), fact: FACTS[Math.floor(r() * FACTS.length)] });
  for (const t of s.tenants.filter(t => !t.staff)) if (r() < 0.55) comments.push({ handle: t.handle, replies: Math.floor(r() * 4), tags: r() < 0.3 ? [pool[Math.min(next, pool.length - 1)]] : [], votes: r() < 0.15 ? 1 : 0, story: r() < 0.05 });
  s = applyDay(s, { followers, shares, comments }, rules);
  s.date = `2026-12-${String(9 + day).padStart(2, '0')}`;
  s.log = [...(s.log || []), `Day ${day}. ${s.today.movedIn.length} moved in. ${s.today.built.length ? 'Built floor ' + s.today.built.join(', ') + '.' : 'No new floor.'}${s.today.became.map(b => ` Floor ${b.floor} became the ${b.name}.`).join('')}`];
}
s.demo = true;
s.towerName = 'Gullhaven';
await writeFile(join(ROOT, 'world/state/demo.json'), JSON.stringify(s, null, 2) + '\n');
console.log(`demo: day ${s.day}, ${s.tenants.length} residents, ${s.floors.length} floors, sea +${s.water_m} m, ${s.tenants.filter(t => !t.floor).length} on the roof`);
