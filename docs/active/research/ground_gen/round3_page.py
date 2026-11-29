# Ground round 3 (brief 980 G3): the round's pages from round3.mjs's mats and round3_capture.mjs's pictures.
#
#     python docs/active/research/ground_gen/round3_page.py <round3.json> <shots dir> <out dir>
#
# Writes round3_page.png (all fifteen biomes, two mats each, half size), round3_live.png, round3_wave1.png,
# round3_wave2.png (the same at the game's own ground pixel), round3_transitions.png (the three transition
# treatments side by side on the same mats), round3_transition_A/B/C.png (one treatment on every biome) and
# round3_cells.png (the game's 32-unit cells against the 8-unit field, drawn by the same painters).
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

BG, INK, DIM, BAD, GOOD = (28, 31, 38), (232, 234, 238), (160, 166, 178), (240, 128, 112), (150, 205, 130)
FONTS = 'C:/Windows/Fonts/'
font = lambda size, bold=False: ImageFont.truetype(FONTS + ('segoeuib.ttf' if bold else 'segoeui.ttf'), size)
F_TITLE, F_HEAD, F_LABEL, F_CAP, F_SMALL = font(30, True), font(22, True), font(18, True), font(14), font(13)
GROUPS = [('live', 'Today\'s five kinds of place'), ('wave1', 'Biomes, wave 1'), ('wave2', 'Biomes, wave 2 (no art yet)')]
GROUP_OF = {'meadow': 'live', 'forest': 'live', 'mountain': 'live', 'bog': 'live', 'coast': 'live',
            'flower_meadow': 'wave1', 'cherry_grove': 'wave1', 'lavender': 'wave1', 'yellowstone': 'wave1', 'geyser': 'wave1',
            'volcano': 'wave1', 'ash': 'wave1', 'lake_country': 'wave2', 'snowfield': 'wave2', 'desert': 'wave2'}
LABEL = {'meadow': 'Meadow', 'forest': 'Forest', 'mountain': 'Mountain', 'bog': 'Bog', 'coast': 'Coast', 'flower_meadow': 'Flower meadow',
         'cherry_grove': 'Cherry grove', 'lavender': 'Lavender fields', 'yellowstone': 'Yellowstone', 'geyser': 'Geyser basin',
         'volcano': 'Volcano', 'ash': 'Ash waste', 'lake_country': 'Lake country', 'snowfield': 'Snowfield', 'desert': 'Desert'}
LOOK_NAME = {'meadow': 'Meadow grass', 'forest': 'Forest grass', 'bog': 'Bog (reeds, moss, mud)', 'flower_meadow': 'Flower meadow',
             'cherry_grove': 'Cherry grove', 'yellowstone': 'Yellowstone grass', 'stone': 'Stone (pale rock)', 'mountain': 'Mountain rock',
             'volcano': 'Volcano (basalt, lava)', 'coast': 'Coast sand', 'sea': 'Sea', 'lake': 'Lake', 'sulphur': 'Sulphur spring'}
FEATURE = {'none': 'no feature', 'free_lake': 'free-standing lake', 'stone_heart': 'stone heart', 'grass_heart': 'grass heart',
           'ridge': 'ridge band', 'river': 'river across'}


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


def biome_label(bid, draw, width):
    im = Image.new('RGB', (width, 400), BG)
    d = ImageDraw.Draw(im)
    d.text((8, 4), LABEL[bid], font=F_LABEL, fill=INK)
    y = 30
    for t, name in (('grass', 'Grass'), ('stone', 'Stone'), ('water', 'Water')):
        look = draw[bid][t]
        if look['tint']:
            text = f"{name}: stand-in for {look['name']} ({LOOK_NAME[look['look']]}, recoloured)"
            colour = BAD
        else:
            text = f"{name}: {LOOK_NAME[look['look']]}"
            colour = DIM
        for part in wrap(text, width - 16, F_SMALL, d):
            d.text((8, y), part, font=F_SMALL, fill=colour)
            y += 17
        y += 2
    return im.crop((0, 0, width, y + 4))


def tile(im, lines, scale):
    if scale != 1:
        im = im.resize((round(im.size[0] * scale), round(im.size[1] * scale)), Image.LANCZOS if scale < 1 else Image.NEAREST)
    w, h = im.size
    capf = F_CAP if scale >= 0.9 else F_SMALL
    lh = capf.size + 4
    out = Image.new('RGB', (w, h + 6 + lh * len(lines)), BG)
    out.paste(im, (0, 0))
    d = ImageDraw.Draw(out)
    for k, (text, colour) in enumerate(lines):
        d.text((0, h + 4 + k * lh), text, font=capf, fill=colour)
    return out


def grid(rows, label_w, gap=14):
    tiles = [t for _, ts in rows for t in ts]
    tw = max(t.size[0] for t in tiles)
    ncol = max(len(ts) for _, ts in rows)
    heights = [max(max(t.size[1] for t in ts), lab.size[1]) for lab, ts in rows]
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
    out = Image.new('RGB', (width, 64 + 24 * len(lines)), BG)
    d = ImageDraw.Draw(out)
    d.text((16, 12), title, font=F_TITLE, fill=INK)
    for k, line in enumerate(lines):
        d.text((16, 58 + 24 * k), line, font=F_CAP, fill=DIM)
    return out


def section(width, text):
    out = Image.new('RGB', (width, 44), BG)
    ImageDraw.Draw(out).text((16, 8), text, font=F_HEAD, fill=INK)
    return out


def save(im, path):
    """Saved in 256 colours, undithered: the ground's pixel art has few, and the pages stay small enough for git."""
    im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(path, optimize=True)


def main():
    data = json.load(open(sys.argv[1]))
    shots, out_dir = sys.argv[2], sys.argv[3]
    report = {(r['key'], r['kind'], r['treatment']): r for r in json.load(open(os.path.join(shots, 'report.json')))}
    mats, draw, treatments = data['mats'], data['draw'], data['treatments']
    pic = lambda key, kind='field', t='A': Image.open(os.path.join(shots, f'{key}_{kind}_{t}.png')).convert('RGB')
    keys_of = {}
    for key, m in mats.items():
        keys_of.setdefault(m['biome'], []).append(key)

    def caption(key, t='A', kind='field'):
        m = mats[key]
        s = m['shares']
        r = report[(key, kind, t)]
        return [(f"G {s['grass']:.0f}%   S {s['stone']:.0f}%   W {s['water']:.0f}%", INK),
                (f"{FEATURE.get(m['feature'], m['feature'])}  (seed {m['seed']})", DIM),
                (f"drawn in {r['planMs'] + r['screenMs']:.0f} ms (plan {r['planMs']:.0f}, screen {r['screenMs']:.0f})", DIM)]

    intro = ['Round 2\'s settled maps (the owner\'s picks) drawn by the game\'s own ground painters (TerrainSurface\'s plan and the screen pass, the real sheets),',
             'at the game\'s ground pixel (4 mat units). Where a biome has no look for a terrain, a stand-in: an existing look recoloured (noted in red).',
             'Transition treatment A here: the painters\' own edges only (the sea\'s beach, shallows, wet sand, the blend between land looks).',
             'The Guild Hall is left off: these are the ground alone.']

    # The whole page at half size, and a group a page at the ground pixel.
    def rows_for(group, scale, label_w):
        out = []
        for bid in LABEL:
            if group and GROUP_OF[bid] != group:
                continue
            out.append((biome_label(bid, draw, label_w), [tile(pic(k), caption(k), scale) for k in keys_of[bid]]))
        return out

    blocks = [(name, grid(rows_for(g, 0.5, 250), 250)) for g, name in GROUPS]
    width = max(b.size[0] for _, b in blocks)
    parts = [header(width, 'The new ground, round 3: in the game\'s drawing', intro)]
    for name, b in blocks:
        parts += [section(width, name), b]
    stack(parts).save(os.path.join(out_dir, 'round3_page.png'), optimize=True)
    for g, name in GROUPS:
        b = grid(rows_for(g, 1.0, 270), 270)
        stack([header(b.size[0], f'Round 3, {name.lower() if g != "live" else name}', intro), b]).save(os.path.join(out_dir, f'round3_{g}.png'), optimize=True)

    # The transition treatments, side by side on the same mats.
    tlines = [f"{tid}. {t['name']}: {t['line']}" for tid, t in treatments.items()]
    rows = []
    for bid in data['compare']:
        key = keys_of[bid][0]
        rows.append((biome_label(bid, draw, 250), [tile(pic(key, 'field', tid), [(f"{tid}. {treatments[tid]['name']}", INK)] + caption(key, tid)[2:], 1.0) for tid in treatments]))
    b = grid(rows, 250)
    stack([header(b.size[0], 'Transition ground: three treatments on the same mats', tlines + ["Stand-ins for the transition art: mud and reeds the Bog's look turned to mud, scree the Mountain's turned pale; the beach is the Coast's sand."])]
          + [b]).save(os.path.join(out_dir, 'round3_transitions.png'), optimize=True)

    # One treatment on every biome, three across.
    for tid, t in treatments.items():
        cells = []
        for bid in LABEL:
            key = keys_of[bid][0]
            im = pic(key, 'field', tid)
            r = report[(key, 'field', tid)]
            cells.append(tile(im, [(LABEL[bid], INK), (f"drawn in {r['planMs'] + r['screenMs']:.0f} ms" + (f", ground laid in {r['prepMs']:.0f} ms" if r['prepMs'] > 0.5 else ''), DIM)], 1.0))
        cw, ch = max(c.size[0] for c in cells), max(c.size[1] for c in cells)
        page = Image.new('RGB', (3 * (cw + 14), 5 * (ch + 14)), BG)
        for k, c in enumerate(cells):
            page.paste(c, ((k % 3) * (cw + 14), (k // 3) * (ch + 14)))
        stack([header(page.size[0], f'Transition treatment {tid}: {t["name"]}', [t['line'], 'Every biome\'s first mat, drawn by the game\'s painters.']), page]).save(os.path.join(out_dir, f'round3_transition_{tid}.png'), optimize=True)

    # The game's 32-unit cells against the 8-unit field.
    rows = []
    for bid in data['cellsPage']:
        key = keys_of[bid][0]
        rows.append((biome_label(bid, draw, 250), [
            tile(pic(key, 'cells32', 'A'), [('From the 32-unit cells the game stores', INK), ('(the painters wiggle the cell edges)', DIM)], 1.0),
            tile(pic(key, 'field', 'A'), [('From the 8-unit field (round 2\'s shapes)', INK), ('handed to the same painters as 8-unit cells', DIM)], 1.0)]))
    b = grid(rows, 250)
    stack([header(b.size[0], 'What the painters draw from: the stored cells, or the shapes', [
        'Left: the same maps as 32-unit cells, all the game stores today, drawn by the painters (their ragged cell edges).',
        'Right: the 8-unit field, which keeps style B\'s coves and points. The rules read the cells either way; this is drawing only.'])] + [b]).save(os.path.join(out_dir, 'round3_cells.png'), optimize=True)
    for name in os.listdir(out_dir):
        if name.startswith('round3_') and name.endswith('.png'):
            save(Image.open(os.path.join(out_dir, name)).convert('RGB'), os.path.join(out_dir, name))
    print('pages written to', out_dir)


if __name__ == '__main__':
    main()
