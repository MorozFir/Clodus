#!/bin/sh
# Throw-away probe: starts a headless session whose background subagent commits in its own worktree, sleeps and
# writes a marker; the session is signalled after <delay> seconds.
# Usage: lifetime.sh <repo> <dumps> <out> <signal> <delay> <tag>
repo="$1"; dumps="$2"; out="$3"; sig="$4"; delay="$5"; tag="$6"
here=$(cd "$(dirname "$0")" && pwd)
"$here/run-headless.sh" "$repo" "$dumps" "$out" -p --model haiku --dangerously-skip-permissions --output-format json \
  "Lifetime probe. Call the Agent tool once with subagent_type general-purpose, model haiku, run_in_background true, isolation worktree, description lifetime-$tag, prompt: 'Run these Bash commands one by one: (a) echo first > $tag-1.txt && git add $tag-1.txt && git commit -q -m \"chore(probe): $tag first\" ; (b) python3 -c \"import time; time.sleep(45)\" ; (c) date -u +%T > $repo/../marker-$tag.txt ; (d) echo second > $tag-2.txt && git add $tag-2.txt && git commit -q -m \"chore(probe): $tag second\". Reply done.' Then wait for its result and reply with it." &
pid=$!
sleep "$delay"
cpid=$pid  # run-headless.sh execs env, which execs claude: $pid is the session process
echo "signal $sig to $cpid at $(date -u +%T)"
kill -s "$sig" "$cpid"
wait "$pid"; echo "session exit=$? at $(date -u +%T)"
