#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
image=$(cat "$root/image.lock")
[[ "$image" =~ ^ghcr\.io/ai-specs/kestra-amis-toolchain@sha256:[a-f0-9]{64}$ ]]
[[ $(uname -m) == x86_64 && $(uname -s) == Linux ]]
work=$(mktemp -d "$RUNNER_TEMP/amis-tools.XXXXXX")
container=''
cleanup() { if [[ -n "$container" ]]; then docker rm "$container" >/dev/null; fi; }
trap cleanup EXIT
docker pull "$image"
container=$(docker create "$image")
docker cp "$container:/tools/." "$work"
docker rm "$container" >/dev/null
container=''
mkdir -p .work/amis-ci-browser
mv "$work/browser-client" .work/amis-ci-browser/node_modules
export JAVA_HOME="$work/jdk" PLAYWRIGHT_BROWSERS_PATH="$work/browsers"
export PATH="$JAVA_HOME/bin:$PATH"
java -version
javac -version
.work/amis-ci-browser/node_modules/.bin/playwright install-deps chromium
node --input-type=module <<'JS'
import {chromium} from './.work/amis-ci-browser/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try {const page=await browser.newPage();await page.goto('data:text/html,<title>toolchain-ok</title>');assert.equal(await page.title(),'toolchain-ok');}
finally {await browser.close();}
JS
printf '%s\n' "$JAVA_HOME/bin" >> "$GITHUB_PATH"
printf 'JAVA_HOME=%s\nPLAYWRIGHT_BROWSERS_PATH=%s\n' "$JAVA_HOME" "$PLAYWRIGHT_BROWSERS_PATH" >> "$GITHUB_ENV"
