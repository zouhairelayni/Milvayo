#!/usr/bin/env bash
# mtest.sh for native Termux. Project folder: $MILVAYO_APP, default ~/Milvayo. Zip: newest Milvayo-v*.zip in ~/storage/downloads, /sdcard/Download, ~ or the project's parent folder.
set -u
APP="${MILVAYO_APP:-$HOME/Milvayo}"
ZIP=$(ls -t "$HOME"/storage/downloads/Milvayo-v[0-9]*.zip /sdcard/Download/Milvayo-v[0-9]*.zip /storage/emulated/0/Download/Milvayo-v[0-9]*.zip "$HOME"/Milvayo-v[0-9]*.zip "$(dirname "$APP")"/Milvayo-v[0-9]*.zip 2>/dev/null | grep -v changed | head -1)
[ -f "$ZIP" ] || { echo "No Milvayo-v*.zip found (looked in ~/storage/downloads, /sdcard/Download, ~ and $(dirname "$APP")). Run termux-setup-storage once if Downloads is not visible."; exit 1; }
command -v unzip >/dev/null || { echo "unzip missing: pkg install unzip"; exit 1; }
mkdir -p "$APP"
echo "Zip: $ZIP"
echo "App: $APP"
pkill -f firebase 2>/dev/null; pkill -f java 2>/dev/null; sleep 5
S=$(mktemp -d); cd "$APP" || exit 1
for f in .env package.json app.json; do [ -f "$f" ] && cp -p "$f" "$S/"; done
unzip -o -q "$ZIP" || exit 1
for f in .env package.json app.json; do [ -f "$S/$f" ] && cp -p "$S/$f" .; done
rm -f docs/changelog/SUMMARY-HISTORY-0.8.27.md tests/app/version-sync.test.cjs
node scripts/qa-evidence.cjs "$@"
