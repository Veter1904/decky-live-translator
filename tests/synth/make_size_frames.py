"""Draws lines of text of known sizes over frames of games, in several fonts and styles, and writes the truth: where every line is and how tall its capital letters are.
    python tests/synth/make_size_frames.py <out dir> <background.png> [<background.png> ...]
The frames are used by tests/harness/sizetest.ts (how well the size of the letters is measured, and the size of the plate that follows from it)."""
import json
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFont

out, backgrounds = sys.argv[1], sys.argv[2:]
os.makedirs(out, exist_ok=True)
random.seed(7)
W, H = 1920, 1080

FONTS = ['arial.ttf', 'arialbd.ttf', 'georgia.ttf', 'times.ttf', 'verdana.ttf', 'segoeuib.ttf', 'impact.ttf', 'consola.ttf', 'trebucbd.ttf', 'cour.ttf']
TEXTS = [
    'Open the inventory', 'Press the button to continue', 'CONTINUE', 'NEW GAME', 'Load Game', 'Options', 'Exit to Desktop', 'Toggle cruise control',
    'amazing news, as soon as we can', 'Drop left', 'Blue Kingdom Transit Relay', 'Quest updated: find the old captain', 'HEALTH 84 / 100',
    'You are carrying too much weight', 'Current Location', 'Something that Glisters', 'Thrust', 'Brake', 'Steer', 'Resume', 'Back', 'Select',
    'Autosave complete', 'The door is locked from the other side', 'Settings', 'Graphics quality', 'mirrors and sails', 'jumping gypsy',
]
SIZES = [16, 18, 20, 22, 26, 30, 36, 44, 56]
STYLES = ['plain', 'plain', 'outline', 'shadow', 'panel', 'dim', 'dark']


def font_of(name, size):
    try:
        return ImageFont.truetype(name, size)
    except OSError:
        return None


for index, path in enumerate(backgrounds):
    base = Image.open(path).convert('RGB').resize((W, H))
    for variant in range(2):
        image = base.copy()
        truth = []
        y = 40
        column = 0
        while y < H - 90 and len(truth) < 14:
            name = random.choice(FONTS)
            size = random.choice(SIZES)
            text = random.choice(TEXTS)
            style = random.choice(STYLES)
            font = font_of(name, size)
            if font is None:
                continue
            box = font.getbbox(text)
            width = box[2] - box[0]
            x = random.randint(40, 200) if column == 0 else random.randint(1000, 1160)
            if x + width > W - 40:
                continue
            draw = ImageDraw.Draw(image, 'RGBA')
            fill = (236, 232, 220)
            if style == 'dim':
                fill = (176, 170, 156)
            if style == 'panel':
                draw.rounded_rectangle((x - 16, y + box[1] - 10, x + width + 16, y + box[3] + 10), radius=6, fill=(14, 14, 18, 225))
            if style == 'dark':
                draw.rounded_rectangle((x - 16, y + box[1] - 10, x + width + 16, y + box[3] + 10), radius=6, fill=(222, 212, 188, 240))
                fill = (34, 28, 22)
            if style in ('plain', 'dim'):
                # plain text still needs to be visible: a soft dark patch under it, as games do
                patch = Image.new('RGBA', (W, H), (0, 0, 0, 0))
                ImageDraw.Draw(patch).rectangle((x - 8, y + box[1] - 6, x + width + 8, y + box[3] + 6), fill=(0, 0, 0, 90))
                image = Image.alpha_composite(image.convert('RGBA'), patch).convert('RGB')
                draw = ImageDraw.Draw(image, 'RGBA')
            if style == 'shadow':
                offset = max(1, size // 14)
                draw.text((x + offset, y + offset), text, font=font, fill=(0, 0, 0, 255))
            if style == 'outline':
                draw.text((x, y), text, font=font, fill=fill, stroke_width=max(1, size // 18), stroke_fill=(8, 8, 8))
            else:
                draw.text((x, y), text, font=font, fill=fill)
            ink = font.getbbox(text)
            cap = font.getbbox('H')
            truth.append({'text': text, 'font': name, 'size': size, 'style': style,
                          'cap': cap[3] - cap[1], 'baseline': y + cap[3],
                          'box': [x + ink[0], y + ink[1], x + ink[2], y + ink[3]]})
            y += (box[3] - box[1]) + random.randint(34, 60)
        name = 's%02d_%d' % (index, variant)
        image.save(os.path.join(out, name + '.png'))
        json.dump(truth, open(os.path.join(out, name + '.json'), 'w'), ensure_ascii=False)
        print(name, len(truth), file=sys.stderr)
