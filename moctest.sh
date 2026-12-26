#!/usr/bin/env bash
# Independent operation-cost runner; offline unless --emulator is requested.
set -euo pipefail
umask 077
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
root="${MILVAYO_APP:-$root}"
command -v node >/dev/null || { echo 'Install Node.js: pkg install nodejs-lts' >&2; exit 2; }
exec node "$root/scripts/moc-run.cjs" --root "$root" "$@"
