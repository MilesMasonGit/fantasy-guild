import json, sys
out = sys.argv[1]
A = 'assets/backgrounds/'
grab = ['vein', 'tree', 'station', 'field', 'spot', 'foundation', 'hideout', 'lab', 'circle', 'shrine', 'enemy', 'camp',
        'workshop', 'kitchen', 'apothecary', 'builders', 'crab', 'wolf', 'slime']

TODAY = [
    ('vein', 'Gathering node', 'Copper Vein. Scene: b_mine (mining). Stats, Loot, Rare Loot, Mastery dial, Events.'),
    ('station', 'Station, recipe', 'Blacksmith. Scene: b_smithy. Recipe face has no heading; Change recipe button.'),
    ('field', 'Field', 'Wheat Field. No farming scene: plain. The crop sits in the recipe face ("Change crop").'),
    ('spot', 'Fishing spot', 'Scene: b_fishing. Fish and Catches replace Loot; no recipe face.'),
    ('foundation', 'Foundation', 'Wood Foundation. Plain. The recipe face says "Change building"; no heading.'),
    ('hideout', 'Crime Hideout', 'Plain. Target face with a heading ("Robs") and the odds inside it; "Steals", not Loot; Rare Loot inside Steals.'),
    ('lab', 'Laboratory', 'Plain. Target face with a heading ("Studies"), the dial right under it; no Loot (studying makes nothing).'),
    ('circle', 'Summoning Circle', 'QA Circle (none in the content yet). Plain. What it calls is only the recipe name: the summon is not a Loot row.'),
    ('shrine', 'Shrine', 'Nature Shrine. Plain (Faith has no scene).'),
    ('enemy', 'Enemy', 'Goblin. Plain (an enemy has no activity). HP bar in the stats, then Fight, Loot (Rare Loot when it has a table), the dial last; no scene even with a style.'),
    ('camp', 'Enemy camp', 'Goblin Camp. Plain (its spawn is an enemy). Events and the enemy\'s dial only.'),
]

def col(kind, label, note='', tf=None, sub=None):
    c = {'kind': kind, 'label': label, 'note': note}
    if tf: c['tf'] = tf
    if sub: c['sub'] = sub
    return c

shots = []
shots.append({
    'name': 'today_all',
    'title': '1. The card today, every kind of Token (full height, as the game draws it)',
    'sub': 'One frame already: the same header (name, Limes, book, X), the same chamfer edge and the same sections. What differs by accident is noted under each card. Heights are the whole card; the game caps a card at 75 % of the window and scrolls the rest.',
    'rows': [
        [col(k, l, n + ' {fit}.') for k, l, n in TODAY[:6]],
        [col(k, l, n + ' {fit}.') for k, l, n in TODAY[6:]],
    ],
})

FIVE = [('vein', 'Gathering node'), ('station', 'Station, recipe'), ('hideout', 'Crime Hideout'), ('circle', 'Summoning Circle'), ('enemy', 'Enemy')]
shots.append({
    'name': 'today_five',
    'title': '2. Today, the five cards the proposals are shown on',
    'sub': 'The same cards as in picture 1, for side-by-side reading against A, B and C.',
    'rows': [[col(k, l, '{fit}.') for k, l in FIVE]],
})

PROPOSALS = {
    'A': ('3. Proposal A: today\'s order, made the rule',
          'Stat block first (captions kept), then the choice face, the same on every card: a heading (Recipe, Crop, Builds, Calls, Robs, Studies), the pick, the skill\'s own lines, the Change button. Then Requires, Loot, Rare Loot, the dial, Events. Fixes only the accidental differences: a Hideout\'s Steals reads Loot with Rare Loot in its own section; the Circle names the summon it calls (art, skill, charges).'),
    'B': ('4. Proposal B: what it does, first',
          'The choice face sits straight under the name, above everything; the stat block becomes one line with no captions (hover still names each number); what it uses and what it makes read as one block with no rule between (Uses, then Makes; the Circle: Spends, then Calls).'),
    'C': ('5. Proposal C: the numbers in the name band',
          'The stat line moves into the dark name band (an enemy\'s HP bar too), the art window between name and panel halves (96 px to 48 px), and the choice face\'s Change button sits on its heading line. The order below is A\'s.'),
}
for key, (title, sub) in PROPOSALS.items():
    shots.append({
        'name': f'proposal_{key}',
        'title': title,
        'sub': sub,
        'rows': [[col(k, f'{key}: {l}', '{fit}.', tf=[key]) for k, l in FIVE]],
    })

# Backgrounds per skill: (skill, label, card kind, stand-in scene, tone, watermark icon, extra transforms)
S = 'assets/skills/'
SKILLS = [
    ('mining', 'Mining', 'vein', 'cards/b_mine.png', '#8b5cf6', 's_mining', []),
    ('forestry', 'Forestry', 'tree', 'area/b_lush_forest.png', '#22c55e', 's_logging', []),
    ('fishing', 'Fishing', 'spot', 'skills/b_fishing.png', '#3b82f6', 's_fishing', []),
    ('farming', 'Farming', 'field', 'area/b_farmland.png', '#84cc16', 's_farming', []),
    ('smithing', 'Smithing', 'station', 'station/b_smithy.png', '#f97316', 's_smithing', []),
    ('crafting', 'Crafting', 'workshop', 'station/b_clay_kiln.png', '#eab308', 's_crafting', []),
    ('cooking', 'Cooking', 'kitchen', 'station/b_kitchen.png', '#ef4444', 's_cooking', []),
    ('alchemy', 'Alchemy', 'apothecary', 'cards/b_cellar.png', '#06b6d4', 's_flask', []),
    ('construction', 'Construction', 'foundation', 'area/b_guild_hall_castle.png', '#a16207', 's_industry', []),
    ('fletching', 'Fletching (mock)', 'workshop', 'area/b_forest_ruins.png', '#ca8a04', 's_ranged', [['rename', "Fletcher's Lodge"], ['skillIcon', '/assets/skills/s_ranged.png']]),
    ('tailor', 'Tailor (mock)', 'workshop', 'area/b_fishing_village.png', '#ec4899', 's_crafting', [['rename', "Tailor's Shop"]]),
    ('enchanting', 'Enchanting (mock)', 'workshop', 'area/b_village_occult.png', '#a78bfa', 's_magic', [['rename', "Enchanter's Tower"], ['skillIcon', '/assets/skills/s_magic.png']]),
    ('faith', 'Faith', 'shrine', 'cards/b_wishing_well.png', '#facc15', 's_nature', []),
    ('summoning', 'Summoning', 'circle', 'area/b_hidden_valley.png', '#38bdf8', 's_occult', []),
    ('crime', 'Crime', 'hideout', 'cards/b_tavern.png', '#f59e0b', 's_crime', []),
    ('science', 'Science', 'lab', 'area/b_library.png', '#14b8a6', 's_flask', []),
    ('melee', 'Melee (enemy)', 'crab', 'invasion/b_invasion_battlefield.png', '#dc2626', 's_melee', []),
    ('ranged', 'Ranged (enemy)', 'enemy', 'invasion/b_invasion_forest.png', '#65a30d', 's_ranged', []),
    ('magic', 'Magic (enemy)', 'slime', 'area/b_jungle_temple.png', '#c026d3', 's_magic', []),
    ('stealth', 'Stealth (enemy)', 'wolf', 'area/b_swamp.png', '#475569', 's_crime', []),
]
TREAT = {
    'scene': ('6. Background treatment 1: the scene behind the whole card (today\'s way), a stand-in for every skill',
              'The skill\'s picture fills the card at a whole multiple (2x), a 96 px window of it between the name and a see-through dark panel, as Mining, Smithing, Cooking and Fishing cards do today. Stand-ins are existing pictures; "mock" cards are the Workshop renamed (no Token of that skill yet). Top 330 px of each card shown.'),
    'strip': ('7. Background treatment 2: the scene as a strip behind the name only, the panel in the skill\'s colour bands',
              'The picture shows only behind the name and a 40 px strip under it; the panel below wears the coloured pixel bands every full panel has (brief 400 B1, panelBackdrop.js) in the skill\'s colour. Shorter than treatment 1 by 56 px; the text never sits on the picture. Top 330 px shown.'),
    'bands': ('8. Background treatment 3: colour bands and a faint skill icon, no picture',
              'No scene: the whole card wears the skill\'s pixel bands (the panels\' backdrop, one colour per skill) with the skill icon drawn at 6x, faint, under the name. Needs no art beyond the 16 px skill icons (several are stand-ins too). Top 330 px shown.'),
}
for key, (title, sub) in TREAT.items():
    rows, row = [], []
    for skill, label, kind, bg, tone, icon, extra in SKILLS:
        if key == 'scene':
            tf = extra + [['scene', '/' + A + bg]]
            note = f'b_{bg.split("b_")[1][:-4]}'
        elif key == 'strip':
            tf = extra + [['strip', '/' + A + bg, tone]]
            note = f'b_{bg.split("b_")[1][:-4]}, bands {tone}'
        else:
            tf = extra + [['bands', tone, '/' + S + icon + '.png']]
            note = f'bands {tone}, icon {icon}'
        row.append(col(kind, label, note, tf=tf))
        if len(row) == 5:
            rows.append(row); row = []
    if row: rows.append(row)
    shots.append({'name': f'bg_{key}', 'title': title, 'sub': sub, 'crop': 330, 'rows': rows})


# The page's head and the stand-in table, drawn on the stage in the game's own type.
G = 'color:var(--color-ui-gold);font-weight:bold'
head = (
 '<div style="display:flex;flex-direction:column;gap:10px;max-width:1700px">'
 '<div>Brief 970 P6 (T-800). Every card below is the game\'s own card, opened on the mat of a new guild and photographed; the proposals and backgrounds move and restyle the real card\'s parts. Nothing is built yet: pick, then one look is built.</div>'
 f'<div><span style="{G}">Pick 1: the middle.</span> Picture 1 is today, every kind of Token. Pictures 3, 4, 5 are A, B, C on five cards (picture 2 is today on the same five). The frame (chamfer edge, name band, Limes, book, X, Demolish at the foot) is the same in all three; only the order, where the choice sits and how the numbers read change.</div>'
 f'<div><span style="{G}">Pick 2: the background.</span> Pictures 6, 7, 8: three treatments on one card of every skill, with a stand-in picture or colour chosen from what exists. The table at the end names each stand-in and what you would draw.</div>'
 f'<div><span style="{G}">Heights</span> are the whole card at the default text size; the game caps a card at 75 % of the window and scrolls the rest, so "scrolls under 720 px" means a 720 px tall window shows a scroll arrow.</div>'
 '<div class="ui-text-small text-gi-muted">QA marks: the Hideout, Laboratory and Circle are QA scene Tokens (the Circle and its summon are made in memory: no Circle is in the content yet); "QA skill XP" on a dial is the Science scene\'s test ladder. Mock cards are the Workshop renamed.</div>'
 '</div>')
shots.insert(0, {'name': 'page_head', 'title': 'Token cards per skill: layouts and backgrounds (comparison page)', 'html': head})

ROWS = [
 ('Mining', 'cards/b_mine', 'in use today', 'keep, or redraw'),
 ('Forestry', 'area/b_lush_forest', 'area banner', 'new'),
 ('Fishing', 'skills/b_fishing', 'in use today', 'keep'),
 ('Farming', 'area/b_farmland', 'area banner', 'new'),
 ('Smithing', 'station/b_smithy', 'in use today', 'keep'),
 ('Crafting', 'station/b_clay_kiln', 'unused station picture', 'new (or keep the kiln)'),
 ('Cooking', 'station/b_kitchen', 'in use today', 'keep'),
 ('Alchemy', 'cards/b_cellar', "the Cellar Token's own picture", 'new'),
 ('Construction', 'area/b_guild_hall_castle', 'area banner', 'new'),
 ('Fletching', 'area/b_forest_ruins', 'area banner; no Token yet', 'new'),
 ('Tailor', 'area/b_fishing_village', 'area banner; no Token yet', 'new'),
 ('Enchanting', 'area/b_village_occult', 'area banner; no Token yet', 'new'),
 ('Faith', 'cards/b_wishing_well', "the Wishing Well's own picture", 'new'),
 ('Summoning', 'area/b_hidden_valley', 'area banner', 'new'),
 ('Crime', 'cards/b_tavern', "the Tavern's own picture", 'new'),
 ('Science', 'area/b_library', 'area banner', 'new'),
 ('Melee (enemies)', 'invasion/b_invasion_battlefield', 'invasion picture', 'new, or one fight scene for all four'),
 ('Ranged (enemies)', 'invasion/b_invasion_forest', 'invasion picture', 'as Melee'),
 ('Magic (enemies)', 'area/b_jungle_temple', 'area banner', 'as Melee'),
 ('Stealth (enemies)', 'area/b_swamp', 'area banner', 'as Melee'),
]
tone = {k: v for k, _, _, _, v, _, _ in [(x[1].split(' ')[0], 0, 0, 0, x[4], 0, 0) for x in SKILLS]}
td = 'padding:3px 10px;border-top:2px solid rgba(255,255,255,0.12);vertical-align:top'
th = 'padding:3px 10px;text-align:left;color:var(--color-ui-gold)'
html = '<table style="border-collapse:collapse">'
html += f'<tr><th style="{th}">Skill</th><th style="{th}">Stand-in picture (assets/backgrounds/...)</th><th style="{th}">Where it comes from</th><th style="{th}">Colour (treatments 2, 3)</th><th style="{th}">To draw</th></tr>'
for name, pic, src, todo in ROWS:
    key = name.split(' ')[0]
    t = tone.get(key, '')
    sw = f'<span style="display:inline-block;width:14px;height:14px;background:{t};margin-right:6px;vertical-align:middle"></span>'
    html += f'<tr><td style="{td}">{name}</td><td style="{td}">{pic}.png</td><td style="{td}" class="text-gi-muted">{src}</td><td style="{td}">{sw}{t}</td><td style="{td}">{todo}</td></tr>'
html += '</table>'
html += ('<div style="margin-top:12px;max-width:1700px">What to draw, per treatment: <span style="color:var(--color-ui-gold)">1 (scene)</span> one 256 x 256 PNG per skill, hard pixels, '
         'saved as public/assets/backgrounds/skills/b_&lt;skill&gt;.png (b_forestry.png); the card draws it at 2x or more and shows only its middle (keep the subject in the centre 128 x 128). '
         '<span style="color:var(--color-ui-gold)">2 (strip)</span> the same picture works (its middle band shows, about 160 x 40 art pixels), or a 160 x 48 strip drawn for it. '
         '<span style="color:var(--color-ui-gold)">3 (bands)</span> nothing but the 16 x 16 skill icons still missing (Stealth, Fletching, Faith, Summoning, Enchanting, Tailor, Science; Alchemy and Construction use stand-ins). '
         'A Token that should wear its own picture (Windmill: b_golden_plains; Foundry or Grand Forge: b_forge; the Tavern, Cellar and Wishing Well when they exist) is named in the CMS Token editor, Card art.</div>')
shots.append({'name': 'standins', 'title': '9. Stand-in backgrounds per skill, and the art that would replace them', 'html': html})

json.dump({'grab': grab, 'shots': shots}, open(out, 'w', encoding='utf8'), indent=1, ensure_ascii=False)
print('ok', len(shots))
