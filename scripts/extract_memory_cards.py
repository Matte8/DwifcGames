#!/usr/bin/env python3
"""Ritaglia le carte del Memory dai fogli di stampa (Schema_giochi).

Uso:
    python3 scripts/extract_memory_cards.py FRONTI.png DORSO.png [cartella_output]

FRONTI.png: foglio 3x5 con le 15 figure (una per coppia).
DORSO.png:  foglio 3x5 con il dorso (tutte uguali: se ne usa la prima).

Le carte vengono individuate cercando la cornice blu scuro del bordo,
quindi lo script resta valido anche se il foglio viene rigenerato con
margini leggermente diversi. Output: assets/memory/card-01..15.webp e
assets/memory/back.webp (richiede Pillow).
"""
import sys
from pathlib import Path

from PIL import Image

SIZE = 256  # lato in pixel delle carte esportate


def is_frame(p):
    r, g, b = p[:3]
    return b > 80 and r < 40 and g < 40


def runs(profile):
    out, start = [], None
    for i, c in enumerate(profile):
        if c and start is None:
            start = i
        elif not c and start is not None:
            out.append((start, i - 1))
            start = None
    if start is not None:
        out.append((start, len(profile) - 1))
    return out


def find_cards(im):
    w, h = im.size
    px = im.load()
    cols = runs([sum(is_frame(px[x, y]) for y in range(0, h, 4)) for x in range(w)])
    rows = runs([sum(is_frame(px[x, y]) for x in range(0, w, 4)) for y in range(h)])
    return [(c[0], r[0], c[1] + 1, r[1] + 1) for r in rows for c in cols]


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    fronts = Image.open(sys.argv[1]).convert('RGB')
    back = Image.open(sys.argv[2]).convert('RGB')
    out = Path(sys.argv[3] if len(sys.argv) > 3 else Path(__file__).resolve().parent.parent / 'assets' / 'memory')
    out.mkdir(parents=True, exist_ok=True)

    boxes = find_cards(fronts)
    if len(boxes) != 15:
        sys.exit(f'Attese 15 carte, trovate {len(boxes)}')
    for i, box in enumerate(boxes, 1):
        fronts.crop(box).resize((SIZE, SIZE), Image.LANCZOS).save(out / f'card-{i:02d}.webp', quality=86, method=6)

    back.crop(find_cards(back)[0]).resize((SIZE, SIZE), Image.LANCZOS).save(out / 'back.webp', quality=88, method=6)
    print(f'Esportate {len(boxes)} carte + dorso in {out}')


if __name__ == '__main__':
    main()
