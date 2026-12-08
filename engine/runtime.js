// Loads an episode with its state and config, ready to draw any frame.
import { createRenderer } from './render.js';
import { loadJSON, buildCaptions, buildPacing } from './episode.js';

const base = new URL('../', import.meta.url);
export async function loadEpisode(id) {
  const ep = (await import(new URL(`episodes/${id}.js`, base))).default;
  const [state, config] = await Promise.all([loadJSON(new URL(ep.state, base)), loadJSON(new URL('world/config.json', base))]);
  const timing = await loadJSON(new URL(`episodes/${id}.vo.json`, base)).catch(() => null);
  // the voice sets the pace: see buildPacing()
  const pacing = buildPacing(ep.vo, timing, { ...(ep.pacing || {}), duration: ep.duration });
  ep.captions = buildCaptions(ep.vo, timing, pacing.toOut);
  const renderer = createRenderer();
  return {
    ...ep, state, config, timing, pacing, duration: pacing.duration, authoredDuration: ep.duration,
    // t is output time (what the viewer sees); the episode is drawn at its authored time
    draw(canvas, t) {
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ep.frame.call(ep, canvas, pacing.toAuthored(t), { state, renderer, config, tOut: t, outDuration: pacing.duration });
    },
  };
}
