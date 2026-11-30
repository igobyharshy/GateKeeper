"""sheet.py DIR PAGE OUT [widths...]: the page at several widths side by side, scaled to fit."""
import sys
from PIL import Image
d, page, out = sys.argv[1:4]
widths = sys.argv[4:] or ['1280', '400']
ims = []
for w in widths:
    im = Image.open(f'{d}/{page}_{w}.png')
    target = {'1600': 640, '1280': 560, '1100': 500, '820': 420, '400': 300}[w]
    ims.append(im.resize((target, int(im.height * target / im.width))))
H = min(max(i.height for i in ims), 1900)
c = Image.new('RGB', (sum(i.width for i in ims) + 16 * len(ims), H), 'white')
x = 0
for i in ims:
    c.paste(i.crop((0, 0, i.width, min(H, i.height))), (x, 0)); x += i.width + 16
c.save(out); print(c.size, [i.height for i in ims])
