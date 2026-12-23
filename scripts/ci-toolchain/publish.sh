#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
mkdir "$work/root-npm" "$work/context" "$work/context/node" "$work/context/jdk" "$work/auth"
export DOCKER_CONFIG="$work/auth"
case $(uname -m) in
  x86_64) arch=amd64; node_arch=x64; java_arch=x64; java_sha=760f91b22c3efc9bd1b64ff950598231be82928cc807e30691a0e7a2995a62c0; node_sha=2f2c0da162318f0de47665410c7c8c2ed3d36c8f3105de4bbc61176c70a7cbf2 ;;
  aarch64) arch=arm64; node_arch=arm64; java_arch=aarch64; java_sha=c37879e0d08eeb1baa69fcbb7758cd455b7b1c0ceab1e2a136ccb1713c530984; node_sha=5f4ddab610c1ab2016b3c227cebdbf6d9495161487e4739c7b90090595f465f7 ;;
  *) echo 'Unsupported Linux toolchain build architecture' >&2; exit 2 ;;
esac
curl -fsSL --retry 2 --max-time 180 "https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jdk_${java_arch}_linux_hotspot_25.0.5.1_2.tar.gz" -o "$work/jdk.tar.gz"
printf '%s  %s\n' "$java_sha" "$work/jdk.tar.gz" | sha256sum -c -
# Reuse the verified processor from the previous tools release, independent of build architecture.
# The existing seed is amd64; extraction does not start or emulate it.
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
seed=$(cat "$root/image.lock")
[[ "$seed" =~ ^ghcr\.io/ai-specs/kestra-amis-ci-tools@sha256:[a-f0-9]{64}$ ]]
docker pull --platform linux/amd64 "$seed"
(
  source_container=$(docker create --platform linux/amd64 "$seed")
  trap 'docker rm "$source_container" >/dev/null' EXIT
  docker cp "$source_container:/tools/compiler.jar" "$work/context/compiler.jar"
)
bash "$root/../amis-apps-probe/download-compiler.sh" "$work/context/compiler.jar"
tar -xf "$work/jdk.tar.gz" -C "$work/context/jdk" --strip-components=1
curl -fsSL --retry 2 --max-time 180 "https://nodejs.org/dist/v24.20.0/node-v24.20.0-linux-${node_arch}.tar.xz" -o "$work/node.tar.xz"
printf '%s  %s\n' "$node_sha" "$work/node.tar.xz" | sha256sum -c -
tar -xf "$work/node.tar.xz" -C "$work/context/node" --strip-components=1
export PATH="$work/context/node/bin:$PATH"
cp "$root/../../package.json" "$root/../../package-lock.json" "$work/root-npm/"
npm ci --prefix "$work/root-npm" --ignore-scripts --no-audit --no-fund
mv "$work/root-npm/node_modules" "$work/context/root-node-modules"
node "$root/npm-inputs.mjs" fingerprint > "$work/context/npm-inputs.sha256"
cp "$root/stage-browser-libs.sh" "$work/context/"
npm ci --prefix "$root/browser-client" --ignore-scripts --no-audit --no-fund
mv "$root/browser-client/node_modules" "$work/context/browser-client"
image=ghcr.io/ai-specs/kestra-amis-ci-tools
DOCKER_BUILDKIT=1 docker build --platform "linux/$arch" -f "$root/Tools.Dockerfile" -t "$image:$GITHUB_SHA-$arch" "$work/context"
(
  container=$(docker create "$image:$GITHUB_SHA-$arch")
  trap 'docker rm "$container" >/dev/null' EXIT
  mkdir "$work/extracted"
  docker cp "$container:/tools/." "$work/extracted"
  cmp "$work/context/compiler.jar" "$work/extracted/compiler.jar"
  "$work/extracted/node/bin/node" "$root/npm-inputs.mjs" verify "$work/extracted"
  "$work/extracted/jdk/bin/javac" -version
  PATH="$work/extracted/node/bin:$PATH" "$work/extracted/node/bin/npm" --version
  mv "$work/extracted/browser-client" "$work/extracted/node_modules"
  LD_LIBRARY_PATH="$work/extracted/browser-libs${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" PLAYWRIGHT_BROWSERS_PATH="$work/extracted/browsers" "$work/extracted/node/bin/node" - "$work/extracted/node_modules/playwright" <<'JS'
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
)
[[ ${GITHUB_EVENT_NAME:-} == workflow_dispatch ]] || exit 0
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
docker push "$image:$GITHUB_SHA-$arch"
docker image inspect "$image:$GITHUB_SHA-$arch" --format '{{index .RepoDigests 0}}' | tee -a "$GITHUB_STEP_SUMMARY"
