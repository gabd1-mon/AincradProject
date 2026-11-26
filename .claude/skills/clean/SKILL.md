---
name: clean
description: Limpa o fim de um projeto do SHARINGAN - apaga os vídeos e imagens baixados ou gerados (clipes, folhas de quadros, trechos enquadrados, brutos de render, cache do Remotion) para não pesar no PC, guardando o vídeo final, a narração, o plano, o briefing e o fontes.tsv. Use quando a pessoa digitar /clean, pedir para limpar, liberar espaço ou apagar os arquivos de um projeto terminado.
---

# /clean: limpeza do fim de projeto

Rode no fim de cada projeto (depois do vídeo aprovado e entregue). Fale em português simples.

1. Descubra o projeto: o que a pessoa disser, ou o último trabalhado em `projetos/` (pergunte se tiver dúvida).
2. **Liste antes de apagar**: `node src/cli.ts limpar --projeto projetos/X`. Mostre à pessoa quantos arquivos,
   quanto espaço e o que fica guardado (vídeo final, narração, transcrição, cenas.json, briefing, fontes.tsv).
3. Apagar é sem volta: **peça o ok** em frase clara. Com o ok: `node src/cli.ts limpar --projeto projetos/X --confirmar`.
4. O vídeo final só sai se a pessoa pedir isso com todas as letras (`--tudo`).
5. Nunca apague nada fora da pasta do projeto (os originais da pessoa, ex. `a pasta de origem`, ficam intactos).
   O `fontes.tsv` fica: é a lista de fontes dos clipes, para conferir licença depois.
6. Diga quanto espaço foi liberado.
