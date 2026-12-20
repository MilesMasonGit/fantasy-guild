"""Turns the supply chain overhaul's working files into proposals for the Guild Art Board.

Usage: python mk_overhaul.py <folder of *.jsonl> [stamp] [board.json, for names] [extra drops .json]
Writes docs/active/content_drafts_overhaul.json, which build_board.py reads beside content_drafts.json.
Each line of a working file is one entry: id, name, cat, type, skill, level, madeWith, from, gives,
drops [{id, chance}], use, effect, look, why, needsRule.
"""
import glob, json, os, sys, datetime

CHANCE = (('common', 'Often'), ('uncommon', 'Sometimes'), ('rare', 'Rarely'), ('ultra', '0.1 %'))
OUT = os.path.join('docs', 'active', 'content_drafts_overhaul.json')


def main():
    src = sys.argv[1]
    at = (sys.argv[2] if len(sys.argv) > 2 else '') or datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:00.000Z')
    rows, wave = [], {}
    for f in sorted(glob.glob(os.path.join(src, '*.jsonl'))):
        for l in open(f, encoding='utf-8'):
            if l.strip():
                e = json.loads(l)
                rows.append(e)
                wave[e['id']] = os.path.basename(f)[:-6]
    # Drops a later working file asked for on an enemy written earlier: {enemy id: [[item id, chance]]}.
    if len(sys.argv) > 4:
        by = {e['id']: e for e in rows}
        for eid, more in json.load(open(sys.argv[4], encoding='utf-8')).items():
            have = {x['id'] for x in by[eid].setdefault('drops', [])}
            by[eid]['drops'] += [{'id': i, 'chance': c} for i, c in more if i not in have]
    names = {e['id']: e['name'] for e in rows}
    board = json.load(open(sys.argv[3], encoding='utf-8')) if len(sys.argv) > 3 else None
    if board:
        names.update({v['id']: v['name'] for v in board['entries'] if v['id'] not in names})
        names.update({k: v for k, v in board.get('names', {}).items() if k not in names})
    nm = lambda i: names.get(i, i)
    ultra = {x['id'] for e in rows for x in e.get('drops') or [] if x['chance'] == 'ultra'}
    drafts = []
    for e in rows:
        d = {'op': 'new', 'id': e['id'], 'name': e['name'], 'cat': e['cat'], 'type': e['type'], 'skill': e['skill'],
             'level': e['level'], 'art': 'N', 'at': at, 'why': e.get('why', ''), 'part': wave[e['id']]}
        ch = []
        if e.get('madeWith'):
            d['madeWith'] = e['madeWith']
        if e.get('from'):
            ch.append(['Comes from', '', e['from']])
        drops = e.get('drops') or []
        gives = list(dict.fromkeys(list(e.get('gives') or []) + [x['id'] for x in drops]))
        if gives:
            d['gives'] = gives
        if drops:
            d['drops'] = [[x['id'], x['chance']] for x in drops]
            said = [f"{label}: {', '.join(nm(x['id']) for x in drops if x['chance'] == key)}"
                    for key, label in CHANCE if any(x['chance'] == key for x in drops)]
            ch.append(['Drops', '', '. '.join(said)])
        if e['id'] in ultra:
            ch.append(['Rarity', '', 'a 0.1 % find'])
        for key, label in (('use', 'Used for'), ('effect', 'Effect'), ('look', 'Look')):
            if e.get(key):
                ch.append([label, '', e[key]])
        d['changes'] = ch
        if e.get('needsRule'):
            d['needsRule'] = e['needsRule']
        drafts.append(d)
    doc = {'format': 'fantasy-guild-content-drafts', 'version': 1,
           'review': {'name': 'Supply chain overhaul', 'at': at, 'ids': [d['id'] for d in drafts]}}
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        head = json.dumps(doc, ensure_ascii=False)[:-1]
        f.write(head + ', "drafts": [\n' + ',\n'.join('  ' + json.dumps(d, ensure_ascii=False) for d in drafts) + '\n]}\n')
    print(f'{len(drafts)} proposals written to {OUT}; {len(ultra)} are 0.1 % finds')


if __name__ == '__main__':
    main()
