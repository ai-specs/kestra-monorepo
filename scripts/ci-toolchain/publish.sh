#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
mkdir "$work/root-npm" "$work/context" "$work/context/node" "$work/context/jdk" "$work/auth"
export DOCKER_CONFIG="$work/auth"
curl -fsSL --retry 2 --max-time 180 'https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jdk_x64_linux_hotspot_25.0.5.1_2.tar.gz' -o "$work/jdk.tar.gz"
printf '%s  %s\n' 760f91b22c3efc9bd1b64ff950598231be82928cc807e30691a0e7a2995a62c0 "$work/jdk.tar.gz" | sha256sum -c -
bash "$root/../amis-apps-probe/download-compiler.sh" "$work/context/compiler.jar"
tar -xf "$work/jdk.tar.gz" -C "$work/context/jdk" --strip-components=1
curl -fsSL --retry 2 --max-time 180 'https://nodejs.org/dist/v24.20.0/node-v24.20.0-linux-x64.tar.xz' -o "$work/node.tar.xz"
printf '%s  %s\n' 2f2c0da162318f0de47665410c7c8c2ed3d36c8f3105de4bbc61176c70a7cbf2 "$work/node.tar.xz" | sha256sum -c -
tar -xf "$work/node.tar.xz" -C "$work/context/node" --strip-components=1
export PATH="$work/context/node/bin:$PATH"
cp "$root/../../package.json" "$root/../../package-lock.json" "$work/root-npm/"
npm ci --prefix "$work/root-npm" --ignore-scripts --no-audit --no-fund
mv "$work/root-npm/node_modules" "$work/context/root-node-modules"
( cd "$work/root-npm" && sha256sum package.json package-lock.json ) > "$work/context/root-lock.sha256"
cp "$root/stage-browser-libs.sh" "$work/context/"
npm ci --prefix "$root/browser-client" --ignore-scripts --no-audit --no-fund
mv "$root/browser-client/node_modules" "$work/context/browser-client"
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
image=ghcr.io/ai-specs/kestra-amis-ci-tools
DOCKER_BUILDKIT=1 docker build --platform linux/amd64 -f "$root/Tools.Dockerfile" -t "$image:$GITHUB_SHA" "$work/context"
if [[ ${GITHUB_EVENT_NAME:-} != workflow_dispatch ]]; then
  container=$(docker create "$image:$GITHUB_SHA")
  trap 'docker rm "$container" >/dev/null; python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
  mkdir "$work/extracted"
  docker cp "$container:/tools/." "$work/extracted"
  cmp "$work/context/compiler.jar" "$work/extracted/compiler.jar"
  (cd "$root/../.." && sha256sum -c "$work/extracted/root-lock.sha256")
  "$work/extracted/jdk/bin/javac" -version
  PATH="$work/extracted/node/bin:$PATH" "$work/extracted/node/bin/npm" --version
  mv "$work/extracted/browser-client" "$work/extracted/node_modules"
  PLAYWRIGHT_BROWSERS_PATH="$work/extracted/browsers" "$work/extracted/node/bin/node" - "$work/extracted/node_modules/playwright" <<'JS'
const assert = require('node:assert/strict');
const {chromium} = require(process.argv[2]);
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto('data:text/html,<title>toolchain-ok</title>');
    assert.equal(await page.title(), 'toolchain-ok');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
JS
  exit 0
fi
docker push "$image:$GITHUB_SHA"
docker image inspect "$image:$GITHUB_SHA" --format '{{index .RepoDigests 0}}' | tee -a "$GITHUB_STEP_SUMMARY"
