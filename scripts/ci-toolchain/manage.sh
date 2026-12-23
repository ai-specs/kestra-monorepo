#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD/scripts/ci-toolchain
lock=$root/image.lock
mode=${1:?Expected check, publish or pin}
shift
case "$mode" in
  publish)
    [[ $# == 0 && $(git branch --show-current) == main && -z $(git status --porcelain) ]]
    sha=$(git rev-parse HEAD)
    [[ $(git ls-remote --exit-code origin refs/heads/main | cut -f1) == "$sha" ]] || {
      echo 'Publish requires the same reviewed SHA on local and remote main; nothing was pushed.' >&2; exit 1;
    }
    gh workflow run amis-toolchain-image.yml --repo ai-specs/kestra-monorepo --ref main -f expected_sha="$sha"
    exit ;;
  check) [[ $# -le 1 ]]; image=${1:-$(cat "$lock")} ;;
  pin) [[ $# == 1 ]]; image=$1 ;;
  *) exit 2 ;;
esac
[[ "$image" =~ ^ghcr\.io/ai-specs/kestra-amis-ci-tools@sha256:[a-f0-9]{64}$ ]]
work=$(mktemp -d)
staged=''
cleanup() { rm -rf -- "$work"; if [[ -n "$staged" ]]; then rm -f -- "$staged"; fi; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
before=$(cat "$lock")
fingerprint=$(node "$root/npm-inputs.mjs" fingerprint)
docker buildx imagetools inspect --raw "$image" | node -e '
  const assert = require("node:assert/strict");
  const index = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  for (const arch of ["amd64", "arm64"]) {
    assert.equal(index.manifests?.filter(m => m.platform?.os === "linux" && m.platform?.architecture === arch).length, 1, `Expected one linux/${arch} manifest`);
  }
'
for arch in amd64 arm64; do
  bash "$root/extract.sh" "$image" "linux/$arch" "$work/$arch"
  node "$root/npm-inputs.mjs" verify "$work/$arch" "$image"
  printf '%s  %s\n' 01e63084f1b466f5202aee78f3b7a7a19a1900c1bc8b35985284a21e741784f0 "$work/$arch/compiler.jar" | shasum -a 256 -c -
  test -x "$work/$arch/jdk/bin/javac"
  test -x "$work/$arch/node/bin/node"
  test -d "$work/$arch/root-node-modules/yaml"
  test -d "$work/$arch/browser-client/playwright"
  test -f "$work/$arch/browser-libs/libnss3.so"
  rm -rf -- "$work/$arch"
  printf 'Verified payload %s linux/%s\n' "$image" "$arch"
done
if [[ "$mode" == pin ]]; then
  [[ $(cat "$lock") == "$before" && $(node "$root/npm-inputs.mjs" fingerprint) == "$fingerprint" ]]
  staged=$(mktemp "$root/.image.lock.XXXXXX")
  printf '%s\n' "$image" > "$staged"
  chmod 644 "$staged"
  mv -f -- "$staged" "$lock"
  staged=''
  echo 'Updated local image.lock only; no push or workflow triggered.'
fi
