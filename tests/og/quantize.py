"""Reduce a PNG to 256 colours (Floyd-Steinberg dithering), same size. Used by render.mjs."""
import sys

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow is missing: python -m pip install pillow")

path = sys.argv[1]
image = Image.open(path).convert("RGB")
palette = image.quantize(colors=256, method=Image.Quantize.MEDIANCUT)
image.quantize(palette=palette, dither=Image.Dither.FLOYDSTEINBERG).save(path, optimize=True)
