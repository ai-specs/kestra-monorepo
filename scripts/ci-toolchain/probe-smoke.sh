#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p .work
work=$(mktemp -d "$PWD/.work/probe-smoke.XXXXXX")
container=''
cleanup() {
  local status=$?
  if [[ -n "$container" ]]; then docker rm "$container" >/dev/null || status=1; fi
  rm -rf -- "$work" || status=1
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
image=$(node -p 'require("./deployment/amis-apps-release.json").hostImage')
export AMIS_PROBE_HOST_SHA256=$(node -p 'require("./deployment/amis-apps-release.json").hostExecutableSha256')
export AMIS_PROBE_HOST_JAR=${1:-$work/host.jar} AMIS_PROBE_OUT=$work/probe
if [[ $# == 0 ]]; then
  docker pull --platform linux/amd64 "$image"
  container=$(docker create --platform linux/amd64 --label "owner=amis-probe-smoke-$(basename "$work")" "$image" /artifact-only)
  docker cp "$container:/app/kestra" "$AMIS_PROBE_HOST_JAR"
  docker rm "$container" >/dev/null
  container=''
fi
python3 -c 'import pyexpat; pyexpat.ParserCreate().Parse("<smoke/>", True)'
bash scripts/amis-apps-probe/compile.sh
cat "$AMIS_PROBE_OUT/self-test.log"
