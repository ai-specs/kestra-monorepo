#!/usr/bin/env bash
# Non-final migration smoke. Docker stays on the host; no socket in the guest.
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD
host=${1:?Usage: npm run ci:local:amis:linux-smoke -- path/to/verified-host.jar}
case $(docker info --format '{{.Architecture}}') in
  arm64|aarch64) arch=arm64 ;;
  amd64|x86_64) arch=amd64 ;;
  *) echo 'Unsupported Docker host architecture' >&2; exit 2 ;;
esac
arch=${AMIS_SMOKE_ARCH:-$arch}
[[ "$arch" == arm64 || "$arch" == amd64 ]]
export SMOKE_PLATFORM=linux/$arch
host_sha=$(node -p 'require("./deployment/amis-apps-release.json").hostExecutableSha256')
image=$(cat scripts/ci-toolchain/image.lock)
[[ "$image" =~ ^ghcr\.io/ai-specs/kestra-amis-ci-tools@sha256:[a-f0-9]{64}$ ]]
mkdir -p .work
work=$(mktemp -d "$root/.work/amis-linux-smoke.XXXXXX")
project="amis-linux-smoke-$(basename "$work" | tr '[:upper:]' '[:lower:]' | tr '.' '-')"
container=''
export SMOKE_WORK="$work" AMIS_SMOKE_HOST_SHA="$host_sha"
compose() { docker compose -p "$project" -f "$work/compose.yaml" "$@"; }
cleanup() {
  local status=$?
  trap - EXIT
  if [[ -n "$container" ]]; then docker rm "$container" >/dev/null || status=1; fi
  if [[ -f "$work/compose.yaml" ]]; then compose down --volumes --remove-orphans || status=1; fi
  for kind in container network volume; do
    inventory=$(docker "$kind" ls -q --filter "label=com.docker.compose.project=$project") || status=1
    [[ -z "$inventory" ]] || { echo "Residual $kind for $project" >&2; status=1; }
  done
  if ((status==0)); then echo "Cleaned $project"; fi
  python3 -c 'import shutil,sys;shutil.rmtree(sys.argv[1])' "$work" || status=1
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir -p "$work/tools" "$work/src/scripts" "$work/src/.work"
cp -R scripts/amis-apps-probe "$work/src/scripts/"
cp "$host" "$work/host.jar"
docker image inspect --platform "$SMOKE_PLATFORM" "$image" >/dev/null 2>&1 || docker pull --platform "$SMOKE_PLATFORM" "$image"
container=$(docker create --platform "$SMOKE_PLATFORM" "$image")
docker cp "$container:/tools/." "$work/tools"
docker rm "$container" >/dev/null
container=''
cat > "$work/compose.yaml" <<'YAML'
services:
  database:
    image: postgres:18
    environment:
      POSTGRES_PASSWORD: smoke-only-isolated
    healthcheck:
      test: [CMD-SHELL, 'pg_isready -U postgres']
      interval: 1s
      timeout: 2s
      retries: 40
  smoke:
    image: ${AMIS_SMOKE_RUNNER_IMAGE:-catthehacker/ubuntu:act-24.04}
    platform: ${SMOKE_PLATFORM:?}
    pull_policy: never
    depends_on:
      database:
        condition: service_healthy
    environment:
      AMIS_PROBE_HOST_SHA256: ${AMIS_SMOKE_HOST_SHA:?}
    volumes:
      - ${SMOKE_WORK:?}:/smoke
    command: [bash, /smoke/guest.sh]
YAML
cat > "$work/guest.sh" <<'GUEST'
set -euo pipefail
uname -sm
cd /smoke/src
export JAVA_HOME=/smoke/tools/jdk PLAYWRIGHT_BROWSERS_PATH=/smoke/tools/browsers
export PATH="$JAVA_HOME/bin:/smoke/tools/node/bin:$PATH"
node --version
export AMIS_PROBE_HOST_JAR=/smoke/host.jar AMIS_PROBE_COMPILER_JAR=/smoke/tools/compiler.jar AMIS_PROBE_OUT=/smoke/src/.work/probe
bash scripts/amis-apps-probe/compile.sh
test -f /smoke/tools/browser-libs/libnspr4.so
test -f /smoke/tools/browser-libs/libnss3.so
mv /smoke/tools/browser-client /smoke/tools/node_modules
LD_LIBRARY_PATH="/smoke/tools/browser-libs${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" node - <<'JS'
const {chromium} = require('/smoke/tools/node_modules/playwright');
const assert = require('node:assert/strict');
const net = require('node:net');
(async () => {
  const db = net.connect({host:'database',port:5432});
  await new Promise((resolve,reject)=>{db.once('connect',resolve);db.once('error',reject);db.setTimeout(5000,()=>db.destroy(new Error('DB connect timed out')));});
  db.end();
  const b=await chromium.launch();
  try {const p=await b.newPage();await p.goto('data:text/html,<title>amis-linux-smoke</title>');assert.equal(await p.title(),'amis-linux-smoke');}
  finally {await b.close();}
  console.log('PASS: Linux Chromium and isolated Compose network');
})().catch(error=>{console.error(error);process.exitCode=1});
JS
GUEST
printf 'image=%s platform=%s project=%s\n' "$image" "$SMOKE_PLATFORM" "$project"
compose up --abort-on-container-exit --exit-code-from smoke
