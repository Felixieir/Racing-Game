"""Combines screenshots into one contact sheet: tile.py out.png columns a.png b.png ..."""
import sys

from PIL import Image

out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
images = [Image.open(f).convert('RGB') for f in files]
w, h = images[0].size
rows = (len(images) + cols - 1) // cols
sheet = Image.new('RGB', (w * cols, h * rows))
for i, im in enumerate(images):
    sheet.paste(im.resize((w, h)), ((i % cols) * w, (i // cols) * h))
sheet.save(out)
