#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
image=$(cat "$root/image.lock")
[[ "$image" =~ ^ghcr\.io/ai-specs/kestra-amis-ci-tools@sha256:[a-f0-9]{64}$ ]]
[[ $(uname -m) == x86_64 && $(uname -s) == Linux ]]
work=$(mktemp -d "$RUNNER_TEMP/amis-tools.XXXXXX")
container=''
cleanup() { if [[ -n "$container" ]]; then docker rm "$container" >/dev/null; fi; }
trap cleanup EXIT
docker pull "$image"
container=$(docker create "$image")
docker cp "$container:/tools/." "$work"
printf '%s  %s\n' 01e63084f1b466f5202aee78f3b7a7a19a1900c1bc8b35985284a21e741784f0 "$work/compiler.jar" | sha256sum -c -
docker rm "$container" >/dev/null
container=''
mkdir -p .work/amis-ci-browser
mv "$work/browser-client" .work/amis-ci-browser/node_modules
export JAVA_HOME="$work/jdk" PLAYWRIGHT_BROWSERS_PATH="$work/browsers"
export PATH="$JAVA_HOME/bin:$PATH"
java -version
javac -version
.work/amis-ci-browser/node_modules/.bin/playwright install-deps chromium
LD_LIBRARY_PATH="$work/browser-libs${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" node --input-type=module <<'JS'
import {chromium} from './.work/amis-ci-browser/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try {const page=await browser.newPage();await page.goto('data:text/html,<title>toolchain-ok</title>');assert.equal(await page.title(),'toolchain-ok');}
finally {await browser.close();}
JS
printf '%s\n' "$JAVA_HOME/bin" >> "$GITHUB_PATH"
printf 'LD_LIBRARY_PATH=%s\n' "$work/browser-libs${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" >> "$GITHUB_ENV"
printf 'JAVA_HOME=%s\nPLAYWRIGHT_BROWSERS_PATH=%s\nAMIS_PROBE_COMPILER_JAR=%s\n' "$JAVA_HOME" "$PLAYWRIGHT_BROWSERS_PATH" "$work/compiler.jar" >> "$GITHUB_ENV"
