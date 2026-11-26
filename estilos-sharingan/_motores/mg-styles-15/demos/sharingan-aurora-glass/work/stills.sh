#!/bin/bash
# uso: bash work/stills.sh 0,2.9,8.6,12.4,16.8,21.5 nome   -> out/<nome>.jpg (folha 3x2 em 540x960)
cd "${SHARINGAN_MG:?rode pelo ESTILOS/estilos.py}" || exit 1
export MG_CHROME="${SHARINGAN_CHROME:-$MG_CHROME}"
P=demos/sharingan-aurora-glass
rm -rf $P/out/stills
node harness/render.mjs $P --w 1080 --h 1920 --stills "$1" > /dev/null 2>&1 < /dev/null || { echo "falhou"; exit 1; }
cd $P/out/stills
files=( $(ls t*.png | sort) )
n=${#files[@]}
inputs=""; fc=""; i=0
for f in "${files[@]}"; do inputs="$inputs -i $f"; fc="$fc[$i]scale=540:960[s$i];"; i=$((i+1)); done
cols=3; rows=$(( (n + cols - 1) / cols ))
lay=""; for ((k=0;k<n;k++)); do x=$(( (k % cols) * 540 )); y=$(( (k / cols) * 960 )); lay="$lay${x}_${y}|"; done
lay=${lay%|}
for ((k=0;k<n;k++)); do fc="$fc[s$k]"; done
ffmpeg -v error -y $inputs -filter_complex "${fc}xstack=inputs=$n:layout=$lay:fill=black[o]" -map "[o]" ../$2.jpg && echo "ok out/$2.jpg"
