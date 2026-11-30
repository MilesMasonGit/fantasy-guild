# Rivers research: the pictures for the owner, from capture_game.mjs's game shots and capture.mjs's option shots.
#
#     python docs/active/research/rivers/page.py <scratch dir> <out dir>
#
# <scratch dir> holds game/ (capture_game.mjs), final/ (every option on mats.json's six places, and B and C kept
# fresh on the Coast: capture.mjs --time 4), mats.json and node_times.json (time_node.test.js). Writes page.png, diagnosis.png, closeups.png and
# option_A.png .. option_D.png. The page code makes no map: it crops, scales (nearest, so pixels stay pixels) and
# labels.
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

S, OUT = sys.argv[1], sys.argv[2]
BG, PANEL, INK, DIM, ACC, BAD, GOOD = (28, 31, 38), (38, 42, 51), (232, 234, 238), (165, 171, 183), (240, 200, 110), (240, 128, 112), (150, 205, 130)
FONTS = 'C:/Windows/Fonts/'
font = lambda size, bold=False: ImageFont.truetype(FONTS + ('segoeuib.ttf' if bold else 'segoeui.ttf'), size)
F_TITLE, F_HEAD, F_LABEL, F_TEXT, F_SMALL = font(34, True), font(24, True), font(19, True), font(17), font(15)

OPT = {
    'A': ('A. Today', 'as the game draws rivers now (brief 990 T2)'),
    'B': ('B. The owner\'s idea', 'the river laid in as ordinary water, drawn like the lakes and the sea'),
    'C': ('C. B with a river\'s character', 'mouths that widen, a delta at the sea, pools, islands, sand and gravel on the inside of bends'),
    'D': ('D. Records kept, softened', 'the stored river with wandering banks, joined to the other water, bars kept'),
}
MATS = json.load(open(os.path.join(S, 'mats.json')))
MAT_NAME = {'m1_meadow': 'Meadow (Mossymere): a river into a lake', 'm2_meadow': 'Meadow (Thistlemere): a split river',
            'm3_mountain': 'Mountain (Mistywood): a river through rock and a tarn', 'm4_bog': 'Bog (Misty Hill): a river into the mere',
            'm5_coast': 'Coast (Hazel Glen): a river to the sea', 'm6_flower': 'Flower meadow: two streams joining a river'}

rep = {}
for r in json.load(open(os.path.join(S, 'final', 'report.json'))):
    rep[(r['key'], r['option'], r.get('kind') or 'auto')] = dict(r, dir='final')
node = {(r['key'], r['option']): r for r in json.load(open(os.path.join(S, 'node_times.json')))}


def shot(key, option, kind='auto'):
    r = rep[(key, option, kind)]
    return Image.open(os.path.join(S, r['dir'], r['file'])).convert('RGB')


def text(d, xy, s, f=F_TEXT, fill=INK):
    d.text(xy, s, font=f, fill=fill)


def wrap(d, s, f, width):
    words, lines, line = s.split(), [], ''
    for w in words:
        t = (line + ' ' + w).strip()
        if d.textlength(t, font=f) > width and line:
            lines.append(line)
            line = w
        else:
            line = t
    if line:
        lines.append(line)
    return lines


def para(d, xy, s, f=F_TEXT, fill=INK, width=900, gap=4):
    x, y = xy
    for line in wrap(d, s, f, width):
        d.text((x, y), line, font=f, fill=fill)
        y += f.size + gap
    return y


def scaled(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def mean(v):
    v = [x for x in v if x is not None]
    return sum(v) / len(v) if v else 0


# --- What each option measures, over the six mats --------------------------------------------------------------
def summary(o):
    rows = [rep[(m['key'], o, 'auto')] for m in MATS]
    ms = [r['measure'] for r in rows if r.get('measure')]
    return {
        'crinkle': mean([m['crinkleRiver'] for m in ms]), 'other': mean([m['crinkleOther'] for m in ms]),
        'spread': mean([m['p90'] / m['p10'] for m in ms]),
        'plan': mean([r['planMs'] for r in rows]), 'screen': mean([r['screenMs'] for r in rows]),
        'planNode': mean([node[(m['key'], o)]['planMs'] for m in MATS]),
        'screenNode': mean([node[(m['key'], o)]['screenMs'] for m in MATS]),
        'water': [(100 * r['share']['option'] - 100 * r['share']['today']) for r in rows],
    }


SUM = {o: summary(o) for o in 'ABCD'}

# --- diagnosis.png: the running game's rivers -------------------------------------------------------------------
DIAG = [
    ('00_highland_arcane_ground.png', (150, 15, 437, 175), 'Mountain (Mistywood)', [
        '1  The river is one smooth curve with banks that run side by side; the tarn beside it has the new ground\'s ragged, '
        'stepped shore. Measured: the river\'s shore is about half as crinkled as the lakes\' (0.6 against 1.3 units off a 34-unit smoothing).',
        '2  Both banks get the lake\'s dark bank line and its light rim, so a narrow river reads as a tube: light, dark, light, all the way.',
        '3  The sand bars are the same flat tan crescent on every inside bend: they read as stamps.']),
    ('14_riverside_waters_ground.png', (10, 70, 290, 200), 'Coast (Hazel Glen)', [
        '4  At the sea the river\'s lake look stops dead against the sea\'s shallows: two kinds of water, a hard line between them.',
        '5  The stored course runs on across the sea, and its field draws a streak of lake water in the sea (left of the headland).']),
    ('06_plains_crops_ground.png', (0, 70, 220, 190), 'Meadow (Mossymere)', [
        '6  Into a lake the river comes like a pipe: its two rims run straight into the lake, with no widening and no mouth.']),
    ('11_wetland_herbs_ground.png', (30, 15, 300, 135), 'Bog (Misty Hill)', [
        '7  Where the course crosses the mere and an island, the river\'s own samples are land in the fine map, so the mere draws '
        'shallows round slivers that are not there (the pale streaks).']),
]


def diagnosis():
    k = 3
    W = 1980
    im = Image.new('RGB', (W, 3000), BG)
    d = ImageDraw.Draw(im)
    text(d, (30, 24), 'Today\'s rivers in the running game: what makes them look drawn on', F_TITLE)
    y = para(d, (30, 76), 'The ground canvas as the game drew it after the QA panel\'s "Eye-check: New ground" scene (a new guild, '
             'headless Chrome, 1920 x 1080), cropped and shown three times larger. Numbers are the notes under each picture.',
             F_TEXT, DIM, 1900) + 14
    for f, box, name, notes in DIAG:
        crop = scaled(Image.open(os.path.join(S, 'game', f)).convert('RGB').crop(box), k)
        text(d, (30, y), name, F_HEAD, ACC)
        y += 36
        im.paste(crop, (30, y))
        ny = y
        for n in notes:
            ny = para(d, (60 + crop.width, ny), n, F_TEXT, INK, W - crop.width - 100) + 10
        y += max(crop.height, ny - y) + 30
    win = Image.open(os.path.join(S, 'game', '14_riverside_waters_window.png')).convert('RGB').crop((160, 70, 1440, 1010))
    win = win.resize((win.width * 3 // 4, win.height * 3 // 4), Image.LANCZOS)
    text(d, (30, y), 'In play, with the Tokens (the same coast, the window as the owner sees it)', F_HEAD, ACC)
    y += 36
    im.paste(win, (30, y))
    para(d, (60 + win.width, y), 'Everything else on the new ground is drawn from one map: lakes, the sea and the land share one '
         'kind of ragged edge. The river alone is drawn from its own record, on top: smoother, outlined on both sides, and its water '
         'stops at a line where it meets other water. That is the "drawn on" the owner saw.', F_TEXT, INK, W - win.width - 100)
    y += win.height + 30
    return im.crop((0, 0, W, y))


# --- option_X.png: one option on all six mats --------------------------------------------------------------------
def option_sheet(o):
    k = 2
    tw, th = 480 * k, 260 * k
    W = 30 + 2 * tw + 30 + 30
    im = Image.new('RGB', (W, 4000), BG)
    d = ImageDraw.Draw(im)
    title, sub = OPT[o]
    text(d, (30, 22), title, F_TITLE)
    y = para(d, (30, 72), sub, F_TEXT, DIM, W - 60) + 10
    sm = SUM[o]
    y = para(d, (30, y), f'Over these six places: the river\'s shore {sm["crinkle"]:.2f} units crinkled against {sm["other"]:.2f} for the '
             f'lakes and the sea; widest tenth over narrowest {sm["spread"]:.1f}x; the drawing\'s plan {sm["plan"]:.0f} ms in Chrome '
             f'({sm["planNode"]:.0f} in Node), screen pass {sm["screen"]:.0f} ms.', F_SMALL, DIM, W - 60) + 16
    for i, m in enumerate(MATS):
        x = 30 + (i % 2) * (tw + 30)
        yy = y + (i // 2) * (th + 70)
        r = rep[(m['key'], o, 'auto')]
        text(d, (x, yy), MAT_NAME[m['key']], F_LABEL)
        ms = r.get('measure') or {}
        water = f'water {100 * r["share"]["option"]:.1f} % of the cells (today {100 * r["share"]["today"]:.1f} %)'
        cap = f'{water};  river width {ms.get("p10", 0)}-{ms.get("p90", 0)} units;  shore crinkle {ms.get("crinkleRiver") or 0:.2f}'
        text(d, (x, yy + 26), cap, F_SMALL, DIM)
        im.paste(scaled(shot(m['key'], o), k), (x, yy + 50))
    y += 3 * (th + 70) + 10
    return im.crop((0, 0, W, y))


# --- closeups.png: the hard cases across the options --------------------------------------------------------------
CASES = [
    ('A river meeting a lake', 'm1_meadow', (60, 110, 180, 200), 'auto'),
    ('A river mouth at the sea (B and C: the river becomes the sea\'s water)', 'm5_coast', (105, 85, 235, 180), 'auto'),
    ('The same mouth with the river kept fresh water (B and C)', 'm5_coast', (105, 85, 235, 180), 'fresh'),
    ('A tight bend', 'm3_mountain', (130, 25, 250, 115), 'auto'),
    ('A stream joining a river', 'm6_flower', (175, 125, 295, 215), 'auto'),
    ('A river through rock on a Mountain', 'm3_mountain', (0, 40, 120, 130), 'auto'),
]


def closeups():
    k = 3
    cw = 130 * k
    W = 30 + 4 * (cw + 16) + 30
    im = Image.new('RGB', (W, 6000), BG)
    d = ImageDraw.Draw(im)
    text(d, (30, 22), 'The hard cases, close up (three times larger)', F_TITLE)
    y = para(d, (30, 72), 'Each row is one place cropped the same way for every option; the game\'s own painters drew all of them.',
             F_TEXT, DIM, W - 60) + 16
    for o in 'ABCD':
        text(d, (30 + 'ABCD'.index(o) * (cw + 16), y), OPT[o][0], F_LABEL, ACC)
    y += 34
    for label, key, box, kind in CASES:
        text(d, (30, y), label, F_HEAD)
        y += 34
        h = 0
        for j, o in enumerate('ABCD'):
            use = kind if o in 'BC' else 'auto'
            crop = scaled(shot(key, o, use).crop(box), k)
            im.paste(crop, (30 + j * (cw + 16), y))
            h = max(h, crop.height)
        y += h + 24
    return im.crop((0, 0, W, y))


# --- page.png: everything, labelled ------------------------------------------------------------------------------
def page(diag_im):
    W = 1990
    im = Image.new('RGB', (W, 9000), BG)
    d = ImageDraw.Draw(im)
    text(d, (30, 22), 'Rivers that look natural on the new ground: four options', F_TITLE)
    y = para(d, (30, 74), 'The owner (2026-12-01): "the rivers don\'t look good. They\'re too geometric, and they don\'t mesh '
             'properly with the other bodies of water. They look drawn on." Research only: nothing in the game changed. Every picture '
             'is the game\'s own ground maker and painters on the same six places; option A is the game\'s picture, checked pixel for '
             'pixel against the running game on every water and shore pixel.', F_TEXT, DIM, W - 60) + 18
    # 1. Diagnosis, small.
    text(d, (30, y), '1  What is wrong today', F_HEAD, ACC)
    y += 38
    k = 2
    x = 30
    rowh = 0
    for f, box, name, notes in DIAG:
        crop = scaled(Image.open(os.path.join(S, 'game', f)).convert('RGB').crop(box), k)
        if x + crop.width > W - 30:
            x = 30
            y += rowh + 20
            rowh = 0
        text(d, (x, y), name + '  (notes ' + ', '.join(n.split()[0] for n in notes) + ')', F_SMALL, DIM)
        im.paste(crop, (x, y + 22))
        x += crop.width + 20
        rowh = max(rowh, crop.height + 22)
    bx = x
    by = y
    y += rowh + 16
    bullets = [
        'Two pencils: lakes, the sea and the land come from the 8-unit map with style B\'s ragged edge; the river alone comes from its '
        'own record, smooth (its shore 0.6 units crinkled against 1.3 for the lakes, on all six places).',
        'A tube, not a river: both banks outlined dark and rimmed light, the width changing evenly bend by bend (the record does vary: '
        'the widest tenth is 1.4 to 2.4 times the narrowest), with no mouth, pool or narrows a player would notice.',
        'Bars as stamps: the same flat tan crescent on every inside bend, on grass and on rock alike.',
        'Seams: where the river meets the sea its look stops at a line, its record draws lake water out in the sea, and in a lake or '
        'the mere its course leaves pale slivers.',
    ]
    if W - bx > 700:
        # Beside the last picture, where the row left room.
        yy = by + 22
        for b in bullets:
            yy = para(d, (bx + 10, yy), '-  ' + b, F_TEXT, INK, W - bx - 50) + 8
        y = max(y, yy + 10)
    else:
        for b in bullets:
            y = para(d, (50, y), '-  ' + b, F_TEXT, INK, W - 100) + 6
        y += 14
    # 2. The options side by side on three places.
    text(d, (30, y), '2  The options on the same places (all six places: option_A.png to option_D.png)', F_HEAD, ACC)
    y += 40
    cw = 480
    for j, o in enumerate('ABCD'):
        xx = 30 + j * (cw + 12)
        text(d, (xx, y), OPT[o][0], F_LABEL)
        para(d, (xx, y + 26), OPT[o][1], F_SMALL, DIM, cw)
    y += 96
    for key in ['m3_mountain', 'm5_coast', 'm6_flower', 'm1_meadow']:
        text(d, (30, y), MAT_NAME[key], F_LABEL, INK)
        y += 28
        for j, o in enumerate('ABCD'):
            im.paste(shot(key, o), (30 + j * (cw + 12), y))
        y += 260 + 18
    # 3. Close-ups.
    text(d, (30, y), '3  Close up: a river meeting a lake, and the mouth at the sea (all hard cases: closeups.png)', F_HEAD, ACC)
    y += 40
    for label, key, box, kind in [CASES[0], CASES[1]]:
        text(d, (30, y), label, F_LABEL)
        y += 28
        for j, o in enumerate('ABCD'):
            crop = scaled(shot(key, o, kind if o in 'BC' else 'auto').crop(box), 3)
            crop = crop.resize((480, int(crop.height * 480 / crop.width)), Image.NEAREST)
            im.paste(crop, (30 + j * (cw + 12), y))
        y += crop.height + 18
    # 4. The measures.
    text(d, (30, y), '4  What each costs and does (means over the six places; details in notes.md)', F_HEAD, ACC)
    y += 40
    cols = [('', 330), ('River shore crinkle (lakes 1.3-1.5)', 290), ('Widest / narrowest tenth', 250),
            ('Plan, Chrome / Node (ms)', 260), ('Screen pass, Chrome (ms)', 240), ('Water share change (points)', 280), ('Sand bars', 260)]
    x = 30
    for c, w in cols:
        para(d, (x, y), c, F_SMALL, DIM, w - 12)
        x += w
    y += 44
    bars = {'A': 'stamped from the record', 'B': 'none', 'C': 'laid as ground on inside bends', 'D': 'kept, from the record'}
    for o in 'ABCD':
        sm = SUM[o]
        wch = sm['water']
        vals = [OPT[o][0], f'{sm["crinkle"]:.2f}', f'{sm["spread"]:.1f}x', f'{sm["plan"]:.0f} / {sm["planNode"]:.0f}',
                f'{sm["screen"]:.0f}', f'{min(wch):+.1f} to {max(wch):+.1f}' if o != 'A' else '0', bars[o]]
        x = 30
        for (c, w), v in zip(cols, vals):
            text(d, (x, y), v, F_TEXT if c else F_LABEL, INK)
            x += w
        y += 30
    y += 8
    y = para(d, (30, y), 'Making a place (once, when it is settled) costs about 60-110 ms in Node today; B, C and D add about 25 ms for '
             'laying the river into the fine map. Drawing B or C is cheaper than today: the plan no longer draws the record on top. The water share drifts here because the harness lays the river after the fit; built '
             'into the maker, the river is laid first and the lakes are fitted to what it leaves, as today.', F_SMALL, DIM, W - 60) + 18
    # 5. Recommendation.
    rec_lines = 7
    d.rectangle([24, y, W - 24, y + 70 + rec_lines * 21], fill=PANEL)
    text(d, (40, y + 14), '5  Recommendation: C, built as B first', F_HEAD, GOOD)
    yy = para(d, (40, y + 52), 'Lay the river into the fine map as ordinary water (B): it then has the lakes\' and the sea\'s edge, depth, '
              'shallows and margins, one drawing path, and no seam anywhere it meets other water; on the Coast it becomes the sea\'s '
              'own water, which is the owner\'s "coast water mechanics" exactly. Then give it a river\'s character (C) so it never reads '
              'as a long lake: mouths that widen, a small delta at the sea, a pool or two, now and then an island, and sand or gravel '
              'laid as ground on the inside of bends. This replaces the stamped sand bars the owner kept in round 3: the new feedback '
              'outranks that ruling, and C keeps bars in a natural form. D gets about half way and keeps both drawing paths.',
              F_TEXT, INK, W - 90)
    y = yy + 24
    return im.crop((0, 0, W, y))


os.makedirs(OUT, exist_ok=True)
diag = diagnosis()
diag.save(os.path.join(OUT, 'diagnosis.png'), optimize=True)
for o in 'ABCD':
    option_sheet(o).save(os.path.join(OUT, f'option_{o}.png'), optimize=True)
closeups().save(os.path.join(OUT, 'closeups.png'), optimize=True)
page(diag).save(os.path.join(OUT, 'page.png'), optimize=True)
print({o: {k: (round(v, 2) if isinstance(v, float) else v) for k, v in SUM[o].items()} for o in 'ABCD'})
