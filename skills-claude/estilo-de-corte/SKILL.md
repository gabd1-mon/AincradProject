---
name: estilo-de-corte
description: Analisa um vídeo de talking head / live (react, notícia, unboxing, GTA) e decide qual estilo de edição viral combina mais e terá menos bugs — "metade" (B-roll em cima, rosto embaixo, legenda na divisa) ou "rosto" (pessoa grande, abre o plano quando mostra objeto) — e monta o plano de edição momento a momento - zoom-soco na palavra forte, B-roll no gatilho da fala, motions de número/destaque e balão quando o chat pergunta. Use quando pedirem para escolher o estilo de um corte, dirigir a edição de um Short/Reel/TikTok, "analisa esse vídeo e pensa na melhor edição", "edição igual dos virais", ou ao usar a aba Cortes do SHARINGAN.
---

# Estilo de corte (agente de estilo do SHARINGAN)

Leia `guia-edicao.md` (nesta pasta) antes de tudo: é o que os Shorts virais do nicho fazem e o que eles NUNCA fazem.

## Passo a passo
1. **Assista o vídeo inteiro** (frames a cada 1–2 s + transcrição com tempos). Com a skill `watch`, ou com
   `ffmpeg -i video.mp4 -vf "fps=1,scale=180:320,tile=10x6" folha.jpg` e a transcrição.
2. **Faça a lista do que ele cita e dá para mostrar**: jogo, lugar, personagem, console, número, notícia. Anote o tempo
   e a palavra exata (o "gatilho").
3. **Veja nos quadros** se ele segura/mostra objeto na câmera e por quanto tempo.
4. **Escolha o estilo** pela regra do guia:
   - 2+ coisas buscáveis citadas → `metade`;
   - mostra objeto boa parte do tempo, ou nada visual para buscar → `rosto`;
   - dúvida → `rosto` (menos bug).
5. **Dirija**, um elemento por vez:
   - zoom-soco: na palavra forte, de 1,2 a 1,8 s, com 6 s ou mais entre um e outro;
   - B-roll: no gatilho, de 2 a 5 s, com 4 s ou mais entre um e outro;
   - motion "numero": quando ele diz um número que impressiona;
   - motion "destaque": no máximo 2 por vídeo;
   - balão: enquanto ele lê pergunta ou mensagem do chat.
6. **Confira antes de entregar**:
   - a legenda fica no meio (peito ou divisa), nunca no pé;
   - nenhum zoom cai sem palavra forte;
   - nenhum B-roll foge do assunto, mostra rosto de outro youtuber ou tem tarja;
   - nunca aparecem dois extras juntos.

## Saída
Responda com o plano em JSON (mesmo formato do agente diretor do SHARINGAN):
```json
{"estilo": "metade|rosto", "por_que_estilo": "curto",
 "planos": [{"de": "m:ss", "ate": "m:ss", "plano": "zoom|aberto", "palavra": "a palavra forte"}],
 "brolls": [{"de": "m:ss", "ate": "m:ss", "gatilho": "palavra exata", "onde": "metade|cheio", "busca": "GTA 6 trailer Vice City beach"}],
 "motions": [{"de": "m:ss", "ate": "m:ss", "tipo": "numero|destaque", "texto": "10 MILHÕES", "sub": "de pré-venda"}],
 "baloes": [{"de": "m:ss", "ate": "m:ss", "texto": "a pergunta do chat", "autor": ""}]}
```

No SHARINGAN, este plano é feito sozinho pela etapa "dirigir" da aba Cortes (`node src/cli.ts cortes dirigir --projeto <pasta>`),
e o código ainda aplica as travas do guia por cima do que a IA decidir.
