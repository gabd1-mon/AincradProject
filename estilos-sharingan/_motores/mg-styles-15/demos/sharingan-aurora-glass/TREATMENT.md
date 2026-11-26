# SHARINGAN — AURORA GLASS (mg-styles-15 · 12-aurora-glass)

Narração fixa: `narracao.mp3` (58,9 s). Vertical 1080x1920, 30 fps, 59,6 s.

## Três estruturas consideradas
1. **Lançamento de produto (keynote)** — uma única janela de vidro do app que vai trocando de aba conforme a fala (Moldes, Aprendizado, Gerar). Elegante, mas monótono por 60 s: a câmera nunca respira.
2. **Constelação de cartões** — cartões de vidro fosco que surgem e recuam em profundidade a cada frase, com uma "gota" de Liquid Glass (o próprio SHARINGAN) viajando entre eles, ampliando o que importa. Cada beat da fala ganha um cartão; transições carregadas pelos elementos (recuam / sobem), nunca crossfade seco.
3. **Chat contínuo** — tudo como uma conversa em bolhas de vidro com o SHARINGAN. Muito literal; perde a vitrine de edição.

**Escolha: 2 (constelação de cartões + lente-SHARINGAN).** A lente de vidro líquido (refração real com dispersão cromática na borda, feita num passe WebGL) é o personagem: ela é o SHARINGAN. Momento-herói em 34,3 s ("pronto, agora ela evoluiu"): a lente desliza sobre a correção, a aurora floresce e nasce o cartão "Regra aprendida".

## Beats (tempos da transcrição)
| t (s) | fala | imagem |
|---|---|---|
| 0,0–5,5 | perguntam se o SHARINGAN cria vídeos mais bem editados | bolhas de pergunta em vidro sobem; cartão-título SHARINGAN com a orbe (2,24) |
| 5,5–10,6 | edita vídeos complexos… no estilo que você quiser | cartão "Editor" com timeline (faixas multiplicam em "complexos" 7,76); chips de estilo em "estilo" 9,64 |
| 10,8–13,2 | esse vídeo é 100% editado por ela | anel de vidro 0→100% (11,8–12,4), lente passa por cima |
| 13,5–18,8 | aba Moldes: escrever como quer o vídeo | janela do app, pílula desliza até "Moldes" (13,74), texto digitado (15,9–18,5) |
| 18,9–23,6 | do simples ao cinematográfico | slider Simples → Cinematográfico; prévia ganha tarjas, grade e título serifado |
| 23,7–28,0 | workflow de aprendizado constante | nós Pedido → Edição → Correção → Memória, luz percorrendo o laço |
| 28,0–37,9 | pede, não gostou, corrige, pronto, evoluiu, nunca mais | chat de vidro; HERÓI 34,34: lente + bloom + "Regra aprendida"; v12→v13 (35,2); cadeado (36,9) |
| 38,1–43,2 | quanto mais usa, mais inteligente | gráfico: curva sobe (40,5–42,9), contadores |
| 43,3–51,1 | gera do zero thumbnails, títulos, descrições, 100% automático | três cartões entram em 47,38 / 48,04 / 48,76; toggle "100% automático" liga em 49,72 |
| 51,2–54,0 | me chama na DM do Instagram | cartão DM: "Chame na DM — @seucanal" |
| 54,2–59,6 | consegue editar em qualquer estilo? sim | chips de estilo orbitam; "sim" 57,62: marca final SHARINGAN + "edita em qualquer estilo." + CTA, quadro final vivo |

## Assinaturas do estilo → onde aparecem
- Manchas de aurora (5 elipses violeta/azul/ciano/magenta, borradas, deriva em bezier 24–40 s) — o filme inteiro; florescem em 10,8 e 34,34.
- Cartões de vidro fosco (backdrop blur ~32 px real do que está atrás, 7% branco, borda 1 px 30%, raio grande) — todos os cartões, legenda e HUD.
- Paleta de vizinhos (violeta-azul-ciano) sobre índigo quase preto; ruído 3–4% contra banding (no passe WebGL).
- Lente Liquid Glass com refração/dispersão — a orbe SHARINGAN.
- Ritmo lento: entradas só com opacidade + 8 px; curvas seno.

## Som
Pad ambiente "glass" (mgaudio `recipes.ambient`, Mi maior, 78 bpm), celesta, shimmer; ticks de UI, toggles, digitação suave, bloom no herói, chime no final. Música abaixa sob a voz (sidechain), voz a −14 LUFS.
