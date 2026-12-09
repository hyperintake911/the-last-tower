#!/bin/zsh
# Posts one episode once, at the time its LaunchAgent fires.
#   scripts/schedule-post.mjs day-02 2026-12-09T23:00Z   ← sets this up
# Logs to out/post-<id>.log. Refuses to post twice. Removes its own LaunchAgent afterwards.
id="$1"; label="com.thelasttower.post-$id"
cd "$(dirname "$0")/.." || exit 1
log="out/post-$id.log"; done="out/.posted-$id"
mkdir -p out
echo "---- $(date) ----" >> "$log"
if [[ -e "$done" ]]; then echo "already posted, skipping" >> "$log"; else
  NODE="${NODE:-$(command -v node || echo /usr/local/bin/node)}"
  if "$NODE" scripts/ig.mjs post "$id" --yes >> "$log" 2>&1; then
    touch "$done"
    # the site's "latest post" button
    if git diff --quiet -- world/config.json; then :; else
      git add world/config.json && git commit -qm "Latest post: $id" >> "$log" 2>&1
      prev=$(gh api user -q .login 2>/dev/null)
      gh auth switch -u hyperintake911 >/dev/null 2>&1 && git push -q origin HEAD >> "$log" 2>&1
      [[ -n "$prev" ]] && gh auth switch -u "$prev" >/dev/null 2>&1
    fi
    osascript -e "display notification \"$id is live on Instagram\" with title \"The Last Tower\"" 2>/dev/null
  else
    osascript -e "display notification \"Posting $id failed. See out/post-$id.log\" with title \"The Last Tower\"" 2>/dev/null
  fi
fi
launchctl bootout "gui/$(id -u)/$label" 2>/dev/null &
rm -f "$HOME/Library/LaunchAgents/$label.plist"
