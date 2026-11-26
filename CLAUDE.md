# AINCRAD

Plataforma local de edição de vídeo com IA (Claude Code). Roda no PC da pessoa; o painel abre no navegador.

- Abrir o painel: `node src/cli.ts plataforma 4777` → http://localhost:4777 (ou o atalho "Abrir AINCRAD").
- Abas: Vídeos (narração + clipes → vídeo editado num molde), **Cortes** (live → cortes verticais e longos),
  Moldes (estilos de vídeo), Ideias, Roteiro (roteirista viral + moldes de roteiro, ex.: Laestro), Uploads, IA.
- Regra de ouro: briefing antes de qualquer render; use os comandos de `src/cli.ts` em vez de montar com ffmpeg na mão.

## Cortes de live (src/cortes/)

`node src/cli.ts cortes <etapa> --projeto <pasta>`: `baixar` (yt-dlp) → `analisar` (áudio, Whisper, energia da voz)
→ `camera` (acha a webcam do streamer) → `escolher` (a IA lê a live e escolhe os momentos; não força o que não existe)
→ `montar` (FFmpeg: moldes de tela, headline e legenda .ass, satisfatório gerado por código, -14 LUFS).
Projetos ficam em `<projetos>/_cortes/<nome>`. Moldes prontos em `src/cortes/moldes.ts`; os do canal da pessoa em
`moldes-cortes/`. Vídeos satisfatórios próprios: pasta `satisfatorios/` (enviados pela aba).
Cada corte guarda os pedaços da live (`trechos`, cortes no meio = vários pedaços) e os `ajustes` feitos à mão no editor
(ritmo, volume, zoom e centro do jogo, headline/legenda ligadas, satisfatório). Tempos guardados são do vídeo no PC;
se o link foi baixado só numa parte (`trecho_de`/`trecho_ate` do pedido), `origem.json` tem o deslocamento até o
relógio da live, que é o que a tela e a IA usam.

### Editor (estilo Premiere)

`src/plataforma/editor.js` (prévia no canvas + faixas + inspetor) grava `corte.edicao` (clipes com velocidade e volume,
textos com posição/fonte/cor, trocas de palavras da legenda, sons). Com `edicao`, a montagem é `renderEdicao` em
`src/cortes/render.ts`. A prévia desenha a mesma `geometria()` que a montagem usa (há teste que confere as duas).
Sons: `graficos/public/sons` e `trilhas` (do AINCRAD) e `audios/` (da pessoa).

## Moldes de roteiro

`moldes-roteiro/<id>/SKILL.md`: cada estilo de escrita é uma skill; aparece sozinho na aba Roteiro.
