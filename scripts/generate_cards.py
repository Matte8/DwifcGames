#!/usr/bin/env python3
"""Converte le scansioni dei mazzi (PNG 605x818) in WebP leggeri per il Solitario.

Uso:
    python3 scripts/generate_cards.py <cartella_mazzo_blu> <cartella_mazzo_rosso>

Ogni cartella contiene 108 PNG numerati 1..108: i dispari sono i fronti,
i pari i dorsi. Ordine dei fronti: Cuori A..K, Quadri A..K, Fiori A..K,
Picche A..K, poi due Jolly (non usati nel Klondike, quindi ignorati). I fronti dei due mazzi sono identici (cambia solo
il dorso), quindi vengono presi dal primo mazzo.

Output in assets/cards/:
    <rank><suit>.webp   es. 1H.webp (asso di cuori), 13S.webp (re di picche)
    back-blu.webp, back-rosso.webp

Richiede Pillow con supporto WebP.
"""
import os
import sys

from PIL import Image

WIDTH = 300           # ~2x della dimensione massima a schermo
QUALITY = 82
SUITS = ['H', 'D', 'C', 'S']
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'cards')


def save(src, dst):
    im = Image.open(src).convert('RGB')
    h = round(im.height * WIDTH / im.width)
    im = im.resize((WIDTH, h), Image.LANCZOS)
    im.save(dst, 'WEBP', quality=QUALITY, method=6)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    blu, rosso = sys.argv[1], sys.argv[2]
    os.makedirs(OUT, exist_ok=True)
    for k in range(52):
        src = os.path.join(blu, f'{2 * k + 1}.png')
        name = f'{k % 13 + 1}{SUITS[k // 13]}'
        save(src, os.path.join(OUT, f'{name}.webp'))
    save(os.path.join(blu, '2.png'), os.path.join(OUT, 'back-blu.webp'))
    save(os.path.join(rosso, '2.png'), os.path.join(OUT, 'back-rosso.webp'))
    print('ok:', OUT)


if __name__ == '__main__':
    main()
