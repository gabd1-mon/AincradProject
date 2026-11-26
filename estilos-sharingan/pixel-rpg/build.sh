#!/bin/sh
# Refaz o filme do zero: sh build.sh
set -e
LIB="${SHARINGAN_LEMO:?rode pelo ESTILOS/estilos.py}"
HERE=$(cd "$(dirname "$0")" && pwd -W)
PYS="${SHARINGAN_PY:-python}"   # tem faster-whisper
PY="${SHARINGAN_PY:-python}"
D="$(cd "$(dirname "$0")" && pwd -W)"
cd "$LIB"
"$PYS" "$D/tools/make_subs.py"                                              # transcricao.json → subs.js + .srt
node core/render/events.mjs "$D" --size 1080x1920                           # eventos de som → events.json
"$PY" "$D/audio.py"                                                         # trilha + foley + narração → out/mix.wav
node core/render/video.mjs "$D" --fps 24 --workers 4 --size 1080x1920 --out "$D/out/video.mp4"
sh core/render/mux.sh "$D/out/video.mp4" "$D/out/mix.wav" "$D/sharingan-pixel-art.mp4" 24 0
node core/render/still.mjs "$D" 59.2 --size 1080x1920 --q nosub=1 --prefix poster_ --out "$D/out" && cp "$D/out/poster_59.2.jpg" "$D/poster.jpg"
