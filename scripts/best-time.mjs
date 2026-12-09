// When to post: the hour (UTC) your comments peak across recent posts, minus
// one, so the Reel is fresh when people show up. Falls back to 23:00 UTC
// (6 PM US east) until there are ~15 comments to go on.
export const POST_HOUR_UTC = 23;

export async function bestTime({ token, user, version = 'v23.0' } = {}) {
  let hour = POST_HOUR_UTC, why = 'default (not enough comments yet)', hist = Array(24).fill(0), n = 0;
  try {
    const host = /^EAA/.test(token) ? 'facebook' : 'instagram';
    const r = await (await fetch(`https://graph.${host}.com/${version}/${user}/media?fields=timestamp,comments.limit(200){timestamp}&limit=7&access_token=${token}`)).json();
    for (const m of r.data || []) for (const c of m.comments?.data || []) { hist[new Date(c.timestamp).getUTCHours()]++; n++; }
    if (n >= 15) {
      // smooth over neighbouring hours so one burst doesn't decide it
      const sm = hist.map((_, h) => hist[(h + 23) % 24] + 2 * hist[h] + hist[(h + 1) % 24]);
      const peak = sm.indexOf(Math.max(...sm));
      hour = (peak + 23) % 24; why = `comments peak ${peak}:00 UTC (${n} comments)`;
    }
  } catch { /* offline or no token: use the default */ }
  const at = new Date(); at.setUTCHours(hour, 0, 0, 0);
  if (at <= Date.now() + 30 * 60e3) at.setUTCDate(at.getUTCDate() + 1);
  return { at, hour, why, hist, comments: n };
}
