#!/usr/bin/env bash
set -euo pipefail
exec bash "$(dirname "$0")/amis-stage.sh" p4 "$@"
