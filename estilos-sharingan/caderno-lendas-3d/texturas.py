# Texturas desenhadas em codigo (PIL) para o molde 3D. uso: python texturas.py <pasta_saida>
import sys, os, math, calendar
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
FB = 'C:/Windows/Fonts/arialbd.ttf'; FS = 'C:/Windows/Fonts/georgiab.ttf'; FT = 'C:/Windows/Fonts/timesbd.ttf'
def font(f, s):
    try: return ImageFont.truetype(f, s)
    except Exception: return ImageFont.truetype(FB, s)
def grao(im, a=10):
    n = np.random.default_rng(1).normal(0, a, (im.height, im.width, 1))
    return Image.fromarray((np.asarray(im, float) + n).clip(0, 255).astype('uint8'))

# bandeira do Brasil 20x14
W, H = 2000, 1400
im = Image.new('RGB', (W, H), (0, 151, 57)); d = ImageDraw.Draw(im)
d.polygon([(170, H/2), (W/2, 170), (W-170, H/2), (W/2, H-170)], fill=(254, 221, 0))
r = 350; d.ellipse([W/2-r, H/2-r, W/2+r, H/2+r], fill=(1, 33, 105))
d.arc([W/2-r*2.1, H/2-r*.4, W/2+r*1.9, H/2+r*3.4], 228, 300, fill=(255, 255, 255), width=70)
for x, y in [(880, 820), (960, 900), (1080, 860), (1150, 760), (1010, 990), (900, 960), (1120, 980)]:
    d.ellipse([x-12, y-12, x+12, y+12], fill='white')
grao(im, 6).save(f'{OUT}/bandeira.png')

# placa verde de estrada "VARGINHA"
im = Image.new('RGB', (1600, 560), (0, 110, 60)); d = ImageDraw.Draw(im)
d.rounded_rectangle([18, 18, 1582, 542], 40, outline='white', width=16)
d.text((800, 230), 'VARGINHA', font=font(FB, 250), fill='white', anchor='mm')
d.text((800, 440), 'MINAS GERAIS', font=font(FB, 90), fill='white', anchor='mm')
grao(im, 5).save(f'{OUT}/placa.png')

# calendario janeiro 1996, dia 20 circulado
im = Image.new('RGB', (1000, 1200), (246, 242, 232)); d = ImageDraw.Draw(im)
d.rectangle([0, 0, 1000, 300], fill=(200, 45, 40))
d.text((500, 110), 'JANEIRO', font=font(FB, 120), fill='white', anchor='mm')
d.text((500, 235), '1996', font=font(FB, 110), fill='white', anchor='mm')
for i, s in enumerate('DSTQQSS'):
    d.text((90 + i*137, 360), s, font=font(FB, 50), fill=(200, 45, 40), anchor='mm')
for w, sem in enumerate(calendar.Calendar(6).monthdayscalendar(1996, 1)):
    for i, dia in enumerate(sem):
        if dia:
            x, y = 90 + i*137, 470 + w*140
            d.text((x, y), str(dia), font=font(FB, 66), fill=(40, 40, 40), anchor='mm')
            if dia == 20:
                for k in range(3): d.ellipse([x-62+k, y-58+k, x+62-k, y+58-k], outline=(220, 30, 30), width=9)
grao(im, 7).save(f'{OUT}/calendario.png')

# jornal
im = Image.new('RGB', (1200, 1500), (236, 230, 212)); d = ImageDraw.Draw(im)
d.text((600, 90), 'O DIÁRIO DE VARGINHA', font=font(FT, 92), fill=(25, 25, 25), anchor='mm')
d.line([(40, 160), (1160, 160)], fill=(25, 25, 25), width=6); d.text((600, 190), 'JANEIRO DE 1996', font=font(FT, 36), fill=(25, 25, 25), anchor='mm')
d.line([(40, 220), (1160, 220)], fill=(25, 25, 25), width=3)
d.multiline_text((600, 370), 'CRIATURA\nESTRANHA!', font=font(FB, 150), fill=(15, 15, 15), anchor='mm', align='center', spacing=10)
d.rectangle([60, 560, 640, 1000], fill=(70, 70, 70))
d.ellipse([280, 640, 420, 760], fill=(30, 30, 30)); d.ellipse([300, 670, 340, 720], fill=(160, 20, 20)); d.ellipse([360, 670, 400, 720], fill=(160, 20, 20))
d.rectangle([320, 750, 380, 940], fill=(30, 30, 30))
for y in range(570, 1440, 34):
    for x0, x1 in ((680, 1150),) if y < 1010 else ((60, 580), (640, 1150)):
        d.line([(x0, y), (x1 - (y*37) % 90, y)], fill=(110, 110, 110), width=12)
grao(im, 8).save(f'{OUT}/jornal.png')
print('ok')
