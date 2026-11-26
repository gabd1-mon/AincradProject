#!/bin/bash
# Instala tudo o que o AINCRAD precisa no Mac. Antes de instalar, faz uma varredura do Mac (o que já tem e o que
# falta) e instala só o que falta, pelo Homebrew (se não tiver o Homebrew, instala ele também: o Mac pede a sua senha).
# Uso: clique duas vezes em "Abrir AINCRAD.command" (instala sozinho na primeira vez) ou, no Terminal: bash instalar.sh
# Pode rodar de novo quantas vezes quiser: o que já está instalado é pulado.
set -e
cd "$(dirname "$0")"
passo() { printf "\n\033[36m== %s\033[0m\n" "$1"; }
ok() { printf "  \033[32m[OK]\033[0m    %s\n" "$1"; }
falta() { printf "  \033[33m[FALTA]\033[0m %s\n" "$1"; }
aviso() { printf "  \033[33m[AVISO]\033[0m %s\n" "$1"; }
tem() { command -v "$1" >/dev/null 2>&1; }
versao_node() { tem node && node -v | sed -E 's/^v([0-9]+).*/\1/' || echo 0; }
carregar_brew() { for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)"; done; export PATH="$HOME/.local/bin:$PATH"; }
carregar_brew

passo "Varredura do seu Mac (o que já tem e o que falta)"
ok "macOS $(sw_vers -productVersion) ($(uname -m))"
livre=$(df -g . | awk 'NR==2 {print $4}')
if [ "${livre:-0}" -ge 10 ]; then ok "Espaço livre no disco: ${livre} GB"; else aviso "Só ${livre} GB livres: o AINCRAD precisa de uns 10 GB"; fi
if curl -fsI --max-time 15 https://nodejs.org/dist/index.json >/dev/null; then ok "Internet"; internet=1; else falta "Internet (preciso dela para baixar o que falta)"; internet=0; fi
precisa=()
tem brew && ok "Homebrew" || { falta "Homebrew (instalador de programas do Mac)"; precisa+=(brew); }
if [ "$(versao_node)" -ge 24 ]; then ok "Node.js $(node -v)"; else falta "Node.js 24 ou mais novo"; precisa+=(node); fi
for c in ffmpeg yt-dlp uv git; do tem "$c" && ok "$c" || { falta "$c"; precisa+=("$c"); }; done
tem claude && ok "Claude Code" || { falta "Claude Code (a IA do AINCRAD)"; precisa+=(claude); }
if [ ${#precisa[@]} -eq 0 ]; then printf "\n  \033[32mTudo o que o AINCRAD precisa já está no Mac.\033[0m\n"
elif [ "$internet" = 0 ]; then echo "Falta instalar programas e o Mac está sem internet. Conecte e rode de novo."; exit 1
else printf "\n  Vou instalar: %s\n" "${precisa[*]}"; fi

if ! tem brew; then
  passo "Homebrew (o Mac vai pedir a sua senha)"
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  carregar_brew
  tem brew || { echo "O Homebrew não ficou instalado. Rode de novo."; exit 1; }
fi
passo "Programas (Homebrew)"
[ "$(versao_node)" -ge 24 ] || brew install node || brew upgrade node || true
tem ffmpeg || brew install ffmpeg
tem yt-dlp || brew install yt-dlp
tem uv || brew install uv
tem git || brew install git || true
if [ "$(versao_node)" -lt 24 ]; then echo "Precisa do Node 24 ou mais novo (tem $(node -v 2>/dev/null))."; exit 1; fi
if ! tem claude; then
  passo "Claude Code (a IA do AINCRAD)"
  curl -fsSL https://claude.ai/install.sh | bash || aviso "Não consegui instalar o Claude Code sozinho: instale em https://claude.com/claude-code"
  carregar_brew
fi
for c in node npm ffmpeg ffprobe uv yt-dlp; do tem "$c" || { echo "$c não ficou disponível. Rode o instalador de novo."; exit 1; }; done

passo "Bibliotecas JavaScript (npm)"
if [ -f package-lock.json ]; then npm ci; else npm install; fi

passo "Navegador do Remotion (render dos gráficos)"
npx remotion browser ensure

passo "Modelos de detecção (YuNet + YOLOX)"
node scripts/baixar-modelos.ts

passo "Python: Whisper (transcrição) e rembg (recorte)"
UV_CACHE_DIR="$PWD/.cache/uv" uv sync --directory ajudantes-py

passo "Efeitos sonoros (feitos por código, sem direito autoral)"
ls graficos/public/sons/*.wav >/dev/null 2>&1 || node scripts/gerar-sons.ts

passo "Pastas e configuração (a IA é o Claude Code)"
mkdir -p projetos
[ -f sharingan.json ] || printf '{\n  "ia": "claude-code",\n  "projetos": "projetos"\n}\n' > sharingan.json

passo "Skills do Claude (análise de vídeo, roteiro, motion, Laestro...)"
if [ -d skills-claude ]; then
  mkdir -p "$HOME/.claude/skills"
  for s in skills-claude/*/; do cp -R "$s" "$HOME/.claude/skills/"; echo "  skill $(basename "$s")"; done
fi

passo "Conector AINCRAD no Claude Code"
if tem claude && [ -f mcp-sharingan/server/index.js ]; then
  claude mcp remove sharingan --scope user >/dev/null 2>&1 || true
  claude mcp add sharingan --scope user --env "SHARINGAN_WORKSPACE=$PWD/projetos" -- node "$PWD/mcp-sharingan/server/index.js" || aviso "Rode o instalador de novo depois de entrar no Claude Code para ligar o conector"
else
  aviso "Claude Code não encontrado: instale em https://claude.com/claude-code e rode este instalador de novo para ligar o conector."
fi

chmod +x "Abrir AINCRAD.command" 2>/dev/null || true
date > .instalado
printf "\n\033[32mPronto. Para abrir: clique duas vezes em 'Abrir AINCRAD.command'.\033[0m O modelo do Whisper (~1,6 GB) baixa sozinho na primeira transcrição.\n"
