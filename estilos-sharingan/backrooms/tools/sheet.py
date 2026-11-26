"""Folha de contato dos stills: python tools/sheet.py <saida.jpg> [cols] [w] — pega stills/*.jpg em ordem de tempo"""
import glob, os, re, sys
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1]; cols = int(sys.argv[2]) if len(sys.argv) > 2 else 6; w = int(sys.argv[3]) if len(sys.argv) > 3 else 360
fs = sorted(glob.glob(os.path.join(HERE, 'stills', '*.jpg')), key=lambda p: float(re.findall(r'_([\d.]+)\.jpg$', p)[0]))
im0 = Image.open(fs[0]); h = w * im0.height // im0.width; rows = (len(fs) + cols - 1) // cols
S = Image.new('RGB', (cols * w, rows * (h + 22)), (20, 20, 20)); d = ImageDraw.Draw(S)
for i, f in enumerate(fs):
    x, y = (i % cols) * w, (i // cols) * (h + 22)
    S.paste(Image.open(f).resize((w, h)), (x, y + 22)); d.text((x + 6, y + 5), os.path.basename(f), fill=(230, 230, 230))
S.save(out, quality=88); print(out, S.size, len(fs))
