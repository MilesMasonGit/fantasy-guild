# Ground round 1 (brief 980 G1): checks rulings 2 and 6 on round1.mjs's output from its cells alone, without the
# generator's own code, so a page's captions are not the generator marking its own work.
#
#     python docs/active/research/ground_gen/round1_check.py <scratch>/round1.json
#
# Per mat: each terrain's share of the 60 x 33 cells against 10 % and the biome's range (concept section 4, half a
# point either way), water at most 50 %, each terrain's biggest region of side-by-side cells at least 96 cells
# (six 128 x 128 squares) holding six Token centres 128 units apart, and the Hall on a dry cell with dry neighbours.
import json, sys

RANGES = {'mountain': {'grass': (12, 20), 'stone': (55, 70), 'water': (12, 20)},
          'bog': {'grass': (40, 50), 'stone': (10, 12), 'water': (40, 50)},
          'coast': {'grass': (20, 30), 'stone': (25, 40), 'water': (35, 45)},
          'meadow': {'grass': (60, 75), 'stone': (10, 15), 'water': (12, 25)},
          'forest': {'grass': (65, 80), 'stone': (10, 18), 'water': (10, 15)}}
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


def check(m):
    cols, rows, cells = m['cols'], m['rows'], [int(c) for c in m['cells']]
    n = len(cells)
    fails = []
    for t, name in enumerate(NAMES):
        share = 100 * cells.count(t) / n
        lo, hi = RANGES[m['biome']][name]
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
    mats = json.load(open(sys.argv[1]))['mats']
    bad = 0
    for m in mats:
        mine = check(m)
        theirs = m['fails']
        if mine:
            bad += 1
        if bool(mine) != bool(theirs):
            print('DISAGREE', m['style'], m['biome'], m['seed'], mine, theirs)
        elif mine:
            print('fails', m['style'], m['biome'], m['seed'], mine)
    print(f'{len(mats) - bad} of {len(mats)} mats meet rulings 2 and 6 by this check')


if __name__ == '__main__':
    main()
