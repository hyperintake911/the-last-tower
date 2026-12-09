// The cover image for an episode: node scripts/thumb.mjs day-01
// → out/thumbs/day-01.png (1080×1920) + day-01-grid.png (the 3:4 crop the profile grid shows).
// What goes on it is the episode's `thumb` block (hook, main shot, highlight moments).
import { snap } from './snap.mjs';
const id = process.argv[2] || 'day-01';
const files = await snap(`thumb.html?ep=${id}`, 'out/thumbs');
console.log(files.join('\n'));

// keep exports/<id>/ in step (video, cover, caption)
await import('./export.mjs');
