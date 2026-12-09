// Opens one of our pages in headless Chrome and saves the images it makes.
// The page sets window.__images = [{ name, png: dataURL }] and window.__ready = true.
//   node scripts/snap.mjs avatar.html out/avatar
//   node scripts/snap.mjs "thumb.html?ep=day-01" out/thumbs
import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { serve, ROOT } from './serve.mjs';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function snap(page, outDir) {
  const PORT = 4300 + Math.floor(Math.random() * 400), DEBUG = PORT + 500;
  const server = await serve(PORT);
  const profile = join(tmpdir(), `tower-chrome-${process.pid}-${PORT}`);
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
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${page}` });
    for (let i = 0; i < 150; i++) { if (await evaluate('window.__ready === true')) break; await new Promise(r => setTimeout(r, 100)); }
    const images = await evaluate('window.__images');
    const err = await evaluate('window.__error');
    if (!images) throw new Error(`${page} did not load${err ? ': ' + err : ''}`);
    const dir = join(ROOT, outDir);
    await mkdir(dir, { recursive: true });
    for (const im of images) await writeFile(join(dir, `${im.name}.png`), Buffer.from(im.png.split(',')[1], 'base64'));
    ws.close();
    return images.map(im => join(dir, `${im.name}.png`));
  } finally { chrome.kill(); server.close(); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [page, outDir = 'out'] = process.argv.slice(2);
  const files = await snap(page, outDir);
  console.log(files.join('\n'));
}
