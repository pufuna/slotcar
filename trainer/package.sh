#!/usr/bin/env bash
# Requires Node, npm, curl, unzip, sha256sum and makensis 3.
set -euo pipefail
cd "$(dirname "$0")"
npm ci --no-audit --no-fund
npm run build
mkdir -p dist
runtime=electron-v45.7.0-win32-x64.zip
if [ ! -f "dist/$runtime" ]; then
 curl -fLSs "https://github.com/electron/electron/releases/download/v45.7.0/$runtime" -o "dist/$runtime"
fi
echo "911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82  dist/$runtime" | sha256sum -c -
unzip -qo "dist/$runtime" -d dist/win -x 'locales/*' 'resources/default_app.asar'
unzip -qo "dist/$runtime" 'locales/en-US.pak' 'locales/ru.pak' -d dist/win
mv dist/win/electron.exe dist/win/Slotcar.exe
node icon.mjs
mkdir -p dist/win/resources/app
cp -R maps fonts main.cjs preload.cjs update.cjs ui.css index.html scene.min.js package.json dist/win/resources/app/
for lib in fflate peerjs peerjs-js-binarypack eventemitter3 webrtc-adapter sdp @msgpack/msgpack; do
 printf '\n%s\n' "$lib"
 cat node_modules/"$lib"/LICENSE*
done >dist/win/resources/app/peerjs-licenses.txt
node manifest.cjs
makensis -V2 -DVERSION="$(node -p "require('./package.json').version")" install.nsi
