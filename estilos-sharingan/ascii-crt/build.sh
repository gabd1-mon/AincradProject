#!/bin/sh
# Refaz o filme do zero: sh build.sh   (SHARINGAN — ASCII / CRT Terminal, vertical 1080x1920, 24 fps)
set -e
LIB="${SHARINGAN_LEMO:?rode pelo ESTILOS/estilos.py}"
D="$(cd "$(dirname "$0")" && pwd -W)"
PYS="${SHARINGAN_PY:-python}"   # numpy, scipy, soundfile, numba, pyloudnorm
FINAL="$(cd "$(dirname "$0")" && pwd -W)/final.mp4"
mkdir -p "$D/out"
cd "$LIB"
"$PYS" "$D/tools/make_subs.py" > /dev/null                                          # transcricao.json → subs.js + sharingan-ascii-crt.srt
node core/render/events.mjs "$D" --size 1080x1920 < /dev/null                         # eventos de som → events.json
"$PYS" "$D/audio.py"                                                                # trilha synth + foley + narração (ducking) → out/mix.wav
node core/render/video.mjs "$D" --fps 24 --workers 2 --size 1080x1920 --out "$D/out/video.mp4" < /dev/null
sh core/render/mux.sh "$D/out/video.mp4" "$D/out/mix.wav" "$D/sharingan-ascii-crt.mp4" 24 0   # −14 LUFS, sem grão (o ruído está na imagem)
node core/render/still.mjs "$D" 59.5 --size 1080x1920 --q nosub=1 --prefix poster_ --out "$D/out" < /dev/null && cp "$D/out/poster_59.5.jpg" "$D/poster.jpg"
mkdir -p "$(dirname "$FINAL")" && cp "$D/sharingan-ascii-crt.mp4" "$FINAL"
echo "pronto: $FINAL"
