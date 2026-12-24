#!/usr/bin/env bash
set -euo pipefail
mkdir -p /browser-libs
mapfile -t binaries < <(find /ms-playwright -type f \( -name chrome -o -name chrome-headless-shell -o -name headless_shell \) | sort)
if [[ ${#binaries[@]} != 2 || ${binaries[0]} != */chrome || ${binaries[1]} != */chrome-headless-shell && ${binaries[1]} != */headless_shell ]]; then
  printf 'Expected one Chromium executable and one headless shell; found: %s\n' "${binaries[@]}" >&2
  exit 1
fi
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

# NSS loads these modules dynamically on the first HTTPS connection. ldd on
# Chromium alone cannot find them. Keep the modules with their same-image NSS.
for module in libsoftokn3.so libfreebl3.so libfreeblpriv3.so libnssckbi.so libnssdbm3.so; do
  path=$(find /usr/lib -name "$module" -print -quit)
  test -n "$path"
  cp -L "$path" "/browser-libs/$module"
done
