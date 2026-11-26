# MOLDE ELEMENTAR 1930 — curso ELEMENTAR PREPARATÓRIO

Molde fixo para os vídeos do Elementar (Instagram e Shorts, vertical 1080×1920, 24 fps).
Referência: `ESTILOS/elementar-1930`. É uma cópia do vídeo da FEB (`PRODUCAO/projetos/elementar-02`), que
partiu do vídeo da EPCAR (`PRODUCAO/projetos/epcar-elementar`).

## Começar um vídeo novo
1. `"<PY>" ESTILOS/estilos.py novo elementar-1930 elementar-NN`
2. Ponha a narração do cliente como `narracao.mp3` e rode `"<PY>" ESTILOS/estilos.py transcrever <pasta>`.
   Depois confira a transcrição. O modelo `small` erra nomes próprios: compare com o `medium`
   (`WhisperModel('medium')` + `initial_prompt` com os nomes) e corrija as palavras em `transcricao.json`.
   Frase que termina em vírgula antes de outra frase vira ponto, senão a legenda junta as duas.
3. Ajuste `NARR_END` (fim da fala + 0,2 s) em `scenes.js` e em `tools/make_subs.py`, e `DUR = NARR_END + 3,6`
   (vinheta) em `scenes.js` e em `audio.py`.
4. Reescreva `scenes.js` (planos casados com os tempos das palavras), `ev(...)` dos efeitos e as seções da
   música em `audio.py`. Copie a técnica do molde, não o roteiro.
5. Cenários: pesquise **fotos reais** do lugar/época (Wikimedia Commons via API, salve em `refs/`) e desenhe os
   fundos a partir delas em `bgfeb.js`/`bg2.js` (silhueta, arquitetura, uniforme, símbolos). Cite na lista de
   créditos (`CREDITS`).
6. Stills antes do render: `sh tools/prev.sh <t1> <t2>…` (com `SCENE=scenes`) ou `still.mjs`. Confira com visão.
7. `"<PY>" ESTILOS/estilos.py rodar <pasta>` (~2 min de render). O vídeo pronto vai **direto para `E:/SAIDAS ELEMENTAR/<pasta>.mp4`**
   (não fica cópia no projeto). Dê um nome legível à pasta, ex.: `elementar-03-tema-do-video`.

## Regras fixas (não mudar sem o Paulo pedir)
- **Estilo escolhido: P&B 1930** (`?style=pb`, padrão). Desenho Fleischer: traço de nanquim com "boil",
  braços de mangueira, película gasta (riscos, poeira, tremor, vinheta), íris abrindo no começo e fechando no fim.
  Os acabamentos `tech` (Technicolor 1937) e `cartaz` (Cartaz de Guerra 1944) existem só como alternativa, em `film.js`.
- **Protagonista = sempre o mesmo rapaz** (`kid.js`, `refs/rapaz.png`): cabelo curto cacheado escuro,
  óculos redondos pretos grossos, sorrisão, orelhas de abano. Muda só a roupa conforme o tema:
  `outfit: casual | cadete | tfm | feb`, `hat: quepe | m1`. Nunca troque o rosto.
- Colegas: rostos diferentes, sem óculos, tons de pele variados (`MATES` em `scenes.js`).
- Desenhe tudo em COR (paleta `style.js`). O P&B vem do pós. Assim o mesmo projeto renderiza nos 3 acabamentos.
- **Final: vinheta com a logo do ELEMENTAR** (`img/elementar.png`), 3,6 s, ta-dá da banda + brilho passando + íris.
- Legenda = cartão-título de época (placa preta, filete duplo, IM Fell English SC), palavra falada acende,
  na faixa y≈1560. Títulos em Shrikhand (pulando) e Limelight em placas. Todo texto em PT-BR com acento.
- Cada plano tem uma piada visual ou um "objeto com cara" (rubber-hose): mãos rindo, cobra no cesto, submarino de olhos.
  Corte de plano a cada 3–6 s, travado na palavra-chave da fala.
- Trilha: big band 120 BPM original (`audio.py`, instrumentos VSCO CE CC0), uma seção por clima. Foley sintetizado
  em `ev(t, tipo)`. A música abaixa sob a voz e tem som de "trilha ótica".
- Temas militares/históricos: sem suásticas ou símbolos nazistas. O inimigo aparece como casamata, submarino ou clarão.
- O CTA do fim é a pergunta da narração (cartão "ME CONTA AQUI!" + título).

## Peças prontas
- `kid.js`: `kid()` (protagonista e figurantes), `snakePatch()` (distintivo da cobra fumando da FEB).
- `propsfeb.js`: bandeira do Brasil, submarino, torpedo, navio, ondas, explosão "BUM!", jornal girando, marmita,
  termômetro, casamata, arame farpado, cobra no cesto, calendário de ANO voando, mão rindo, monumento, fuzil.
- `props2.js` / `props.js` (do vídeo da EPCAR): calendário de mês, envelope/carta, rede, balões de fala e pensamento,
  confete, apito, beliche, livros e apostila.
- Fundos: `bgfeb.js` (Monte Castelo de dia e à noite, Rio 1940 com Pão de Açúcar e Corcovado, quartel 1943,
  vila italiana); `bg2.js` (casa e quarto de estudo, fachada da EPCAR, alojamento); `bg.js` (palco).
