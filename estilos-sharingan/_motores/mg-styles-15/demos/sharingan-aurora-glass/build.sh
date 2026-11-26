#!/bin/bash
# Refaz o SHARINGAN - AURORA GLASS do zero (rodar com: bash demos/sharingan-aurora-glass/build.sh, de qualquer lugar)
cd "${SHARINGAN_MG:?rode pelo ESTILOS/estilos.py}" || exit 1
export MG_CHROME="${SHARINGAN_CHROME:-$MG_CHROME}"
P=demos/sharingan-aurora-glass
LOG=$P/out/render.log
mkdir -p $P/out
# 1) trilha + mix com a narração narracao.mp3  -> out/audio.wav
[ -f $P/out/audio.wav ] || "${SHARINGAN_PY:-python}" $P/audio.py > $P/out/audio.log 2>&1 < /dev/null
# 2) render 1080x1920 (vertical), 2 workers (máquina compartilhada)
node harness/render.mjs $P --w 1080 --h 1920 --workers 2 --crf 21 --audio $P/out/audio.wav --out $P/out/video.mp4 > $LOG 2>&1 < /dev/null
echo "exit $?" >> $LOG
# 3) entrega
DEST="$P/final.mp4"
# o grão anti-banding pesa no x264 do harness (~190 MB); recodifica a entrega em crf 22 (~70 MB, visualmente igual)
[ -f $P/out/video.mp4 ] && ffmpeg -v error -y -i $P/out/video.mp4 -map 0:v -map 0:a -c:v libx264 -preset slow -crf 22 -profile:v high \
  -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a copy -movflags +faststart $P/out/entrega.mp4 < /dev/null \
  && cp -f $P/out/entrega.mp4 "$DEST" && echo "copiado -> $DEST" >> $LOG
