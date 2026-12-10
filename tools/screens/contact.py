"""contact.py DIR OUTDIR [per-row]: one contact sheet per group from settings_flows.py shots.

Files named <group>__<state>.png become OUTDIR/<group>.png: each state scaled to 300 px wide with
its name above it, up to [per-row] (default 6) per row, tall pages cut at 1600 px (marked).
"""
import os, sys, collections
from PIL import Image, ImageDraw, ImageFont

d, out = sys.argv[1], sys.argv[2]
per = int(sys.argv[3]) if len(sys.argv) > 3 else 6
os.makedirs(out, exist_ok=True)
groups = collections.OrderedDict()
for f in sorted(os.listdir(d)):
    if f.endswith(".png") and "__" in f:
        groups.setdefault(f.split("__")[0], []).append(f)
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 15)
except OSError:
    font = ImageFont.load_default()
TW, MAXH, PAD, LAB = 300, 1600, 16, 26
for g, files in groups.items():
    tiles = []
    for f in files:
        im = Image.open(os.path.join(d, f)).convert("RGB")
        im = im.resize((TW, int(im.height * TW / im.width)))
        cut = im.height > MAXH
        if cut: im = im.crop((0, 0, TW, MAXH))
        tiles.append((f.split("__")[1][:-4] + (" (cut)" if cut else ""), im))
    rows = [tiles[i:i + per] for i in range(0, len(tiles), per)]
    heights = [max(t[1].height for t in r) + LAB for r in rows]
    W = min(per, len(tiles)) * (TW + PAD) + PAD
    sheet = Image.new("RGB", (W, sum(heights) + PAD * (len(rows) + 1)), (236, 236, 240))
    dr = ImageDraw.Draw(sheet)
    y = PAD
    for r, h in zip(rows, heights):
        x = PAD
        for name, im in r:
            dr.text((x, y + 4), name, fill=(30, 30, 30), font=font)
            sheet.paste(im, (x, y + LAB))
            dr.rectangle((x - 1, y + LAB - 1, x + TW, y + LAB + im.height), outline=(180, 180, 186))
            x += TW + PAD
        y += h + PAD
    fn = os.path.join(out, f"{g}.png")
    sheet.save(fn)
    print(fn, sheet.size)
