#!/bin/sh
# Refaz o filme do zero: sh build.sh   (render com --workers 2)
set -e
LIB="${SHARINGAN_LEMO:?rode pelo SHARINGAN}"
export LIB
D="$(cd "$(dirname "$0")" && pwd -W)"
PY="${SHARINGAN_PY:-python}"
SAIDA="E:/SAIDAS ELEMENTAR"   # todo vídeo do Elementar vai pra cá (pedido do Paulo)
NOME="${NOME:-$(basename "$D")}"
OUT="$SAIDA/$NOME.mp4"
[ -d "$D/samples/core/audio/instruments" ] || [ -d "D:/Genie-Editor/amostras/vsco2ce" ] || sh "$D/samples/dl.sh"   # VSCO 2 CE (CC0), só na 1ª vez
cd "$LIB"
"$PY" "$D/tools/make_subs.py"
node core/render/events.mjs "$D" --size 1080x1920 < /dev/null
"$PY" "$D/audio.py"
node core/render/video.mjs "$D" --fps 24 --workers ${WORKERS:-3} --size 1080x1920 --out "$D/out/video.mp4" < /dev/null
sh core/render/mux.sh "$D/out/video.mp4" "$D/out/mix.wav" "$D/out/final.mp4" 24 3
cp -f "$D/out/final.mp4" "$D/final.mp4"   # o SHARINGAN pega daqui
if [ -d "E:/" ]; then mkdir -p "$SAIDA" && cp -f "$D/out/final.mp4" "$OUT"; fi
echo "PRONTO: $OUT"
