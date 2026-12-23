#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
mkdir "$work/context" "$work/context/jdk" "$work/auth"
export DOCKER_CONFIG="$work/auth"
curl -fsSL --retry 2 --max-time 180 'https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jdk_x64_linux_hotspot_25.0.5.1_2.tar.gz' -o "$work/jdk.tar.gz"
printf '%s  %s\n' 760f91b22c3efc9bd1b64ff950598231be82928cc807e30691a0e7a2995a62c0 "$work/jdk.tar.gz" | sha256sum -c -
bash "$root/../amis-apps-probe/download-compiler.sh" "$work/context/compiler.jar"
tar -xf "$work/jdk.tar.gz" -C "$work/context/jdk" --strip-components=1
npm ci --prefix "$root/browser-client" --ignore-scripts --no-audit --no-fund
mv "$root/browser-client/node_modules" "$work/context/browser-client"
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
image=ghcr.io/ai-specs/kestra-amis-ci-tools
DOCKER_BUILDKIT=1 docker build --platform linux/amd64 -f "$root/Tools.Dockerfile" -t "$image:$GITHUB_SHA" "$work/context"
if [[ ${GITHUB_EVENT_NAME:-} != workflow_dispatch ]]; then
  container=$(docker create "$image:$GITHUB_SHA")
  trap 'docker rm "$container" >/dev/null; python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
  docker cp "$container:/tools/compiler.jar" "$work/extracted.jar"
  cmp "$work/context/compiler.jar" "$work/extracted.jar"
  exit 0
fi
docker push "$image:$GITHUB_SHA"
docker image inspect "$image:$GITHUB_SHA" --format '{{index .RepoDigests 0}}' | tee -a "$GITHUB_STEP_SUMMARY"
