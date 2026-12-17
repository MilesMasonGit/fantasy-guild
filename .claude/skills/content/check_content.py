#!/usr/bin/env python3
"""Reads the content catalogue and reports questions, not errors.

Run from the worktree root: python .claude/skills/content/check_content.py [marks.json] [verdicts.json] [comments.json]
- ids used twice, and ingredients or outputs that point at no entry
- levels used twice in one skill's recipes
- ingredients with no source (not made, not given, no 'from')
- materials no recipe uses
- entries with no art code
With the board's collections saved as JSON (an ArtifactData list of 'marks' and of 'verdicts'),
it also lists the locked entries (Looks right, or a lock from the old board), the Change and Cut
notes waiting, notes given with no verdict, the owner's open comments ('comments', docs with a
'text'), and marks or verdicts whose entry no longer exists. The board keys them by CMS id
(older marks by catalogue id); content_cms_ids.json turns one into the other.
Open levels and unfinished chains are expected.
"""
import collections, json, os, re, subprocess, sys

sys.path.insert(0, os.path.dirname(__file__))
import catalogue as cat

RECIPE_SKIP_TYPES = {'Material', 'Ingredient', 'Catch', 'Mote', 'Herb'}
# Materials that are made for later skills or a mechanism still to come.
MATERIAL_WAITS = ('Arrowheads', 'Wire', 'Chain', 'Gears', 'Nails', 'Plank', 'Band', 'Seedling')


def main():
    entries = cat.load()
    by_id = {}
    twice = []
    for e in entries:
        if e['id'] in by_id:
            twice.append(e['id'])
        by_id[e['id']] = e
    uses, gives = cat.users(entries), cat.givers(entries)

    dangling = collections.defaultdict(list)
    for e in entries:
        for i in e.get('madeWith', []) + e.get('gives', []):
            if i not in by_id:
                dangling[i].append(e['name'])

    levels = collections.defaultdict(list)
    for e in entries:
        if e.get('level') is not None and e.get('madeWith') and e.get('type') not in RECIPE_SKIP_TYPES:
            levels[(e['skill'], e['level'])].append(e['name'])
    dupes = [f"{s} {l}: {', '.join(n)}" for (s, l), n in sorted(levels.items(), key=lambda x: (x[0][0], x[0][1])) if len(n) > 1]

    no_source = sorted(f"{by_id[i]['name']} (used by {', '.join(by_id[u]['name'] for u in uses[i][:3])})"
                       for i in uses if i in by_id and not by_id[i].get('madeWith')
                       and i not in gives and not by_id[i].get('from'))
    # Construction's costs are a rule by tier on its page, not per building.
    page = open(os.path.join('docs', 'active', 'content_construction.md'), encoding='utf-8').read()
    costs = page.split('## Costs by tier', 1)[-1].split('\n## ', 1)[0]
    unused = sorted(f"{e['name']} ({e.get('skill', '')} {e.get('level')})" for e in entries
                    if e.get('type', '').lower() == 'material' and e['id'] not in uses and e['name'] not in costs
                    and not e['name'].endswith(MATERIAL_WAITS))
    no_art = sorted(f"{e['name']} ({e.get('skill') or e.get('from', 'no source')})" for e in entries if not e.get('art'))

    print(f'{len(entries)} entries in {cat.PATH}.\n')
    for title, rows in (('Ids used twice', twice),
                        ('Links to no entry', [f"{k}: from {', '.join(v[:3])}" for k, v in sorted(dangling.items())]),
                        ('Levels used twice in one skill', dupes),
                        ('Ingredients with no source', no_source),
                        ('Materials no recipe uses (they may wait on a later skill)', unused),
                        ('Entries with no art code', no_art)):
        print(title + ':')
        print('\n'.join('  ' + r for r in rows) or '  none')
        print()

    if len(sys.argv) > 1:
        # The page reads an old mark by catalogue id and a verdict by CMS id: fold both onto the CMS id,
        # and let a verdict doc win over an old lock, as the page does.
        to_cms, to_cat = {}, {}
        ids_path = os.path.join('docs', 'active', 'content_cms_ids.json')
        if os.path.exists(ids_path):
            for cid, v in json.load(open(ids_path, encoding='utf-8'))['ids'].items():
                if v.get('cms'):
                    to_cms[cid] = v['cms']
                    to_cat.setdefault(v['cms'], cid)
        rows, comments = {}, []
        for path in sys.argv[1:]:
            got = json.load(open(path, encoding='utf-8'))
            docs = got.get('documents', got) if isinstance(got, dict) else got
            for d in docs:
                key = d.get('id') or d.get('doc_id')
                data = dict(d.get('data', d))
                if 'text' in data and 'verdict' not in data and 'locked' not in data:
                    if not data.get('deleted'):
                        comments.append(data)
                    continue
                row = rows.setdefault(to_cms.get(key, key), {})
                if 'verdict' not in data and 'verdict' in row:
                    data.pop('locked', None)
                row.update(data)
        cms_ids = set()
        common = subprocess.run(['git', 'rev-parse', '--git-common-dir'], capture_output=True, text=True).stdout.strip()
        main_dir = os.path.dirname(os.path.abspath(common)) if common else ''
        for f in ('items.json', 'tokens.json', 'events.json'):
            if os.path.exists(os.path.join(main_dir, 'data', f)):
                cms_ids |= set(json.load(open(os.path.join(main_dir, 'data', f), encoding='utf-8')))
        plan_path = os.path.join(main_dir, 'cms', 'plan', 'plan.json')
        if os.path.exists(plan_path):
            for coll in json.load(open(plan_path, encoding='utf-8')).get('planned', {}).values():
                cms_ids |= set(coll) if isinstance(coll, dict) else {r.get('id') for r in coll}
        # The proposals on the board (content_drafts.json): a new one's id isn't in the CMS yet.
        drafts_path = os.path.join('docs', 'active', 'content_drafts.json')
        drafts = {d['id']: d for d in json.load(open(drafts_path, encoding='utf-8'))['drafts']} if os.path.exists(drafts_path) else {}
        cms_ids |= {k for k, d in drafts.items() if d['op'] == 'new'}
        name = lambda k: drafts[k]['name'] if drafts.get(k, {}).get('name') else by_id[to_cat[k]]['name'] if to_cat.get(k) in by_id else by_id[k]['name'] if k in by_id else k
        verdict = lambda r: r.get('verdict') if 'verdict' in r else ('ok' if r.get('locked') else '')
        waiting = lambda r, v: r.get('verdict') == v and not r.get('handled')
        locked = sorted(name(k) for k, r in rows.items() if verdict(r) == 'ok')
        notes = lambda v: sorted(f"{name(k)} ({k}): {r.get('note') or 'no note'}" for k, r in rows.items() if waiting(r, v))
        bare = sorted(f"{name(k)} ({k}): {r['note']}" for k, r in rows.items()
                      if not r.get('verdict') and (r.get('note') or '').strip() and not r.get('handled'))
        open_c = [f"[{c.get('about') or 'general'}] {c.get('at', '')[:10]}: {c['text']}"
                  for c in sorted(comments, key=lambda c: c.get('at', '')) if not c.get('handled')]
        art_note = re.compile(r'^(will )?needs? (new )?art\.?$', re.I)
        for r in rows.values():
            # Needs art: the entry is right and waits only for its picture (board.html, kindOf).
            if r.get('verdict') == 'art' or (r.get('verdict') == 'change' and r.get('at', '') < '2026-12-17T03:02:54.000Z' and art_note.match((r.get('note') or '').strip())):
                r['verdict'] = 'ok'
        agreed = {'new': 'ok', 'change': 'ok', 'cut': 'cut'}
        says = lambda d, r: ('no answer yet' if not verdict(r) or (verdict(r) != 'ok' and r.get('handled')) else
                             'agreed' if verdict(r) == agreed[d['op']] else
                             {'ok': 'keep it', 'cut': 'cut it', 'change': 'change it'}[verdict(r)]
                             ) + (f" ({r['note']})" if r.get('note') and not r.get('handled') else '')
        answers = [f"{d['op']}: {name(k)} ({k}): {says(d, rows.get(k, {}))}" for k, d in drafts.items()]
        lost = sorted(k for k, r in rows.items() if k not in cms_ids and k not in by_id and not r.get('handled')) if cms_ids else []
        for title, items in (('Proposals on the board and what the owner said', answers), ('Locked entries (ask the owner before changing these)', locked),
                             ('Change it notes waiting', notes('change')), ('Cut notes waiting', notes('cut')),
                             ('Notes with no verdict waiting', bare), ('Comments open (oldest first)', open_c),
                             ('Marks or verdicts whose entry is gone (renamed id?)', lost)):
            print(title + ':')
            print('\n'.join('  ' + n for n in items) or '  none')
            print()
    return 0


if __name__ == '__main__':
    sys.exit(main())
