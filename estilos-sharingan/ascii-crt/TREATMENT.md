# SHARINGAN — ASCII / CRT Terminal (vertical)

Estilo: `ascii-crt` (Lemo-Opuscar). Narração: `narracao.mp3` (voz do Narrador, 58,9 s), sem TTS.
Formato: 1080×1920, 24 fps, 60,0 s. Fósforo **P1 verde**. Tudo na tela é caractere de verdade numa grade monoespaçada (VT323), com pós-processamento CRT (bloom, scanlines, curvatura, afterglow).

## Três estruturas candidatas
1. **Manual do sistema** — capítulos "1. MOLDES", "2. APRENDIZADO"... com diagramas ASCII. Claro, mas frio demais e sem quem pergunta: a narração é uma conversa, não um manual.
2. **Um dia de máquina (boot → shutdown)** — cada job agendado desenha o que faz. Bonito, mas a fala não tem tempo de dia e o final (desligar) contradiz o "sim, ela consegue".
3. **Chat log: a pergunta e a resposta** *(escolhida)* — um humano digita a pergunta no terminal (digitação irregular, com pausa); o SHARINGAN, uma IA no fósforo verde, responde em saída de máquina (rápida, regular) e **desenha em caracteres cada parte da fala**: claquete que troca de estilo, aba MOLDES, imagens do simples ao cinematográfico, o loop do workflow, o erro corrigido, um cérebro feito das lições, thumbnail/título/descrição gerados, a DM. No fim a mesma pergunta volta ao prompt e é respondida. Escolhida porque a própria narração é pergunta → resposta, e porque "editar em qualquer estilo" vira literalmente o terminal redesenhando a mesma imagem com rampas de densidade diferentes.

## Logline e arco
Alguém pergunta ao terminal se o SHARINGAN sabe editar; a IA responde desenhando a resposta em caracteres — erra, é corrigida, aprende — até a pergunta voltar e o cursor, depois de um silêncio, digitar **SIM**.
Setup (pergunta, 0–5,5 s) → virada (erro → correção → "APRENDIDO", 28–38 s) → final (mesmo prompt do começo, respondido; única cor nova, 57,6–60 s).

## Benchmark
Aprender: logs de terminais monocromáticos dos anos 70–80 (status line, cursor como suspense, timestamps), imagens de demoscene em modo texto (silhueta por densidade de glifo, espaço negativo), trilhas de sintetizador analógico do começo dos anos 80 (pulso frio, drone paciente, um único acorde maior).
Não levar: textos de interface, fontes, logos ou telas de filmes existentes; nenhuma melodia; nenhum logo do Instagram (só a palavra).

## Cor
Um fósforo verde (rampa verde-escuro → verde → quase branco) carrega tudo. **Segunda cor única: lilás/violeta quente do Mascote**, acesa uma vez no "sim" (57,62 s), só na lâmpada e na fumaça do Mascote, e não volta atrás.

## Câmera (só a escala da grade)
- Terminal estático 34 col (procedimento, chat).
- **Push-in** no título SHARINGAN (grade 12 col → célula enorme).
- **Pull-out** na escala de complexidade: simples (grade 40) → complexa (90) → cinematográfica (180 col, letterbox).
- **Scroll** do buffer em "quanto mais você utiliza" (acúmulo de lições).
- **Texto vira imagem** (assinatura): as linhas do log se desmancham em partículas e caem na forma de um cérebro feito só dessas letras (38–43 s).
- **Clear / redraw** e um **degauss** no erro (choque).
- Power-on (ponto → linha → quadro) no começo; final = cursor parado (sem desligar).

## Shot list
| # | t (s) | Grade / câmera | O que | Por quê |
|---|---|---|---|---|
| 1 | 0,0–2,2 | power-on → 34 col estático | boot rápido "SHARINGAN OS", humano começa a digitar `> as pessoas perguntam...` | gancho: máquina acordando + pergunta |
| 2 | 2,2–5,5 | push-in 34→12 col | "SHARINGAN" em letras-bloco feitas de caracteres; volta e digita `CRIA VÍDEOS MAIS BEM EDITADOS?` (cursor hesita) | o nome em 2,3 s |
| 3 | 5,5–10,8 | 60 col | IA responde `>> SIM. E MAIS:`; desenha uma claquete em ASCII que **troca de estilo** a cada palavra (rampa `.:-=+*#%@`, binária `01`, blocos `░▒▓█`, só pontos, linhas) | "no estilo que você quiser" |
| 4 | 10,8–13,5 | 34 col | `render este_video.mp4` + barra de progresso → `100% EDITADO POR: SHARINGAN` | prova |
| 5 | 13,5–18,9 | 34 col | barra de abas `[EDITOR] [MOLDES] [THUMBS]`, MOLDES em vídeo inverso; humano digita o molde ("cortes rápidos, legenda grande, clima sombrio") | aba moldes |
| 6 | 18,9–23,7 | pull-out 40→90→180 col | mesma cena de lua sobre o mar: simples (contorno), complexa (sombreado), **cinematográfica** (letterbox 2,39:1, 180 col) | escala de complexidade |
| 7 | 23,7–28,0 | 34 col | diagrama em caixa: PEDIR → ENTREGAR → CORRIGIR → APRENDER, um token `@` percorrendo o loop | workflow |
| 8 | 28,0–32,2 | 34 col | log: `pedido: thumbnail` → `ENTREGUE` → `!! RESULTADO REPROVADO` (beep, degauss/tremor) | o erro |
| 9 | 32,2–38,1 | push-in | humano digita `corrija: texto maior`; IA: `APRENDIDO. REGRA #0147 SALVA` / `ERRO BLOQUEADO PRA SEMPRE` | virada |
| 10 | 38,1–43,3 | scroll → texto vira imagem | lições rolando cada vez mais rápido, contador `QI 001→999`, as letras caem e formam um **cérebro** | mais uso = mais inteligente (assinatura) |
| 11 | 43,3–51,2 | 34 col + imagem | `gerar --do-zero`: THUMBNAIL (rosto + "ISSO MUDOU TUDO" em ASCII), TÍTULO, DESCRIÇÃO digitados em rajada, `[OK]` em cada | geração do zero |
| 12 | 51,2–54,2 | push-in 20 col | `CHAME NA DM` / `@seucanal` grande, cursor piscando | CTA |
| 13 | 54,2–60,0 | 34 col (mesmo do plano 1) | `> CONSEGUE EDITAR EM QUALQUER ESTILO?` → silêncio → `SIM.` → lâmpada do Mascote em ASCII acende em **violeta**; cursor para | final que ecoa |

## Cue map / som
Trilha original de sintetizador analógico (numpy): drone sub-grave em Lá menor, sequência de pulso quadrado filtrada (ladder com cutoff subindo), 110 BPM (compasso 2,18 s), wow de fita, reverb longo nos pads. Nunca chiptune.
- 0–5,5: só drone + room tone + teclas (silêncio é instrumento).
- 5,5–23,7: arpejo cresce com as imagens (o arpejo "cresce" com a claquete e com a escala simples→cinematográfica; filtro abre).
- 23,7–32,2: pulso regular de máquina; no REPROVADO (31,4) tudo cai para zero digital por 0,4 s + beep de erro.
- 32,2–43,3: volta mais aberto; em "evoluiu" (35,2) entra o pad; a queda das partículas tem cachos de ticks agudos.
- 43,3–54,2: sequência completa, rajadas de teletipo nas gerações.
- 57,24–57,62: quase silêncio (música e reverb a zero) → **único acorde maior** (Lá maior) abre junto da cor violeta no "sim".
Música abaixa ~8 dB sob a voz. Master −14 LUFS.

## Desenho de som
| Seção | Ambiência | Foley | Música |
|---|---|---|---|
| Boot | ventoinha, zumbido 60 Hz, flyback bem baixo | relé + degauss no power-on | drone |
| Pergunta humana | room tone | teclas buckling-spring irregulares, Enter pesado | drone |
| Respostas da IA | room tone | ticks de teletipo rápidos | arpejo |
| Erro | — | beep quadrado, degauss thump | zero digital |
| Partículas | — | cachos de ticks agudos | pad |
| Final | room tone | Enter, BEL suave | acorde maior |
Transições por som: as teclas da pergunta do plano 13 começam antes do clear (J-cut); o hum do degauss atravessa o redraw do plano 9.

## Legendas
A legenda é **saída de terminal**: uma faixa LOG fixa no meio-baixo (y ≈ 1380–1600, longe dos 250 px de baixo), separador apagado, tag em vídeo inverso `VOZ`, prompt `>` e a fala em MAIÚSCULAS ~46 px, digitada palavra por palavra no tempo da voz (timestamps do faster-whisper). Fora da grade que dá zoom, com as mesmas scanlines e brilho. Topo (180 px) livre: só uma status line apagada abaixo dele. `.srt` exportado do mesmo array.
