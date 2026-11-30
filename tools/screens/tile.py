"""tile.py IN OUT [css_width] : cuts a tall screenshot into columns side by side."""
import sys
from PIL import Image
im = Image.open(sys.argv[1]); out = sys.argv[2]
cw = int(sys.argv[3]) if len(sys.argv) > 3 else 400
scale = cw / im.width
im = im.resize((cw, int(im.height * scale)))
colh = 1100
n = (im.height + colh - 1) // colh
c = Image.new('RGB', (n * (cw + 16), min(colh, im.height)), 'white')
for i in range(n):
    c.paste(im.crop((0, i * colh, cw, min((i + 1) * colh, im.height))), (i * (cw + 16), 0))
c.save(out)
print(c.size)
