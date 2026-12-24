#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD
profile=${1:?Use refresh, conflict, cancel or full}
case "$profile" in refresh|conflict|cancel|full) ;; *) exit 2;; esac
[[ $(git branch --show-current) == main && -z $(git status --porcelain) ]]
sha=$(git rev-parse HEAD)
inputs=$(cd "${LOCAL_INPUTS:-.work/local-ci-inputs}" && pwd -P)
prepared=$(node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1])).selected.rootCommit' "$inputs/runner-options.json")
[[ -z $(git diff --name-only "$prepared" "$sha" -- scripts/amis-apps-probe scripts/prepare-amis-apps-acceptance.mjs deployment/amis-apps-release.json) ]]
case $(docker info --format '{{.Architecture}}') in
  arm64|aarch64) platform=linux/arm64;; amd64|x86_64) platform=linux/amd64;; *) exit 2;;
esac
case "${P3_PLATFORM:-$platform}" in linux/amd64|linux/arm64) platform=${P3_PLATFORM:-$platform};; *) exit 2;; esac
mkdir -p .work
work=$(mktemp -d "$root/.work/p3-short-act.XXXXXX")
printf 'sha=%s platform=%s profile=%s evidence=%s\n' "$sha" "$platform" "$profile" "$work"
git clone -q --local --no-hardlinks --no-checkout "$root" "$work/src"
git -C "$work/src" checkout -q --detach "$sha"
bash scripts/ci-toolchain/extract.sh "$(cat scripts/ci-toolchain/image.lock)" "$platform" "$work/tools"
cat > "$work/short.yml" <<YAML
name: P3 short $(basename "$work")
on: push
jobs:
  p3-short:
    runs-on: ubuntu-24.04
    steps:
      - name: Restore locked tools
        run: cd '$work/src' && AMIS_LOCAL_TOOLS='$work/tools' bash scripts/ci-toolchain/restore.sh
      - name: Run selected P3 cases with production assertions
        run: |
          cd '$work/src'
          git config --global --add safe.directory '$work/src'
          node scripts/run-amis-p3-short.mjs '$profile' '$inputs/runner-options.json'
YAML
cd "$work"
act push -W "$work/short.yml" -P ubuntu-24.04=catthehacker/ubuntu:act-24.04 --container-architecture "$platform" --network host --pull=false --rm --no-cache-server --secret-file /dev/null --env-file /dev/null --var-file /dev/null --container-options "--mount type=bind,source=$work/src,target=$work/src --mount type=bind,source=$work/tools,target=$work/tools --mount type=bind,source=$inputs,target=$inputs,readonly"
