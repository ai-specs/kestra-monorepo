#!/usr/bin/env bash
set -euo pipefail
CACHE="${1:?Compiler cache path required}"
EXPECTED=01e63084f1b466f5202aee78f3b7a7a19a1900c1bc8b35985284a21e741784f0
# Maven Central canonical endpoint; fixed artifact and digest remain unchanged.
URL=https://repo.maven.apache.org/maven2/io/micronaut/micronaut-inject-java/4.10.33/micronaut-inject-java-4.10.33.jar
MIRROR=https://repo1.maven.org/maven2/io/micronaut/micronaut-inject-java/4.10.33/micronaut-inject-java-4.10.33.jar
if [[ -e "$CACHE" || -L "$CACHE" ]]; then
  [[ -f "$CACHE" && ! -L "$CACHE" ]] || { echo 'Unsafe compiler cache' >&2; exit 2; }
  [[ "$(sha256sum "$CACHE" | awk '{print $1}')" = "$EXPECTED" ]] || { echo 'Micronaut compiler jar SHA-256 mismatch' >&2; exit 2; }
  echo 'compiler-source=cache' >&2
  exit 0
fi
mkdir -p "$(dirname "$CACHE")"
TEMP="$(mktemp "${CACHE}.download.XXXXXX")"
HEADERS="${TEMP}.headers"
container=''
cleanup() {
  local status=$?
  if [[ -n "$container" ]]; then docker rm "$container" >/dev/null || status=1; fi
  rm -f "$TEMP" "$HEADERS" || status=1
  exit "$status"
}
trap cleanup EXIT
if [[ -n ${AMIS_PROBE_COMPILER_IMAGE:-} ]]; then
  image=$AMIS_PROBE_COMPILER_IMAGE
  [[ "$image" =~ ^ghcr\.io/ai-specs/kestra-amis-probe-compiler@sha256:[a-f0-9]{64}$ ]] || { echo 'Invalid locked compiler image' >&2; exit 2; }
  docker pull "$image" >&2
  container=$(docker create --label io.kestra.amis-probe-compiler=true "$image")
  docker cp "$container:/compiler.jar" "$TEMP"
  [[ "$(sha256sum "$TEMP" | awk '{print $1}')" = "$EXPECTED" ]] || { echo 'Micronaut compiler jar SHA-256 mismatch' >&2; exit 2; }
  docker rm "$container" >/dev/null
  container=''
  mv "$TEMP" "$CACHE"
  echo 'compiler-source=ghcr' >&2
  exit 0
fi
remaining=90
for attempt in 1 2 3; do
  SOURCE="$URL"
  [[ "$attempt" != 2 ]] || SOURCE="$MIRROR"
  host=${SOURCE#https://}; host=${host%%/*}
  : > "$HEADERS"; : > "$TEMP"
  code=0
  status=$(curl --fail --silent --show-error --location --retry 0 --connect-timeout 10 --max-time 30 \
    --dump-header "$HEADERS" --write-out '%{http_code}' "$SOURCE" --output "$TEMP") || code=$?
  wait=0; reason=done
  if ((code!=0)); then
    reason=failed
    if ((attempt<3)) && [[ $status =~ ^(000|408|429|5[0-9][0-9])$ ]]; then
      retry=''
      if [[ $status == 429 || $status == 503 ]]; then
        retry=$(python3 - "$HEADERS" <<'PYDATE'
import math, re, sys, time
from email.utils import parsedate_to_datetime
from pathlib import Path
# Ignore proxy CONNECT, informational and redirect responses.
block = re.split(r'^HTTP/\S+ ', Path(sys.argv[1]).read_text('latin1'), flags=re.M)[-1]
match = re.search(r'^Retry-After:[ \t]*([^\n]+)', block, re.I | re.M)
if match:
    value = match[1].strip()
    if re.fullmatch('[0-9]+', value):
        print(min(91, int((value.lstrip('0') or '0')[:3])))
    else:
        try:
            date = parsedate_to_datetime(value)
            if date.tzinfo is not None:
                print(min(91, max(0, math.ceil(date.timestamp() - time.time()))))
        except (ValueError, TypeError, OverflowError, OSError):
            pass
PYDATE
        )
      fi
      if [[ -n $retry ]]; then
        wait=$retry; reason=retry-after
      else
        # Non-overlapping jitter windows: 5–9 seconds, then 15–29 seconds.
        window=$((attempt==1 ? 5 : 15))
        wait=$((window + RANDOM % window)); reason=jitter
      fi
      if ((wait>remaining)); then wait=0; reason=budget-exhausted; fi
    fi
  fi
  printf 'compiler-download attempt=%d host=%s status=%s curl=%d wait=%d reason=%s\n' \
    "$attempt" "$host" "$status" "$code" "$wait" "$reason" >&2
  if ((code==0)); then break; fi
  [[ $reason == jitter || $reason == retry-after ]] || exit "$code"
  remaining=$((remaining-wait))
  sleep "$wait"
done
[[ "$(sha256sum "$TEMP" | awk '{print $1}')" = "$EXPECTED" ]] || { echo 'Micronaut compiler jar SHA-256 mismatch' >&2; exit 2; }
mv "$TEMP" "$CACHE"
