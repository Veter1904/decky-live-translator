# Frames for tests/harness/paratest.ts: dialogue boxes of three wrapped lines (wide line spacing, a short last line, words picked out in another
# colour: they must be translated as ONE text) and menus (separate items: they must stay separate).
#   python make_dialog_frames.py <out dir>        needs Pillow and the Windows fonts
import json, os, random, sys
from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
random.seed(7)

W, R, C = (228, 232, 252), (245, 75, 70), (70, 205, 225)
DIALOGS = {
    "rod": [[("Why did you climb a Lightning rod like this? In the", W)],
            [("middle of a thunderstorm? Did you have a ", W), ("death", R)],
            [("wish", R), ("?", W)]],
    "guards": [[("The other Guardians and I are sent around the world", W)],
               [("to help humans", C), (". Humans don't know any of this, of", W)],
               [("course.", W)]],
}
MENUS = {
    "main": ["Continue", "New Game", "Load Game", "Settings", "Quit to Desktop"],
    "options": ["Graphics quality", "Sound volume", "Controller layout"],
}


def background():
    im = Image.new("RGB", (1280, 800), (36, 62, 170))
    px = im.load()
    for y in range(430, 800):
        for x in range(1280):
            n = random.randint(-22, 22)
            px[x, y] = (46 + n, 74 + n, 160 + n)
    return im.convert("RGBA")


def panel(im, box):
    over = Image.new("RGBA", im.size, (0, 0, 0, 0))
    ImageDraw.Draw(over).rounded_rectangle(box, 44, fill=(14, 16, 34, 205))
    return Image.alpha_composite(im, over)


def save(im, name, truth):
    im.convert("RGB").save(os.path.join(out, name + ".png"))
    json.dump(truth, open(os.path.join(out, name + ".json"), "w"))


base = background()
count = 0
for font in ["segoeuii.ttf", "verdanai.ttf"]:
    for size in [28, 34]:
        f = ImageFont.truetype("C:/Windows/Fonts/" + font, size)
        for spacing in [1.35, 1.6, 1.85]:
            for key, lines in DIALOGS.items():
                im = panel(base, (60, 520, 1220, 770))
                d = ImageDraw.Draw(im)
                for i, line in enumerate(lines):
                    x = 130
                    for part, colour in line:
                        d.text((x, 560 + i * round(size * spacing)), part, font=f, fill=colour)
                        x += d.textlength(part, font=f)
                save(im, "dialog_%s_%s_%d_%d" % (key, font[:-4], size, round(spacing * 100)),
                     {"kind": "dialog", "texts": ["".join(p for p, _ in line) for line in lines]})
                count += 1
for font in ["segoeui.ttf", "verdana.ttf"]:
    f = ImageFont.truetype("C:/Windows/Fonts/" + font, 30)
    for spacing in [1.6, 2.1]:
        for key, items in MENUS.items():
            im = panel(base, (80, 380, 620, 780))
            d = ImageDraw.Draw(im)
            for i, item in enumerate(items):
                d.text((140, 420 + i * round(30 * spacing)), item, font=f, fill=W)
            save(im, "menu_%s_%s_%d" % (key, font[:-4], round(spacing * 100)), {"kind": "menu", "texts": items})
            count += 1
print(count, "frames in", out)
