# SHARINGAN — 16-bit Pixel RPG (estética narrador)

Estilo: `pixel-rpg` (Lemo-Opuscar). Narração: `narracao.mp3` (do Dudxz, 58,9 s), sem TTS.
Formato: vertical 1080×1920 (Reels/Shorts, CTA "DM do Instagram") = framebuffer 180×320 ×6, 24 fps. Duração 60,0 s.

## Três estruturas candidatas
1. **Tour pelo overworld do circo** — cada barraca do circo é um recurso. Bom mapa, mas a narração é de argumento, não de lugares.
2. **Duelo por turnos** — o Narrador vs. "vídeo mal editado" o filme inteiro. Forte no meio (erro → correção), fraco no começo e no CTA.
3. **O filme como um jogo que a ferramenta joga** *(escolhida)* — a pergunta da plateia abre o jogo; o Mascote responde com os sistemas do próprio RPG: troca de paleta = "qualquer estilo", menu = aba Moldes, batalha = erro corrigido, LEVEL UP = aprendizado, baús = thumbnails/títulos/descrições, carta = DM. Fecha com a mesma pergunta respondida num menu SIM/NÃO. Escolhida porque cada frase da narração vira um sistema de jogo legível no celular.

## Logline e arco
Num circo sombrio, a plateia pergunta se o Mascote da lâmpada sabe editar; ele prova jogando — muda de "era" a cada palavra, aprende com o erro na batalha e sobe de nível — até a pergunta voltar e o cursor escolher **SIM**.
Setup (pergunta, 0–13 s) → virada (erro corrigido = LEVEL UP, 28–38 s) → final (mesmo palco, pergunta respondida, 54–60 s).

## Benchmark
Aprender: a gramática de janelas/menus/batalha dos RPGs de 16-bit; os créditos de abertura de musicais de circo (holofote único, cortina vermelha). Não levar: nomes, personagens, fontes, melodias ou molduras de jogos existentes; nada do logo do Instagram (só a palavra).

## Estética narrador
Dark/teatral: lona listrada carmim e preta, cortinas vermelhas, holofote em dither, fundo noite/tinta. Cor protegida = **roxo do Mascote** (fumaça/magia) — único fio que nunca muda em nenhuma troca de paleta; o dourado da lâmpada é o segundo. Elegante: títulos brancos/dourado suave, sem contorno gordo.

## Shot list
| # | t (s) | Enquadramento / câmera | Por quê |
|---|---|---|---|
| 1 | 0,0–5,5 | Plano geral do picadeiro; **tilt** inteiro do teto da lona até o palco; plateia em silhueta com "?" | gancho: título SHARINGAN em 2,3 s |
| 2 | 5,5–10,8 | Médio: Mascote sai da lâmpada (shake), telas flutuantes; **troca de era** (GB → NES → apagado → 4 cores → cheio) em "no estilo que você quiser" | assinatura do filme: a paleta É o estilo |
| 3 | 10,8–13,4 | Quadro travado + janela "EDITANDO..." até 100% | prova |
| 4 | 13,5–18,8 | Menu com abas, cursor na aba MOLDES; campo de texto digitando o pedido | aba moldes |
| 5 | 18,9–23,6 | Lista SIMPLES/COMPLEXA/CINEMATOGRÁFICA com prévia que enriquece; **zoom por mosaico** na prévia → letterbox | escala de complexidade |
| 6 | 23,7–27,9 | **Overworld de cima**: o picadeiro como um loop PEDIR → ENTREGAR → CORRIGIR → APRENDER, setas em palette cycling | workflow |
| 7 | 28,0–32,1 | **Encounter swirl** → batalha lateral: "RESULTADO RUIM" (claquete amassada) | o erro vira inimigo |
| 8 | 32,2–38,0 | Menu ATACAR/CORRIGIR/FUGIR (cursor hesita), golpe de caneta, KO, **LEVEL UP** + "APRENDEU" | virada |
| 9 | 38,1–43,2 | Tela de status, contadores acelerando LV 8 → 99, INT MAX | mais uso = mais inteligente |
| 10 | 43,3–45,5 | **Side-scroll com paralaxe** pelos bastidores | respiro, "não só edição" |
| 11 | 45,6–51,1 | Três baús: THUMBNAILS / TÍTULOS / DESCRIÇÕES com fanfarra de item | geração do zero |
| 12 | 51,2–54,1 | Janela de carta "CHAME NA DM @seucanal", cursor aperta ENVIAR | CTA |
| 13 | 54,2–60,0 | Mesmo palco do plano 1; menu SIM/NÃO, cursor para, silêncio, **SIM** → enchente de cor, "?" viram "!" | final que ecoa |

## Cue map / som
Valsa de circo chiptune em ré menor, 3/4, 150 BPM (compasso 1,2 s): caixinha de música + baixo triangular + pulso 25 %. Fidelidade segue a paleta na troca de eras. Batalha: 4/4 168 BPM. LEVEL UP e baús: fanfarras originais. Música abaixa ~8 dB sob a voz.
Silêncios: (1) 27,7–28,6 antes do encontro; (2) 57,2–57,6 antes do "sim" — o primeiro som depois é o SELECT + fanfarra.
Transições por som: whoosh do mosaico entra antes do corte (13,3 e 22,6); o tilintar da lâmpada atravessa o corte 5,4.

## Legendas
A caixa de diálogo é a legenda (pixel font original com acentos), retrato 32×32 do Narrador, texto revelado no ritmo das palavras da narração (timings do faster-whisper). Caixa no meio-baixo (y 206–254) para ficar fora da UI do Reels. `.srt` exportado do mesmo array.
