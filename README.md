# AINCRAD

Editor de vídeo com IA que roda no seu computador. Transforma lives (YouTube, Twitch, Kick) em cortes verticais e
longos prontos para postar, corta live **ao vivo** enquanto o streamer ainda joga, monta vídeos com narração, legenda
palavra por palavra, motions e música, e posta sozinho no YouTube. A IA é o seu Claude Code (Claude Pro).

Código aberto, licença MIT ([LICENSE](LICENSE)). Sem servidor externo: tudo fica no seu PC.

## Instalar e abrir

Windows: `Instalar AINCRAD.bat` (uma vez) e depois `Abrir AINCRAD.bat`.
Mac: `Abrir AINCRAD.command` (na primeira vez ele instala sozinho).

O instalador faz uma varredura do PC e instala só o que falta (Node 24, FFmpeg, yt-dlp, uv, Git, Claude Code), as
bibliotecas, os modelos e as skills. Precisa do Claude Code logado (`claude` no terminal, uma vez).

O painel abre em **http://localhost:4777**. Pela linha de comando:

```bash
node src/cli.ts plataforma 4777
```

Passo a passo de cada aba: [LEIA-ME.txt](LEIA-ME.txt).

## Abas do painel

- **Vídeos**: cria um vídeo (9:16, 16:9, 1:1, 4:5) a partir de narração e clipes, com briefing cena a cena antes do render.
- **Cortes**: cola o link de uma live (ou solta o arquivo) e a equipe de agentes acha os momentos, enquadra a câmera
  do streamer, dirige a edição e monta quantos cortes você pedir. Tem editor estilo Premiere e ajuste por texto.
- **Ao vivo**: grava a live em pedaços de 1 min, transcreve e corta os momentos enquanto ela acontece.
- **Moldes**: estilos de edição prontos ou criados a partir de um vídeo de referência.
- **Roteiro**: roteirista viral por molde (inclusive o estilo /laestro).
- **Uploads**: fila e agenda de postagem (YouTube pela sua conta Google).
- **IA**: escolhe o modelo de cada etapa.

## Comandos úteis

```bash
node src/cli.ts cortes <etapa> --projeto <pasta>      # etapas da aba Cortes pela linha de comando
node src/cli.ts aovivo --link <url> --nome <nome>     # agente ao vivo
node src/cli.ts transcrever <áudio> --projeto <pasta>
node src/cli.ts briefing --projeto <pasta>
node src/cli.ts montar --projeto <pasta>              # só depois do briefing aprovado
node src/cli.ts medir <vídeo>                         # mede o estilo de edição de uma referência
node src/cli.ts limpar --projeto <pasta> [--confirmar]
npx vitest run                                        # testes
```

## Pastas

- `src/cortes/`, `src/aovivo/`: cortes de live e o agente ao vivo
- `src/plataforma/`: o painel (servidor e páginas)
- `src/produzir/`, `src/plano/`, `src/montagem/`: da narração ao vídeo montado
- `src/fala/`, `src/enquadrar/`, `src/medir/`, `src/avaliar/`: transcrição, enquadramento, medidor de estilo e avaliador
- `src/uploads/`: postagem e agenda
- `graficos/`: peças em Remotion, sons e trilhas (sintetizados pelo próprio projeto)
- `moldes/`, `moldes-prontos/`, `moldes-roteiro/`: estilos de edição e de roteiro
- `ajudantes-py/`: Whisper (transcrição) e recorte de pessoa
- `.claude/skills/`: skills que o Claude usa dentro do AINCRAD
- `testes/`: testes com vídeos sintéticos gerados pelo FFmpeg

Use lives de quem libera cortes.
