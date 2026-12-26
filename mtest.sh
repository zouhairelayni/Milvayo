#!/usr/bin/env bash
# One entry point for Milvayo functionality and emulator acceptance.
set -euo pipefail
umask 077
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
root="${MILVAYO_APP:-$root}"
command -v node >/dev/null || { echo 'Install Node.js: pkg install nodejs-lts' >&2; exit 2; }
exec node "$root/scripts/run-full-tests.cjs" --root "$root" "$@"
