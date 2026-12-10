# The crew suits' pictures for the dock's SUITS tab (images/suits/blue.png, green.png, red.png).
#
#   python tools/suit-art.py
#
# The suits are the wearables the server hands out: the ones kudos can claim and the ones a claim
# requires (KUDOS_CLAIMS, README "Kudos claims"). Which wearables those are is not in the repository,
# so this reads them where the local preview does, the git-ignored .env at the repository's root,
# asks Decentraland's marketplace for each one's own thumbnail, and cuts it to the figure. A picture
# is named for the first word of the wearable's name ("Blue Guy" is blue.png); src/shared/suits.ts
# says which claim shows which. Nothing from .env is printed or written but the pictures.
import io
import json
import os
import re
import sys
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'images', 'suits')
SIZE = (160, 320)  # the card's picture is one wide by two tall


def configured():
    """The wearables the claims name: (contract, item) pairs, the ones claimed and the ones required."""
    path = os.path.join(ROOT, '.env')
    if not os.path.exists(path):
        sys.exit('.env not found: it holds KUDOS_CLAIMS for the local preview')
    found = re.search(r'^KUDOS_CLAIMS=(.*)$', open(path, encoding='utf8').read(), re.M)
    if not found:
        sys.exit('KUDOS_CLAIMS is not set in .env')
    raw = found.group(1).strip()
    if raw[:1] == raw[-1:] and raw[:1] in '\'"':
        raw = raw[1:-1]
    urns = []
    for item in json.loads(raw):
        for urn in [item['urn']] + list(item.get('requires', [])):
            if urn.lower() not in urns:
                urns.append(urn.lower())
    return [re.search(r':(0x[0-9a-f]{40}):(\d+)$', urn).groups() for urn in urns]


def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'abducted-dome tools'})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def main():
    os.makedirs(OUT, exist_ok=True)
    for contract, item in configured():
        listed = json.loads(fetch(f'https://marketplace-api.decentraland.org/v1/items?contractAddress={contract}&itemId={item}'))['data']
        if not listed:
            print('a configured wearable is not in the marketplace: no picture')
            continue
        wearable = listed[0]
        picture = Image.open(io.BytesIO(fetch(wearable['thumbnail']))).convert('RGBA')
        figure = picture.crop(picture.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
        scale = min((SIZE[0] - 8) / figure.width, (SIZE[1] - 8) / figure.height)
        figure = figure.resize((round(figure.width * scale), round(figure.height * scale)), Image.LANCZOS)
        card = Image.new('RGBA', SIZE, (0, 0, 0, 0))
        card.alpha_composite(figure, ((SIZE[0] - figure.width) // 2, SIZE[1] - 4 - figure.height))
        name = re.sub(r'[^a-z]', '', wearable['name'].split()[0].lower())
        card.save(os.path.join(OUT, name + '.png'), optimize=True)
        print(f"{name}.png: {wearable['name']}, {wearable['rarity']}, {os.path.getsize(os.path.join(OUT, name + '.png')) // 1024} KB")


main()
