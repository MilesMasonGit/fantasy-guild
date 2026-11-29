# Ground round 2 (brief 980 G2): checks rulings 2 and 6 on round2.mjs's output from its cells alone, without the
# generator's code or dials (the ranges below are copied from the concept doc's section 4), so a page's captions
# are not the generator marking its own work.
#
#     python docs/active/research/ground_gen/round2_check.py <scratch>/round2.json
#
# Per mat: each terrain's share of the 60 x 33 cells against 10 % and the biome's range (half a point either way),
# water at most 50 %, each terrain's biggest region of side-by-side cells at least 96 cells (six 128 x 128 squares)
# holding six Token centres 128 units apart, the Hall on a dry cell with dry neighbours; and, for the two-cell rule,
# no shape in the drawing that the cells lose.
import json, sys

RANGES = {  # grass, Stone, water: concept_biomes_and_terrain.md section 4
    'forest': ((65, 80), (10, 18), (10, 15)), 'meadow': ((60, 75), (10, 15), (12, 25)),
    'flower_meadow': ((55, 70), (10, 12), (20, 30)), 'cherry_grove': ((55, 70), (10, 15), (18, 28)),
    'lavender': ((50, 65), (25, 35), (10, 12)), 'bog': ((40, 50), (10, 12), (40, 50)),
    'lake_country': ((35, 45), (10, 15), (42, 50)), 'yellowstone': ((30, 45), (25, 35), (25, 35)),
    'coast': ((20, 30), (25, 40), (35, 45)), 'snowfield': ((15, 25), (45, 60), (20, 30)),
    'mountain': ((12, 20), (55, 70), (12, 20)), 'ash': ((15, 25), (60, 72), (10, 12)),
    'geyser': ((10, 15), (55, 70), (18, 28)), 'volcano': ((10, 15), (65, 78), (10, 15)),
    'desert': ((10, 15), (72, 80), (10, 12))}
NAMES = ['grass', 'stone', 'water']
CELL, REGION, GAP = 32, 96, 4


def biggest(cells, cols, rows, t):
    seen, best = set(), []
    for start in range(len(cells)):
        if start in seen or cells[start] != t:
            continue
        group, stack = [], [start]
        seen.add(start)
        while stack:
            c = stack.pop()
            group.append(c)
            i, j = c % cols, c // cols
            for q, okay in ((c - 1, i > 0), (c + 1, i < cols - 1), (c - cols, j > 0), (c + cols, j < rows - 1)):
                if okay and q not in seen and cells[q] == t:
                    seen.add(q)
                    stack.append(q)
        if len(group) > len(best):
            best = group
    return best


def tokens(group, cols):
    spots = []
    for c in sorted(group):
        i, j = c % cols, c // cols
        if all((i - a) ** 2 + (j - b) ** 2 >= GAP * GAP for a, b in spots):
            spots.append((i, j))
    return len(spots)


def lost_shapes(m):
    """Patches of one terrain in the drawing (side by side samples) none of whose samples lies in a cell of it."""
    nx, ny, s, cells, cols = m['nx'], m['ny'], m['samples'], m['cells'], m['cols']
    seen = bytearray(nx * ny)
    lost = 0
    for start in range(nx * ny):
        if seen[start]:
            continue
        t = s[start]
        stack, held = [start], False
        seen[start] = 1
        while stack:
            p = stack.pop()
            i, j = p % nx, p // nx
            if cells[(j // 4) * cols + i // 4] == t:
                held = True
            for q, okay in ((p - 1, i > 0), (p + 1, i < nx - 1), (p - nx, j > 0), (p + nx, j < ny - 1)):
                if okay and not seen[q] and s[q] == t:
                    seen[q] = 1
                    stack.append(q)
        if not held:
            lost += 1
    return lost


def check(m):
    cols, rows, cells = m['cols'], m['rows'], [int(c) for c in m['cells']]
    n = len(cells)
    fails = []
    for t, name in enumerate(NAMES):
        share = 100 * cells.count(t) / n
        lo, hi = RANGES[m['biome']][t]
        if share < 10:
            fails.append(f'{name} under 10 %')
        if share < lo - 0.5 or share > hi + 0.5:
            fails.append(f'{name} {share:.1f} outside {lo}-{hi}')
        g = biggest(cells, cols, rows, t)
        if len(g) < REGION or tokens(g, cols) < 6:
            fails.append(f'{name} biggest region {len(g)} cells')
    if 100 * cells.count(2) / n > 50:
        fails.append('water over 50 %')
    h = m['hall']
    if not h:
        fails.append('no Hall')
    else:
        i, j = int(h['x'] // CELL), int(h['y'] // CELL)
        if any(cells[(j + dj) * cols + i + di] == 2 for dj in (-1, 0, 1) for di in (-1, 0, 1)):
            fails.append('Hall touches water')
    return fails


def main():
    data = json.load(open(sys.argv[1]))
    mats = data['mats']
    bad = 0
    lost_total = 0
    for m in mats:
        mine = check(m)
        lost = lost_shapes(m)
        lost_total += lost
        if mine:
            bad += 1
        if bool(mine) != bool(m['fails']):
            print('DISAGREE', m['biome'], m['seed'], mine, m['fails'])
        elif mine:
            print('fails', m['biome'], m['seed'], mine)
        if lost:
            print('lost shapes', m['biome'], m['seed'], lost)
    print(f'{len(mats) - bad} of {len(mats)} mats meet rulings 2 and 6 by this check; shapes the cells lose: {lost_total}')
    before = [pair['before'] for pair in data.get('compare', [])]
    if before:
        print('round 1 B (no two-cell rule) on the comparison mats, shapes the cells lose:', [lost_shapes(m) for m in before])


if __name__ == '__main__':
    main()
