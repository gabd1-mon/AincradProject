---
name: sharingan-cerebro
description: Cérebro do SHARINGAN (editor de cortes e vídeos). Use SEMPRE que a pessoa der uma preferência que vale para os próximos vídeos do SHARINGAN ("sempre…", "nunca…", "daqui pra frente…", "não gostei de X nos cortes", "deixa a música mais baixa em todos"), perguntar o que o SHARINGAN já sabe/aprendeu, ou pedir para ele esquecer uma regra. Grava a regra no cérebro que todos os agentes do SHARINGAN leem antes de cada vídeo.
---

# Cérebro do SHARINGAN

O SHARINGAN aprende como o Hermes: cada preferência da pessoa vira uma REGRA escrita, com a origem e a data, num arquivo
que os agentes dele (roteirista, diretor, revisor, postagem, vídeos narrados, roteiro) leem antes de cada vídeo. Cada
agente lê só a parte dele, então a regra precisa ser curta e concreta.

## Achar o SHARINGAN
- A pasta do programa é a que tem `src/cli.ts` e `cerebro-base/regras.md` (ex.: `D:/SHARINGAN/plataforma`,
  `~/SHARINGAN/plataforma`, ou onde a pessoa extraiu o zip). Procure por `cerebro-base/regras.md` se não souber, e
  anote o caminho na sua memória para as próximas vezes.
- Os comandos rodam com `node src/cli.ts ...` de dentro dessa pasta.

## Quando a pessoa ensina algo ("sempre…", "nunca…", "daqui pra frente…")
1. Reescreva como UMA regra curta, concreta e no imperativo (até ~25 palavras), sem nome de pessoa, canal, e-mail ou link.
   Ex.: "deixa a música mais baixa, tá alta demais em todos" → "Música de fundo quase imperceptível em todos os cortes".
2. Grave: `node src/cli.ts cerebro ensinar "<regra>"` (opcional `--secao Roteiro|Edição|Revisão|Postagem|Geral|"Vídeos narrados"`;
   sem ela o SHARINGAN escolhe pela palavra-chave).
3. Responda em 1 linha: "Aprendido: <regra>. Vale já no próximo vídeo."
- Pedido só para UM vídeo ("nesse corte, começa antes") NÃO é regra: não grave; isso é edição daquele corte.

## Consultar e esquecer
- O que um agente lê: `node src/cli.ts cerebro ver roteirista` (ou `diretor`, `revisor`, `postagem`, `narrado`, `roteiro`).
- Esquecer: `node src/cli.ts cerebro esquecer "<texto exato da regra>"`.
- No painel do SHARINGAN: aba Cortes → Recursos → "Cérebro do SHARINGAN" (lista, ensinar, esquecer, desfazer os ajustes
  que ele mudou sozinho e o histórico).

## De onde mais ele aprende (sozinho, sem tokens)
- Correções no editor: 3 vezes a mesma correção (cortar o começo, tirar/baixar a música…) vira regra ou muda o padrão.
- Views dos cortes postados (yt-dlp): o que rende mais no canal (duração, flash-forward) vira regra.
- Revisor (nota mínima 8) anota o erro de cada corte; o estagiário estuda virais do tema uma vez por projeto.
