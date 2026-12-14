# Génère les icônes de l'app (public/icones) : python3 outils/icones.py BigShouldersDisplay-ExtraBold.ttf public/icones
import sys
from PIL import Image, ImageDraw, ImageFont
FONT = sys.argv[1]; OUT = sys.argv[2]
BG, INK, RED = (17,17,22), (244,241,234), (255,90,74)
def icone(size, zone):
    S = 1024
    im = Image.new('RGB', (S, S), BG); d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, int(760 * zone))
    l, t, r, b = d.textbbox((0, 0), 'M', font=f)
    w, h = r - l, b - t
    dot = int(120 * zone); gap = int(34 * zone)
    x = (S - (w + gap + dot)) / 2 - l; y = (S - h) / 2 - t + int(10*zone)
    d.text((x, y), 'M', font=f, fill=INK)
    bx = x + l + w + gap; by = y + t + h - dot
    d.ellipse([bx, by, bx + dot, by + dot], fill=RED)
    return im.resize((size, size), Image.LANCZOS)
for size, name, zone in [(180,'apple-touch-icon.png',1),(192,'icone-192.png',1),(512,'icone-512.png',1),(512,'icone-maskable-512.png',.78),(32,'favicon-32.png',1)]:
    icone(size, zone).save(f'{OUT}/{name}', optimize=True)
