# Rivers as built: the picture for the owner. Each of the research's six kinds of place drawn by the built game beside
# the research's picked option C and today's river (cropped from option_C.png and option_A.png), the hard cases close
# up, the running game's own canvases, and the measures.
#
#     python -X utf8 docs/active/research/rivers/built_page.py <built shots dir> <game dir> <measures.json> <out.png>
#
# <built shots dir>: capture_built.mjs's pictures of built_places.json; <game dir>: capture_game_built.mjs's
# canvases and window shots with game_report.json; measures.json: {"lines": [...]} of text for the measures panel.
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

SHOTS, GAME, MEAS, OUT = sys.argv[1:5]
HERE = os.path.dirname(os.path.abspath(__file__))
BG, PANEL, INK, DIM, ACC, GOOD = (28, 31, 38), (38, 42, 51), (232, 234, 238), (165, 171, 183), (240, 200, 110), (150, 205, 130)
FONTS = 'C:/Windows/Fonts/'
font = lambda size, bold=False: ImageFont.truetype(FONTS + ('segoeuib.ttf' if bold else 'segoeui.ttf'), size)
F_TITLE, F_HEAD, F_LABEL, F_TEXT, F_SMALL = font(34, True), font(24, True), font(19, True), font(17), font(15)

KEYS = ['m1_meadow', 'm2_meadow', 'm3_mountain', 'm4_bog', 'm5_coast', 'm6_flower']
NAME = {'m1_meadow': 'Meadow (Mossymere): a river into a lake', 'm2_meadow': 'Meadow (Thistlemere): a split river',
        'm3_mountain': 'Mountain (Mistywood): a river through rock and a tarn', 'm4_bog': 'Bog (Misty Hill): a river into the mere',
        'm5_coast': 'Coast (Hazel Glen): a river to the sea', 'm6_flower': 'Flower meadow: two streams joining a river'}
# The research's option sheets: two columns of 960 x 520 panels (its 480 x 260 pictures twice as large).
PANEL_X, PANEL_Y = (30, 1020), (188, 778, 1368)


def research(option, key):
    i = KEYS.index(key)
    im = Image.open(os.path.join(HERE, f'option_{option}.png')).convert('RGB')
    x, y = PANEL_X[i % 2], PANEL_Y[i // 2]
    return im.crop((x, y, x + 960, y + 520)).resize((480, 260), Image.NEAREST)


def built(key):
    return Image.open(os.path.join(SHOTS, f'{key}.png')).convert('RGB')


def text(d, xy, s, f=F_TEXT, fill=INK):
    d.text(xy, s, font=f, fill=fill)


def para(d, xy, s, f=F_TEXT, fill=INK, width=900, gap=4):
    x, y = xy
    words, line = s.split(), ''
    for w in words:
        t = (line + ' ' + w).strip()
        if d.textlength(t, font=f) > width and line:
            d.text((x, y), line, font=f, fill=fill)
            y += f.size + gap
            line = w
        else:
            line = t
    if line:
        d.text((x, y), line, font=f, fill=fill)
        y += f.size + gap
    return y


def scaled(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


CASES = [
    ('A river meeting a lake', 'm1_meadow', (60, 110, 180, 200)),
    ('The mouth at the sea, with its delta (the river is the sea\'s water)', 'm5_coast', (105, 85, 235, 180)),
    ('Tight bends with their bars laid as ground (sand on grass)', 'm2_meadow', (90, 120, 230, 205)),
    ('A stream joining a river', 'm6_flower', (175, 125, 295, 215)),
    ('A river through rock on a Mountain (gravel bars), and an island in a pool', 'm3_mountain', (0, 40, 240, 160)),
]

W = 30 + 3 * (480 + 16) + 30
im = Image.new('RGB', (W, 12000), BG)
d = ImageDraw.Draw(im)
text(d, (30, 22), 'Rivers as built: option C in the game', F_TITLE)
y = para(d, (30, 74), 'The owner\'s pick from the rivers research (2026-12-01): rivers as ordinary water drawn like the lakes and the '
         'sea, with mouths, a delta at the sea, pools, islands, and sand or gravel laid as ground on the inside of bends. Each row: '
         'today\'s river and the research\'s option C (both from the research pictures), and the place as the built game makes and '
         'draws it (headless Chrome, the game\'s own budget, layout and painters, the same biome and seed). The built pictures also '
         'carry the transition ground (mud and reeds), which the research pictures did not have yet.', F_TEXT, DIM, W - 60) + 14
for j, h in enumerate(['Today', 'Research: option C (picked)', 'Built']):
    text(d, (30 + j * 496, y), h, F_LABEL, ACC)
y += 30
for key in KEYS:
    text(d, (30, y), NAME[key], F_LABEL)
    y += 28
    for j, pic in enumerate([research('A', key), research('C', key), built(key)]):
        im.paste(pic, (30 + j * 496, y))
    y += 260 + 16

text(d, (30, y), 'The hard cases, close up (three times larger): the research\'s option C, then built', F_HEAD, ACC)
y += 40
for label, key, box in CASES:
    text(d, (30, y), label, F_LABEL)
    y += 28
    a = scaled(research('C', key).crop(box), 3)
    b = scaled(built(key).crop(box), 3)
    if a.width * 2 + 16 > W - 60:
        k = (W - 76) / (2 * a.width)
        a = a.resize((int(a.width * k), int(a.height * k)), Image.NEAREST)
        b = b.resize((int(b.width * k), int(b.height * k)), Image.NEAREST)
    im.paste(a, (30, y))
    im.paste(b, (30 + a.width + 16, y))
    y += a.height + 20

rep = json.load(open(os.path.join(GAME, 'game_report.json')))
places = [p for p in rep['places'] if p.get('file') and p.get('bars')]
text(d, (30, y), 'In the running game: the places with a river the QA panel\'s "Eye-check: New ground" settled, their canvases as drawn', F_HEAD, ACC)
y += 40
x = 30
row = 0
for p in places[:9]:
    f = os.path.join(GAME, p['file'] + '_ground.png')
    if not os.path.exists(f):
        continue
    pic = Image.open(f).convert('RGB')
    pic = pic.resize((480, int(pic.height * 480 / pic.width)), Image.NEAREST)
    if x + 480 > W - 30:
        x = 30
        y += row + 12
        row = 0
    rec = p.get('recipe') or {}
    text(d, (x, y), f'{p.get("kind", "")}: {p.get("name", "")} ({rec.get("biome", "")}, ground v{rec.get("v", "?")})', F_SMALL, DIM)
    im.paste(pic, (x, y + 22))
    x += 496
    row = max(row, pic.height + 22)
y += row + 20
win = [p for p in places if p.get('kind') and os.path.exists(os.path.join(GAME, p['file'] + '_window.png')) and (p.get('recipe') or {}).get('biome') == 'coast']
if win:
    shot = Image.open(os.path.join(GAME, win[0]['file'] + '_window.png')).convert('RGB').crop((160, 70, 1440, 1010))
    shot = shot.resize((shot.width * 3 // 4, shot.height * 3 // 4), Image.LANCZOS)
    text(d, (30, y), f'In play with its Tokens: {win[0].get("name", "")} (the window as the owner sees it)', F_LABEL)
    im.paste(shot, (30, y + 28))
    y += shot.height + 48

meas = json.load(open(MEAS))
lines = meas.get('lines', [])
h = 60 + sum(26 if not l.startswith('  ') else 22 for l in lines)
d.rectangle([24, y, W - 24, y + h], fill=PANEL)
text(d, (40, y + 14), 'Measured', F_HEAD, GOOD)
yy = y + 52
for l in lines:
    yy = para(d, (40, yy), l.strip(), F_SMALL if l.startswith('  ') else F_TEXT, DIM if l.startswith('  ') else INK, W - 90, 2)
y = yy + 24
im.crop((0, 0, W, y)).save(OUT, optimize=True)
print('saved', OUT, W, y)
