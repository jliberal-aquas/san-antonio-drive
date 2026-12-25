"""Take the logos out of the Car Concept model and drop what the game does not use.

    python -I tools/clean-car.py <CarConcept.glb> src/assets/sports-car.glb

The original comes from Khronos' glTF-Sample-Assets. Needs numpy and Pillow.
"""

import io
import json
import struct
import sys

import numpy as np
from PIL import Image

LOGO, TYRE_COLOR, TYRE_RELIEF, RAINBOW = 3, 10, 11, 13
# An angle of the sidewall where there is no lettering, only the moulded rings.
CLEAR_ANGLE = np.radians(35)


def png(pixels):
    buffer = io.BytesIO()
    Image.fromarray(pixels).save(buffer, "PNG", optimize=True)
    return buffer.getvalue()


def flat(*color):
    return png(np.full((4, 4, 3), color, np.uint8))


def rings(data):
    """Turn one clean radius of the relief all the way round."""
    relief = np.asarray(Image.open(io.BytesIO(data)).convert("RGB"), np.float32) / 127.5 - 1
    size = relief.shape[0]
    middle = (size - 1) / 2
    row, column = np.mgrid[0:size, 0:size] - middle
    far = np.hypot(row, column)
    angle = np.arctan2(row, column)
    steps = np.arange(int(middle * 1.415) + 2)
    pick = lambda turn: np.clip(np.rint(middle + steps * turn), 0, size - 1).astype(int)
    line = relief[pick(np.sin(CLEAR_ANGLE)), pick(np.cos(CLEAR_ANGLE))]
    # In a normal map green looks up, against the rows.
    slope = line[:, 0] * np.cos(CLEAR_ANGLE) - line[:, 1] * np.sin(CLEAR_ANGLE)
    slope = np.interp(far, steps, slope)
    out = np.stack([slope * np.cos(angle), -slope * np.sin(angle), np.sqrt(1 - slope**2)], -1)
    return png(np.clip((out + 1) * 127.5, 0, 255).astype(np.uint8))


def main(source, target):
    data = open(source, "rb").read()
    size = struct.unpack("<I", data[12:16])[0]
    gltf = json.loads(data[20 : 20 + size])
    binary = data[28 + size :]
    views = gltf["bufferViews"]
    parts = [binary[v.get("byteOffset", 0) :][: v["byteLength"]] for v in views]

    def replace(image, content):
        parts[gltf["images"][image]["bufferView"]] = content

    replace(LOGO, flat(0, 0, 0))
    replace(TYRE_COLOR, flat(26, 26, 27))
    replace(TYRE_RELIEF, rings(parts[gltf["images"][TYRE_RELIEF]["bufferView"]]))
    replace(RAINBOW, flat(128, 128, 128))

    # One colour is enough: the other paints of the model go away.
    gltf.get("extensions", {}).pop("KHR_materials_variants", None)
    for mesh in gltf["meshes"]:
        for primitive in mesh["primitives"]:
            primitive.get("extensions", {}).pop("KHR_materials_variants", None)
    gltf["extensionsUsed"].remove("KHR_materials_variants")
    gltf["asset"]["copyright"] = (
        "Car Concept, by Eric Chadwick, Darmstadt Graphics Group GmbH, 2024. CC BY 4.0. "
        "Changed for San Antonio Drive: without logos and without paint variants."
    )

    body = bytearray()
    for view, part in zip(views, parts):
        view["byteOffset"], view["byteLength"] = len(body), len(part)
        body += part + b"\0" * (-len(part) % 4)
    gltf["buffers"][0]["byteLength"] = len(body)
    text = json.dumps(gltf, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(target, "wb") as file:
        file.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(body)))
        file.write(struct.pack("<I4s", len(text), b"JSON") + text)
        file.write(struct.pack("<I4s", len(body), b"BIN\0") + body)


main(*sys.argv[1:])
