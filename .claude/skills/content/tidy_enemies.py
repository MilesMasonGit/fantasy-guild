#!/usr/bin/env python3
"""Brings every proposed enemy to one shape: one enemy, one camp that sends it, one map that builds the camp.

    python tidy_enemies.py [verdicts.json]

Patches docs/active/content_drafts.json and content_drafts_overhaul.json in place; safe to run again.
verdicts.json is the board's verdicts ({id: {verdict}} or {id: {data: {verdict}}}): a camp whose
enemies are all cut gets no new map.

- A proposed camp with a map is built with that map (madeWith), as the game's own camps are.
- A proposed camp with neither a map nor a lure recipe gets a map, "<Camp> Map".
- MOVES: an enemy the owner kept whose camp was cut moves to the kept camp of the same theme.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, '..', '..', '..', 'docs', 'active')
FILES = ['content_drafts.json', 'content_drafts_overhaul.json']
MAP_WHY = 'Every camp has a map that builds it, dropped by its own enemy.'
# enemy -> (the camp it moves to, the camp it leaves)
MOVES = {'token_rat': ('token_sewer_grate', 'token_rat_hole'),
         'token_great_hare': ('token_rabbit_warren', 'token_moonlit_warren')}


def write(path, doc, drafts):
    head = json.dumps({k: v for k, v in doc.items() if k != 'drafts'}, ensure_ascii=False)[:-1]
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(head + ', "drafts": [\n' + ',\n'.join('  ' + json.dumps(d, ensure_ascii=False) for d in drafts) + '\n]}\n')


def main():
    verdicts = {}
    if len(sys.argv) > 1:
        raw = json.load(open(sys.argv[1], encoding='utf-8'))
        verdicts = {k: (v.get('data') or v).get('verdict', '') for k, v in raw.items()}
    docs = {f: json.load(open(os.path.join(DOCS, f), encoding='utf-8')) for f in FILES}
    by_id = {d['id']: d for f in FILES for d in docs[f]['drafts']}
    home = {d['id']: f for f in FILES for d in docs[f]['drafts']}
    said = []

    for enemy, (to, old) in MOVES.items():
        e, camp, left = by_id.get(enemy), by_id.get(to), by_id.get(old)
        if not (e and camp and left) or camp.get('gives') == [enemy]:
            continue
        camp.update(gives=[enemy], level=e['level'], why='sends the ' + e['name'])
        left['gives'] = []
        e['changes'] = [['Comes from', '', camp['name']] if c[0] == 'Comes from' else c for c in e['changes']]
        said.append(f"{e['name']} now comes from {camp['name']} (was {left['name']})")

    added = 0
    for f in FILES:
        new = []
        for camp in docs[f]['drafts']:
            if camp['op'] != 'new' or camp.get('type') != 'Spawner' or not camp.get('gives'):
                continue
            enemies = camp['gives']
            map_id = 'item_' + camp['id'][len('token_'):] + '_map'
            if map_id in by_id:
                if map_id not in camp.get('madeWith', []):
                    camp['madeWith'] = [map_id] + camp.get('madeWith', [])
                continue
            if camp.get('madeWith') or all(verdicts.get(x) == 'cut' for x in enemies):
                continue
            names = [by_id[x]['name'] for x in enemies if x in by_id]
            m = {'op': 'new', 'id': map_id, 'name': camp['name'] + ' Map', 'cat': 'item', 'type': 'material', 'skill': 'combat',
                 'level': camp.get('level'), 'art': 'A', 'at': camp.get('at') or docs[f]['review']['at'], 'why': MAP_WHY}
            if camp.get('part'):
                m['part'] = camp['part']
            m['changes'] = [['Comes from', '', (', '.join(names) or 'its enemy') + ', rarely'], ['Builds', '', camp['name']]]
            camp['madeWith'] = [map_id]
            by_id[map_id] = m
            new.append((camp['id'], m))
            added += 1
        # Each map sits right after its camp.
        for camp_id, m in new:
            at = next(i for i, d in enumerate(docs[f]['drafts']) if d['id'] == camp_id)
            docs[f]['drafts'].insert(at + 1, m)
            docs[f]['review']['ids'].append(m['id'])
        write(os.path.join(DOCS, f), docs[f], docs[f]['drafts'])
    print(f"tidy_enemies: {added} camp maps added; " + ('; '.join(said) or 'no enemy moved'))
    camps = [d for d in by_id.values() if d['op'] == 'new' and d.get('type') == 'Spawner' and d.get('gives')]
    print(f"{len(camps)} proposed camps with an enemy: {sum(bool(d.get('madeWith')) for d in camps)} have a way to be built, "
          f"{[d['name'] for d in camps if not d.get('madeWith')][:20]} do not (their enemies are cut)")


if __name__ == '__main__':
    main()
