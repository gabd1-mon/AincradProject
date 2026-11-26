# DESIGN.md: identidade visual do canal (v1)

Ponto de partida: o estilo medido de documentários de futebol (Etapa 1). Daqui para frente é **o nosso canal** e evolui a cada
vídeo (seção 10). Formato: 16:9, 1920x1080, 30 qps. Quem lê este arquivo: o Claude, antes de desenhar ou mudar
qualquer peça. Os valores de verdade estão em `tema.ts`; este arquivo explica o porquê.

## 1. Tema e clima

Documentário de futebol com cara de cinema e ritmo de rede social. Escuro, contrastado, vermelho como sangue
na camisa. A imagem troca a cada ~2 s; as peças gráficas entram com força e somem rápido. Texto é argumento,
não enfeite: uma ideia por vez na tela.

## 2. Cores

| Papel | Cor | De onde veio |
|---|---|---|
| Fundo base | `#000000` | telas de texto digitado |
| Vermelho de texto (herói) | `#EB1D20` | medido no texto digitado (quadro 00:00,8) |
| Vermelho de fundo | `#852023` no centro → `#571617` na borda | medido no "quadro sobre fundo vermelho" |
| Branco de texto | `#F5F5F2` | |
| Cinza de apoio | `#8A8A8F` | |
| Marca-texto | `#FFE14D` | destaque de manchete |
| Cartão escuro | `#121216` | placar e ranking |

Regra 60/30/10: 60% fundo escuro ou imagem, 30% superfícies (cartão, quadro), 10% vermelho. **Uma peça
vermelha por quadro** no máximo.

## 3. Tipografia

| Papel | Fonte | Uso |
|---|---|---|
| Texto digitado | Bebas Neue | máquina de escrever, rótulos |
| Display | Anton | número grande, nome gigante, placar |
| Texto | Barlow SemiBold / Bold / ExtraBold | legendas, manchete, ranking |

Todas OFL, em `public/fontes/`. Sempre caixa alta nas peças de impacto. Sem kerning automático (`font-kerning:
none`): a largura medida nas contas é a mesma do quadro renderizado. Tamanho mínimo de texto: 40 px.

## 4. Peças

| Peça | O que é | Dados |
|---|---|---|
| `maquina_de_escrever` | frase digitada em vermelho no preto, com cursor | `texto` |
| `numero_grande` | número enorme que conta até o valor, legenda embaixo | `numero`, `legenda?`, `cor?` |
| `nome_gigante` | nome em letras gigantes que sobem uma a uma | `nome` |
| `quadro_vermelho` | a imagem num quadro sobre o vermelho com vinheta | `legenda?` + clipe de fundo |
| `print_materia` | cartão de matéria com marca-texto passando na manchete | `titulo`, `veiculo?`, `destaque?` |
| `placar` | cartão de placar | `time_a`, `gols_a`, `time_b`, `gols_b`, `competicao?` |
| `ranking` | tabela com barras que crescem, até 8 linhas | `titulo`, `itens[{nome, valor}]`, `destaque?` |
| `trofeus` | taças douradas (desenhadas por nós) caindo uma a uma com brilho, nome embaixo | `titulo?`, `itens[]` (até 5) + clipe de fundo? |
| `foto` | quadro do clipe congelado como foto num cartão branco inclinado, flash de câmera, o mesmo quadro desfocado atrás | `legenda?` + clipe de fundo |
| `recorte` | jogador sem fundo (recortado de um quadro do clipe, rembg + BiRefNet) com contorno branco, entrando de lado sobre o clipe desfocado e tingido de vermelho; título e linha de apoio do outro lado | `titulo?`, `texto?`, `lado?`, `quadro_s?`, `caixa?` + clipe de fundo |
| `palavra_impacto` | uma palavra enorme em tela cheia, entra grande com tranco e continua aproximando | `palavra`, `cor?`, `apoio?` + clipe de fundo? |
| `mapa` | contornos do Natural Earth (domínio público): desce da Europa até a região, país em vermelho, pino pulsando, nome do lugar | `lugar`, `lat`, `lon`, `pais?` (sigla ISO3), `legenda?` |

Por cima de qualquer cena de clipe: `texto_na_tela` (palavra-chave animada), `destaque` (círculo amarelo no jogador,
posição x/y em fração do quadro — confira no quadro, a câmera nem sempre deixa o rosto no centro) e `cor` (frio =
suspense, quente = lembrança, pb = queda/passado, duotone = vermelho do canal). Transições: corte, flash, fade, zoom,
glitch, luz (vazamento de luz quente), zoomblur (soco de zoom borrado).

Nenhuma peça imita marca, logo ou layout de veículo, rede social ou buscador reais.

## 5. Layout

- Zona segura: 5% de cada lado (x 96 a 1824, y 54 a 1026). Nada de texto fora dela.
- Nenhuma caixa de texto encosta em outra (folga mínima de 16 px). Isso é conferido por teste automático.
- Texto longo diminui até 40 px e quebra em até 3 linhas; se ainda não cabe, o validador avisa antes do render.

## 6. Profundidade

Cinco camadas, de baixo para cima: fundo → imagem (com Ken Burns) → peça → grão de filme → vinheta. Sombra só
no cartão (uma, macia). Brilho vermelho só no texto herói.

## 7. Movimento (faça e não faça)

- Nada linear: toda entrada é mola (spring) ou curva; toda saída é mais rápida que a entrada (~8 quadros).
- Entradas mexem 2 ou 3 coisas juntas (opacidade + posição + escala), nunca só fade.
- Itens em lista entram escalonados (3 a 5 quadros de diferença).
- Algo se mexe nos primeiros 8 quadros; nada fica mais de 2 s sem um micro-movimento (respiração).
- Não: emoji, brilho em mais de um elemento, texto tremendo, transição de PowerPoint.

## 8. Formatos

Só 16:9 por enquanto (vídeos longos). Vídeo em pé entra com fundo desfocado (Etapa 2). Um modo novo (ex.:
institucional) ganha o seu próprio DESIGN.md.

## 9. Guia rápido para o Claude

Herói `#EB1D20` · fundo `#000` · vermelho de fundo `#852023`/`#571617` · Bebas Neue / Anton / Barlow · zona
segura 96/54 · mínimo 40 px · mola na entrada, saída rápida · uma peça vermelha por quadro.

## 10. Evolução

O estilo não para na referência. Cada vídeo pode trazer **uma** melhoria (peça nova, movimento novo, cor de
apoio), e ela só fica se: (1) passar nos testes de layout; (2) a pessoa aprovar no briefing/vídeo; (3) não
piorar a nota do avaliador (Etapa 6). O perfil de referência passa a ser montado com os nossos vídeos aprovados.

| Versão | Data | O que mudou |
|---|---|---|
| v1 | 18/10/2026 | Base medida das referências + 7 peças com movimento em mola, grão e vinheta |
| v2 | 18/10/2026 | Vídeo do Yamal: palavra-chave animada sobre o clipe (`texto_na_tela`), logos de emissora borrados, trilha por clima, regra dos 3 s, peças `trofeus` e `foto` (pedido da pessoa: ilustrar com taças e fotos) |
| v2.1 | 18/10/2026 | Aprendido com o Yamal e as referências (Outset, Victorando): trilha com emoção (`suspense`, `nivel_db`, `subida_s`, efeitos `subida` e `coracao`); nome gigante mantém acento. Próximas: círculo de destaque no jogador, jogador recortado, palavra de impacto em tela cheia, mapa, cor por clima (ver resultados/licoes-yamal-2024.md) |
| v2.2 | 18/10/2026 | Jogador recortado, palavra de impacto, mapa, círculo de destaque, cor por clima, transições luz e zoomblur (demo em projetos/demo-motions) |
| v2.3-beta | 19/10/2026 | Teste dos canhotos: peças `lado_a_lado` (bom × ruim, jogador recortado de verdade saindo da moldura) e `ilustracao` (pictogramas animados: chute de joelho com zoom, 1 em N, bolas pipocando, bola de cada esporte); recorte vira pôster (palavra gigante atrás, clones, sem contorno branco); `recortar: true` em qualquer peça; som `plops`; entrevista inserida na narração. Nota 6,9 → 8,1 |
| v2.3-beta (regras) | 19/10/2026 | Estudo de retenção (Outset, Eurão, Victorando, Gabriel Saab): arco por bloco, imagem literal, som em 3 camadas, capítulos; abertura fria só se a pessoa pedir no briefing; regra fixa de direitos autorais na skill. Próxima melhoria: som do clipe (áudio original na cena) |
