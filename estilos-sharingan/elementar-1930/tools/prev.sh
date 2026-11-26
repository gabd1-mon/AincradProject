#!/bin/sh
# prev.sh <t1> [t2 ...] — renderiza os quadros nos 3 estilos e monta prev_tiles.jpg (linhas = tempos, colunas = pb|tech|cartaz)
# (SHARINGAN: o render já passa SHARINGAN_LEMO)
D="$(cd "$(dirname "$0")/.." && pwd -W)"
SCENE=${SCENE:-preview}
cd "${SHARINGAN_LEMO:?rode pelo SHARINGAN}" || exit 1
for st in pb tech cartaz; do node core/render/still.mjs $D "$@" --q "scene=$SCENE&style=$st" --prefix ${st}_ --out $D/stills --size 1080x1920 2>&1 | grep -iE "error|fail" ; done
cd $D/stills
IN=""; F=""; n=0; L=""
for t in "$@"; do for st in pb tech cartaz; do IN="$IN -i ${st}_$t.jpg"; F="$F[$n]scale=360:-1[v$n];"; n=$((n+1)); done; done
rows=$#; i=0; lay=""
for r in $(seq 0 $((rows-1))); do for c in 0 1 2; do x=$((c*360)); y=$((r*640)); lay="$lay|${x}_${y}"; done; done
lay=${lay#|}; V=""; for k in $(seq 0 $((n-1))); do V="$V[v$k]"; done
ffmpeg -v error -y $IN -filter_complex "$F${V}xstack=inputs=$n:layout=$lay" ../prev_tiles.jpg && echo TILES_OK
