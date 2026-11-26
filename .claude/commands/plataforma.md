---
description: Abre a plataforma SHARINGAN (painel local) no navegador do Claude
---
Abra a plataforma: chame `preview_start` com o nome `plataforma` (está em `.claude/launch.json`; roda
`node src/cli.ts plataforma` em http://localhost:4777). Diga em uma frase que ela está aberta.

Vídeos da plataforma ficam em `projetos/<nome>` (com o arquivo `.sharingan`). Quando a pessoa pedir o plano de
cenas ou "aplica os ajustes do <nome>", leia antes, se existirem:
- `formato.json`: `{formato, largura, altura}` escolhido ao criar (9:16, 16:9, 1:1 ou 4:5). O vídeo sai nesse tamanho.
- `molde.json` do projeto: `{nome, pasta}`. O molde é o **estilo de edição** e manda em tudo. Em `<pasta>`:
  `molde.json` (`regras` escritas pela pessoa são ordens; `codigo` aponta peças já feitas em `graficos/`),
  o vídeo de referência e `medida/estilo.json` (ritmo de corte, cor, volume: use como meta).
- `obrigatorios.json`: clipes que a pessoa marcou numa frase (`de_s`–`ate_s`); o `validar` dá erro se faltar.
- `ajustes-briefing.json`: pedidos por cena (`cenas[id]`) e `geral`. Refaça só o que foi pedido, rode `validar`
  e `briefing` de novo e avise a pessoa para olhar na plataforma.

O botão "Aprovar briefing" grava `briefing-aprovado.json`, que vale como o OK dela. Pedir ajustes apaga esse
arquivo. Moldes prontos ficam em `moldes-prontos/` e são copiados para `moldes/` na primeira vez que a
plataforma abre.

**Sons e trilhas (tudo sintetizado por código, sem direito autoral de terceiros):**
- Trilhas prontas de cada molde nos 4 climas: `graficos/public/trilhas/<molde>/<clima>.wav` (informativo,
  emocional, epico, suspense). Troque de clima quando a emoção da fala mudar (nunca o mesmo por mais de ~60 s).
- Efeitos: `graficos/public/sons/<molde>/` e `graficos/public/sons/3d/` (patas por chão e voz de cada bicho do
  catálogo 3D), cada pasta com `sons.json`. Ponha efeito em todo motion, baixinho, embaixo da voz.
- **Música nova do zero** (a pessoa não quer a pronta ou pede outro clima): escreva uma partitura JSON (formato no
  topo de `scripts/compor-trilha.ts`; exemplos nos `<clima>.json` ao lado das trilhas prontas), rode
  `node scripts/compor-trilha.ts <partitura.json> projetos/<nome>/trilhas/<nome>.wav` e mande para a pessoa ouvir
  antes de usar.
