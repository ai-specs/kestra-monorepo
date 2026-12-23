#!/usr/bin/env bash
set -euo pipefail
mkdir -p /browser-libs
shopt -s nullglob
binaries=(/ms-playwright/chromium-*/chrome-linux64/chrome /ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell)
[[ ${#binaries[@]} == 2 ]]
for binary in "${binaries[@]}"; do
  deps=$(ldd "$binary")
  [[ "$deps" != *'not found'* ]]
  while read -r lib; do
    # Keep the Ubuntu runner's loader and glibc together. Do not replace system libraries.
    case "$lib" in libc.so.*|libm.so.*|libdl.so.*|libpthread.so.*|librt.so.*|libresolv.so.*|ld-linux*) continue;; esac
    path=$(awk -v lib="$lib" '$1==lib && $2=="=>" {print $3;exit}' <<< "$deps")
    cp -L "$path" "/browser-libs/$lib"
  done < <(awk '$2=="=>" && $3 ~ /^\// {print $1}' <<< "$deps")
  mv "$binary" "$binary.real"
  cat > "$binary" <<'WRAP'
#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export LD_LIBRARY_PATH="$here/../../../browser-libs"
exec "$here/$(basename -- "$0").real" "$@"
WRAP
  chmod +x "$binary"
done
