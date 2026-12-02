"""Slice the painted storyboard and action sheets into the offline game's 16:9 plates."""

import argparse
from pathlib import Path

from PIL import Image, ImageOps


ROWS = {"doubao": 3, "claude": 3, "gemini": 3, "gpt": 3, "finale": 2, "listen": 2, "gesture": 4}


def pack(name, path):
    destination = Path(__file__).resolve().parents[1] / "assets"
    rows = ROWS[name]
    with Image.open(path) as source:
        source = source.convert("RGB")
        for i in range(rows * 2):
            col, row = i % 2, i // 2
            box = (round(col * source.width / 2) + 2, round(row * source.height / rows) + 2,
                   round((col + 1) * source.width / 2) - 2, round((row + 1) * source.height / rows) - 2)
            plate = source.crop(box)
            unit = min(plate.width // 16, plate.height // 9)
            frame = ImageOps.fit(plate, (16 * unit, 9 * unit), Image.Resampling.LANCZOS)
            frame.save(destination / f"reel-{name}-{i + 1}.webp", quality=91, method=6)
    print(f"{name}: {rows * 2} plates")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name", choices=ROWS)
    parser.add_argument("sheet", type=Path)
    args = parser.parse_args()
    pack(args.name, args.sheet)
