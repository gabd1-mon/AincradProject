"""Recorta o assunto (o jogador) de uma imagem: tira o fundo e grava PNG com transparência, já aparado.

uso: uv run --directory ajudantes-py python recortar.py <entrada.png> <saida.png> [--modelo birefnet-general-lite]
         [--caixa x,y,w,h]

Usa o rembg (licença MIT) com o modelo BiRefNet-lite (licença MIT). Os modelos ficam em U2NET_HOME.
--caixa (frações do quadro) recorta antes só a região do jogador escolhido (quando há vários na imagem).
Imprime na saída um JSON com o tamanho final e a fração da imagem que ficou (para conferir).
"""

import argparse
import json
import sys

from PIL import Image
from rembg import new_session, remove


def main() -> None:
    a = argparse.ArgumentParser()
    a.add_argument("entrada")
    a.add_argument("saida")
    a.add_argument("--modelo", default="birefnet-general-lite")
    a.add_argument("--caixa", default=None)
    o = a.parse_args()

    img = Image.open(o.entrada).convert("RGB")
    if o.caixa:
        x, y, w, h = (float(v) for v in o.caixa.split(","))
        W, H = img.size
        # um pouco de folga em volta da caixa, para não cortar braço nem cabelo
        x0, y0 = max(0, int((x - w * 0.15) * W)), max(0, int((y - h * 0.1) * H))
        x1, y1 = min(W, int((x + w * 1.15) * W)), min(H, int((y + h * 1.1) * H))
        img = img.crop((x0, y0, x1, y1))

    sessao = new_session(o.modelo)
    rec = remove(img, session=sessao, post_process_mask=True)
    caixa = rec.getbbox()
    if not caixa:
        print(json.dumps({"ok": False, "motivo": "nada recortado"}))
        sys.exit(2)
    rec = rec.crop(caixa)
    rec.save(o.saida)
    alfa = rec.getchannel("A")
    cheio = sum(1 for p in alfa.get_flattened_data() if p > 128) / (rec.width * rec.height)
    print(json.dumps({"ok": True, "largura": rec.width, "altura": rec.height, "preenchido": round(cheio, 3)}))


if __name__ == "__main__":
    main()
