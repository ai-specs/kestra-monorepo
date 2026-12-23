#!/usr/bin/env bash
set -euo pipefail
image=$1 platform=$2 destination=$3
[[ "$image" =~ ^ghcr\.io/ai-specs/kestra-amis-ci-tools@sha256:[a-f0-9]{64}$ ]]
[[ "$platform" =~ ^linux/(amd64|arm64)$ ]]
mkdir "$destination"
docker image inspect --platform "$platform" "$image" >/dev/null 2>&1 || docker pull --platform "$platform" "$image"
container=$(docker create --platform "$platform" "$image")
trap 'docker rm "$container" >/dev/null' EXIT
docker cp "$container:/tools/." "$destination"
