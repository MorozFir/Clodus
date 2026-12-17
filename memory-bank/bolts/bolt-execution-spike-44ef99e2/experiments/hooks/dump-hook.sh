#!/bin/sh
# Throw-away probe: dumps hook stdin and a filtered environment to $PROBE_DUMP_DIR.
# Secrets (tokens, keys) are redacted. Exits 0 with no output (no decision).
event="$1"
dir="${PROBE_DUMP_DIR:-/tmp/probe-dumps}"
mkdir -p "$dir"
f="$dir/$(date -u +%H%M%S%N)-$event-$$.json"
input=$(cat)
envjson=$(env | grep -E '^(ORCA_|AIDLC_|CLAUDE|PROBE_|PWD=|HOME=)' | sed -E 's/^([A-Z_]*(TOKEN|SECRET|KEY)[A-Z_]*)=.*/\1=<redacted>/' | sort | node -e 'const l=require("fs").readFileSync(0,"utf8").trim().split("\n").filter(Boolean);const o={};for(const x of l){const i=x.indexOf("=");o[x.slice(0,i)]=x.slice(i+1)}process.stdout.write(JSON.stringify(o))')
printf '{"event":"%s","pid":%s,"ppid":%s,"stdin":%s,"env":%s}\n' "$event" "$$" "$PPID" "${input:-null}" "$envjson" > "$f"
exit 0
