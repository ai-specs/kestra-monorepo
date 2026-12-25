#!/usr/bin/env bash
# Compose uses host executor locally. This short exercises its real CDP adapter,
# with synthetic loopback transport; no Docker socket passed to a guest.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $(git branch --show-current) == main && -z $(git status --porcelain) ]]
sha=$(git rev-parse HEAD)
module="$PWD/.work/amis-ci-browser/node_modules/playwright/index.mjs"
[[ -f "$module" ]]
mkdir -p .work
area=$(mktemp -d "$PWD/.work/browser-auth-act.XXXXXXXX")
mkdir "$area/src"
git archive "$sha" | tar -x -C "$area/src"
printf 'sha=%s evidence=%s\n' "$sha" "$area"
cat > "$area/local.yml" <<YAML
name: Browser auth live short
on: push
jobs:
  diagnostics:
    runs-on: ubuntu-24.04
    steps:
      - name: Source-bound browser diagnostic regression and rejection paths
        run: cd '$area/src' && node --test scripts/tests/auth-*console.test.mjs scripts/tests/browser-diagnostic-sources-offline.test.mjs scripts/tests/native-keyboard-artifact-offline.test.mjs scripts/tests/acceptance-report-persistence.test.mjs scripts/tests/acceptance-phase-timing.test.mjs scripts/tests/application-project-integration-boundaries.test.mjs
      - name: Observe real Chromium auth response cancellation
        run: cd '$area/src' && BROWSER_AUTH_UNLOAD_LIVE=1 PLAYWRIGHT_MODULE='$module' node --test scripts/tests/browser-auth-unload-live.test.mjs
YAML
act push -W "$area/local.yml" -P ubuntu-24.04=-self-hosted --secret-file /dev/null --env-file /dev/null --var-file /dev/null --no-cache-server > "$area/act.log" 2>&1 || { tail -50 "$area/act.log"; exit 1; }
[[ $(git rev-parse HEAD) == "$sha" ]]
tail -18 "$area/act.log"
printf 'PASS sha=%s evidence=%s\n' "$sha" "$area"
