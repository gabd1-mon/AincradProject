---
name: analise-estilo
description: Mede o estilo de edição de um vídeo de referência (ritmo de corte, mudanças na tela, borda preta, vinheta, cor, volume) com o medidor do SHARINGAN e compara com um perfil de canal (ex. fut-v0). Use quando pedirem para analisar, medir ou estudar uma referência de edição, comparar um vídeo com o estilo de uma referência, ou montar/atualizar um perfil de estilo.
---

# Análise de estilo (SHARINGAN, Etapa 1)

Você mede como um vídeo foi editado e diz, com número e prova, o quanto ele se parece com um perfil.
Fala com a pessoa em português simples, frases curtas, sem colar JSON nem comando.

## Comandos (rodar na raiz do projeto, `D:\CLAUDE EDITAR SOZIN`)

- Medir um vídeo: `node src/cli.ts medir '<vídeo>' --saida 'resultados/medidas/<nome-curto>'`
  Leva uns 2 a 4 s por minuto de vídeo em 480p. Gera `estilo.json`, `estilo.md`, `eventos.csv` e `folhas/`.
- Montar perfil: `node src/cli.ts perfil --nome <nome> --saida perfis/<nome>.json <estilo.json>...`
- Comparar: `node src/cli.ts comparar <estilo.json> perfis/fut-v0.json`
- Reavaliar todas as referências: `node scripts/avaliar-refs.ts` (escreve `resultados/etapa1-avaliacao.md`)
- Testes: `npx vitest run`

Baixar referência (só para estudo local, 480p basta):
`yt-dlp -f "bv*[height<=480]+ba/b[height<=480]" --merge-output-format mp4 -o "REFS/youtube/%(channel)s - %(id)s.%(ext)s" <link>`

## Regras

1. **Olhe antes de afirmar.** Abra `folhas/folha_01.jpg` e `folhas/cortes_01.jpg` antes de falar dos números.
   Número que não bate com a imagem: confie na imagem e diga que corrigiu olhando.
2. **Grau de cada achado:** MEDIDO (saiu da ferramenta), OLHADO (visto na folha), NÃO SEI (a ferramenta não
   mede). Hoje NÃO SEI: legenda, texto escrito, música x efeitos, estrutura da narração.
3. **Cortes por minuto sozinho engana.** Vídeo com muito motion graphics troca a tela sem corte seco. Olhe
   também `trocas_por_min` e a folha.
4. **Borda preta** conta só faixa preta de verdade (pilar, tarja, janela, um lado). Print flutuando em fundo
   escuro (`flutuante`) e texto em fundo preto (`fundo_escuro`) são design, não borda.
5. **Nunca diga que o agente "aprendeu" um estilo** sem a comparação com o perfil e o teste deixa-um-fora.
6. Medida é estudo de estilo. Fala, marca, música e imagens da referência não vão para o vídeo novo.
7. Não meça nem ensine técnicas para o vídeo escapar de detecção de direitos autorais.

## Como contar para a pessoa

4 a 6 frases: de quanto em quanto tempo corta, quanto a tela troca sem corte, se tem borda preta, vinheta e
cor, volume, e o quanto ficou perto do perfil (distância média: 0 = igual; abaixo de 1 = perto).
