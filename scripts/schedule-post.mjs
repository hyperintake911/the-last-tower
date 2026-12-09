// Schedules one episode to post itself at a given time, on this Mac.
//   node scripts/schedule-post.mjs day-02 2026-12-09T23:00Z
//   node scripts/schedule-post.mjs day-02 --cancel
// Uses a LaunchAgent (runs even if no terminal is open; if the Mac was asleep
// at that time, it posts as soon as it wakes). The Mac must be on.
import { writeFile, rm, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { ROOT } from './serve.mjs';

const [id, when] = process.argv.slice(2);
if (!id || !when) throw new Error('Usage: node scripts/schedule-post.mjs day-02 2026-12-09T23:00Z   (or --cancel)');
const label = `com.thelasttower.post-${id}`;
const plist = join(homedir(), 'Library/LaunchAgents', `${label}.plist`);
const uid = process.getuid();
try { execFileSync('launchctl', ['bootout', `gui/${uid}/${label}`], { stdio: 'ignore' }); } catch {}

if (when === '--cancel') { await rm(plist, { force: true }); console.log(`Cancelled ${id}.`); process.exit(0); }

const at = new Date(when);
if (isNaN(at) || at < Date.now()) throw new Error(`${when} is not a time in the future`);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
await mkdir(join(homedir(), 'Library/LaunchAgents'), { recursive: true });
await writeFile(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array><string>/bin/zsh</string><string>${esc(join(ROOT, 'scripts/scheduled-post.sh'))}</string><string>${id}</string></array>
  <key>EnvironmentVariables</key><dict><key>NODE</key><string>${esc(process.execPath)}</string><key>PATH</key><string>${esc(process.env.PATH)}</string></dict>
  <key>StartCalendarInterval</key><dict>
    <key>Month</key><integer>${at.getMonth() + 1}</integer><key>Day</key><integer>${at.getDate()}</integer>
    <key>Hour</key><integer>${at.getHours()}</integer><key>Minute</key><integer>${at.getMinutes()}</integer>
  </dict>
</dict></plist>
`);
execFileSync('launchctl', ['bootstrap', `gui/${uid}`, plist]);
console.log(`${id} will post at ${at.toLocaleString()} (your time) = ${at.toISOString().replace('.000', '')}`);
console.log(`Log: out/post-${id}.log · cancel: node scripts/schedule-post.mjs ${id} --cancel`);
