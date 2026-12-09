// Saves profile pictures drawn from the live world: node scripts/avatar.mjs
// → out/avatar/<name>.png (≥1080 px square). Re-run whenever the tower grows.
import { snap } from './snap.mjs';
const files = await snap('avatar.html', 'out/avatar');
console.log(`${files.length} avatars →`, files.join('\n  '));
