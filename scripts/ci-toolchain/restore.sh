#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
image=$(cat "$root/image.lock")
[[ "$image" =~ ^ghcr\.io/ai-specs/kestra-amis-ci-tools@sha256:[a-f0-9]{64}$ ]]
[[ $(uname -s) == Linux ]]
case $(uname -m) in x86_64) arch=amd64;; aarch64) arch=arm64;; *) exit 2;; esac
if [[ -n ${AMIS_LOCAL_TOOLS:-} ]]; then
  work=$AMIS_LOCAL_TOOLS
else
  work=$(mktemp -d "$RUNNER_TEMP/amis-tools.XXXXXX")/tools
  bash "$root/extract.sh" "$image" "linux/$arch" "$work"
fi
printf '%s  %s\n' 01e63084f1b466f5202aee78f3b7a7a19a1900c1bc8b35985284a21e741784f0 "$work/compiler.jar" | sha256sum -c -
"$work/node/bin/node" "$root/npm-inputs.mjs" verify "$work" "$image"
[[ ! -e node_modules && ! -L node_modules ]]
mv "$work/root-node-modules" node_modules
mkdir -p .work/amis-ci-browser
mv "$work/browser-client" .work/amis-ci-browser/node_modules
export JAVA_HOME="$work/jdk" PLAYWRIGHT_BROWSERS_PATH="$work/browsers"
export PATH="$JAVA_HOME/bin:$work/node/bin:$PATH"
node --version
java -version
javac -version
AMIS_CHROMIUM_LIBRARY_PATH="$work/browser-libs" node --input-type=module <<'JS'
import {chromium} from './.work/amis-ci-browser/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {launchChromium} from './scripts/ci-toolchain/launch-chromium.mjs';
const browser=await launchChromium(chromium);
try {const page=await browser.newPage();await page.goto('data:text/html,<title>toolchain-ok</title>');assert.equal(await page.title(),'toolchain-ok');}
finally {await browser.close();}
JS
printf '%s\n' "$JAVA_HOME/bin" "$work/node/bin" >> "$GITHUB_PATH"
printf 'AMIS_CHROMIUM_LIBRARY_PATH=%s\n' "$work/browser-libs" >> "$GITHUB_ENV"
printf 'JAVA_HOME=%s\nPLAYWRIGHT_BROWSERS_PATH=%s\nAMIS_PROBE_COMPILER_JAR=%s\n' "$JAVA_HOME" "$PLAYWRIGHT_BROWSERS_PATH" "$work/compiler.jar" >> "$GITHUB_ENV"
