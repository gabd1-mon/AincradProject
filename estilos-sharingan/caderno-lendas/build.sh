#!/bin/sh
# Caderno de Lendas: refaz o vídeo do zero → final.mp4 (1080x1920, 24 fps)
#   1) quadros do index.html (motor.js + cenas.js) → out/video.mp4 + out/cues.json
#   2) efeitos sonoros sintetizados nos cues → out/sfx.wav
#   3) narração + trilha (abaixa sozinha quando há voz) + efeitos → final.mp4 (-14 LUFS)
set -e
D="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
PY="${SHARINGAN_PY:-python}"
cd "$D"
node render.mjs video < /dev/null
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 narracao.mp3)
"$PY" sfx.py "$DUR"
FIM=$(awk "BEGIN{print $DUR-2}")
ffmpeg -y -loglevel error -i out/video.mp4 -i narracao.mp3 -stream_loop -1 -i trilha.m4a -i out/sfx.wav -filter_complex \
"[1:a]aresample=48000,loudnorm=I=-16:TP=-2,asplit=2[v][vsc];[2:a]aresample=48000,atrim=0:$DUR,asetpts=PTS-STARTPTS,volume=0.32,afade=t=in:d=0.6,afade=t=out:st=$FIM:d=2[m];[m][vsc]sidechaincompress=threshold=0.04:ratio=5:attack=30:release=450[md];[3:a]volume=0.85[s];[v][md][s]amix=inputs=3:normalize=0:duration=first,loudnorm=I=-14:TP=-2:LRA=11,aresample=48000,alimiter=limit=0.8:level=false[a]" \
 -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -t "$DUR" -movflags +faststart final.mp4
echo "PRONTO: $D/final.mp4"
