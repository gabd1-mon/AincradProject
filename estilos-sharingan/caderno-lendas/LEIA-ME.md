# Referência do estilo «Caderno de Lendas»

Vídeo curto dark (Reels/TikTok) todo desenhado em código num caderno, com professor simpático, legenda palavra a palavra,
trilha e efeitos sonoros. Exemplo aprovado: "Cascavel, como surgiu" (Paulo, 82 s).

- Arquivos: `index.html` (abre no navegador = prévia ao vivo; `?t=12.5` congela), `motor.js` (desenho pronto, não mexer),
  `cenas.js` (as cenas DESTE vídeo), `quadro.js` (engine), `render.mjs` (quadros → mp4), `sfx.py` (efeitos), `build.sh`.
- Entrada: `narracao.mp3` + `words.json` ([início, fim, palavra]). O SHARINGAN grava os dois sozinho no projeto.
- Render completo: `sh build.sh` → `final.mp4`. Quadros soltos: `node render.mjs stills 2,30,54 stills`.
- Precisa do motor instalado (`node scripts/instalar-motores.ts`): usa o playwright-core do Lemo + Chrome/Edge do PC e o
  Python dos motores (numpy/scipy) para os efeitos.
- Trilha: `trilha.m4a` ("the mentalist", gerada pelo Paulo no Google Flow Music). Troque à vontade (mesmo nome).
- Regras e plano do exemplo: `TREATMENT.md`.
