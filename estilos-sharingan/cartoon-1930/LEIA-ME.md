# Referência do estilo «Cartoon 1930»

Projeto que gerou a prévia deste estilo na aba Moldes. Serve de **modelo**: copie para uma pasta nova
(`ESTILOS/estilos.py novo cartoon-1930 <nome>`), troque a narração e o conteúdo e renderize (`ESTILOS/estilos.py rodar <pasta>`).

- Narração: `narracao.mp3` nesta pasta (a sua voz/TTS). Transcrição com tempo por palavra: `ESTILOS/estilos.py transcrever <pasta>`
  (gera `transcricao.json`, que o `tools/make_subs.py` transforma em legenda).
- Fotos, prints, voz (`narracao.mp3`) e @ deste exemplo são do autor da demonstração: no vídeo do cliente troque pelos dele.
- `TREATMENT.md` (quando existe) explica o plano cena a cena do exemplo. O roteiro do seu vídeo é outro: copie só a técnica.
- Motor: **lemo**. Biblioteca Lemo-Opuscar em `ESTILOS/motores/lemo-opuscar` (guias `AGENTS.md`, `DIRECTOR.md`, `TECHNIQUE.md`, `styles/<slug>/STYLE.md`). Não edite `core/` nem `styles/`.
