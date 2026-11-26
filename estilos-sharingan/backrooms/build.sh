#!/bin/sh
# Refaz o short do zero: sh build.sh   (render pesado: --workers 2)
set -e
LIB="${SHARINGAN_LEMO:?rode pelo ESTILOS/estilos.py}"
HERE=$(cd "$(dirname "$0")" && pwd -W)
D="$(cd "$(dirname "$0")" && pwd -W)"
PYS="${SHARINGAN_PY:-python}"
PY="${SHARINGAN_PY:-python}"
OUT="$(cd "$(dirname "$0")" && pwd -W)/final.mp4"
cd "$LIB"
"$PYS" "$D/tools/make_subs.py"                                                   # transcricao.json → subs_data.js + .srt
node core/render/events.mjs "$D" --size 1080x1920 < /dev/null                   # eventos de som → events.json
"$PY" "$D/mix.py"                                                               # zumbido + música de espera + foley + narração → out/mix.wav
node core/render/video.mjs "$D" --fps 30 --workers 2 --size 1080x1920 --out "$D/out/video.mp4" < /dev/null
sh core/render/mux.sh "$D/out/video.mp4" "$D/out/mix.wav" "$D/out/master_crf19.mp4" 30 0         # −14 LUFS, sem grão (o ruído é da fita)
ffmpeg -v error -y -i "$D/out/master_crf19.mp4" -c:v libx264 -preset medium -crf 24 -tune grain -pix_fmt yuv420p -c:a copy -movflags +faststart "$D/sharingan-backrooms.mp4" < /dev/null
node core/render/still.mjs "$D" 53.6 --size 1080x1920 --q nosub=1 --prefix poster_ --out "$D/out" < /dev/null && cp "$D/out/poster_53.6.jpg" "$D/poster.jpg"
mkdir -p "$(dirname "$OUT")" && cp "$D/sharingan-backrooms.mp4" "$OUT"
