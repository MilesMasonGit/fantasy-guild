"""Drafts the enemy supply chains (owner, 2026-12-20): enemies, camps, maps, drops and what the drops go into.
Run once from the worktree: python .claude/skills/content/mk_enemy_chains.py <board.json> <ISO time>"""
import json, sys
board, NOW = sys.argv[1:3]
E = json.load(open(board, encoding='utf-8'))['entries']
p = 'docs/active/content_drafts.json'; d = json.load(open(p, encoding='utf-8')); D = d['drafts']
have = {x['id'] for x in D}; cut = {x['id'] for x in D if x['op'] == 'cut'}; onboard = {e['id'] for e in E}
used = {}
for e in E:
    if e['id'] not in cut and e.get('level') and e['cat'] != 'token': used.setdefault(e.get('skill'), set()).add(e['level'])
def free(skill, lv):
    while lv in used.setdefault(skill, set()) and lv < 98: lv += 1
    used[skill].add(lv); return lv
rev = []
def add(x):
    assert x['id'] not in have, x['id']; x['at'] = NOW; D.append(x); have.add(x['id']); rev.append(x['id'])
def get(i): return [x for x in D if x['id'] == i][0]
WHY = 'Enemy chains: an enemy whose drops feed more than one skill.'
def enemy(i, name, lv, look, camp, camplook, gives_txt, gives=(), existing=False):
    cid = 'token_' + camp.lower().replace("'", '').replace(' ', '_'); mid = 'item_' + cid[6:] + '_map'
    rows = [['Gives', '', gives_txt], ['Comes from', '', camp]] + ([] if existing else [['Look', '', look]])
    if existing: add({'op': 'change', 'id': i, 'why': WHY, 'changes': rows})
    else: add({'op': 'new', 'id': i, 'name': name, 'cat': 'token', 'type': 'Enemy', 'skill': 'combat', 'level': lv, 'art': 'N', 'why': WHY, 'changes': rows, 'gives': list(gives)})
    add({'op': 'new', 'id': cid, 'name': camp, 'cat': 'token', 'type': 'Spawner', 'skill': 'combat', 'level': lv, 'art': 'N', 'why': 'The camp that sends the ' + name + '.', 'changes': [['Sends', '', name], ['Look', '', camplook]], 'gives': [i]})
    add({'op': 'new', 'id': mid, 'name': camp + ' Map', 'cat': 'item', 'type': 'material', 'skill': 'combat', 'level': lv, 'art': 'A', 'why': 'Every camp has a map that builds it, dropped by its own enemy.', 'changes': [['Comes from', '', name + ', rarely'], ['Builds', '', camp]]})
def drop(i, name, lv, frm, into, look):
    add({'op': 'new', 'id': i, 'name': name, 'cat': 'item', 'type': 'material', 'skill': 'combat', 'level': lv, 'art': 'N', 'why': WHY, 'changes': [['Comes from', '', frm], ['Goes into', '', into], ['Look', '', look]]})
def make(i, name, skill, lv, typ, made_txt, made, effect, look, cat='item', rule=None):
    x = {'op': 'new', 'id': i, 'name': name, 'cat': cat, 'type': typ, 'skill': skill, 'level': free(skill, lv), 'art': 'N', 'why': WHY, 'changes': [['Made with', '', made_txt], ['Effect', '', effect], ['Look', '', look]], 'madeWith': made}
    if rule: x['needsRule'] = rule
    add(x)

# 1 Chicken
enemy('token_chicken', 'Chicken', 2, '', 'Chicken Coop', 'a small wooden hen house on legs, with a ramp and straw at the door', 'Feather, Raw Chicken, Egg, and the Chicken Coop Map', existing=True)
# 2 Scarecrow
enemy('token_scarecrow', 'Restless Scarecrow', 7, 'a straw man on a pole that has stepped down: sack head, stitched grin, a crow on one arm', 'Old Field', 'a weedy patch of dead crops with a leaning empty pole', 'Straw, Wheat Seed, Flax Seed, Chamomile Seed', ['item_straw', 'item_wheat_seed', 'item_flax_seed', 'item_chamomile_seed'])
drop('item_straw', 'Straw', 7, 'Restless Scarecrow', 'Straw Hat (Tailor), Scarecrow (Construction)', 'a tied yellow bundle of straw')
make('item_straw_hat', 'Straw Hat', 'tailor', 5, 'armor, hat', 'Straw, String', ['item_straw', 'item_string'], 'Farming goes a little faster', 'a wide round straw hat with a red band')
make('token_scarecrow_post', 'Scarecrow', 'construction', 12, 'Boost', 'Straw, Oak Wood', ['item_straw', 'item_oak_wood'], 'crops in its reach grow a little faster', 'a friendly straw man on a pole, arms out, in an old hat', cat='building')
# 3 Bat
enemy('token_bat', 'Cave Bat', 9, 'a brown bat in flight, wings wide, small white fangs', 'Bat Cave', 'a low dark cave mouth with bats hanging at the top', 'Bat Wing, Guano, a rare Lesser Dark Mote', ['item_bat_wing', 'item_guano', 'item_dark_mote'])
drop('item_bat_wing', 'Bat Wing', 9, 'Cave Bat', 'Night Eye Draught (Alchemy), a Summoned Bat (Summoning)', 'one folded leathery brown wing')
drop('item_guano', 'Guano', 9, 'Cave Bat', 'Fertiliser (Crafting, for Farming), Black Powder (Alchemy)', 'a small pale crumbly heap')
make('item_fertiliser', 'Fertiliser', 'crafting', 10, 'material', 'Guano, Bones', ['item_guano', 'item_bones'], 'spread on a crop or Farmland: it grows faster for a while', 'a small sack of dark soil with a green sprout on the label', rule='Using an item on a growing crop to speed it up.')
make('item_night_eye_draught', 'Night Eye Draught', 'alchemy', 14, 'elixir', 'Chamomile, Bat Wing, Water', ['item_chamomile', 'item_bat_wing', 'item_water'], 'fewer critical hits land on the hero', 'a dark blue bottle with a yellow eye on the label')
# 4 Stag
enemy('token_stag', 'Stag', 11, 'a brown stag with tall branching antlers, head lowered', 'Deer Glade', 'a ring of ferns and a mossy log in a sunny clearing', 'Antler, Game Meat, Leather, Sage Seed', ['item_antler', 'item_game_meat', 'item_leather', 'item_sage_seed'])
drop('item_antler', 'Antler', 11, 'Stag', 'Antler Charm (Crafting), a hunting blessing (Faith)', 'one pale branching antler')
make('item_antler_charm', 'Antler Charm', 'crafting', 13, 'amulet', 'Antler, String', ['item_antler', 'item_string'], 'Ranged hits land more often', 'a small antler tip on a cord')
# 5 Skeleton
enemy('token_skeleton', 'Skeleton', 14, 'a walking skeleton with a rusty sword and a cracked round shield', 'Old Graveyard', 'three leaning gravestones and an open grave behind a broken iron fence', 'Bones, Skull, Nightshade Seed', ['item_bones', 'item_skull', 'item_nightshade_seed'])
drop('item_skull', 'Skull', 14, 'Skeleton', 'Skull Candle (Crafting, for Faith), Dark Tome (Enchanting), a Summoned Skeleton (Summoning)', 'a pale human skull, jaw closed')
make('item_skull_candle', 'Skull Candle', 'crafting', 16, 'material', 'Skull, Beeswax Candle', ['item_skull', 'item_beeswax_candle'], 'an offering for the darker blessings', 'a skull with a lit candle melted onto its top')
# 6 Giant Crab
enemy('token_giant_crab', 'Giant Crab', 16, 'a wide red crab as big as a barrel, one claw much larger than the other', 'Crab Rocks', 'wet grey rocks with a tide pool and a claw poking out', 'Raw Crab, Crab Shell, Seaweed, a rare Pearl', ['item_raw_crab', 'item_crab_shell', 'item_seaweed', 'item_pearl'])
drop('item_raw_crab', 'Raw Crab', 16, 'Giant Crab', 'Crab Cakes (Cooking), Bait', 'a whole small red crab')
drop('item_crab_shell', 'Crab Shell', 16, 'Giant Crab', 'Shell Shield (Crafting)', 'a domed red-orange shell plate')
make('item_crab_cakes', 'Crab Cakes', 'cooking', 18, 'food', 'Raw Crab, Egg', ['item_raw_crab', 'item_egg'], 'a filling meal', 'two golden round patties on a plate with a lemon wedge')
make('item_shell_shield', 'Shell Shield', 'crafting', 17, 'armor, shield', 'Crab Shell, Leather', ['item_crab_shell', 'item_leather'], 'blocks well against Slash', 'a red crab shell with leather straps')
# 7 Spider
enemy('token_spider', 'Spider', 20, '', 'Spider Nest', 'a hollow tree wrapped in thick white web with egg sacs', 'Silk, Venom, and the Spider Nest Map', existing=True)
drop('item_venom', 'Venom', 20, 'Spider, Viper', 'Venom Arrow (Fletching), the poisons and Venomward (Alchemy)', 'a small glass vial of green liquid')
make('item_venom_arrow', 'Venom Arrow', 'fletching', 24, 'weapon', 'Fir Wood, Feather, Venom', ['item_fir_wood', 'item_feather', 'item_venom'], 'poisons the enemy it hits', 'an arrow with a green-stained tip')
# 8 Bear
enemy('token_bear', 'Bear', 23, 'a big brown bear standing on its hind legs, claws out', 'Bear Cave', 'a cave in a hillside with claw marks on a tree beside it', 'Bear Pelt, Bear Claw, Game Meat, Honey, Raw Salmon, Sarsaparilla Seed', ['item_bear_pelt', 'item_bear_claw', 'item_game_meat', 'item_honey', 'item_salmon', 'item_sarsaparilla_seed'])
drop('item_bear_pelt', 'Bear Pelt', 23, 'Bear', 'Fur Cloak (Tailor)', 'a folded thick brown fur')
drop('item_bear_claw', 'Bear Claw', 23, 'Bear', 'Claw Necklace (Crafting)', 'three curved dark claws')
make('item_fur_cloak', 'Fur Cloak', 'tailor', 25, 'armor, cape', 'Bear Pelt, Wool Cloth', ['item_bear_pelt', 'item_wool_cloth'], 'the hero takes less Ice damage', 'a heavy brown fur cloak with the bear head as a hood')
make('item_claw_necklace', 'Claw Necklace', 'crafting', 27, 'amulet', 'Bear Claw, String', ['item_bear_claw', 'item_string'], 'Melee hits are a little harder', 'three bear claws on a leather cord')
# 9 Viper
enemy('token_viper', 'Viper', 26, 'a coiled green snake with a yellow diamond pattern, head raised, fangs showing', 'Snake Pit', 'a round stony hollow with holes and shed skins', 'Snakeskin, Venom, Egg, Foxglove Seed', ['item_snakeskin', 'item_venom', 'item_egg', 'item_foxglove_seed'])
drop('item_snakeskin', 'Snakeskin', 26, 'Viper', 'Snakeskin Boots (Crafting)', 'a rolled strip of green patterned skin')
make('item_snakeskin_boots', 'Snakeskin Boots', 'crafting', 29, 'armor, boots', 'Snakeskin, Hard Leather', ['item_snakeskin', 'item_hard_leather'], 'the hero is poisoned for a shorter time', 'tall green scaled boots with a yellow diamond on the side')
# 10 Sporeling
enemy('token_sporeling', 'Sporeling', 28, 'a small walking mushroom with a red spotted cap, stubby arms and sleepy eyes', 'Mushroom Ring', 'a ring of small mushrooms in dark grass, one much larger in the middle', 'Mushroom, Giant Spore, Glowcap', ['item_mushroom', 'item_giant_spore', 'item_glowcap'])
drop('item_giant_spore', 'Giant Spore', 28, 'Sporeling', 'plants a Giant Mushroom (Forestry), which nothing builds today', 'a fat pale spore pod with a red tip')
drop('item_glowcap', 'Glowcap', 28, 'Sporeling', 'Glow Lure (Fishing), Lantern Post (Construction)', 'a small mushroom glowing blue-green')
make('token_lantern_post', 'Lantern Post', 'construction', 31, 'Boost', 'Glowcap, Iron Ingot', ['item_glowcap', 'item_iron_ingot'], 'heroes in its reach earn a little more XP', 'an iron post with a glass lantern glowing blue-green', cat='building')
# 11 Ram
enemy('token_mountain_ram', 'Mountain Ram', 31, 'a grey ram with big curled horns, head down to charge', "Ram's Ledge", 'a rocky ledge with tufts of grass and a pair of old horns', 'Ram Horn, Wool, Milk', ['item_ram_horn', 'item_wool', 'item_milk'])
drop('item_ram_horn', 'Ram Horn', 31, 'Mountain Ram', 'War Horn (Crafting)', 'one large curled ridged horn')
make('item_war_horn', 'War Horn', 'crafting', 34, 'off-hand', 'Ram Horn, Leather', ['item_ram_horn', 'item_leather'], 'heroes fighting beside the holder hit a little harder', 'a curled horn with a metal mouthpiece and a leather strap', rule='A held item that boosts the other heroes in the same fight.')
# 12 Wisp
enemy('token_wisp', "Will-o'-Wisp", 34, 'a floating ball of pale blue-white fire with two dark eyes', 'Marsh Lights', 'reeds and dark water with three small lights hovering over it', 'Wisp Light, Lesser Light Mote', ['item_wisp_light', 'item_light_mote'])
drop('item_wisp_light', 'Wisp Light', 34, "Will-o'-Wisp", 'Holy Arrow (Fletching), Spirit Lantern (Crafting), Greater Light Mote (Enchanting)', 'a small glass jar with a blue-white flame inside')
make('item_spirit_lantern', 'Spirit Lantern', 'crafting', 36, 'off-hand', 'Wisp Light, Iron Ingot', ['item_wisp_light', 'item_iron_ingot'], 'the holder takes less Dark damage', 'a small iron lantern with a blue-white flame')
# 13 Wraith
enemy('token_wraith', 'Wraith', 36, '', 'Haunted Ruin', 'a broken stone arch and a cracked wall with pale mist at its foot', 'Ectoplasm, Ghost Orchid Seed, a rare Lesser Dark Mote, and the Haunted Ruin Map', existing=True)
drop('item_ectoplasm', 'Ectoplasm', 36, 'Wraith', 'Ghostly Cloak (Tailor), New Moon (Faith), Greater Dark Mote (Enchanting), Shadow Draught (Alchemy)', 'a pale green glowing blob in a jar')
make('item_ghostly_cloak', 'Ghostly Cloak', 'tailor', 38, 'armor, cape', 'Ectoplasm, Linen', ['item_ectoplasm', 'item_linen'], 'now and then a hit passes straight through the hero', 'a thin pale see-through cloak with a ragged hem')
# 14 Mimic
enemy('token_mimic', 'Mimic', 44, 'a wooden treasure chest with its lid open as a mouth: rows of teeth, a long purple tongue', 'Forgotten Chest', 'a closed wooden chest half buried, with scratch marks around it', 'Old Key, a cut gem, Gold Ore', ['item_old_key', 'item_cut_ruby', 'item_gold_ore'])
drop('item_old_key', 'Old Key', 44, 'Mimic', 'Strongbox (Construction), the Crime Cape', 'a large rusty iron key with a round head')
make('token_strongbox', 'Strongbox', 'construction', 46, 'Boost', 'Old Key, Iron Ingot, Oak Plank', ['item_old_key', 'item_iron_ingot', 'item_oak_plank'], 'a Bank in its reach holds more', 'an iron-bound chest with a big padlock', cat='building')
# 15 Imp
enemy('token_imp', 'Imp', 48, 'a small red devil with bat wings, a forked tail and a wide grin, holding a spark', 'Brimstone Vent', 'a cracked yellow-crusted rock with smoke rising from it', 'Brimstone, Coffee Seed, a rare Lesser Fire Mote', ['item_brimstone', 'item_coffee_seed', 'item_fire_mote'])
drop('item_brimstone', 'Brimstone', 48, 'Imp', 'Black Powder (Alchemy)', 'a lump of bright yellow crumbly rock')
make('item_black_powder', 'Black Powder', 'alchemy', 49, 'material', 'Guano, Charcoal, Brimstone', ['item_guano', 'item_charcoal', 'item_brimstone'], 'goes into Explosive Arrows and Blasting Charges', 'a small open keg of black grains')
make('item_blasting_charge', 'Blasting Charge', 'crafting', 51, 'material', 'Black Powder, Clay', ['item_black_powder', 'item_clay'], 'used on a vein: a burst of ore at once', 'a clay pot with a fuse sticking out', rule='Using an item on a vein to take several loads at once.')
# 16 Gargoyle
enemy('token_gargoyle', 'Gargoyle', 50, 'a grey stone winged creature crouched to spring, horns and a cracked chest glowing orange', 'Ruined Chapel', 'a roofless stone chapel wall with an empty plinth', 'Stone Heart, Marble, Basalt', ['item_stone_heart', 'item_marble', 'item_basalt'])
drop('item_stone_heart', 'Stone Heart', 50, 'Gargoyle', 'Guardian Statue (Construction), a Summoned Gargoyle (Summoning)', 'a fist-sized grey stone with an orange glow in its cracks')
make('token_guardian_statue', 'Guardian Statue', 'construction', 53, 'Boost', 'Stone Heart, Marble', ['item_stone_heart', 'item_marble'], 'heroes fighting in its reach take a little less damage', 'a marble knight statue on a plinth, sword point down', cat='building')
# 17 Haunted Book
enemy('token_haunted_book', 'Haunted Book', 52, 'a thick open book flying on its covers like wings, pages glowing purple, one eye on the cover', 'Lost Library', 'a toppled bookshelf in a ruined room with loose pages on the floor', 'Arcane Page, Blank Book, Parchment', ['item_arcane_page', 'item_blank_book', 'item_parchment'])
drop('item_arcane_page', 'Arcane Page', 52, 'Haunted Book', 'the Dark and Light Tomes (Enchanting), Shared Lessons (Faith), the Science Cape', 'a single page with a glowing purple rune')
# 18 Salamander
enemy('token_salamander', 'Salamander', 54, '', 'Lava Pool', 'a small pool of orange lava ringed with black rock', 'Salamander Skin, a rare Lesser Fire Mote, and the Lava Pool Map', existing=True)
drop('item_salamander_skin', 'Salamander Skin', 54, 'Salamander', "Smith's Gloves (Crafting), Fireward (Alchemy)", 'a folded black skin with orange spots')
make('item_smiths_gloves', "Smith's Gloves", 'crafting', 58, 'armor, gloves', 'Salamander Skin, Leather', ['item_salamander_skin', 'item_leather'], 'Smithing goes a little faster', 'thick black gloves with orange spots and long cuffs')
# 19 Yeti
enemy('token_yeti', 'Yeti', 58, 'a tall white shaggy ape with a blue face and big hands, roaring', 'Ice Cave', 'a cave mouth hung with icicles in a snow bank', 'Yeti Fur, Frost Shard, Frostfern Seed', ['item_yeti_fur', 'item_frost_shard', 'item_frostfern_seed'])
drop('item_yeti_fur', 'Yeti Fur', 58, 'Yeti', 'Snow Cloak (Tailor)', 'a folded thick white fur')
drop('item_frost_shard', 'Frost Shard', 58, 'Yeti', 'Ice Cream (Cooking), the Ice Staffs and Greater Water Mote (Enchanting), Ice Arrow (Fletching)', 'a pale blue shard of ice that does not melt')
make('item_snow_cloak', 'Snow Cloak', 'tailor', 61, 'armor, cape', 'Yeti Fur, Silk Cloth', ['item_yeti_fur', 'item_silk_cloth'], 'the hero takes much less Ice damage', 'a long white fur cloak with a pale blue lining')
make('item_ice_cream', 'Ice Cream', 'cooking', 60, 'food', 'Frost Shard, Milk, Strawberry', ['item_frost_shard', 'item_milk', 'item_strawberry'], 'a treat that also cools: less Fire damage for a while', 'a pink scoop in a small bowl with a wafer')
# 20 Werewolf
enemy('token_werewolf', 'Werewolf', 66, 'a tall grey wolf-man, hunched, long claws, yellow eyes, torn trousers', 'Moonlit Clearing', 'a ring of standing stones in pale grass under a small full moon', 'Silver Fur, Moon Fang, Game Meat, Wolfsbane Seed', ['item_silver_fur', 'item_moon_fang', 'item_game_meat', 'item_wolfsbane_seed'])
drop('item_silver_fur', 'Silver Fur', 66, 'Werewolf', 'the Moon set (Tailor), in place of its Water Mote', 'a tuft of long silver-grey fur that shines')
drop('item_moon_fang', 'Moon Fang', 66, 'Werewolf', 'Moon Fang Amulet (Crafting), Full Moon (Faith)', 'a long white fang with a faint blue glow')
make('item_moon_fang_amulet', 'Moon Fang Amulet', 'crafting', 68, 'amulet', 'Moon Fang, Silver Ingot', ['item_moon_fang', 'item_silver_ingot'], 'each hit heals the hero a little', 'a glowing fang capped in silver on a chain')
# 21 Mammoth
enemy('token_mammoth', 'Mammoth', 72, 'a huge brown shaggy mammoth with long curved tusks', 'Frozen Plain', 'a patch of snow with huge round footprints and a broken tusk', 'Ivory, Mammoth Meat, Bones', ['item_ivory', 'item_mammoth_meat', 'item_bones'])
drop('item_ivory', 'Ivory', 72, 'Mammoth', 'Ivory Ring (Crafting), the Master Wand (Enchanting)', 'a short curved cream-white tusk')
drop('item_mammoth_meat', 'Mammoth Meat', 72, 'Mammoth', "Mammoth Roast (Cooking), on to the Guildmaster's Feast", 'a very large red joint on a thick bone')
make('item_ivory_ring', 'Ivory Ring', 'crafting', 74, 'ring', 'Ivory, Gold Ingot', ['item_ivory', 'item_gold_ingot'], 'the wearer earns a little more XP from everything', 'a cream-white band with a thin gold edge')
make('item_mammoth_roast', 'Mammoth Roast', 'cooking', 76, 'food', 'Mammoth Meat, Sage', ['item_mammoth_meat', 'item_sage'], 'a very big meal that feeds a hero for a long time', 'a huge browned joint on a wooden board')

# existing enemies get a drop of their own
def chg(i, rows, why=WHY): add({'op': 'change', 'id': i, 'why': why, 'changes': rows})
drop('item_slime_gel', 'Slime Gel', 1, 'Small Slime, Greater Slime', 'Glue (Crafting)', 'a wobbly green blob')
make('item_glue', 'Glue', 'crafting', 4, 'material', 'Slime Gel', ['item_slime_gel'], 'holds things together: Blank Books, arrows and furniture could take it', 'a small pot of pale paste with a brush')
chg('token_small_slime', [['Gives', 'Redberry', 'Redberry, Slime Gel']]); chg('token_greater_slime', [['Gives', 'Apple, Wheat', 'Apple, Wheat, Slime Gel']])
for el, m in (('thorn', 'Nature'), ('water', 'Water'), ('wind', 'Wind'), ('fire', 'Fire')):
    chg(f'token_{el}_elemental', [['Gives', '', f'also a Lesser {m} Mote now and then']], 'Elementals are made of their element, so they give its Mote: a second way to get Motes beside the Leyline.')
drop('item_void_essence', 'Void Essence', 85, 'Void Beast', 'the Void set (Tailor), in place of its Dark Mote; Pure Dark Mote (Enchanting), Crescent Moon (Faith)', 'a small black orb with a purple rim')
chg('token_void_beast', [['Gives', 'Bones', 'Bones, Void Essence, Voidcap Spores']])
drop('item_dragon_bones', 'Dragon Bones', 36, 'every dragon', "Dragon Skull Trophy (Construction), the Shrine of the Dragon's blessings (Faith), the Dragon Bow (Fletching)", 'a large pale rib and a horned skull piece')
drop('item_dragon_egg', 'Dragon Egg', 44, 'the four Wyrms, rarely', 'calls a Summoned Dragon (Summoning)', 'a large scaled egg, green with gold flecks')
make('token_dragon_skull_trophy', 'Dragon Skull Trophy', 'construction', 90, 'Boost', 'Dragon Bones, Gold Ingot', ['item_dragon_bones', 'item_gold_ingot'], 'heroes fighting in its reach earn more combat XP', 'a huge horned dragon skull on a stone stand', cat='building')
for c in ('green', 'blue', 'red', 'black'):
    for i in (f'token_young_{c}_dragon', f'token_{c}_dragon', f'token_{c}_wyrm'):
        x = get(i); x['at'] = NOW
        x['changes'] = [[r[0], r[1], r[2] + ', Dragon Bones' + (', a rare Dragon Egg' if i.endswith('wyrm') else '') + (", Dragon's Tongue Seed" if c in ('red', 'black') else '')] if r[0] == 'Gives' else r for r in x['changes']]
# two drafts that had no recipe, or change with the chains
x = get('item_holy_arrow'); x['at'] = NOW; x['changes'] = [r for r in x.get('changes', []) if r[0] != 'Made with'] + [['Made with', '', 'Mahogany Wood, Feather, Wisp Light']]; x['madeWith'] = ['item_mahogany_wood', 'item_feather', 'item_wisp_light']; rev.append(x['id'])
x = get('item_explosive_arrow'); x['at'] = NOW; x['changes'] = [['Made with', 'Mahogany Wood, Feather, Emberroot', 'Mahogany Wood, Feather, Black Powder'] if r[0] == 'Made with' else r for r in x['changes']]; x['madeWith'] = ['item_mahogany_wood', 'item_feather', 'item_black_powder']; rev.append(x['id'])

missing = sorted({m for x in D for m in x.get('madeWith', []) + x.get('gives', []) if m not in onboard and m not in have})
print('unknown ids:', missing)
d['review'] = {'name': 'Enemy chains', 'at': NOW, 'ids': rev}
lines = ['{"format": %s, "version": %d,' % (json.dumps(d['format']), d['version']), ' "review": ' + json.dumps(d['review'], ensure_ascii=False) + ',', ' "drafts": [']
lines += ['  ' + json.dumps(e, ensure_ascii=False) + (',' if k < len(D) - 1 else '') for k, e in enumerate(D)] + [' ]}']
if not missing: open(p, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')
print(len(rev), 'entries in review')
