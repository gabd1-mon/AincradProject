#!/bin/sh
# Render completo do molde Caderno de Lendas 3D (Blender EEVEE, 24 fps, 1080x1920).
# Pasta = projeto do estilo (cenas.py, kit.py, trilha.json, narracao.mp3, words.json). Gera final.mp4.
# Retoma de onde parou: tomada com todos os quadros prontos e pulada (apague frames/ para refazer tudo).
set -e
cd "$(dirname "$0")"
AQUI=$(pwd -W 2>/dev/null || pwd)
BL=${SHARINGAN_BLENDER:-E:/BLENDER/blender.exe}
PY=${SHARINGAN_PY:-E:/ferramentas/motores/.venv/Scripts/python.exe}
[ -n "$SHARINGAN" ] && mkdir -p "$SHARINGAN/../cache-sistema/temp" 2>/dev/null && export TEMP="$SHARINGAN/../cache-sistema/temp" TMP="$SHARINGAN/../cache-sistema/temp" || true
[ -d tex ] || "$PY" texturas.py tex
LISTA=$("$BL" -b --factory-startup -P cenas.py -- 0 lista - 2>/dev/null | grep -E '^[0-9.,]+$')
CORTES=$(echo "$LISTA" | head -1); DUR=$(echo "$LISTA" | tail -1)
NT=$(( $(echo "$CORTES" | tr ',' '\n' | wc -l) + 1 ))
echo "tomadas: $NT  duracao: $DUR s"
mkdir -p frames
TOTAL=$("$PY" -c "print(round($DUR*24))")
for n in $(seq 1 $NT); do
  "$BL" -b --factory-startup -P cenas.py -- $n anim "$AQUI/frames" 2>&1 | grep -E "Error|Traceback" || true
  echo "tomada $n/$NT ok - $(ls frames | wc -l)/$TOTAL quadros"
done
"$PY" musica.py trilha.json trilha.wav
"$PY" pos.py . "$DUR" "$CORTES"
ffmpeg -y -loglevel error -framerate 24 -i frames/f_%04d.jpg -i narracao.mp3 -i sfx.wav -i trilha.wav \
  -filter_complex "[0:v]ass=legenda.ass,format=yuv420p[v];[1:a]apad,atrim=0:$DUR,asplit=2[n][nk];[2:a]volume=0.5[s];[3:a]volume=0.42[m];[m][nk]sidechaincompress=threshold=0.04:ratio=5:attack=30:release=400[md];[n][s][md]amix=inputs=3:normalize=0,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.2:LRA=9[a]" \
  -map "[v]" -map "[a]" -t "$DUR" -c:v libx264 -crf 18 -preset medium -c:a aac -b:a 192k -ar 44100 final.mp4
ffmpeg -y -loglevel error -i final.mp4 -vf "fps=1/2,scale=216:384,tile=8x5" -frames:v 1 folha.jpg
echo "PRONTO final.mp4"
