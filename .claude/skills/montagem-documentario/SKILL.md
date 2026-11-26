---
name: montagem-documentario
description: Planeja a edição de um documentário de futebol 16:9 a partir do áudio da narração e de uma pasta de clipes autorizados (SHARINGAN, modo fut). Transcreve, cataloga os clipes, monta o plano de cenas no estilo documentário de futebol e entrega um BRIEFING para aprovação antes de qualquer render. Use quando a pessoa mandar uma narração/áudio para editar, pedir um vídeo de futebol, um documentário, uma intro, ou falar em /fut.
---

# Montagem de documentário (plano de cenas + briefing)

A pessoa manda o áudio da narração já pronto e os clipes. Ela não quer voz gerada: **a função é editar**.
Fale em português simples, frases curtas, sem colar JSON nem comando.

## Regra fixa: briefing antes de qualquer vídeo

Nunca renderize nem mande vídeo editado sem antes mostrar o **briefing** (cena a cena: tempo, narração, o que
aparece, entrada/som, por quê) e receber o ok. Pedido de mudança vem pelo número da cena.

## Passo a passo (na raiz do projeto, `D:\CLAUDE EDITAR SOZIN`)

Pasta do projeto: `projetos/<nome-curto>/`. Coloque o áudio dentro dela.

1. **Transcrever**: `node src/cli.ts transcrever 'projetos/X/narracao.m4a' --projeto projetos/X --prompt 'nomes difíceis'`
   Roda na placa de vídeo (~8 s para 45 s de áudio). Leia `fala.md`: nome de jogador ou número errado? Rode de
   novo com `--prompt` ou corrija no plano (ex.: a transcrição ouviu "2.900 e oito", a narração diz "2.908").
   **Decupar** (tirar as pausas): `node src/cli.ts decupar --projeto projetos/X`. Nome errado vai em
   `projetos/X/correcoes.json` ({"Amal": "Yamal"}) antes de decupar. O plano passa a seguir a narração sem pausas.
   **Tomada repetida, frase errada, teste de microfone** são decisão do editor lendo `fala.md`: anote em
   `projetos/X/edl.json` ({"cortes": [{"de": 48.88, "ate": 58.18, "motivo": "tomada repetida"}]}, tempo do áudio
   original, use os tempos das palavras em `transcricao.json`). Regra: fica a última tomada limpa. Número ou ano
   falado errado que dá para tirar sem quebrar a frase: corte também e avise no briefing. Depois de decupar,
   transcreva um pedaço do `narracao_decupada.wav` para conferir as emendas (Claude não ouve).
   Narração em várias partes: junte em ordem num wav só antes de transcrever (ffmpeg concat).
2. **Clipes**: se a pessoa pedir que você busque, use `yt-dlp "ytsearch6:<busca>"` e prefira canais oficiais
   (FIFA, UEFA, clubes); baixe em 1080p para `projetos/X/clipes` com `--print-to-file ... fontes.tsv` (lista de
   fontes obrigatória, para a pessoa conferir com as licenças).
   **Catalogar os clipes**: `node src/cli.ts catalogar '<pasta dos clipes>' --projeto projetos/X`
   Depois **olhe cada folha** em `projetos/X/folhas-clipes/<clipe>/folha_01.jpg` e escreva no `catalogo.json`
   a `descricao` (começa com o assunto curto antes dos dois-pontos, ex.: "Japão: ...") e as `etiquetas`
   (quem e o que aparece). Plano importante pode ganhar `descricao` própria. Avise texto já gravado no clipe
   (letreiro de outro canal): não usar esse trecho.
3. **Rascunho**: `node src/cli.ts rascunho --projeto projetos/X` (corta no ritmo do perfil, sempre no começo de
   palavra). É ponto de partida: escolhe imagem por palavra e erra o assunto com frequência.
4. **Revisar como editor** (o trabalho de verdade): reescreva `cenas.json` com as cenas começando no início de
   uma palavra (use os tempos de `transcricao.json`). Estilo de referência medido na Etapa 1:
   - imagem troca a cada ~2 s (1,8 a 2,2 s típico); nada parado mais de 8 s;
   - **regra da pessoa: nenhuma imagem de clipe passa de 3 s seguidos** (`max_plano_clipe_s` no modo; o
     validador dá erro). Fala longa: picote (outro plano, outro clipe ou outro trecho do mesmo clipe). É ritmo
     de edição, não truque: nada de distorção ou filtro para esconder do Content ID;
   - abre com pergunta/frase **digitada em vermelho no preto** (`maquina_de_escrever`);
   - número que é argumento vira texto digitado ou `numero_grande`; placar citado vira `placar`;
   - a frase de efeito do fim de bloco também pode ser digitada;
   - imagem tem que ser do assunto da fala; sem imagem certa, **diga que falta** (nota + motivo "FALTA") em vez
     de pôr qualquer uma;
   - vídeo em pé entra com fundo desfocado (automático no modo fut).
   Peças gráficas e os campos de cada uma (`graficos/DESIGN.md` tem o porquê):
   - `maquina_de_escrever` {texto} · `numero_grande` {numero, legenda?, cor?: branco|amarelo|vermelho} ·
     `nome_gigante` {nome} · `quadro_vermelho` {legenda?} + `fundo` · `print_materia` {titulo, veiculo?,
     destaque?} · `placar` {time_a, gols_a, time_b, gols_b, competicao?} · `ranking` {titulo, itens[{nome,
     valor}] até 8, destaque?} · `trofeus` {titulo?, itens[] até 5} · `foto` {legenda?} + `fundo` ·
     `recorte` {titulo?, texto?, lado?, quadro_s?} + `fundo` (jogador sem fundo; a montagem recorta sozinha) ·
     `palavra_impacto` {palavra, cor?, apoio?} · `mapa` {lugar, lat, lon, pais? (ESP, BRA…), legenda?} ·
     `lado_a_lado` {esquerda, direita, nome_esquerda?, nome_direita?, foco_x?} + `fundo` (bom × ruim, tela
     dividida) · `ilustracao` {cena: joelho | proporcao {total, destaque} | esporte {esporte: tenis|golfe|polo|
     basquete|beisebol|futebol} | esportes {itens?}, titulo?} (pictograma animado que ILUSTRA a fala; som `plops`
     combina com `esportes`).
   - `recorte` agora sai em pôster (palavra gigante atrás, clones, sem contorno branco; `estilo: "classico"` volta
     ao antigo). `recortar: true` + `caixa` + `quadro_s` recorta o jogador em qualquer peça. **Só recorte de close
     nítido**; gravação ruim ou plano aberto = ilustração/boneco, nunca recorte.
   - Por cima da cena de clipe: `destaque` {x?, y?, r?, legenda?} (círculo no jogador; olhe o quadro e acerte x/y),
     `cor` (frio | quente | pb | duotone) e transições novas `luz` e `zoomblur`. Use para contar a emoção:
     frio no suspense, pb/duotone na queda, quente na lembrança; recorte e palavra de impacto nas revelações.
     Exemplo de tudo junto: `projetos/demo-motions/cenas.json`.
     `fundo` (clipe atrás) serve em número grande, nome gigante, quadro, placar, troféus e foto (obrigatório).
   - Palavra-chave animada por cima do clipe: `texto_na_tela` na cena ("PALAVRA|complemento"). A pessoa adora:
     use muito (número, nome, frase curta), mais taças (`trofeus`) quando fala de títulos e `foto` para ilustrar.
   - Ver uma peça antes: `node src/cli.ts grafico <peça> --dados '{...}' --quadro 60 --saida x.png`.
   - O estilo é do nosso canal e evolui: uma melhoria por vídeo, testada (DESIGN.md, seção 10).
5. **Validar**: `node src/cli.ts validar --projeto projetos/X` até 0 erro (buraco, palavra cortada, clipe curto,
   gráfico fora do modo, campo de gráfico faltando). Texto de gráfico que não cabe na tela vira aviso. Avisos de estilo: corrija ou explique.
6. **Briefing**: `node src/cli.ts briefing --projeto projetos/X` gera `briefing.md`. Mostre à pessoa um resumo
   (duração, nº de cenas, ritmo, o que falta de material) e a tabela cena a cena. **Espere o ok.**
   Antes do briefing, **confira cada trecho com o olho** (um quadro por cena): é aí que se pega imagem errada.
   **Peças para desenhar (só Remotion, desde 28/10/2026)**: toda imagem que os clipes não têm (cenário, objeto,
   clima, conceito, fundo de motion) é desenhada em código no Remotion (SVG, CSS, shader, Three.js), em
   `graficos/`. Não use Google Flow, OpenArt nem gerador de imagem por IA. O briefing termina com a seção "Peças
   para desenhar", uma por cena:
   - **Cena**: id e tempo (ex.: C07, 0:42) e para que serve (fundo de nome gigante, cenário, transição).
   - **O que mostra e como se move**, em uma ou duas linhas, para a pessoa conferir.
   Faça cada peça no ciclo render → folha de miniaturas → nota → corrigir os 3 piores, até ≥ 8 (exemplo:
   `graficos/teste-sharingan/Sharingan.tsx`). Rosto ou corpo realista fica ruim em código: use símbolo ou
   silhueta. Regras: nunca rosto de jogador real, escudo de clube, marca ou cena falsa de fato real (jogador e jogo
   vêm dos clipes oficiais).
   **Trilha de fundo**: no `cenas.json`, `"trilha": [{"de_s": 0, "clima": "informativo"}, {"de_s": 95.2, "clima":
   "emocional"}]` (climas: informativo, emocional, epico, suspense; troca no começo de uma frase, cruza em 2 s).
   **Emoção é obrigatória** (pedido da pessoa: reter do começo ao fim): cada trecho pode ter `nivel_db` (+4 a +8
   no clímax/revelação, −12 a −20 para a voz ficar sozinha na frase mais dura) e `subida_s` (6 a 10 = crescendo
   de suspense até a revelação). Efeitos `subida` (riser, estoura no corte) e `coracao` (suspense). Roteiro de
   emoção em `resultados/licoes-yamal-2024.md`; nunca o mesmo clima por mais de ~60 s. Só trilha
   com licença clara: as nossas são sintetizadas (`node scripts/gerar-trilhas.ts`, graficos/public/trilhas).
   A montagem põe a trilha ~22 dB abaixo da voz e abaixa mais sob a fala; a conferência reprova abaixo de 18 dB.
7. **Montar** (só com o briefing aprovado): `node src/cli.ts montar --projeto projetos/X` (`--previa` = metade da
   resolução). Enquadra cada trecho, junta tudo no Remotion, nivela a voz em -16 LUFS, leva o final a -14 LUFS e
   confere (duração, borda, volume, ritmo). Depois olhe a folha de quadros a cada 0,5 s e meça o ponto mais alto do
   áudio antes de entregar. Entregue com uma nota curta: onde está, o que foi feito, o que falta.
8. **Avaliar**: `node src/cli.ts avaliar --projeto projetos/X` dá a nota de cada parte (técnica, ritmo, visual,
   narração, imagem × fala, enquadramento, dinâmica) contra o perfil do canal (sem o próprio vídeo) e o perfil de
   referência, e grava no histórico. Portão técnico reprovado = não entregar. Use as "sugestões para o próximo
   vídeo" como a melhoria da vez (uma por vídeo, DESIGN.md seção 10).
9. **Aprovação da pessoa**: só quando ela disser que aprovou, rode `node src/cli.ts aprovar --projeto projetos/X
   --nota "o que ela disse"`. O vídeo entra em `perfis/canal-fut.json`, a régua do nosso canal. Com 3 ou mais
   vídeos aprovados, o perfil do canal passa a ser o alvo principal do ritmo.
10. **Limpar** (fim de cada projeto, pedido da pessoa): ofereça o `/clean` (skill `clean`). Lista os vídeos e imagens
   baixados/gerados, pede o ok e apaga; o vídeo final, a narração, o plano e o fontes.tsv ficam.

## Lições do vídeo do Yamal (ler antes de planejar)

`resultados/licoes-yamal-2024.md` tem os 14 erros e as regras. As principais:
- Ler a transcrição inteira antes de buscar clipes (o título pode enganar); procurar palavra repetida colada
  depois da decupagem; número/ano errado do narrador sai no `edl.json`.
- Close curto do jogador: escolher pelo `planos` do catálogo (plano ≥ cena) ou usar `foto` (1º quadro).
- **Jogador citado = vídeo DAQUELE jogador fazendo O QUE a fala diz** (regra da pessoa). "A paradinha do Neymar"
  = clipe do Neymar batendo pênalti com paradinha; nunca outro jogador (Jorginho), nunca plano genérico.
  - Busca de clipe sempre "<jogador> <ação>" (ex.: `ytsearch6:Neymar paradinha pênalti`), canal oficial primeiro.
  - No catálogo, as etiquetas levam o nome do jogador (com maiúscula) e a ação ("Neymar", "paradinha").
  - O `validar` dá ERRO quando a fala cita um nome das etiquetas e o clipe da cena não tem esse nome.
  - Sem imagem do jogador: nome gigante sem fundo ou texto, e avisar no briefing o que faltou.
- Texto gravado de outra produção = trocar o trecho.
- Baixar biblioteca grande antes de planejar (compilações oficiais, bastidores, entrevistas) e listar o que falta.
- Marcar `logos` de todos os clipes antes do 1º render (mudar depois refaz tudo); não renderizar enquanto cataloga.
- Gerador de cenas reutilizável: `projetos/yamal-2024/gerador-cenas.mjs` (lista compacta → cenas.json).
- Teste dos canhotos (erros 15–18): sujeito da frase = pessoa/nacionalidade certa na tela ("brasileiros" =
  brasileiro); ilustrar literalmente ("canhota do Messi" = Messi chutando de esquerda / zoom na perna);
  entrevista fica como entrevista; motion que representa a fala em todo bloco.

## Retenção (ler antes de planejar)

`resultados/estudo-referencias-retencao.md` e `resultados/estudo-gabriel-saab.md`. Resumo:
- Cada bloco de 60–90 s tem arco: dificuldade → virada → desfecho; nunca 2 min no mesmo tom.
- Promessa clara no começo ("você vai ver…"), capítulos com contexto (ano, estádio, minuto), o melhor no fim.
- Imagem literal da fala; menos texto em fundo preto, mais detalhe (zoom no pé/rosto) e tela dentro da tela.
- Som em 3 camadas: ambiente, ação, emoção (só sintetizado ou com licença clara).
- **Abertura fria** (10–15 s com o momento mais forte ou entrevista do protagonista): NÃO é padrão. Ofereça no
  briefing como opção; só use se a pessoa pedir.

## Direitos autorais (regra fixa)

A pessoa tem autorização da FIFA para imagens comerciais: pode usar vídeos do YouTube (anotar todos no
`fontes.tsv`). Sempre, como no primeiro commit: logos de emissora borradas/tapadas (`logos` no catálogo), zoom
na face dos jogadores (rosto centrado), nenhuma imagem de clipe passa de 3 s seguidos, coisas na tela
(palavra-chave, número, nome, placar, motions). Trilha e efeitos só nossos (sintetizados) ou com licença clara,
nunca música comercial.

## Limites honestos

- A escolha automática de clipe por palavra é fraca; a revisão do passo 4 é obrigatória.
- Número falado por extenso pode sair partido na transcrição: confira sempre.
- Estilo e fundo desfocado não protegem de reivindicação de direitos; quem protege é a licença (liberação no
  Content ID pelos detentores).
