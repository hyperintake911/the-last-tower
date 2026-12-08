# The Tower

A daily vertical series where the comments build a tower out of a rising sea.
The website and every video come from **the same world**: one state file per
day, one renderer, all art drawn in code. No generated images, no paid assets.

```
world/
  config.json          handle and other settings
  rules.json           follow → bricks → floors, sea rise, sandbags
  state/day-NN.json    the world on day NN (commit one per day)
  state/latest.json    which day the site shows
engine/                shared by the site and the videos
  palette.js           every colour
  font.js              5×7 pixel font
  sprites.js           people, gull, props as text grids (palette-swapped)
  world.js             geometry + applyDay() rules
  render.js            draws the world at time t
  ui.js                HUD, tags, cards, captions, counter
episodes/day-NN.js     camera, narration, SFX cues and scripted moments for one video
episodes/day-NN.vo.json  measured voice line lengths (captions are timed from it)
audio/synth.mjs        every sound, made in code
index.html             the live site
player.html            preview/scrub an episode (?ep=day-01)
scripts/serve.mjs      local server
scripts/render.mjs     records an episode → out/day-NN.mp4
```

## Run it
```bash
node scripts/serve.mjs 4180      # site: http://127.0.0.1:4180  player: /player.html?ep=day-01
node scripts/sound.mjs day-01    # voice + SFX + music + sea → out/day-01.wav, caption timing → episodes/day-01.vo.json
node scripts/render.mjs day-01   # → out/day-01.mp4 (1080×1920, 30 fps, −14 LUFS, ~10 s)
node scripts/render.mjs day-01 --stills 1,8,22   # quick stills + contact sheet
```
Needs only Node 22+, Google Chrome and ffmpeg. No `npm install`.

## Sound
- **Voice**: `world/config.json → voice`. Default is the free macOS voice (placeholder). For a better voice, put recorded or ElevenLabs lines in `out/<episode>-vo/line-01.wav…` and set `"engine": "files"`. Captions re-time themselves from whatever voice is used.
- **SFX, music, sea**: synthesized in `audio/synth.mjs` (8-bit, no sample files). An episode lists its cues as `sfx: [[time, 'pop'], …]`.
- The music ducks under the voice automatically.

## How the pieces are reused
- **One body, every person.** `person(look, pose)` dresses one 9×16 grid. A tenant's look comes from their handle, so they look the same every day.
- **One floor module, any height.** Floors, walls, slabs, ladders and the roof are drawn by code from the state. A new floor is one more entry in `floors`.
- **Props are grids.** Add a prop by adding a few lines to `PROPS` in `sprites.js`.
- **Episodes are just timing.** An episode file only says where the camera goes, what the captions say and what's scripted. The world draws itself.

## Floors with personality

Every job maps to a kit in `engine/themes.js` (baker → BAKERY, nurse → CLINIC, DJ → THE CLUB…; 17 kits, matched by keywords so free-text jobs work).
A mixed floor shows one corner per resident. A plot floor, or a floor where 2+ neighbours share a trade, becomes that place for good:
its own wallpaper, furniture, things hanging from the ceiling, a sign outside and moving bits (oven fire, radio light, fish, disco).
All of it is drawn from text grids in `engine/rooms.js`; add a job by adding a kit there and a keyword in `themes.js`.

## Daily loop
1. Collect stats and approved comments.
2. `applyDay(yesterday, input, rules)` → `world/state/day-NN.json`; point `latest.json` at it; commit.
3. Copy the previous episode file, write the day's beats, render, check, post.
