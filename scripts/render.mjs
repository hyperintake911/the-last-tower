// Records an episode from the same page the site uses, frame by frame.
//   node scripts/render.mjs day-01                → out/day-01.mp4 (1080×1920, 30 fps)
//   node scripts/render.mjs day-01 --stills 0,6,13 → out/day-01-stills/*.png + sheet.png
// No npm dependencies: Chrome over the DevTools protocol, ffmpeg for encoding.
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, writeFile, rm, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serve, ROOT } from './serve.mjs';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const id = process.argv[2] || 'day-01';
const stillsArg = process.argv.indexOf('--stills');
const stills = stillsArg > 0 ? process.argv[stillsArg + 1].split(',').map(Number) : null;
const PORT = 4300 + Math.floor(Math.random() * 400), DEBUG = PORT + 500;

const server = await serve(PORT);
const profile = join(tmpdir(), `tower-chrome-${process.pid}`);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const cleanup = async () => { chrome.kill(); server.close(); await rm(profile, { recursive: true, force: true }).catch(() => {}); };

try {
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    try { target = await (await fetch(`http://127.0.0.1:${DEBUG}/json/new?about:blank`, { method: 'PUT' })).json(); }
    catch { await new Promise(r => setTimeout(r, 150)); }
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let seq = 0; const pending = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async expr => {
    const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'page error');
    return m.result.result.value;
  };

  await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/player.html?ep=${id}` });
  for (let i = 0; i < 200; i++) { if (await evaluate('window.__ready === true').catch(() => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const info = await evaluate('window.__episode');
  if (!info) throw new Error('episode did not load (check the browser console via the player page)');

  const outDir = join(ROOT, 'out');
  if (stills) {
    const dir = join(outDir, `${id}-stills`);
    await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
    for (const s of stills) {
      const [png] = await evaluate(`window.__frames(${Math.round(s * info.fps)}, 1)`);
      await writeFile(join(dir, `t${String(s).padStart(5, '0')}.png`), Buffer.from(png.split(',')[1], 'base64'));
    }
    const cols = Math.min(stills.length, 6);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-pattern_type', 'glob', '-i', join(dir, 't*.png'), '-vf', `scale=540:960:flags=neighbor,tile=${cols}x${Math.ceil(stills.length / cols)}`, join(dir, 'sheet.png')]);
    console.log('stills →', dir);
  } else {
    const total = Math.round(info.duration * info.fps);
    const frames = join(outDir, `${id}-frames`);
    await rm(frames, { recursive: true, force: true }); await mkdir(frames, { recursive: true });
    const t0 = Date.now();
    for (let f = 0; f < total; f += 30) {
      const batch = await evaluate(`window.__frames(${f}, ${Math.min(30, total - f)})`);
      await Promise.all(batch.map((png, i) => writeFile(join(frames, `f${String(f + i).padStart(5, '0')}.png`), Buffer.from(png.split(',')[1], 'base64'))));
      process.stdout.write(`\r${Math.min(total, f + 30)}/${total} frames`);
    }
    console.log(`  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    const mp4 = join(outDir, `${id}.mp4`);
    // sound: out/<id>.wav from scripts/sound.mjs if it exists, else plain sea noise
    const wav = join(outDir, `${id}.wav`);
    const hasMix = await access(wav).then(() => true, () => false);
    const audioIn = hasMix ? ['-i', wav] : ['-f', 'lavfi', '-i', `anoisesrc=color=brown:amplitude=0.6:duration=${info.duration},lowpass=f=520,volume=0.5`];
    if (!hasMix) console.log('(no out/' + id + '.wav: run scripts/sound.mjs first for voice + SFX)');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(info.fps), '-i', join(frames, 'f%05d.png'), ...audioIn,
      '-vf', 'scale=1080:1920:flags=neighbor', '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', String(info.fps),
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', mp4], { stdio: 'inherit' });
    await rm(frames, { recursive: true, force: true });
    console.log('video →', mp4);
  }
  ws.close();
} finally { await cleanup(); }

// keep exports/<id>/ in step (video, cover, caption)
await import('./export.mjs');
