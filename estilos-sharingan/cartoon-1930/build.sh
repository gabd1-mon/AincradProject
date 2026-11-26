#!/bin/sh
# Refaz o filme do zero: sh build.sh   (render com --workers 2)
set -e
LIB="${SHARINGAN_LEMO:?rode pelo ESTILOS/estilos.py}"
export LIB
HERE=$(cd "$(dirname "$0")" && pwd -W)
D="$(cd "$(dirname "$0")" && pwd -W)"
PYS="${SHARINGAN_PY:-python}"   # tem faster-whisper
PY="${SHARINGAN_PY:-python}"
OUT="$(cd "$(dirname "$0")" && pwd -W)/final.mp4"
[ -d "$D/samples/core/audio/instruments/vsco2ce" ] || sh "$D/samples/dl.sh"        # VSCO 2 CE (CC0), só na 1ª vez
cd "$LIB"
"$PYS" "$D/tools/make_subs.py"                                                   # transcricao.json → subs.js + .srt
node core/render/events.mjs "$D" --size 1080x1920 < /dev/null                    # eventos de som → events.json
"$PY" "$D/audio.py"                                                              # trilha + foley + narração → out/mix.wav
node core/render/video.mjs "$D" --fps 24 --workers 2 --size 1080x1920 --out "$D/out/video.mp4" < /dev/null
sh core/render/mux.sh "$D/out/video.mp4" "$D/out/mix.wav" "$D/sharingan-cartoon-1930.mp4" 24 3
node core/render/still.mjs "$D" 57.9 --size 1080x1920 --q nosub=1 --prefix poster_ --out "$D/out" < /dev/null && cp "$D/out/poster_57.9.jpg" "$D/poster.jpg"
mkdir -p "$(dirname "$OUT")" && cp "$D/sharingan-cartoon-1930.mp4" "$OUT"
echo "PRONTO: $OUT"
