# Modos de edição

Cada estilo de vídeo é um arquivo aqui. O código lê as regras do modo; nenhum estilo fica escrito no código.

| Modo | Comando (futuro) | Situação |
|---|---|---|
| `fut.json` | `/fut` | em uso: documentário de futebol estilo documentário de futebol |
| `institucional.json` | `/institucional` | a criar: vídeo explicativo com motion |
| `musica.json` | `/musica` | a criar: vídeos de música automatizados |

## Como criar um modo novo (ex.: institucional)

1. Copie `fut.json` para `institucional.json` e troque `"nome"` para `"institucional"`.
2. Ajuste as regras: `formato` (1920x1080, ou 1080x1920 para vertical), `enquadramento` (o que centralizar,
   zoom), e depois `graficos` e `som` quando essas etapas existirem.
3. Meça 3 ou 4 vídeos de referência desse estilo e monte o perfil:
   `node src/cli.ts perfil --nome institucional-v0 --saida perfis/institucional-v0.json <estilo.json>...`
   e aponte `"perfil_estilo"` para ele.
4. Crie o comando: copie `.claude/skills/fut/` (quando existir) para `.claude/skills/institucional/` e troque o
   nome do modo dentro do `SKILL.md`. O comando `/institucional` passa a existir no Claude Code.
5. Rode `npx vitest run`: o teste de modos confere que todo arquivo daqui é válido.

Todo comando aceita `--modo <nome>`. Sem `--modo`, usa `fut`.
