#!/bin/sh
cd "$(dirname "$0")"
curl -L --fail --retry 3 -C - -s -o instruments-vsco2ce.tar https://github.com/lemomo-ai/lemo-opuscar/releases/download/assets/instruments-vsco2ce.tar && echo DL_OK && tar -xf instruments-vsco2ce.tar && echo TAR_OK && rm instruments-vsco2ce.tar
