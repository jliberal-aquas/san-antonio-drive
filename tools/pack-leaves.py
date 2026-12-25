"""Cuts the scanned leaves and blades of grass, each one upright in its own cell.

  python -I tools/pack-leaves.py <folder of the downloads> src/assets/scans
"""

import os
import sys

import numpy as np
from PIL import Image

source, target = sys.argv[1:3]
CELL = (160, 320)


def cut(name, columns, rows, turn):
    folder = os.path.join(source, name)
    color = Image.open(os.path.join(folder, f"{name}_1K-JPG_Color.jpg")).convert("RGB")
    mask = Image.open(os.path.join(folder, f"{name}_1K-JPG_Opacity.jpg")).convert("L")
    # The colour spreads under the edge, so that a small leaf never shows a pale rim.
    solid = np.asarray(mask) > 200
    pixels = np.asarray(color).copy()
    pixels[~solid] = pixels[solid].mean(0)
    whole = Image.fromarray(pixels)
    whole.putalpha(mask)
    for top, bottom in rows:
        for left, right in columns:
            piece = whole.crop((left - 6, top - 6, right + 6, bottom + 6)).rotate(turn, expand=True)
            box = piece.getbbox()
            piece = piece.crop(box)
            piece.thumbnail((CELL[0] - 8, CELL[1] - 8), Image.LANCZOS)
            yield piece


def sheet(name, pieces):
    pieces = list(pieces)
    image = Image.new("RGBA", (CELL[0] * len(pieces), CELL[1]))
    for i, piece in enumerate(pieces):
        # The stalk stands on the lower edge.
        image.paste(piece, (i * CELL[0] + (CELL[0] - piece.width) // 2, CELL[1] - 4 - piece.height))
    path = os.path.join(target, f"{name}.webp")
    image.save(path, quality=88, method=6)
    print(name, len(pieces), image.size, os.path.getsize(path) // 1024, "KB")


sheet("leaves-long", cut("LeafSet022", [(70, 291), (417, 604), (733, 928)], [(31, 475), (537, 987)], 0))
sheet("leaves-broad", cut("LeafSet023", [(15, 499), (528, 1017)], [(21, 330), (372, 658), (706, 997)], 90))
blades = [(38, 94), (153, 187), (211, 298), (348, 385), (423, 501), (553, 589), (646, 716), (747, 800), (835, 978)]
sheet("blades", cut("Foliage001", blades, [(59, 933)], 0))
