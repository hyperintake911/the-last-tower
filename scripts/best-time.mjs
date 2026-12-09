// When to post: a fixed slot, 4 AM Pakistan time (23:00 UTC), so GitHub
// posts it while the Mac sleeps. Comments and follows are counted up to
// 10 PM PKT (`cutoff`) and the video is made then. The comment-hour
// histogram is still measured (the Control Room charts it), it just no longer
// moves the slot.
export const POST_HOUR_UTC = 23;   // 4 AM PKT
export const PREP_HOURS = 6;       // comments close at 10 PM PKT and the video is made then

// `after`: the last post already queued or out. The next slot is at least
// MIN_GAP hours after it, so two episodes never land the same day.
export const MIN_GAP = 12;
export function lastPost(schedule, except) {
  return Math.max(0, ...(schedule?.posts || []).filter(p => p.id !== except).map(p => +new Date(p.posted || p.at)));
}
export async function bestTime({ token, user, version = 'v23.0', after = 0 } = {}) {
  const hour = POST_HOUR_UTC, why = '4 AM daily slot, comments close at 10 PM';
  let peak = null, hist = Array(24).fill(0), n = 0;
  try {
    const host = /^EAA/.test(token) ? 'facebook' : 'instagram';
    const r = await (await fetch(`https://graph.${host}.com/${version}/${user}/media?fields=timestamp,comments.limit(200){timestamp}&limit=7&access_token=${token}`)).json();
    for (const m of r.data || []) for (const c of m.comments?.data || []) { hist[new Date(c.timestamp).getUTCHours()]++; n++; }
    if (n >= 15) {
      // smooth over neighbouring hours so one burst doesn't decide it
      const sm = hist.map((_, h) => hist[(h + 23) % 24] + 2 * hist[h] + hist[(h + 1) % 24]);
      peak = sm.indexOf(Math.max(...sm));
    }
  } catch { /* offline or no token: use the default */ }
  const at = new Date(); at.setUTCHours(hour, 0, 0, 0);
  const earliest = Math.max(Date.now() + 30 * 60e3, after + MIN_GAP * 3600e3);
  while (at <= earliest) at.setUTCDate(at.getUTCDate() + 1);
  const cutoff = new Date(at - PREP_HOURS * 3600e3);
  return { at, cutoff, hour, peak, why, hist, comments: n };
}
