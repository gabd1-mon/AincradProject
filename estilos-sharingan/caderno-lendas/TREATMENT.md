# Caderno de Lendas — técnica do estilo (exemplo: "Cascavel, como surgiu")

Explicativo curto e dark para Reels/TikTok (9:16, 1080x1920, 24 fps), **todo desenhado em código** num caderno:
papel pautado creme, traço de lápis que "ferve" a 12 quadros/s (cara de quadro a quadro), cores chapadas simples.
Aprovado pelo Paulo: "simples, dinâmico e fácil de absorver".

## Regras (o que o Paulo aprovou e o que ele reprovou)
1. **Tudo ilustrado.** Nada de foto real "que não diz nada com nada". Cada cena desenha exatamente o que a fala diz.
2. **Uma ideia por cena, corte a cada 2–5 s.** Nunca uma imagem parada mais de 5 s.
3. **Simples:** poucos elementos, grandes, centralizados, fundo limpo. Leitura em 1 segundo.
4. **Não repita na cena o texto que a legenda já mostra.** Se a cena precisa do texto (ex.: ano no calendário), esconda a
   legenda naquele trecho com `NOCAP.push([de, até])`. Rótulos curtos (nome de cidade num mapa, "!" de susto) podem.
5. **Professor simpático** (careca, óculos, gravata-borboleta) aparece só de vez em quando: na virada ("tem um detalhe"),
   no momento de pior/susto e na pergunta final. Funções: `prof(x, y, escala, {pose:'finger'|'point'|'shrug'|'worry', talk})`.
6. **Zona segura TikTok/Instagram** (tela lógica 360x640): conteúdo em x 25–300 e y 80–430. Nada importante em y<75,
   y>500 ou x>305 (botões laterais). Legenda palavra a palavra em y≈470, com marca-texto verde-limão na palavra falada e
   palavras-chave em vermelho (`KEY` no motor.js).
7. **Final com pergunta** e duas opções (SIM / NÃO) para comentar.
8. **Som:** trilha dark de piano (trilha.m4a) que abaixa sozinha quando há voz; efeitos sintetizados nos cortes e batidas:
   `whoosh` (todo corte, automático), `pop` (algo aparece), `rattle` (chocalho/cobra), `boom` (revelação pesada),
   `grow`/`shrink`, `tick` (contagem), `stamp` (carimbo), `scratch` (pintar/riscar), `page` (livro), `riser` (tensão).

## Peças prontas no motor.js
cenário: `sky(y, noite)`, `ground(y)`, `house`, `church`, `town`, `cajueiro`, `obelisk`, `mapa` + `pin` (Ceará),
personagens: `person(x,y,esc,{walk,sit,jump,pose:'down'|'up'|'talk'|'point',hat,beard,shock,mouth:'talk'})`, `donkey`, `prof`,
bicho: `snake(pontos, comprimento, {k})` com `wave`, `meander`, `coil`; textos: `txt`, `bubble`; ícones: `handIcon`;
câmera: `cam(zoom, cx, cy)`; animação: `ease`, `back` (pop com sobra), `cl`.
Assunto novo sem peça pronta: desenhe em cenas.js com `P` (polígono), `E` (elipse), `rect`, `L` (linha) no mesmo traço.

## Plano do exemplo (82 s)
| s | fala | cena |
|---|---|---|
| 0 | cobra gigante embaixo de uma cidade | cidade à noite em corte; câmera desce até a cobra enrolada (boom + chocalho) |
| 2.5 | cidade do Ceará | mapa do Ceará se desenha, pin "Cascavel", cobrinha embaixo |
| 4.9 | tem um detalhe | professor com o dedo erguido + balão "detalhe:" |
| 6.2 | toda vez que alguém fala o nome | pessoa grita "Cascavel!", ondas descem pro chão |
| 9.0 | ela fica maior | cobra cresce sob a cidade, setas ↑ |
| 10.7 | começa em 1694 | calendário girando até 1694 (legenda escondida) |
| 13.9 | Sítio Cascavel | sítio com cerca, casa, cajueiro e placa com desenho de cobra |
| 17.6 | Fortaleza e Aracati | mapa da costa, viajante + jumento andando na rota pontilhada |
| 22.3 | descansar sob cajueiros | cajueiro grande, viajantes sentam na sombra, "z z z" |
| 26.3 | relatos dos antigos moradores | velho barbudo contando, balão com o cajueiro e a cobra |
| 29.5 | ninho de cascavéis | raízes do cajueiro, ninho com várias cobras, viajante pula "!" |
| 33.1 | Paragem da Cascavel | placa do caminho com cobra; viajantes passando e apontando |
| 37.2 | mais bizarra | tela escura, dois olhos verdes se abrindo, tremor (riser → boom) |
| 40.5 | surgiu uma lenda | livro "LENDAS do Ceará" abre e a serpente se desenha |
| 44.8 | debaixo do monumento | obelisco de N. Sra. do Ó; câmera desce, cobra enrolada embaixo |
| 48.8 | sabe o pior? | professor preocupado |
| 50.0 | fala cascavel → cresce três palmos | pessoa fala, cobra cresce, 3 mãozinhas + "+3" |
| 54.4 | São Bento → diminui um | balão azul, cobra encolhe um pouco, uma mão some, "-1" |
| 59.5 | mudar o nome para São Bento | placa verde da cidade pintada por cima → SÃO BENTO |
| 65.7 | não adiantou | placa racha, cobra fura o chão, X vermelho (tremor) |
| 67.6 | anos ouvindo o nome | contador de anos 1700→hoje, balões "Cascavel!" pipocando, cobra crescendo |
| 73.3 | imagine o tamanho hoje | zoom-out: cidade minúscula em cima de uma cobra gigantesca |
| 76.2 | teria coragem de morar? | professor de ombros + cartões SIM / NÃO + "responde nos comentários" |
