# SHARINGAN para Claude Desktop — Alpha 0.1

> Protótipo funcional para testar o fluxo. Ainda não é o produto completo prometido.

## O que esta alpha faz

- Analisa um vídeo local com FFmpeg/FFprobe: duração, dimensões, mudanças de cena, silêncios e até 8 quadros-chave.
- Entrega quadros-chave ao Claude para ele descrever o estilo de referência.
- Salva perfis de estilo em JSON para reutilização.
- Cria um briefing pendente com cortes da timeline.
- Só libera renderização depois que o usuário digitar exatamente `APROVAR`.
- Renderiza MP4 vertical 1080×1920 por código, localmente, preservando áudio da fonte ou usando um arquivo de áudio separado.
- Limita acesso a arquivos à pasta de trabalho configurada.

## O que ainda NÃO faz

Esta alpha não reproduz automaticamente toda a identidade visual: legendas animadas, zooms, transições elaboradas, motion graphics, color grading, sound design detalhado e múltiplos arquivos de vídeo na mesma timeline ainda não são aplicados pelo renderizador. Claude pode descrevê-los no perfil e briefing; o motor desta versão executa os cortes, enquadramento vertical e áudio. Não afirma aprender um modelo: salva perfis estruturados e correções do usuário.

## Instalação no Claude

1. Abra **Claude Desktop** no Windows. O pacote funciona no app desktop, não no Claude.ai aberto no navegador.
2. Confirme que `ffmpeg` e `ffprobe` funcionam no terminal (`ffmpeg -version`, `ffprobe -version`).
3. No Claude Desktop, abra **Settings → Extensions → Advanced settings → Install Extension…** e selecione `SHARINGAN-Claude-Alpha.mcpb`.
4. Escolha a pasta de trabalho — por exemplo, `Documentos/SHARINGAN` — e confirme a instalação.
5. Coloque nessa pasta a referência, os clipes, o roteiro e o áudio. O servidor só pode acessar arquivos dentro dela.
6. Se a extensão não aparecer, reinicie o Claude Desktop e confira **Settings → Extensions**.

O `.mcpb` é um pacote ZIP de extensão instalado pelo Claude Desktop. `SHARINGAN-Claude-Source.zip` contém os arquivos-fonte editáveis e não é o instalador.

## Primeiro teste recomendado: referência de 38 segundos

1. Copie a referência de 38 s para a pasta SHARINGAN.
2. No Claude, peça: **“Analise o estilo desta referência com SHARINGAN. Use inspect_video no arquivo `referencia-38s.mp4`; depois descreva as mudanças de estilo por trecho, sem inventar detalhes.”**
3. Peça para salvar o perfil com `save_style`, incluindo ritmo, cortes, tratamento de silêncios, legendas, som, cores, identidade visual e momentos de mudança.
4. Envie um clipe próprio e, se quiser, roteiro e áudio. Peça um briefing com cortes precisos e revise o arquivo de briefing.
5. Só depois de conferir tudo, digite `APROVAR`. A aprovação do briefing não inicia o render; depois peça explicitamente para renderizar.
6. O resultado fica em `projects/<id>/SHARINGAN-output.mp4` dentro da pasta de trabalho.

## Ferramentas disponíveis

- `inspect_video(video_path)` — análise local + imagens de amostra.
- `save_style(name, reference_path, profile)` — persiste o estilo.
- `list_styles()` — lista estilos disponíveis.
- `create_briefing(...)` — gera briefing pendente, sem renderizar.
- `approve_briefing(project_id, confirmation)` — exige exatamente `APROVAR`.
- `render_video(project_id)` — exige estado aprovado e chama FFmpeg local.

## Privacidade e segurança

- O processamento de vídeo e renderização são locais; Claude recebe os quadros amostrados que a ferramenta devolve e o texto do briefing. O modelo/host pode processar esse conteúdo conforme as configurações da conta do usuário.
- O servidor restringe caminhos à pasta SHARINGAN escolhida.
- Não substitui arquivos de origem. Renderiza um novo `SHARINGAN-output.mp4` no projeto.
- O servidor precisa dos direitos/permissões locais da conta do Windows para ler a pasta de trabalho.
- Revise o código aberto antes de instalar; uma extensão MCP local executa código no computador.

## Desenvolver e validar

Requisitos: Node.js 18+ e FFmpeg/FFprobe no PATH.

```sh
node --check server/index.js
node tests/smoke.js
```

Para recriar o pacote instalável, rode `npx -y @anthropic-ai/mcpb pack` na pasta do projeto. A pasta `dist/` recebe o `.mcpb`.

## Licença

MIT. Este protótipo não é afiliado à Anthropic, Claude, Naruto ou qualquer titular de marcas citadas. O nome SHARINGAN é provisório e deve passar por análise de disponibilidade antes de lançamento comercial.
