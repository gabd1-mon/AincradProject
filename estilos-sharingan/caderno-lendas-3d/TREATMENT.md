# Caderno de Lendas 3D — TREATMENT (regras e receita do molde)

Vídeo vertical 1080x1920, 24 fps, renderizado no **Blender (EEVEE)**, tudo gerado em **código Python**: nada baixado, nenhum modelo pronto.
Referência visual: reel do Nozzy (ver REFERENCIA.md). Bonecos de DESENHO (cabeça branca de figurinha com rosto 2D) num MUNDO 3D REALISTA.
O exemplo nesta pasta é o vídeo "ET de Varginha" (75 s, 30 tomadas): copie a TÉCNICA, nunca o conteúdo.

## Arquivos
| Arquivo | O que é | Muda por vídeo? |
|---|---|---|
| `kit.py` | Peças prontas (bpy): boneco, expressões, poses, andar, ET, casa, vila, rua, capim, árvore, poste, OVNI, bandeira, placa, caminhão, jaula, caixa, base secreta, câmera, tremor, céu/clima | NÃO (só acrescente peça nova no fim, se faltar) |
| `cenas.py` | Uma função por tomada + lista `TOMADAS = [(t0, t1, função), ...]` | SIM (reescreva inteiro) |
| `texturas.py` | Imagens desenhadas em PIL (placa, calendário, jornal, bandeira) → `tex/` | SIM (troque pelos objetos com texto do assunto) |
| `trilha.json` | Música por clima: `secoes [[t0,t1,vibe]]`, `impactos [t]` (boom), `zumbido [[t0,t1]]` (som de OVNI/estranho) | SIM |
| `musica.py` | Compositor da trilha (vibes: misterio, revelacao, cidade, tensao, correria, maravilha, militar, conspiracao, emocao, final) | NÃO |
| `pos.py` | Legenda (1 palavra por vez, Arial Black branca, y≈70%) + whoosh nos cortes + impactos | NÃO |
| `build.sh` | Render de todas as tomadas (retoma de onde parou) → trilha → pós → mix → `final.mp4` | NÃO |

## Regras de direção (o que o Paulo aprovou)
1. **Corte a cada 1,2–3 s** (nunca mais de 4,5 s). Tomada começa na palavra que ela ilustra.
2. **A câmera nunca para**: em toda tomada ela empurra, recua, gira em volta (orbita) ou trilha de lado. Use `tremor()` (câmera na mão) nas tomadas de susto ou ação. "Soco" de zoom na palavra forte: troque a `lente` de 35→52 em 0,1 s.
3. **Uma imagem literal por frase.** Ano → calendário com o dia circulado; cidade → placa de estrada; "ficou conhecido" → jornal girando; "militares" → caminhão e soldados; "escondeu provas" → caixa TOP SECRET.
4. **Gancho:** o 1º quadro (t=0) já mostra o assunto GRANDE e em ação. Nada de tela vazia nem título. Confira o still em t=0,05.
5. **Expressão muda a cada frase**: `expressao(b, t, 'susto'|'medo'|'raiva'|'desconfiado'|'sarcastico'|'feliz'|'falando'|'neutro')`, sempre na palavra exata. `raiva` com `roxo=True` deixa a cabeça roxa. Susto = braços para cima com `pose(b, t, (0,150), (0,150))` + `tremer()`.
6. **Bonecos SEMPRE com braço visível** (o kit já abre os ombros para fora). Ninguém parado: `andar()`, `pose()` ou `respirar()`.
7. O monstro/criatura é o único elemento "real" (pele, brilho, olhos com luz). Pessoas = cabeça branca. Identidade pelo chapéu (`militar`, `palha`, `bone`, `capacete`) ou cabelo (`rabo`, `marias`, `longo`, `curto`) + `laco`.
8. **Clima conta a história:** `clima('dia')` no começo, `'tarde'` quando "a história fica estranha", `'noite'` para segredo, base militar e final.
9. **Final:** a pergunta ao espectador com o assunto espiando (ex.: ET atrás da placa da cidade) + impacto no `trilha.json`.
10. Nada escrito na cena repetindo a legenda. Texto 3D só para placas, carimbos e jornais.
11. A legenda fica em y≈1340–1440: deixe essa faixa sem rosto importante.

## Receita
1. `words.json` já vem com a fala. Planeje as tomadas pelas palavras faladas.
2. Edite `texturas.py` se precisar de objeto com texto e rode `python texturas.py tex`.
3. Escreva `cenas.py`: helpers de cenário (`terreno()`, `vila()`) + `def tN():` com câmera `camera(lente, fstop)` e keyframes `cam(c, t, pos, alvo)`, e `TOMADAS` no fim. O rodapé do arquivo exemplo (modos lista/still/anim) fica igual.
4. Confira com stills: `blender -b --factory-startup -P cenas.py -- 0 still stills/<t>.jpg <t>` (~10 s cada). Faça mosaico e olhe: câmera dentro de objeto, mato tapando o assunto, personagem cortado na borda, braço sumido, tela vazia.
5. Escreva `trilha.json` (seções = clima de cada parte, impactos nas palavras fortes).
6. Render: `sh build.sh` (~1 s por quadro; 75 s de vídeo ≈ 30–40 min no RTX 3050).

## Pitfalls
- Câmera a menos de ~2 m de um corpo com lente ≥ 50 fica DENTRO do braço/corpo (quadro todo marrom). Teste o still.
- O `capim(..., alt=(.7,1.4))` (mato alto) esconde personagens agachados: tire o mato na tomada em que o assunto precisa aparecer.
- Bonecos lado a lado a menos de 1,1 m: os braços se cruzam e parece que estão de mãos dadas. Deixe ≥1,1 m entre eles.
- **Interação = olhar para o objeto.** Quem abre, fecha, segura ou empurra algo usa `interage(boneco, objeto, t0, t1)`: o boneco vira para o objeto e estica os braços. O render avisa (`AVISO DE INTERACAO`) se alguém mexer em algo que está atrás dele. Boneco de costas para a câmera PODE, desde que não esteja mexendo em nada errado. Confira tudo com `blender -b -P cenas.py -- 0 conferir -`.
- Noite: o `clima('noite')` já vem claro o bastante para ver o ET. Não escureça mais.
- Objetos filhos de outro (soldado no caminhão) usam posição LOCAL do pai.
- Tempo é sempre absoluto do vídeo (s); `F(t)` converte para quadro.
