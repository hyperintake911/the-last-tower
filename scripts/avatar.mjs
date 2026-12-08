// Saves profile pictures drawn from the live world: node scripts/avatar.mjs
// → out/avatar/<name>.png (≥1080 px square). Re-run whenever the tower grows.
import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serve, ROOT } from './serve.mjs';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 4300 + Math.floor(Math.random() * 400), DEBUG = PORT + 500;
const server = await serve(PORT);
const profile = join(tmpdir(), `tower-chrome-${process.pid}`);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
try {
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    try { target = await (await fetch(`http://127.0.0.1:${DEBUG}/json/new?about:blank`, { method: 'PUT' })).json(); } catch { await new Promise(r => setTimeout(r, 150)); }
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let seq = 0; const pending = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); pending.delete(m.id); });
  const send = (method, params = {}) => new Promise(r => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/avatar.html` });
  for (let i = 0; i < 100; i++) { if (await evaluate('window.__ready === true')) break; await new Promise(r => setTimeout(r, 100)); }
  const avatars = await evaluate('window.__avatars');
  if (!avatars) throw new Error('avatar.html did not load');
  const dir = join(ROOT, 'out', 'avatar');
  await mkdir(dir, { recursive: true });
  for (const a of avatars) await writeFile(join(dir, `${a.name}.png`), Buffer.from(a.png.split(',')[1], 'base64'));
  console.log(`${avatars.length} avatars →`, dir);
  ws.close();
} finally { chrome.kill(); server.close(); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
