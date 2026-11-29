# Ground round 1 (brief 980 G1): draws the round's pages from what round1.mjs and round1_today.mjs wrote.
#
#     node docs/active/research/ground_gen/round1.mjs <scratch>/round1.json
#     node docs/active/research/ground_gen/round1_today.mjs <scratch>/today.json
#     python docs/active/research/ground_gen/round1_page.py <scratch>/round1.json <scratch>/today.json <out dir>
#
# Writes round1_page.png (everything), round1_edges_A/B/C.png (one edge style, all five biomes) and
# round1_<biome>.png (one biome, the three styles and today). Flat colours, the planning sketches' palette.
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont

BG = (28, 31, 38)
INK = (232, 234, 238)
DIM = (160, 166, 178)
BAD = (240, 128, 112)
GOOD = (150, 205, 130)
COL = {'0': (111, 154, 74), '1': (201, 197, 184), '2': (63, 127, 181)}
TODAY = {'grass': (111, 154, 74), 'rock': (141, 132, 115), 'sand': (220, 199, 140), 'water': (63, 127, 181), 'stone': (210, 210, 204)}
HALL = (122, 74, 42)
HALL_EDGE = (238, 238, 238)
MAT_W, MAT_H = 1920, 1040
FONTS = 'C:/Windows/Fonts/'


def font(size, bold=False):
    return ImageFont.truetype(FONTS + ('segoeuib.ttf' if bold else 'segoeui.ttf'), size)


F_TITLE, F_HEAD, F_LABEL, F_CAP, F_SMALL = font(30, True), font(22, True), font(18, True), font(14), font(13)
BIOME_ORDER = ['mountain', 'bog', 'coast', 'meadow', 'forest']
BIOME_LABEL = {'mountain': 'Mountain', 'bog': 'Bog', 'coast': 'Coast', 'meadow': 'Meadow', 'forest': 'Forest'}
BIOME_KIND = {'mountain': 'Highland', 'bog': 'Wetland', 'coast': 'Riverside', 'meadow': 'Plains', 'forest': 'Woodland'}
RANGES = {'mountain': (12, 20, 55, 70, 12, 20), 'bog': (40, 50, 10, 12, 40, 50), 'coast': (20, 30, 25, 40, 35, 45),
          'meadow': (60, 75, 10, 15, 12, 25), 'forest': (65, 80, 10, 18, 10, 15)}
FEATURE = {'none': '', 'free_lake': 'free-standing lake', 'stone_heart': 'stone heart', 'ridge': 'ridge band', 'river': 'river across'}


def new_mat(m, scale):
    """A prototype mat from its field samples (8 units each), the Hall on top."""
    nx, step = m['nx'], m['step']
    rows = MAT_H // step
    im = Image.new('RGB', (nx, rows))
    px = im.load()
    s = m['samples']
    for j in range(rows):
        base = j * nx
        for i in range(nx):
            px[i, j] = COL[s[base + i]]
    im = im.resize((round(nx * scale), round(rows * scale)), Image.NEAREST)
    hall(im, m['hall'], scale * nx / MAT_W)
    return im


def today_mat(t, scale):
    """Today's mat from its cells (32 units each), the Hall at the centre in its clearing."""
    cols, rows, cell = t['cols'], t['rows'], 32
    im = Image.new('RGB', (cols, rows))
    px = im.load()
    for j in range(rows):
        for i in range(cols):
            px[i, j] = TODAY[t['legend'][int(t['cells'][j * cols + i])]]
    k = scale * 240 / MAT_W  # pixels per mat unit at this scale
    im = im.resize((round(cols * cell * k), round(rows * cell * k)), Image.NEAREST).crop((0, 0, round(MAT_W * k), round(MAT_H * k)))
    d = ImageDraw.Draw(im)
    cx, cy, r = t['hall']['x'] * k, t['hall']['y'] * k, 288 * k
    for a in range(0, 360, 12):
        a0, a1 = math.radians(a), math.radians(a + 6)
        d.line([(cx + r * math.cos(a0), cy + r * math.sin(a0)), (cx + r * math.cos(a1), cy + r * math.sin(a1))], fill=(236, 236, 236), width=1)
    hall(im, t['hall'], k)
    return im


def hall(im, h, k):
    if not h:
        return
    d = ImageDraw.Draw(im)
    half = 48 * k
    x, y = h['x'] * k, h['y'] * k
    d.rectangle([x - half, y - half, x + half, y + half], fill=HALL, outline=HALL_EDGE, width=max(1, round(k * 16)))


def caption_new(m):
    s = m['shares']
    line1 = f"G {s['grass']:.0f}%   S {s['stone']:.0f}%   W {s['water']:.0f}%"
    if m['ok']:
        line2 = 'floors and 6-Token regions held'
        colour = GOOD
    else:
        line2 = 'NOT MET: ' + '; '.join(m['fails'])
        colour = BAD
    extra = FEATURE.get(m['feature'], m['feature'])
    tries = []
    if m['retries']:
        tries.append(f"{m['retries']} retr{'y' if m['retries'] == 1 else 'ies'}")
    if m['fixups']:
        tries.append(f"{m['fixups']} fix-up{'' if m['fixups'] == 1 else 's'}")
    line3 = ', '.join([x for x in [extra] + tries if x])
    return line1, (line2, colour), line3


def caption_today(t):
    counts = {}
    for c in t['cells']:
        name = t['legend'][int(c)]
        counts[name] = counts.get(name, 0) + 1
    n = len(t['cells'])
    pct = lambda k: 100 * counts.get(k, 0) / n
    base = t['base']
    line1 = f"W {pct('water'):.0f}%   S {pct('stone'):.0f}%   {base} {pct(base):.0f}%"
    short = [k for k, v in (('water', pct('water')), ('Stone', pct('stone')), ('grass', pct('grass'))) if v < 10]
    line2 = ('under the 10 % floor: ' + ', '.join(short)) if short else 'floors held'
    return line1, (line2, BAD if short else GOOD), ''


def tile(im, cap, scale):
    """A mat with its three caption lines under it."""
    w, h = im.size
    capf = F_CAP if scale >= 1.2 else F_SMALL
    lh = capf.size + 4
    out = Image.new('RGB', (w, h + 6 + lh * 3), BG)
    out.paste(im, (0, 0))
    d = ImageDraw.Draw(out)
    y = h + 4
    d.text((0, y), cap[0], font=capf, fill=INK)
    d.text((0, y + lh), cap[1][0], font=capf, fill=cap[1][1])
    if cap[2]:
        d.text((0, y + 2 * lh), cap[2], font=capf, fill=DIM)
    return out


def legend(d, x, y):
    items = [(COL['0'], 'Grass'), (COL['1'], 'Stone (sand, scree, crust are its looks)'), (COL['2'], 'Water'),
             (HALL, 'Guild Hall (no clearing)')]
    for colour, name in items:
        d.rectangle([x, y + 4, x + 16, y + 20], fill=colour, outline=HALL_EDGE if colour == HALL else None)
        d.text((x + 24, y), name, font=F_CAP, fill=INK)
        x += 34 + d.textlength(name, font=F_CAP)
    return x


def today_legend(d, x, y):
    d.text((x, y), 'Today row:', font=F_CAP, fill=DIM)
    x += 8 + d.textlength('Today row:', font=F_CAP)
    for key, name in (('rock', 'rocky ground'), ('sand', 'sand'), ('stone', 'Stone patch')):
        d.rectangle([x, y + 4, x + 16, y + 20], fill=TODAY[key])
        d.text((x + 24, y), name, font=F_CAP, fill=DIM)
        x += 34 + d.textlength(name, font=F_CAP)
    d.text((x, y), '(dashed ring: today\'s cleared circle round the Hall)', font=F_CAP, fill=DIM)


def grid(rows, scale, row_label_w=170, gap=14):
    """rows: [(label, sublabel, [tile images])] -> one image."""
    tiles = [t for _, _, ts in rows for t in ts]
    tw = max(t.size[0] for t in tiles)
    th = max(t.size[1] for t in tiles)
    ncol = max(len(ts) for _, _, ts in rows)
    W = row_label_w + ncol * (tw + gap)
    H = len(rows) * (th + gap)
    out = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(out)
    for r, (label, sub, ts) in enumerate(rows):
        y = r * (th + gap)
        d.text((8, y + 6), label, font=F_LABEL, fill=INK)
        for k, line in enumerate(sub.split('\n') if sub else []):
            d.text((8, y + 32 + k * 18), line, font=F_SMALL, fill=DIM)
        for c, t in enumerate(ts):
            out.paste(t, (row_label_w + c * (tw + gap), y))
    return out


def stack(parts, pad=0):
    W = max(p.size[0] for p in parts)
    H = sum(p.size[1] for p in parts) + pad * (len(parts) - 1)
    out = Image.new('RGB', (W, H), BG)
    y = 0
    for p in parts:
        out.paste(p, (0, y))
        y += p.size[1] + pad
    return out


def header(width, title, lines, with_today=True):
    h = 64 + 26 * len(lines) + 34 + (28 if with_today else 0)
    out = Image.new('RGB', (width, h), BG)
    d = ImageDraw.Draw(out)
    d.text((16, 12), title, font=F_TITLE, fill=INK)
    y = 58
    for line in lines:
        d.text((16, y), line, font=F_CAP, fill=DIM)
        y += 26
    legend(d, 16, y + 4)
    if with_today:
        today_legend(d, 16, y + 32)
    return out


def section(width, text, sub=''):
    out = Image.new('RGB', (width, 46 if not sub else 70), BG)
    d = ImageDraw.Draw(out)
    d.text((16, 10), text, font=F_HEAD, fill=INK)
    if sub:
        d.text((16, 42), sub, font=F_CAP, fill=DIM)
    return out


def main():
    data = json.load(open(sys.argv[1]))
    today = json.load(open(sys.argv[2]))
    out_dir = sys.argv[3]
    styles = data['styles']
    mats = data['mats']
    by = {(m['style'], m['biome'], m['seed']): m for m in mats}
    seeds = sorted({m['seed'] for m in mats})
    style_ids = sorted({m['style'] for m in mats})
    total = len(mats)
    held = sum(1 for m in mats if m['ok'])
    retried = sum(1 for m in mats if m['retries'])
    fixed = sum(1 for m in mats if m['fixups'] and not m['retries'])
    tally = f'{held} of {total} samples met rulings 2 and 6; {retried} needed a retry (new shapes, same shares), {fixed} more only a fix-up (refitted).'
    intro = [
        'Prototype of the new ground recipe, outside the game: each mat is 1920 x 1040 units, drawn at its field\'s detail (8 units a pixel); shares count the game\'s 32-unit cells.',
        'Shares rolled in each biome\'s range (concept section 4). Every terrain at least 10 %, each with one region of at least 96 cells (six Tokens 128 apart), water at most 50 %.',
        'Same six seeds in every row. A, B and C are the same layout with a different edge style; the last row is the game\'s generator today on the same seeds.',
        tally]

    def style_label(sid):
        return f'{sid}. {styles[sid]["name"]}', styles[sid]['line']

    def wrap(text, n=24):
        words, lines, cur = text.split(), [], ''
        for w in words:
            if len(cur) + len(w) + 1 > n:
                lines.append(cur)
                cur = w
            else:
                cur = (cur + ' ' + w).strip()
        lines.append(cur)
        return '\n'.join(lines)

    def biome_rows(biome, scale):
        rows = []
        for sid in style_ids:
            name, line = style_label(sid)
            rows.append((name, wrap(line, 20 if scale < 1.2 else 26), [tile(new_mat(by[(sid, biome, s)], scale), caption_new(by[(sid, biome, s)]), scale) for s in seeds]))
        rows.append(('Today', 'the game\'s generator\non the same seeds', [tile(today_mat(t, scale), caption_today(t), scale) for t in today[biome]]))
        return rows

    def biome_sub(biome):
        g0, g1, s0, s1, w0, w1 = RANGES[biome]
        return f'{BIOME_KIND[biome]}: grass {g0}-{g1} %, Stone {s0}-{s1} %, water {w0}-{w1} %'

    # The whole page.
    scale = 1.0
    parts = []
    blocks = []
    for biome in BIOME_ORDER:
        g = grid(biome_rows(biome, scale), scale, row_label_w=200)
        blocks.append((biome, g))
    width = max(g.size[0] for _, g in blocks)
    parts.append(header(width, 'The new ground, round 1: shapes (three edge styles, five biomes, six seeds)', intro))
    for biome, g in blocks:
        parts.append(section(width, BIOME_LABEL[biome], biome_sub(biome)))
        parts.append(g)
    stack(parts, 6).save(os.path.join(out_dir, 'round1_page.png'), optimize=True)

    # One page per edge style.
    scale = 1.5
    for sid in style_ids:
        rows = []
        for biome in BIOME_ORDER:
            sub = wrap(biome_sub(biome).replace(': ', ':\n', 1), 24)
            rows.append((BIOME_LABEL[biome], sub, [tile(new_mat(by[(sid, biome, s)], scale), caption_new(by[(sid, biome, s)]), scale) for s in seeds]))
        g = grid(rows, scale, row_label_w=200)
        name, line = style_label(sid)
        n_ok = sum(1 for m in mats if m['style'] == sid and m['ok'])
        n_all = sum(1 for m in mats if m['style'] == sid)
        h = header(g.size[0], f'Round 1, edge style {name}: {line}', [intro[0], intro[1], f'{n_ok} of {n_all} samples met rulings 2 and 6 in this style.'], with_today=False)
        stack([h, g], 6).save(os.path.join(out_dir, f'round1_edges_{sid}.png'), optimize=True)

    # One page per biome.
    for biome in BIOME_ORDER:
        g = grid(biome_rows(biome, scale), scale, row_label_w=210)
        h = header(g.size[0], f'Round 1, {BIOME_LABEL[biome]}: the three edge styles and today', [biome_sub(biome), intro[2], intro[1]])
        stack([h, g], 6).save(os.path.join(out_dir, f'round1_{biome}.png'), optimize=True)
    print('pages written to', out_dir)


if __name__ == '__main__':
    main()
