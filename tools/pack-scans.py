"""Turns scanned surfaces into the two pictures that the game reads for each one.

  python -I tools/pack-scans.py <folder of the downloads> src/assets/scans

<name>-color.webp keeps the colour, and <name>-detail.webp the slopes (red, green) and
the roughness (blue). The colour gets the mean that the game expects, because every wall
multiplies it by its own paint. Sources and licences: docs/research/scans.md.
"""

import os
import sys

import numpy as np
from PIL import Image

SIDE = 2048
source, target = sys.argv[1:3]
os.makedirs(target, exist_ok=True)
rng = np.random.default_rng(5)


def read(folder, name, side=None):
    image = Image.open(os.path.join(source, folder, name)).convert("RGB")
    if side:
        image = image.resize(side, Image.LANCZOS)
    return np.asarray(image, np.float32) / 255


def haven(name):
    """Poly Haven: occlusion, roughness and metal share a picture."""
    arm = read(name, f"{name}_arm_2k.jpg")
    color = read(name, f"{name}_diff_2k.jpg")
    return color, read(name, f"{name}_nor_gl_2k.jpg"), arm[..., 1], arm[..., 0]


def ambient(name, size):
    file = f"{name}_{size}-JPG_{{}}.jpg"
    color = read(name, file.format("Color"))
    path = os.path.join(source, name, file.format("AmbientOcclusion"))
    shade = read(name, file.format("AmbientOcclusion"))[..., 0] if os.path.exists(path) else np.ones(color.shape[:2], np.float32)
    return color, read(name, file.format("NormalGL")), read(name, file.format("Roughness"))[..., 0], shade


def tiled(parts, down, across):
    return tuple(np.tile(part, (down, across) + (1,) * (part.ndim - 2)) for part in parts)


def soft(cells, seed):
    """Noise from 0 to 1 that repeats at the edges."""
    grid = np.random.default_rng(seed).random((cells, cells), np.float32)
    grid = np.pad(grid, 2, mode="wrap")
    step = SIDE // cells
    image = Image.fromarray(grid).resize(((cells + 4) * step,) * 2, Image.BICUBIC)
    return np.asarray(image)[2 * step : 2 * step + SIDE, 2 * step : 2 * step + SIDE]


def even(color, share):
    """Take away part of the large stains: the game paints its own, which never repeat."""
    small = Image.fromarray((np.clip(color, 0, 1) * 255).astype(np.uint8)).resize((8, 8), Image.BOX)
    grid = np.pad(np.asarray(small, np.float32) / 255, ((2, 2), (2, 2), (0, 0)), mode="wrap")
    h, w = color.shape[:2]
    big = np.stack([
        np.asarray(Image.fromarray(grid[..., k]).resize((w * 12 // 8, h * 12 // 8), Image.BICUBIC))
        for k in range(3)], -1)
    big = big[h // 4 : h // 4 + h, w // 4 : w // 4 + w]
    return color * (1 + (color.mean((0, 1)) / np.maximum(big, 0.02) - 1) * share)


def save(name, parts, mean, contrast=1.0, flat=0.6, rough=None, shade=0.7):
    color, normal, roughness, occlusion = parts
    color = even(color, flat) * (1 - shade + shade * occlusion[..., None])
    want = np.array([int(mean[i : i + 2], 16) for i in (0, 2, 4)], np.float32) / 255
    own = color.mean((0, 1))
    color = want * np.maximum(color / own, 0.02) ** contrast
    color *= want / color.mean((0, 1))
    if rough is not None:
        roughness = np.clip(roughness + rough - roughness.mean(), 0.05, 1)
    detail = np.dstack([normal[..., 0], normal[..., 1], roughness])
    for kind, picture in (("color", color), ("detail", detail)):
        image = Image.fromarray((np.clip(picture, 0, 1) * 255 + 0.5).astype(np.uint8))
        path = os.path.join(target, f"{name}-{kind}.webp")
        image.save(path, quality=84 if kind == "color" else 88, method=5)
        print(name, kind, image.size, os.path.getsize(path) // 1024, "KB")


def pavers():
    """The sidewalk of the avenue: small slabs, with a red stripe in the middle."""
    color, normal, roughness, occlusion = haven("concrete_pavement")
    n, size = 8, SIDE // 8
    out = [np.zeros((SIDE, SIDE, 3), np.float32), np.zeros((SIDE, SIDE, 3), np.float32), np.zeros((SIDE, SIDE), np.float32), np.ones((SIDE, SIDE), np.float32)]
    grey, clay = np.array([0.56, 0.55, 0.52]), np.array([0.65, 0.36, 0.26])
    slab = color.mean((0, 1))
    axis = np.minimum(np.arange(size), np.arange(size)[::-1]).astype(np.float32)
    edge = np.minimum(axis[:, None], axis[None, :])
    for row in range(n):
        for column in range(n):
            # The middle of a slab of the scan, away from its joints.
            band, place = rng.integers(0, 6), rng.integers(0, 3)
            y = int(band * SIDE / 6 + 22)
            x = int((place + (0.5 if band % 2 else 0)) * SIDE / 3 + 25) % (SIDE - 300)
            cut = (slice(y, y + 296), slice(x, x + 296))
            fit = lambda a: np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS), np.float32) / 255
            red = column in (3, 4)
            tone = 0.9 + rng.random() * 0.2
            here = (slice(row * size, (row + 1) * size), slice(column * size, (column + 1) * size))
            rugged = edge + (soft_edge[here] - 0.5) * 5
            face = np.clip((rugged - 0.5) / 3.5, 0, 1)
            piece = fit(color[cut]) / slab * (clay if red else grey) * tone
            out[0][here] = piece * face[..., None] + np.array([0.36, 0.345, 0.315]) * (1 - face[..., None])
            slope = fit(normal[cut])
            lean = np.zeros_like(slope[..., :2])
            bevel = (1 - np.clip((rugged - 1) / 6, 0, 1))
            nearest = np.argmin(np.stack([np.broadcast_to(a, (size, size)) for a in (np.arange(size)[None, :], np.arange(size)[None, ::-1], np.arange(size)[:, None], np.arange(size)[::-1, None])]), 0)
            lean[..., 0] = np.select([nearest == 0, nearest == 1], [-1.0, 1.0], 0) * bevel * 0.22
            lean[..., 1] = np.select([nearest == 2, nearest == 3], [1.0, -1.0], 0) * bevel * 0.22
            out[1][here] = np.dstack([np.clip(slope[..., :2] + lean, 0, 1), slope[..., 2]])
            out[2][here] = fit(roughness[cut]) * face + 0.95 * (1 - face)
    return tuple(out)


def meadow():
    """Grass with patches of dry ground."""
    lawn = tiled(ambient("Grass004", "1K"), 2, 2)
    ground = haven("forrest_ground_01")
    share = np.clip((soft(4, 1) * 0.55 + soft(16, 2) * 0.3 + soft(64, 3) * 0.15 - 0.52) / 0.16, 0, 1)
    lawn = (lawn[0] * 1.15, *lawn[1:])
    mix = lambda a, b: a + (b - a) * (share[..., None] if a.ndim == 3 else share)
    return tuple(mix(a, b) for a, b in zip(lawn, ground))


soft_edge = soft(128, 9) * 0.6 + soft(512, 10) * 0.4
save("asphalt", haven("asphalt_04"), "6b6d6b", 1.25, 0.75, rough=0.9)
save("asphalt-dark", haven("asphalt_02"), "4a5053", 1.0, 0.7, rough=0.9)
save("concrete", haven("concrete_floor_worn_001"), "a5a299", 1.5, 0.5, rough=0.86)
save("plaster", tiled(ambient("PaintedPlaster017", "2K"), 2, 1), "d6d4cf", 1.5, 0.4, rough=0.88)
save("brick", haven("brick_wall_09"), "cbae9f", 1.15, 0.6, rough=0.9)
save("clay-tiles", haven("clay_roof_tiles_02"), "8a5339", 0.85, 0.4, rough=0.85)
save("sheet-metal", haven("corrugated_iron"), "989a99", 1.1, 0.3, rough=0.5)
save("stone", tiled(ambient("Bricks075A", "1K"), 2, 1), "8e8b83", 1.0, 0.4, rough=0.9)
save("bark", haven("bark_willow_02"), "73634c", 1.0, 0.5, rough=0.93)
save("grass", meadow(), "56652c", 1.5, 0.4, rough=0.88)
save("pavers", pavers(), "8d827a", 1.0, 0.0, rough=0.86)
