#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD
stage=${1:?Expected p2, p3 or p4}
shift
case "$stage" in p2|p3|p4) ;; *) exit 2;; esac
profile=${1:?Use full, or a supported P3 diagnostic profile}
case "$stage:$profile" in p3:refresh|p3:conflict|p3:cancel|p3:full|p4:full|p2:full) ;; *) exit 2;; esac
runner=run-amis-p3-short.mjs
[[ "$stage" != p4 ]] || runner=run-amis-p4-stage.mjs
[[ "$stage" != p2 ]] || runner=run-amis-p2-stage.mjs
[[ $(git branch --show-current) == main && -z $(git status --porcelain) ]]
sha=$(git rev-parse HEAD)
inputs=$(cd "${LOCAL_INPUTS:-.work/local-ci-inputs}" && pwd -P)
prepared=$(node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1])).selected.rootCommit' "$inputs/runner-options.json")
[[ -z $(git diff --name-only "$prepared" "$sha" -- scripts/amis-apps-probe scripts/prepare-amis-apps-acceptance.mjs deployment/amis-apps-release.json) ]]
case $(docker info --format '{{.Architecture}}') in
  arm64|aarch64) platform=linux/arm64;; amd64|x86_64) platform=linux/amd64;; *) exit 2;;
esac
override=${AMIS_STAGE_PLATFORM:-${P3_PLATFORM:-$platform}}
case "$override" in linux/amd64|linux/arm64) platform=$override;; *) exit 2;; esac
mkdir -p .work
work=$(mktemp -d "$root/.work/$stage-stage-act.XXXXXX")
printf 'sha=%s platform=%s profile=%s evidence=%s\n' "$sha" "$platform" "$profile" "$work"
git clone -q --local --no-hardlinks --no-checkout "$root" "$work/src"
git -C "$work/src" checkout -q --detach "$sha"
bash scripts/ci-toolchain/extract.sh "$(cat scripts/ci-toolchain/image.lock)" "$platform" "$work/tools"
cat > "$work/short.yml" <<YAML
name: AMIS $stage stage $(basename "$work")
on: push
jobs:
  stage:
    runs-on: ubuntu-24.04
    steps:
      - name: Restore locked tools
        run: cd '$work/src' && AMIS_LOCAL_TOOLS='$work/tools' bash scripts/ci-toolchain/restore.sh
      - name: Run selected $stage stage with production assertions
        run: |
          cd '$work/src'
          git config --global --add safe.directory '$work/src'
          node scripts/$runner '$profile' '$inputs/runner-options.json'
YAML
cd "$work"
act push -W "$work/short.yml" -P ubuntu-24.04=catthehacker/ubuntu:act-24.04 --container-architecture "$platform" --network host --pull=false --rm --no-cache-server --secret-file /dev/null --env-file /dev/null --var-file /dev/null --container-options "--mount type=bind,source=$work/src,target=$work/src --mount type=bind,source=$work/tools,target=$work/tools --mount type=bind,source=$inputs,target=$inputs,readonly"
