#!/usr/bin/env python3
"""Builds the Guild Art Board, the content review page (concept_content_review.md), from the CMS data.

Run from the worktree root: python .claude/skills/content/build_board.py <out dir>
Writes <out dir>/guild_art_board.html, board.json, sprites/, and files.json (the list to pass
as the Artifact tool's `files`, with `root` = <out dir>). Then republish to the board's URL
(SKILL.md).

Reads, never writes, the MAIN checkout (the game as it is on main, where the owner Syncs and
drops new art): data/*.json, cms/plan/plan.json (the Planned stubs and plan blocks a Sync keeps
out of data/) and public/assets/. The CMS holds no art plan, so each entry's art code (have,
adapt, new) still comes from the content catalogue, through content_cms_ids.json; entries the
catalogue doesn't list read as "have" when their sprite file exists and "new" when it doesn't.

On top go the content agent's proposals, docs/active/content_drafts.json: new entries, changes and
cuts the owner hasn't ruled on, and the ids of the group in review now. They exist only on the board.
"""
import collections, glob, json, os, re, shutil, struct, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import catalogue as cat
import item_types

MATS = r'^(copper|iron|silver|mythril|gold|adamantine|darkmetal|oak|fir|birch|maple|cedar|mahogany|ebony|leather|linen|wool|silk)\s+'
SKILL_REGISTRY = ('src', 'config', 'registries', 'skillRegistry.js')
# The group for entries whose skill the game no longer has: one group, last, so the owner can cut them.
CUT_SKILL = 'cut'


def png_size(path):
    with open(path, 'rb') as f:
        return struct.unpack('>II', f.read(24)[16:24])


def live_skills(main_dir):
    """The game's skills, read from skillRegistry.js's SKILLS on main, as skill tabs: the hero sheet's
    order without the combat styles (gathering, then making, then the rest), then one Combat tab for
    the styles, then No skill and Cut skill. Also returns the combat style ids and the retired ids."""
    src = open(os.path.join(main_dir, *SKILL_REGISTRY), encoding='utf-8').read()
    body = re.search(r'export const SKILLS = \{(.*?)\n\};', src, re.S)
    if not body:
        sys.exit('build_board: SKILLS not found in ' + '/'.join(SKILL_REGISTRY))
    rows = []
    for m in re.finditer(r'^\s{4}(\w+): \{(.*?)^\s{4}\}', body.group(1), re.S | re.M):
        f = m.group(2)

        def get(k):
            hit = re.search(r'\b' + k + r":\s*(?:'([^']*)'|\"([^\"]*)\"|SKILL_\w+\.(\w+))", f)
            return next((g for g in hit.groups() if g), '') if hit else ''
        rows.append({'id': m.group(1), 'name': get('name') or m.group(1).title(),
                     'layer': get('layer').lower(), 'trade': get('trade').lower()})
    if not rows:
        sys.exit('build_board: no skills parsed from ' + '/'.join(SKILL_REGISTRY))
    retired = re.search(r'RETIRED_SKILL_IDS\s*=\s*Object\.freeze\(\[([^\]]*)\]', src)
    retired = re.findall(r"'([^']+)'", retired.group(1)) if retired else []
    styles = [r['id'] for r in rows if r['layer'] == 'combat']
    rest = [r for r in rows if r['layer'] != 'combat']
    order = ([r for r in rest if r['trade'] == 'gathering'] + [r for r in rest if r['trade'] == 'crafting']
             + [r for r in rest if r['trade'] not in ('gathering', 'crafting')])
    tabs = [(r['id'], r['name']) for r in order] + [('combat', 'Combat'), ('', 'No skill'), (CUT_SKILL, 'Cut skill')]
    return tabs, styles, retired
# Station kinds the game no longer reads (tokenConstants.RETIRED_STATION_KINDS): they narrow nothing.
RETIRED_KINDS = {'furnace', 'smithy', 'tannery', 'workbench', 'alchemy_table', 'summoning_circle'}
NO_RECIPE_KINDS = {'hideout', 'laboratory'}
# Foundations a building stands on; Farmland, Excavation and the Battlefield grow Tokens instead.
BUILDING_PLOTS = {'wood', 'stone', 'dock'}
BUILDING_TYPES = {'camp', 'market', 'promotion'}
KIND_OVERRIDE = {'token_guild_hall': 'building'}
# How an entry arrives, main ways first: the card shows the first.
HOW_ORDER = {'gather': 0, 'catch': 0, 'spawn': 1, 'grow': 1, 'regrow': 1, 'trickle': 2, 'byproduct': 2, 'rare': 3,
             'drop': 4, 'steal': 5, 'shop': 6, 'planned': 7}
TOKEN_TYPE_WORDS = {'resource': 'Resource', 'spawner': 'Spawner', 'enemy': 'Enemy', 'buff': 'Boost',
                    'station': 'Station', 'camp': 'Camp', 'market': 'Market', 'promotion': 'Promotion',
                    'context': 'Tool stand'}


def main_checkout():
    common = subprocess.run(['git', 'rev-parse', '--git-common-dir'], capture_output=True, text=True).stdout.strip()
    return os.path.dirname(os.path.abspath(common))


def read(*parts):
    with open(os.path.join(*parts), encoding='utf-8') as f:
        return json.load(f)


def words(s):
    return [re.sub(r's$', '', w) for w in re.findall(r'[a-z]+', s.lower()) if w not in ('of', 'the', 'and')]


def lst(v):
    return v if isinstance(v, list) else []


def item_refs(rows):
    return [r['itemId'] for r in lst(rows) if isinstance(r, dict) and r.get('itemId')]


def apply_drafts(doc_, view, by_id, files, ship):
    """Puts the proposals on the board: a new entry joins the view, a change or a cut marks its entry.
    A new entry's id is the CMS id it will get, so the owner's verdict stays with it."""
    review, added, based = doc_.get('review') or {}, {}, []
    for d in lst(doc_.get('drafts')):
        op, eid = d['op'], d['id']
        if op not in ('new', 'change', 'cut'):
            sys.exit(f'build_board: draft {eid} has an unknown op {op}')
        if (op == 'new') == (eid in by_id):
            sys.exit(f"build_board: draft {eid} is a {op}, but the CMS {'already has' if op == 'new' else 'does not have'} it")
        if d.get('sprite') and d['sprite'] not in files:
            sys.exit(f"build_board: draft {eid} names a sprite with no file: {d['sprite']}")
        if op == 'new':
            v = {k: d[k] for k in ('id', 'name', 'cat', 'type', 'skill', 'level', 'uses', 'gives') if k in d}
            v.update(status='draft', inGame=False, rung=cat.rung(d.get('level')), art=d.get('art', 'N'), artFrom='draft',
                     **{'from': [{'how': 'gather', 'from': f, 'skill': d['skill'], 'level': d.get('level')} for f in lst(d.get('from'))]})
            if d.get('madeWith'):
                v['recipes'] = [{'id': '', 'name': '', 'skill': d['skill'], 'level': d.get('level'), 'planned': True,
                                 'inputs': [[i, None] for i in d['madeWith']], 'stations': [], 'context': [], 'kind': 'make'}]
            v.update({k: d[k] for k in ('part', 'drops') if d.get(k)})
            if d.get('cat') == 'item':
                v['mat'] = d.get('mat') or item_types.item_type(d['name'], d.get('type'), lst(d.get('tags')), d['skill'] == 'farming')
                v['tags'] = lst(d.get('tags')) or item_types.TAGS.get(v['mat'], [])
            added[eid] = v
        else:
            v = by_id[eid]
            if d.get('art'):
                v['art'], v['artFrom'] = d['art'], 'draft'
                v.pop('artNote', None)
        v['draft'] = {'op': op, 'why': d.get('why', ''), 'changes': lst(d.get('changes')), 'at': d.get('at') or review.get('at', '')}
        # The picture a look starts from: another entry's, or none ("").
        if 'basedOn' in d:
            v.pop('adaptSprite', None)
            based.append((v, d['basedOn']))
        if d.get('needsRecipe'):
            v['draft']['changes'].append(['Recipe', '', 'needs a new recipe: everything it was made with was cut (' + ', '.join(d.get('simpler', [])) + ')'])
        elif d.get('newRecipe'):
            v['draft']['changes'].append(['Recipe', '', 'new recipe: it was made with ' + ', '.join(d['newRecipe']) + ', all cut'])
        elif d.get('simpler'):
            v['draft']['changes'].append(['Recipe', '', 'simpler now: no longer needs ' + ', '.join(d['simpler'])])
        if d.get('needsRule'):
            v['draft']['needsRule'] = d['needsRule']
        if d.get('sprite'):
            if v.get('sprite') and v['sprite'] != 'sprites/' + d['sprite'] + '.png':
                v['draft']['spriteNow'] = v['sprite']
            v['sprite'] = ship(d['sprite'])
            v.pop('sameSprite', None)
            v.pop('spriteGuess', None)
        # What the change moves on the board itself, such as the skill and level it is filed under.
        v.update(d.get('set') or {})
        v['rung'] = cat.rung(v.get('level'))
        # A blessing is a choice on a shrine's card, and the game turns a summon's enemy blue by itself: nothing to draw.
        free = v['cat'] == 'blessing' or (v.get('type') == 'Summon' and v['art'] == 'H')
        v['needsArt'] = not free and (v['art'] in ('N', 'A') or not v.get('sprite'))
    view.extend(added.values())
    by_id.update(added)
    # A new entry's ingredients and gifts are links on the other entries' cards too.
    for v in added.values():
        for x, _ in (v.get('recipes') or [{}])[0].get('inputs', []):
            if x not in by_id:
                sys.exit(f"build_board: draft {v['id']} is made with {x}, which is not on the board")
            if v['id'] not in lst(by_id[x].get('uses')):
                by_id[x]['uses'] = lst(by_id[x].get('uses')) + [v['id']]
    for d in lst(doc_.get('drafts')):
        if d['op'] != 'new' or not d.get('drops'):
            continue
        for x, chance in d['drops']:
            if x in by_id and by_id[x]['cat'] == 'item' and not any(s['from'] == d['id'] for s in by_id[x].setdefault('from', [])):
                by_id[x]['from'].append({'how': 'rare' if chance in ('rare', 'ultra') else 'drop' if d.get('type') == 'Enemy' else 'gather',
                                         'from': d['id'], 'skill': d['skill'], 'level': d.get('level')})
    # Only now, since a look may start from another proposal.
    for v, ref in based:
        base = by_id[ref].get('sprite') if ref else None
        if base and not v.get('sprite'):
            v['adaptSprite'] = base
    for eid in lst(review.get('ids')):
        if eid not in by_id:
            sys.exit(f'build_board: the review group names {eid}, which is not on the board')
        by_id[eid]['review'] = True
    show_as_proposed(by_id)
    for v in added.values():
        for ref in lst(v.get('uses')) + lst(v.get('gives')) + [s['from'] for s in v['from']]:
            if ref not in by_id:
                sys.exit(f"build_board: draft {v['id']} links to {ref}, which is not on the board")


def families(view, by_id):
    """Marks each enemy's family for the by-enemy pass: the camp that sends it, the map that builds the camp,
    and the drops nothing else gives. An entry carries fam (the camp's id, or the enemy's when no camp sends it) and famRole."""
    given = collections.defaultdict(set)
    for v in view:
        for g in lst(v.get('gives')):
            given[g].add(v['id'])

    def inputs(v):
        return [x for r in lst(v.get('recipes')) for x, _ in r.get('inputs', []) if x in by_id]

    def is_new(v):
        return (v.get('draft') or {}).get('op') == 'new'

    def join(v, key, role):
        if 'fam' not in v:
            v['fam'], v['famRole'] = key, role

    groups = []
    for camp in view:
        enemies = [g for g in lst(camp.get('gives')) if by_id.get(g, {}).get('type') == 'Enemy'] if camp.get('type') == 'Spawner' else []
        if enemies:
            groups.append((camp['id'], camp, [by_id[x] for x in enemies]))
    sent = {e['id'] for _, _, es in groups for e in es}
    groups += [(v['id'], None, [v]) for v in view if v.get('type') == 'Enemy' and v['id'] not in sent]
    for key, camp, enemies in groups:
        maps = [by_id[x] for x in inputs(camp) if by_id[x]['name'].endswith(' Map')] if camp else []
        for e in enemies:
            join(e, key, 'enemy')
        if camp:
            join(camp, key, 'camp')
        for m in maps:
            join(m, key, 'map')
            # A camp's map is a rare drop of its own enemy.
            if not m.get('from') and not given[m['id']]:
                m['from'] = [{'how': 'rare', 'from': e['id'], 'skill': e.get('skill', ''), 'level': e.get('level')} for e in enemies]
        mine = {e['id'] for e in enemies}
        for e in enemies:
            for x in lst(e.get('gives')):
                d = by_id.get(x)
                # An item the game had before a proposed enemy is not that enemy's own, whatever the board knows of its sources.
                older = d and not is_new(d) and is_new(e)
                if d and d['cat'] == 'item' and 'fam' not in d and not d.get('recipes') and not older \
                        and (given[x] | {s['from'] for s in lst(d.get('from'))}) <= mine:
                    join(d, key, 'drop')
    return len(groups)


def show_as_proposed(by_id):
    """Cards read as they would be after the proposals: the new name, the new ingredients, and no link to
    an entry proposed as a cut. The card's change lines still say what the game has now."""
    wanted = lambda v, what: next((c[2] for c in v['draft']['changes'] if c[0] == what), None) if v.get('draft') else None
    cut = {i for i, v in by_id.items() if (v.get('draft') or {}).get('op') == 'cut'}
    for v in by_id.values():
        v['name'] = wanted(v, 'Name') or v['name']
    by_name = {v['name']: i for i, v in by_id.items() if v['cat'] == 'item' and i not in cut}
    for i, v in by_id.items():
        made = wanted(v, 'Made with') or wanted(v, 'Offerings')
        if not made or i in cut:
            continue
        ids = [by_name.get(n.strip()) for n in made.split(',')]
        if None in ids:
            print(f"made with: {v['name']} names something not on the board ({made})")
            continue
        rs = v.setdefault('recipes', [])
        if not rs:
            rs.append({'id': '', 'name': '', 'skill': v['skill'], 'level': v.get('level'), 'planned': True,
                       'inputs': [], 'stations': [], 'context': [], 'kind': 'offering' if v['cat'] == 'blessing' else 'make'})
        before = {x[0]: x[1] for x in rs[0]['inputs']}
        rs[0].update(inputs=[[x, before.get(x)] for x in ids], level=v.get('level'))
        for x in before.keys() - set(ids):
            if x in by_id:
                by_id[x]['uses'] = [u for u in lst(by_id[x].get('uses')) if u != i]
        for x in ids:
            if i not in lst(by_id[x].get('uses')):
                by_id[x]['uses'] = lst(by_id[x].get('uses')) + [i]
    for i, v in by_id.items():
        if v.get('uses') and i not in cut:
            v['uses'] = [u for u in v['uses'] if u not in cut]


def main():
    out = sys.argv[1]
    main_dir = main_checkout()
    SKILLS, styles, retired = live_skills(main_dir)
    live = {k for k, _ in SKILLS}
    data = lambda f: read(main_dir, 'data', f)
    items, tokens, events = data('items.json'), data('tokens.json'), data('events.json')
    recipes, effects, hall = data('tokenRecipes.json'), data('effects.json'), data('hallStars.json')
    plan = read(main_dir, 'cms', 'plan', 'plan.json')
    blocks, planned = plan.get('entries', {}), plan.get('planned', {})

    # The catalogue only lends its art codes: the CMS has no art plan.
    def doc(name):
        p = os.path.join('docs', 'active', name)
        return p if os.path.exists(p) else os.path.join(main_dir, 'docs', 'active', name)
    catalogue = {e['id']: e for e in cat.load(doc('content_catalogue.json'))}
    cat_of = {}
    for cid, v in read(doc('content_cms_ids.json'))['ids'].items():
        if v.get('cms') and cid in catalogue:
            cat_of.setdefault(v['cms'], cid)

    # -- the records: live ones from data/, Planned stubs from the plan file -------------------
    recs = {}      # id -> (category hint, def, status)
    for kind, coll in (('items', items), ('tokens', tokens)):
        for rid, d in coll.items():
            recs[rid] = (kind, d, (blocks.get(kind, {}).get(rid) or {}).get('status') or 'live')
        for rid, d in planned.get(kind, {}).items():
            if rid not in coll:
                recs[rid] = (kind, d, 'planned')
    live_recipe_ids = {r['id'] for r in recipes}
    all_recipes = [dict(r, _status=(blocks.get('recipes', {}).get(r['id']) or {}).get('status') or 'live') for r in recipes]
    all_recipes += [dict(r, _status='planned') for r in planned.get('recipes', []) if r.get('id') not in live_recipe_ids]
    event_token = {e['typeId']: eid for eid, e in events.items() if e.get('typeId')}

    # -- stations: which Tokens make which recipes (recipePoolRegistry.recipesForToken) ----------
    def station_of(d):
        for ref in lst(d.get('effects')):
            for s in lst((effects.get(ref.get('effectId')) or {}).get('statements')):
                if s.get('keyword') == 'station' and (s.get('payload') or {}).get('skill'):
                    kind = s['payload'].get('stationKind') or None
                    return s['payload']['skill'], (None if kind in RETIRED_KINDS else kind)
        if d.get('tokenType') == 'station' and (d.get('config') or {}).get('skill'):
            return d['config']['skill'], None
        return None
    # As the ledger reads them: a working station has a config and is no Foundation.
    stations = {tid: station_of(d) for tid, d in tokens.items()
                if station_of(d) and isinstance(d.get('config'), dict) and not isinstance(d.get('foundation'), dict)}
    foundations = {tid: d['foundation'] for tid, d in tokens.items() if isinstance(d.get('foundation'), dict)}

    def stations_for(r):
        fk = lst(r.get('foundationKinds'))
        if fk:
            return [t for t, f in foundations.items() if f.get('kind') in fk and f.get('skill') == r.get('skill')]
        kinds = [k for k in lst(r.get('stationKinds')) if k not in RETIRED_KINDS]
        return [t for t, (sk, k) in stations.items() if sk == r.get('skill') and k not in NO_RECIPE_KINDS
                and (not kinds or k in kinds)]

    # -- every link, both ways ---------------------------------------------------------------
    made = collections.defaultdict(list)        # entry -> recipes whose main output it is
    sources = collections.defaultdict(list)     # entry -> other ways it arrives
    uses = collections.defaultdict(list)        # entry -> what takes it
    gives = collections.defaultdict(list)       # Token -> what it gives
    makes = collections.defaultdict(list)       # station -> what its recipes make
    built_by = {}                               # Token -> its build recipe's plot kinds

    def ref_of(rid):
        return event_token.get(rid, rid)

    def link(lst_, v):
        if v not in lst_:
            lst_.append(v)

    def sk_of(tid):
        d = tokens.get(tid) or {}
        cfg = d.get('config') or {}
        if d.get('tokenType') == 'enemy':
            return 'combat', (d.get('enemy') or {}).get('level')
        return cfg.get('skill') or '', cfg.get('skillRequired')

    for r in all_recipes:
        outs = [o for o in lst(r.get('outputs')) if o.get('itemId') or o.get('tokenId')]
        if r['_status'] == 'planned':
            outs = [{'itemId': i} for i in lst((r.get('plan') or {}).get('gives'))]
        st = stations_for(r)
        lvl = r.get('levelRequirement') if r['_status'] != 'planned' else (r.get('plan') or {}).get('level')
        rec = {'id': r['id'], 'name': r.get('name', ''), 'skill': r.get('skill', ''), 'level': lvl,
               'ms': r.get('durationMs'), 'inputs': [[i['itemId'], i.get('quantity', 1)] for i in lst(r.get('inputs')) if i.get('itemId')],
               'stations': st, 'context': [c if isinstance(c, str) else c.get('tag', '') for c in lst(r.get('requiresContext'))],
               'kind': 'build' if lst(r.get('foundationKinds')) else 'crop' if r.get('crop') else 'offering' if r.get('offering') else 'make'}
        if r['_status'] == 'planned':
            rec['planned'] = True
            rec['note'] = (r.get('plan') or {}).get('note', '')
        for n, o in enumerate(outs):
            oid = o.get('itemId') or o.get('tokenId')
            q = [o.get('minQty', 1), o.get('maxQty', 1)]
            if n == 0:
                made[oid].append(dict(rec, out=q))
                if o.get('tokenId'):
                    built_by[oid] = lst(r.get('foundationKinds'))
                for s in st:
                    link(makes[s], oid)
            else:
                sources[oid].append({'how': 'byproduct', 'from': outs[0].get('itemId') or outs[0].get('tokenId'),
                                     'skill': rec['skill'], 'level': lvl, 'chance': o.get('chance'), 'recipe': rec['name']})
        target = (outs[0].get('itemId') or outs[0].get('tokenId')) if outs else None
        for iid, _ in rec['inputs']:
            if target:
                link(uses[iid], target)
            for s in (st if rec['kind'] == 'offering' else []):
                link(uses[iid], s)

    for tid, d in tokens.items():
        me = tid
        cfg = d.get('config') or {}
        skill, level = sk_of(tid)
        enemy = d.get('tokenType') == 'enemy'
        for o in lst(cfg.get('outputs')):
            if o.get('itemId'):
                sources[o['itemId']].append({'how': 'drop' if enemy else 'gather', 'from': me, 'skill': skill,
                                             'level': level, 'chance': o.get('chance')})
                link(gives[me], o['itemId'])
        for e in lst((d.get('rareTable') or {}).get('entries')):
            if e.get('itemId'):
                sources[e['itemId']].append({'how': 'rare', 'from': me, 'skill': skill, 'level': level})
                link(gives[me], e['itemId'])
        for pool in lst(d.get('catchPools')):
            for c in lst(pool.get('catches')):
                if c.get('itemId'):
                    lv = (items.get(c['itemId'], {}).get('fish') or {}).get('level', level)
                    if not any(s['how'] == 'catch' and s['from'] == me for s in sources[c['itemId']]):
                        sources[c['itemId']].append({'how': 'catch', 'from': me, 'skill': skill or 'fishing', 'level': lv})
                    link(gives[me], c['itemId'])
            if pool.get('bait'):
                link(uses[pool['bait']], me)
        for o in lst((d.get('steal') or {}).get('outputs')):
            if o.get('itemId'):
                sources[o['itemId']].append({'how': 'steal', 'from': me, 'skill': 'crime', 'level': None})
        for o in lst(d.get('trickle')):
            if o.get('itemId'):
                sources[o['itemId']].append({'how': 'trickle', 'from': me, 'skill': '', 'level': None})
                link(gives[me], o['itemId'])
        for s in lst((d.get('spawner') or {}).get('spawns')):
            if s.get('typeId'):
                sources[s['typeId']].append({'how': 'spawn', 'from': me, 'skill': '', 'level': None})
                link(gives[me], s['typeId'])
        for into, how in (((d.get('grows') or {}).get('into'), 'grow'), ((d.get('respawn') or {}).get('into'), 'regrow')):
            if into:
                sources[into].append({'how': how, 'from': me, 'skill': '', 'level': None})
                link(gives[me], into)
        shop = d.get('shop') if isinstance(d.get('shop'), dict) else None
        if shop:
            sources[tid].append({'how': 'shop', 'from': None, 'skill': '', 'level': None, 'coins': shop.get('coins'),
                                 'price': [[i['itemId'], i.get('quantity', 1)] for i in lst(shop.get('price')) if i.get('itemId')]})
        for iid in (item_refs(cfg.get('inputs')) + item_refs((d.get('spawner') or {}).get('upkeep'))
                    + item_refs((d.get('grows') or {}).get('cost')) + item_refs((d.get('shop') or {}).get('price'))):
            link(uses[iid], me)

    other_uses = collections.defaultdict(list)  # item -> plain words (things that aren't entries)
    for star in lst(hall.get('stars')) if isinstance(hall.get('stars'), list) else (hall.get('stars') or {}).values():
        for rank in lst(star.get('ranks')):
            for iid in item_refs(rank.get('price')):
                link(other_uses[iid], 'Guild Hall star: ' + star.get('name', star.get('id', '')))

    # Planned stubs say their links in their plan block.
    for rid, (kind, d, status) in recs.items():
        if status != 'planned':
            continue
        p = d.get('plan') or {}
        for iid in lst(p.get('madeWith')):
            link(uses[iid], rid)
        for uid in lst(p.get('usedBy')):
            link(uses[rid], uid)
        for gid in lst(p.get('gives')):
            link(gives[rid], gid)
            sources[gid].append({'how': 'planned', 'from': rid, 'skill': p.get('skill', ''), 'level': p.get('level')})

    # -- sprites ---------------------------------------------------------------------------
    files = {}
    for p in sorted(glob.glob(os.path.join(main_dir, 'public', 'assets', '**', '*.png'), recursive=True), key=len):
        if re.search(r'/(items|tokens|enemies)/', p.replace('\\', '/')):
            sid = os.path.splitext(os.path.basename(p))[0]
            # Two files of one name: the owner's redrawn 64 px Token picture beats the old 32 px one.
            if sid not in files or (sid.startswith('t_') and png_size(files[sid]) == (32, 32) and png_size(p) == (64, 64)):
                files[sid] = p
    if os.path.isdir(os.path.join(out, 'sprites')):
        shutil.rmtree(os.path.join(out, 'sprites'))
    os.makedirs(os.path.join(out, 'sprites'))
    shipped = set()

    def ship(sid):
        if sid not in shipped:
            shutil.copy(files[sid], os.path.join(out, 'sprites', sid + '.png'))
            shipped.add(sid)
        return 'sprites/' + sid + '.png'

    def by_file(ws):
        best = None
        for sid in files:
            parts = set(re.sub(r's$', '', w) for w in sid.lower().split('_')[1:])
            if ws and all(w in parts for w in ws) and (best is None or len(sid) < len(best)):
                best = sid
        return best

    # -- one entry per item, Token, building and event -------------------------------------
    def best(rows):
        rows = [r for r in rows if r.get('level') is not None or r.get('skill')]
        return min(rows, key=lambda r: (r.get('level') is None, r.get('level') or 0)) if rows else None

    def place(eid, kind, d, status, catg):
        """The skill and level an entry is judged at: what makes, gathers or builds it. A building
        sits at the skill and level that build it, a node or an enemy at the work it gives."""
        if status == 'planned':
            p = d.get('plan') or {}
            return p.get('skill') or '', p.get('level')
        if kind == 'tokens':
            t = tokens.get(eid) or {}
            r = best(made.get(eid, []))
            if r and catg == 'building':
                return r['skill'], r['level']
            if t.get('tokenType') == 'enemy' or (t.get('config') or {}).get('skill'):
                return sk_of(eid)
            # A Forest, a Quarry or an enemy camp is judged with what it brings, not with the Construction that builds it.
            spawned = best([dict(zip(('skill', 'level'), sk_of(s))) for s in gives.get(eid, []) if s in tokens])
            if spawned:
                return spawned['skill'], spawned['level']
            if r:
                return r['skill'], r['level']
            camp = (t.get('camp') or {}).get('skill')
            return (camp or (stations.get(eid) or ('', None))[0] or ''), None
        r = best(made.get(eid, []))
        if r:
            return r['skill'], r['level']
        main = best([s for s in sources.get(eid, []) if s['how'] in ('gather', 'catch') and (s.get('chance') in (None, 100))])
        r = main or best([s for s in sources.get(eid, []) if s['how'] != 'trickle'])
        return (r['skill'], r['level']) if r else ('', None)

    def category(eid, kind, d, status):
        if kind == 'items':
            return 'item'
        if eid in KIND_OVERRIDE:
            return KIND_OVERRIDE[eid]
        if status == 'planned':
            c = catalogue.get((d.get('plan') or {}).get('catalogueId') or '', {}).get('category')
            return c if c in ('token', 'building') else 'building' if (d.get('plan') or {}).get('skill') == 'construction' else 'token'
        if isinstance(d.get('foundation'), dict) or d.get('tokenType') in BUILDING_TYPES:
            return 'building'
        if set(built_by.get(eid, [])) & BUILDING_PLOTS:
            return 'building'
        if d.get('tokenType') == 'station' and eid not in built_by and not eid.startswith('token_wild'):
            return 'building'
        return 'token'

    def type_words(eid, kind, d, status, catc):
        if kind == 'items':
            slot = d.get('equipSlot') or ''
            return d.get('type', '') + (f', {slot}' if slot and slot not in (d.get('type'), 'food', 'drink') else '')
        if status == 'planned':
            return (catc or {}).get('type', '')
        if isinstance(d.get('foundation'), dict):
            return 'Foundation'
        return TOKEN_TYPE_WORDS.get(d.get('tokenType'), d.get('tokenType') or '')

    view, by_id = [], {}
    order = [(rid, *recs[rid]) for rid in recs if not (recs[rid][0] == 'tokens' and rid in event_token)]
    for eid, ev in events.items():
        t = tokens.get(ev.get('typeId')) or {}
        order.append((eid, 'events', dict(t, name=ev.get('name') or t.get('name', eid), _event=ev, _token=ev.get('typeId')), 'live'))
    for eid, kind, d, status in order:
        tid = d.get('_token', eid)
        catg = 'event' if kind == 'events' else category(eid, kind, d, status)
        skill, level = place(tid, 'tokens' if kind == 'events' else kind, d, status, catg)
        was = None
        if skill in styles:
            skill = 'combat'
        elif skill and skill not in live:
            was, skill = skill, CUT_SKILL
        cid = (d.get('plan') or {}).get('catalogueId') if status == 'planned' else cat_of.get(eid) or cat_of.get(tid)
        catc = catalogue.get(cid or '')
        v = {'id': eid, 'name': d.get('name') or eid, 'status': status, 'cat': catg,
             'type': ('Event: ' + ('node' if d['_event'].get('kind') == 'node' else 'boost')) if kind == 'events'
                     else type_words(eid, kind, d, status, catc),
             'skill': skill or '', 'level': level if isinstance(level, int) else None}
        v['rung'] = cat.rung(v['level'])
        if catg == 'item':
            v['tags'] = lst(d.get('tags'))
            v['mat'] = item_types.item_type(v['name'], v['type'], v['tags'], skill == 'farming')
        if was:
            v['wasSkill'] = was.replace('_', ' ').title()
        if cid:
            v['catId'] = cid
        rs = made.get(tid, [])
        if rs:
            v['recipes'] = rs
        if status == 'planned' and not rs and (d.get('plan') or {}).get('madeWith'):
            p = d['plan']
            v['recipes'] = [{'id': '', 'name': '', 'skill': p.get('skill', ''), 'level': p.get('level'), 'planned': True,
                             'inputs': [[i, None] for i in p['madeWith']], 'stations': [], 'context': [], 'kind': 'make'}]
        src = sorted((dict(s, **{'from': ref_of(s['from'])}) if s.get('from') else s for s in sources.get(tid, []) if s.get('from') != tid),
                     key=lambda s: (HOW_ORDER.get(s['how'], 9), s.get('chance') not in (None, 100), s.get('level') is None, s.get('level') or 0))
        if src:
            v['from'] = src
        for key, table in (('uses', uses), ('gives', gives), ('makes', makes)):
            vals = [ref_of(x) for x in table.get(tid, [])]
            if vals:
                v[key] = vals
        if other_uses.get(tid):
            v['usesOther'] = other_uses[tid]
        st = stations.get(tid)
        if st:
            v['works'] = [st[0], st[1]]
        elif (d.get('camp') or {}).get('skill'):
            v['works'] = [d['camp']['skill'], 'camp']
        elif isinstance(d.get('foundation'), dict):
            v['works'] = [d['foundation'].get('skill', ''), 'foundation']
        note = (d.get('plan') or {}).get('note') or (blocks.get(kind, {}).get(eid) or {}).get('note')
        if note:
            v['planNote'] = note
        if d.get('_event'):
            v['eventOf'] = tid
        sid = d.get('sprite')
        v['inGame'] = status != 'planned'
        v['art'] = (catc or {}).get('art') or ('H' if sid in files else 'N')
        v['artFrom'] = 'catalogue' if catc and catc.get('art') else 'files'
        if catc and catc.get('artNote'):
            v['artNote'] = catc['artNote']
        if kind == 'items' and sid in files and sid.startswith('t_'):
            # A Token's picture is 64 px, an item's 32: the item still needs its own.
            v['art'], v['artFrom'] = 'N', 'files'
            v['artNote'] = "shows a Token's 64 px picture; items are 32 px"
        if sid and sid in files:
            v['sprite'] = ship(sid)
        else:
            if sid:
                v['spriteMissing'] = sid
            guess = by_file(words(v['name'])) if v['art'] in ('H', 'A') else None
            if guess:
                v['sprite'], v['spriteGuess'] = ship(guess), True
        v['needsArt'] = v['art'] in ('N', 'A') or not v.get('sprite')
        for r in rs:
            crop = next((x for x in recipes if x['id'] == r['id'] and x.get('crop')), None)
            ccat = catalogue.get(cat_of.get(r['id'], ''), {})
            if crop:
                rip = crop['crop'].get('ripeSprite')
                v['field'] = {'sprite': ship(rip) if rip in files else None, 'art': ccat.get('art', 'H' if rip in files else 'N'),
                              'name': ccat.get('name', r['name'] + ' field')}
                if v['field']['art'] in ('N', 'A'):
                    v['needsArt'] = True
        view.append(v)
        by_id[eid] = v

    # Stand-ins for what is to be adapted and has no sprite yet: the drawn entry of its own sort
    # (item or Token) sharing its last word and most of its other words, else a file by that word.
    drawn = [v for v in view if v.get('sprite') and v['art'] == 'H' and not v.get('spriteGuess')]
    shares = collections.defaultdict(list)
    for v in view:
        if v.get('sprite'):
            shares[v['sprite']].append(v['id'])
    for v in view:
        if len(shares.get(v.get('sprite'), [])) > 1:
            v['sameSprite'] = [i for i in shares[v['sprite']] if i != v['id']]
        ws = words(v['name'])
        if v.get('sprite') or v['art'] != 'A' or not ws:
            continue
        near = None
        for d in drawn:
            dw = set(words(d['name']))
            if d['id'] == v['id'] or (d['cat'] == 'item') != (v['cat'] == 'item') or ws[-1] not in dw:
                continue
            key = (len(set(ws) & dw), -len(d['name']))
            if near is None or key > near[0]:
                near = (key, d)
        if near:
            v['adaptFrom'], v['adaptSprite'] = near[1]['name'], near[1]['sprite']
        else:
            sid = by_file(ws[-1:])
            if sid:
                v['adaptFrom'], v['adaptSprite'] = sid, ship(sid)

    drafts = read(doc('content_drafts.json')) if os.path.exists(doc('content_drafts.json')) else {}
    # The supply chain overhaul's proposals are kept in a file of their own (mk_overhaul.py).
    if os.path.exists(doc('content_drafts_overhaul.json')):
        more = read(doc('content_drafts_overhaul.json'))
        drafts.setdefault('drafts', []).extend(more['drafts'])
        ids = lst((drafts.get('review') or {}).get('ids'))
        drafts['review'] = dict(more['review'], ids=ids + [i for i in more['review']['ids'] if i not in set(ids)])
    apply_drafts(drafts, view, by_id, files, ship)
    n_fams = families(view, by_id)

    names = {v['id']: v['name'] for v in view}
    for tid, d in tokens.items():
        names.setdefault(tid, d.get('name', tid))
    for iid, d in items.items():
        names.setdefault(iid, d.get('name', iid))
    board = {'format': 'guild-content-review', 'version': 1,
             'skills': [{'id': k, 'name': n} for k, n in SKILLS],
             'rungs': [n for _, n in reversed(cat.RUNGS)] + ['Unplaced'],
             'names': {k: n for k, n in names.items() if k not in by_id},
             'review': (drafts.get('review') or {}).get('name', ''),
             'mats': item_types.ORDER,
             'entries': view}
    with open(os.path.join(out, 'board.json'), 'w', encoding='utf-8') as f:
        json.dump(board, f, ensure_ascii=False, separators=(',', ':'))
    shutil.copy(os.path.join(HERE, 'board.html'), os.path.join(out, 'guild_art_board.html'))
    listed = ['board.json'] + ['sprites/' + s + '.png' for s in sorted(shipped)]
    with open(os.path.join(out, 'files.json'), 'w') as f:
        json.dump(listed, f)

    # The summary a session reads before republishing.
    c = collections.Counter
    print(f"{len(view)} entries from {main_dir}: {dict(c(v['cat'] for v in view))}; "
          f"{sum(v['status'] == 'planned' for v in view)} Planned, {dict(c(v['status'] for v in view))}")
    print(f"in review: {drafts.get('review', {}).get('name', 'nothing')}, {sum(bool(v.get('review')) for v in view)} entries; "
          f"proposals {dict(c(v['draft']['op'] for v in view if v.get('draft')))}")
    print('by skill:', ', '.join(f"{n} {sum(v['skill'] == k for v in view)}" for k, n in SKILLS))
    print(f"art {dict(c(v['art'] for v in view))} ({sum(v['artFrom'] == 'catalogue' for v in view)} codes from the catalogue); "
          f"needs art {sum(v['needsArt'] for v in view)} ({sum(v['needsArt'] and v['inGame'] for v in view)} in the game); "
          f"{len(shipped)} sprites; sprite files missing: {[v['name'] for v in view if v.get('spriteMissing')]}")
    print('live skills (' + '/'.join(SKILL_REGISTRY) + '):', ', '.join(k for k, _ in SKILLS[:-3]),
          '+ combat styles', ', '.join(styles), '| retired:', ', '.join(retired))
    print('under Cut skill:', ', '.join(f"{v['name']} ({v['id']}, was {v['wasSkill']})" for v in view if v.get('wasSkill')) or 'none')
    many = [f"{v['name']} ({len(v['recipes'])})" for v in view if len(v.get('recipes', [])) > 1]
    print(f"recipes attached {sum(len(v.get('recipes', [])) for v in view)}; entries with several: {', '.join(many) or 'none'}")
    print(f"enemy families {n_fams}: {dict(c(v['famRole'] for v in view if v.get('fam')))}")
    print('files list:', os.path.join(out, 'files.json'))


if __name__ == '__main__':
    main()
