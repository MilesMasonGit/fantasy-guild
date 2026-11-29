# Ground round 2 (brief 980 G2): draws the round's pages from what round2.mjs wrote.
#
#     node docs/active/research/ground_gen/round2.mjs <scratch>/round2.json
#     python docs/active/research/ground_gen/round2_page.py <scratch>/round2.json <out dir>
#
# Writes round2_page.png (all fifteen biomes, four seeds each), round2_live.png, round2_wave1.png and
# round2_wave2.png (the same, larger, a group a page) and round2_cells.png (what keeping B to two cells did).
# Flat colours, the planning sketches' palette; each biome's legend says what its Grass, Stone and Water stand for.
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

BG = (28, 31, 38)
INK = (232, 234, 238)
DIM = (160, 166, 178)
BAD = (240, 128, 112)
GOOD = (150, 205, 130)
COL = {'0': (111, 154, 74), '1': (201, 197, 184), '2': (63, 127, 181)}
HALL = (122, 74, 42)
HALL_EDGE = (238, 238, 238)
MAT_W, MAT_H = 1920, 1040
FONTS = 'C:/Windows/Fonts/'


def font(size, bold=False):
    return ImageFont.truetype(FONTS + ('segoeuib.ttf' if bold else 'segoeui.ttf'), size)


F_TITLE, F_HEAD, F_LABEL, F_CAP, F_SMALL = font(30, True), font(22, True), font(18, True), font(14), font(13)
GROUPS = [('live', 'Today\'s five kinds of place'), ('wave1', 'Biomes, wave 1'), ('wave2', 'Biomes, wave 2 (no art yet)')]
FEATURE = {'none': 'no feature', 'free_lake': 'free-standing lake', 'stone_heart': 'stone heart', 'grass_heart': 'grass heart',
           'ridge': 'ridge band', 'river': 'river across'}
SKIP_NOTES = ('biggest region raised', 'stone heart', 'grass heart', 'ridge band')


def mat_image(m, scale):
    """A mat from its field samples (8 units each), the Hall on top."""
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


def cells_image(m, scale):
    """A mat from its 32-unit cells, at the same size as its drawing."""
    cols, rows = m['cols'], m['rows']
    im = Image.new('RGB', (cols, rows))
    px = im.load()
    for j in range(rows):
        for i in range(cols):
            px[i, j] = COL[m['cells'][j * cols + i]]
    k = scale * m['nx'] / MAT_W
    im = im.resize((round(cols * 32 * k), round(rows * 32 * k)), Image.NEAREST).crop((0, 0, round(MAT_W * k), round(MAT_H * k)))
    hall(im, m['hall'], k)
    return im


def hall(im, h, k):
    if not h:
        return
    d = ImageDraw.Draw(im)
    half = 48 * k
    x, y = h['x'] * k, h['y'] * k
    d.rectangle([x - half, y - half, x + half, y + half], fill=HALL, outline=HALL_EDGE, width=max(1, round(k * 16)))


def caption(m):
    s = m['shares']
    line1 = f"G {s['grass']:.0f}%   S {s['stone']:.0f}%   W {s['water']:.0f}%"
    if m['ok']:
        line2 = ('rulings 2 and 6 held', GOOD)
    else:
        line2 = ('NOT MET: ' + '; '.join(m['fails']), BAD)
    feat = FEATURE.get(m['feature'], m['feature'])
    if m['feature'] == 'grass_heart' and any('oasis' in n for n in m['notes']):
        feat = 'grass heart round the oasis'
    tries = []
    if m['retries']:
        tries.append(f"{m['retries']} retr{'y' if m['retries'] == 1 else 'ies'}")
    if m['fixups']:
        tries.append(f"{m['fixups']} fix-up{'' if m['fixups'] == 1 else 's'}")
    line3 = f"{feat}  (seed {m['seed']}{', ' + ', '.join(tries) if tries else ''})"
    water = [n for n in m['notes'] if n not in SKIP_NOTES and not n.startswith('grass heart')]
    line4 = ', '.join(water)
    return line1, line2, line3, line4


def tile(im, cap, scale):
    w, h = im.size
    capf = F_CAP if scale >= 1.2 else F_SMALL
    lh = capf.size + 4
    out = Image.new('RGB', (w, h + 6 + lh * 4), BG)
    out.paste(im, (0, 0))
    d = ImageDraw.Draw(out)
    y = h + 4
    d.text((0, y), cap[0], font=capf, fill=INK)
    d.text((0, y + lh), cap[1][0], font=capf, fill=cap[1][1])
    d.text((0, y + 2 * lh), cap[2], font=capf, fill=INK)
    if cap[3]:
        d.text((0, y + 3 * lh), cap[3], font=capf, fill=DIM)
    return out


def legend(d, x, y):
    items = [(COL['0'], 'Grass'), (COL['1'], 'Stone'), (COL['2'], 'Water'), (HALL, 'Guild Hall (no clearing)')]
    for colour, name in items:
        d.rectangle([x, y + 4, x + 16, y + 20], fill=colour, outline=HALL_EDGE if colour == HALL else None)
        d.text((x + 24, y), name, font=F_CAP, fill=INK)
        x += 34 + d.textlength(name, font=F_CAP)
    d.text((x, y), 'Flat colours: each biome\'s note says which look its Grass, Stone and Water stand for.', font=F_CAP, fill=DIM)


def wrap(text, width, f, d):
    words, lines, cur = text.split(), [], ''
    for w in words:
        trial = (cur + ' ' + w).strip()
        if d.textlength(trial, font=f) > width and cur:
            lines.append(cur)
            cur = w
        else:
            cur = trial
    if cur:
        lines.append(cur)
    return lines


def biome_label(b, width):
    """The biome's name, its kind of place, its ranges and what each terrain stands for."""
    im = Image.new('RGB', (width, 400), BG)
    d = ImageDraw.Draw(im)
    d.text((8, 4), b['label'], font=F_LABEL, fill=INK)
    y = 30
    lines = [f"{b['kind']}: grass {b['grass'][0]}-{b['grass'][1]} %, Stone {b['stone'][0]}-{b['stone'][1]} %, water {b['water'][0]}-{b['water'][1]} %",
             f"Middle ground: {'Stone' if b['ground'] == 'stone' else 'grass'}",
             f"Grass stands for {b['stands']['grass']}; Stone for {b['stands']['stone']}; Water is {b['stands']['water']}."]
    if not b['look']:
        lines.append('No ground look in the game yet.')
    for line in lines:
        for part in wrap(line, width - 16, F_SMALL, d):
            d.text((8, y), part, font=F_SMALL, fill=DIM if not line.startswith('No ground') else BAD)
            y += 17
        y += 3
    return im.crop((0, 0, width, y + 4))


def grid(rows, label_w, gap=14):
    """rows: [(label image, [tiles])] -> one image."""
    tiles = [t for _, ts in rows for t in ts]
    tw = max(t.size[0] for t in tiles)
    th = max(max(t.size[1] for t in ts) for _, ts in rows)
    ncol = max(len(ts) for _, ts in rows)
    heights = [max(th, lab.size[1]) for lab, _ in rows]
    out = Image.new('RGB', (label_w + ncol * (tw + gap), sum(h + gap for h in heights)), BG)
    y = 0
    for (lab, ts), h in zip(rows, heights):
        out.paste(lab, (0, y))
        for c, t in enumerate(ts):
            out.paste(t, (label_w + c * (tw + gap), y))
        y += h + gap
    return out


def stack(parts, pad=6):
    W = max(p.size[0] for p in parts)
    out = Image.new('RGB', (W, sum(p.size[1] for p in parts) + pad * (len(parts) - 1)), BG)
    y = 0
    for p in parts:
        out.paste(p, (0, y))
        y += p.size[1] + pad
    return out


def header(width, title, lines):
    out = Image.new('RGB', (width, 64 + 24 * len(lines) + 36), BG)
    d = ImageDraw.Draw(out)
    d.text((16, 12), title, font=F_TITLE, fill=INK)
    y = 58
    for line in lines:
        d.text((16, y), line, font=F_CAP, fill=DIM)
        y += 24
    legend(d, 16, y + 4)
    return out


def section(width, text):
    out = Image.new('RGB', (width, 44), BG)
    ImageDraw.Draw(out).text((16, 8), text, font=F_HEAD, fill=INK)
    return out


def main():
    data = json.load(open(sys.argv[1]))
    out_dir = sys.argv[2]
    biomes, mats = data['biomes'], data['mats']
    by_biome = {}
    for m in mats:
        by_biome.setdefault(m['biome'], []).append(m)
    held = sum(1 for m in mats if m['ok'])
    retried = sum(1 for m in mats if m['retries'])
    fixed = sum(1 for m in mats if m['fixups'] and not m['retries'])
    wander = round(100 * data['dials']['wander'])
    intro = [
        'The owner\'s picks from round 1: edge style B (ragged coves) everywhere; a grass heart where Stone fills the middle; the Hall roams up to '
        f'{wander} % of the half mat from the middle.',
        'Every biome of the concept doc\'s section 4, four seeds each: for each biome a seed that rolls each feature on its menu by itself, then one with none.',
        'Shares rolled in each biome\'s range; every terrain at least 10 %, each with one region of at least 96 cells (six Tokens 128 apart); water at most 50 %.',
        'Nothing narrower than two cells survives outside a river, so the 32-unit cells hold every shape drawn here (8 units a pixel).',
        f'{held} of {len(mats)} samples met rulings 2 and 6; {retried} needed a retry (new shapes, same shares), {fixed} more only a fix-up (refitted).']

    def rows_for(group, scale, label_w):
        rows = []
        for bid, b in biomes.items():
            if group and b['group'] != group:
                continue
            ts = [tile(mat_image(m, scale), caption(m), scale) for m in by_biome[bid]]
            rows.append((biome_label(b, label_w), ts))
        return rows

    # The whole page.
    parts = []
    blocks = []
    for gid, gname in GROUPS:
        blocks.append((gname, grid(rows_for(gid, 1.0, 270), 270)))
    width = max(g.size[0] for _, g in blocks)
    parts.append(header(width, 'The new ground, round 2: all fifteen biomes in the picked recipe', intro))
    for gname, g in blocks:
        parts.append(section(width, gname))
        parts.append(g)
    stack(parts).save(os.path.join(out_dir, 'round2_page.png'), optimize=True)

    # A group a page, larger.
    for gid, gname in GROUPS:
        g = grid(rows_for(gid, 1.6, 300), 300)
        stack([header(g.size[0], f'Round 2, {gname.lower() if gid != "live" else gname}', intro), g]).save(os.path.join(out_dir, f'round2_{gid}.png'), optimize=True)

    # What keeping B to two cells did: round 1's B (no two-cell rule) and round 2's B, each as drawn and as its cells.
    scale = 1.3
    rows = []
    for pair in data['compare']:
        before, after = pair['before'], pair['after']
        b = biomes[after['biome']]
        lab = biome_label(b, 260)
        ts = []
        for m, name in ((before, 'Round 1 B, as drawn'), (before, 'Round 1 B, its cells'), (after, 'Round 2 B, as drawn'), (after, 'Round 2 B, its cells')):
            im = mat_image(m, scale) if 'drawn' in name else cells_image(m, scale)
            lost = m['lost']['count']
            note = (f"shapes the cells lose: {lost}", BAD if lost else GOOD)
            thin = f"under two cells wide: {100 * m['thinned'] / 31680:.1f} % of the mat" + (' (kept)' if m is before else ' (given to the ground beside)')
            ts.append(tile(im, (name, note, thin, f"seed {m['seed']}"), scale))
        rows.append((lab, ts))
    g = grid(rows, 260)
    lines = ['Round 1\'s B had crinkle finer than a 32-unit cell (noise of 25 and 12 units): the drawing showed coves and points the cells, which the rules read, could not.',
             'Round 2\'s B: its finest noise is two cells (64 units), and any spit, neck, inlet or sliver under two cells wide takes the ground beside it (rivers keep their own banks).',
             'Left of each pair as drawn, right the cells the game would store. Same seed and shares in both rounds.']
    stack([header(g.size[0], 'Keeping B to two cells: what the cells hold', lines), g]).save(os.path.join(out_dir, 'round2_cells.png'), optimize=True)
    print('pages written to', out_dir)


if __name__ == '__main__':
    main()
