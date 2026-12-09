"""Pixel diff of two screenshot folders (same file names). Usage: diff.py BEFORE AFTER [OUTDIR]

Prints, per file, the share of changed pixels and the bounding box of the change. With OUTDIR,
writes <name>_diff.png (changed pixels in red over a faded copy of AFTER) for every file that differs.
"""
import os, sys
from PIL import Image, ImageChops

before, after = sys.argv[1], sys.argv[2]
out = sys.argv[3] if len(sys.argv) > 3 else None
if out: os.makedirs(out, exist_ok=True)
same = 0
for name in sorted(os.listdir(before)):
    if not name.endswith(".png"): continue
    b_path, a_path = os.path.join(before, name), os.path.join(after, name)
    if not os.path.exists(a_path):
        print(f"MISSING  {name}"); continue
    a, b = Image.open(a_path).convert("RGB"), Image.open(b_path).convert("RGB")
    if a.size != b.size:
        print(f"SIZE     {name} {b.size} -> {a.size}"); continue
    box = ImageChops.difference(a, b).getbbox()
    if not box:
        same += 1; continue
    mask = ImageChops.difference(a, b).convert("L").point(lambda v: 255 if v > 8 else 0)
    changed = mask.histogram()[255] / (a.size[0] * a.size[1])
    print(f"DIFF     {name} {changed:.4%} changed, box {box}")
    if out:
        faded = Image.blend(a, Image.new("RGB", a.size, "white"), 0.7)
        faded.paste(Image.new("RGB", a.size, (230, 0, 0)), mask=mask)
        faded.save(os.path.join(out, name.replace(".png", "_diff.png")))
print(f"{same} identical")
