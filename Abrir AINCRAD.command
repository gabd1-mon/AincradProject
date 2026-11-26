#!/bin/bash
# Abre o painel do AINCRAD no navegador (deixe esta janela aberta enquanto usa).
# Antes de abrir, confere se o Mac tem tudo (Node, bibliotecas...); se faltar algo, roda o instalador sozinho.
cd "$(dirname "$0")"
for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)"; done
export PATH="$HOME/.local/bin:$PATH"
precisa=0
command -v node >/dev/null 2>&1 || precisa=1
[ "$precisa" = 0 ] && ! node -e "process.exit(+process.versions.node.split('.')[0]>=24?0:1)" && precisa=1
[ -d node_modules ] || precisa=1
[ -f .instalado ] || precisa=1
if [ "$precisa" = 1 ]; then
  echo "Primeira vez neste Mac: vou fazer a varredura e instalar o que falta. Pode demorar alguns minutos."
  bash instalar.sh || { echo; echo "A instalação não terminou. Leia a mensagem acima e abra de novo."; read -r -p "Enter para fechar"; exit 1; }
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)"; done
fi
(sleep 2; open http://localhost:4777) &
node src/cli.ts plataforma 4777
