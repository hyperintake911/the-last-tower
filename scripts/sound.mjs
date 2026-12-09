// Builds an episode's sound: voice lines → caption timing → full mix.
//   node scripts/sound.mjs day-01
// Writes episodes/<id>.vo.json (commit it: captions are timed from it)
// and out/<id>.wav (voice + SFX + music + sea), which render.mjs picks up.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './serve.mjs';
import { SR, SFX, sea, chiptune, place, wav16 } from '../audio/synth.mjs';
import { buildPacing } from '../engine/episode.js';
import { createHash } from 'node:crypto';

// The ElevenLabs key lives in .env (written by `elevenlabs onboard`, gitignored).
// Load it into the environment before the SDK reads ELEVENLABS_API_KEY.
try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* no .env: only the free 'say' engine works */ }

const id = process.argv[2] || 'day-01';
const ep = (await import(join(ROOT, 'episodes', `${id}.js`))).default;
const config = JSON.parse(await readFile(join(ROOT, 'world/config.json'), 'utf8'));
const voice = config.voice || { engine: 'say', name: 'Daniel', rate: 168 };
const voDir = join(ROOT, 'out', `${id}-vo`);
await mkdir(voDir, { recursive: true });

// clean, trimmed, 44.1 kHz mono float samples
const VOICE_FX = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,highpass=f=90,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,aecho=0.8:0.6:28:0.12';
function decode(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-af', VOICE_FX, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
}

// One ElevenLabs request per line. The file name is a hash of everything that
// shapes the audio, so an unchanged line is never paid for twice.
let eleven = null;
async function elevenLine(i, line) {
  const prev = ep.vo[i - 1]?.say, next = ep.vo[i + 1]?.say;
  const req = { text: line.say, modelId: voice.model || 'eleven_v4', voiceSettings: voice.settings || { stability: 0.5, similarityBoost: 0.75 }, previousText: prev, nextText: next };
  const key = createHash('sha1').update(JSON.stringify([voice.voiceId, req])).digest('hex').slice(0, 10);
  const file = join(ROOT, 'audio', 'vo-cache', `${id}-${String(i + 1).padStart(2, '0')}-${key}.mp3`);
  if (await access(file).then(() => true, () => false)) return file;
  if (!process.env.ELEVENLABS_API_KEY) throw new Error('ELEVENLABS_API_KEY is not set: run `npx -y @elevenlabs/cli@latest onboard init` in this folder');
  if (!eleven) { const { ElevenLabsClient } = await import('@elevenlabs/elevenlabs-js'); eleven = new ElevenLabsClient(); }
  const stream = await eleven.textToSpeech.convert(voice.voiceId, { ...req, outputFormat: 'mp3_44100_128' });
  const chunks = []; for await (const c of stream) chunks.push(Buffer.from(c));
  await mkdir(join(ROOT, 'audio', 'vo-cache'), { recursive: true });
  await writeFile(file, Buffer.concat(chunks));
  console.log(`  generated line ${i + 1}: "${line.say}"`);
  return file;
}

const lines = [];
for (const [i, line] of ep.vo.entries()) {
  const name = `line-${String(i + 1).padStart(2, '0')}`;
  let src = join(voDir, `${name}.wav`);
  if (voice.engine === 'say') {
    src = join(voDir, `${name}.aiff`);
    execFileSync('say', ['-v', voice.name, '-r', String(voice.rate), '-o', src, line.say]);
  } else if (voice.engine === 'elevenlabs') {
    src = await elevenLine(i, line);
  } else await access(src).catch(() => { throw new Error(`missing recorded line ${src}`); });
  const samples = decode(src);
  lines.push({ at: line.at, dur: +(samples.length / SR).toFixed(3), say: line.say, samples });
}
// warn when a line runs into the next one
lines.forEach((l, i) => {
  const next = lines[i + 1];
  if (next && l.at + l.dur > next.at - 0.08) console.warn(`! line ${i + 1} ends at ${(l.at + l.dur).toFixed(2)}s, next starts ${next.at}s: "${l.say}"`);
});
await writeFile(join(ROOT, 'episodes', `${id}.vo.json`), JSON.stringify({ voice: `${voice.engine}:${voice.name || ''}`, lines: lines.map(({ samples, ...l }) => l) }, null, 2) + '\n');

// ---- pacing: the voice sets the length, silences between lines are squeezed ----
const pacing = buildPacing(ep.vo, { lines }, { ...(ep.pacing || {}), duration: ep.duration });
const T = pacing.toOut, DUR = pacing.duration;
console.log(`pacing: ${ep.duration}s authored → ${DUR}s`);

// ---- mix ----
const N = Math.round(DUR * SR);
const voBus = new Float32Array(N), fxBus = new Float32Array(N), bed = new Float32Array(N);
for (const l of lines) place(voBus, l.samples, T(l.at), 1.0);
for (const [t, name, opts] of ep.sfx || []) { if (!SFX[name]) throw new Error(`unknown sound "${name}"`); place(fxBus, SFX[name](opts), T(t), 0.9); }
place(bed, sea(DUR, id.length * 13), 0, 0.5);
if (ep.music) place(bed, chiptune(DUR, ep.music), 0, 1);

// duck the bed (and, gently, the SFX) under the voice, with smooth 120 ms ramps
const duck = new Float32Array(N).fill(1);
for (const l of lines) { const a = Math.round((T(l.at) - 0.1) * SR), b = Math.round((T(l.at) + l.dur + 0.1) * SR); for (let i = Math.max(0, a); i < Math.min(N, b); i++) duck[i] = 0.38; }
const k = 1 - Math.exp(-1 / (0.12 * SR)); let g = 1;
const fadeIn = 0.6 * SR, fadeOut = 0.5 * SR; // a short tail on the beds only: the voice never fades
const master = new Float32Array(N);
for (let i = 0; i < N; i++) {
  g += k * (duck[i] - g);
  const fade = Math.min(1, i / fadeIn, (N - i) / fadeOut);
  const fxDuck = 0.7 + 0.3 * (g - 0.38) / 0.62;
  master[i] = Math.tanh((voBus[i] * 1.0 + (fxBus[i] * 0.7 * fxDuck + bed[i] * g * 0.5) * fade) * 1.1);
}
const out = join(ROOT, 'out', `${id}.wav`);
await writeFile(out, wav16(master));
console.log(`voice ${voice.engine}:${voice.name} · ${lines.length} lines · ${(ep.sfx || []).length} sfx → ${out}`);
