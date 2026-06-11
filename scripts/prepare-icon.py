"""Prepare logo.png for Tauri icon generation: transparent bg + 1024px square."""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "logo.png"
OUT = ROOT / "app-icon.png"
SIZE = 1024
WHITE_THRESHOLD = 240


def main() -> None:
    im = Image.open(SRC).convert("RGBA")
    pixels = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = pixels[x, y]
            if r >= WHITE_THRESHOLD and g >= WHITE_THRESHOLD and b >= WHITE_THRESHOLD:
                pixels[x, y] = (r, g, b, 0)

    im = im.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    im.save(OUT, "PNG")
    print(f"Saved {OUT} ({SIZE}x{SIZE}, RGBA)")


if __name__ == "__main__":
    main()
