"""Material types for the Art Board: one plain type per item, so the owner can look at all the Wood, Metal or Gems together.
The game's own tags (data/items.json) win where they name a type; everything else is read from the item's name and kind."""
import re

# Order matters: the first rule that matches names the type.
RULES = [
    ('Bait and lure', r'\b(bait|lure|trap)\b'),
    ('Offering', r'\b(offering|token|rite|incense)$'),
    ('Cooking ingredient', r'\b(dough|butter|cheese|cream|milk|sugar|molasses|syrup|vinegar|yeast|sauce|jam|oil|lard|pepper|coffee|roe|flour|spirit|wash|sauerkraut|coconut|herring)$'),
    ('Crop', r'\b(mushroom|toadstool|death cap|glowcap|sage|nightshade|moss|lily|rose|blossom|sap|shoot|beans|clover|flower|lotus|hops|peppercorns|truffle|corn|turnip|cabbage)$'),
    ('Map', r'\bmap$|\bchart$|\bmap scrap$'),
    ('Seed', r'\b(seed|seedling|spores?|sapling)s?$'),
    ('Mote and essence', r'\bmote$|\bessence$|\bfocus$|\bcore$|bottled|\bwisp\b|\bsoul\b|\bcinders$|never-melt|floatstone|\bshadow$'),
    ('Plank and frame', r'\b(plank|frame|veneer|stave|shafts?)s?$'),
    ('Wood', r'\b(wood|driftwood|bark|bamboo|log|charcoal)$'),
    ('Ore', r'\bore$|\bnugget$|gold dust|star metal$|\blodestone$'),
    ('Metal part', r'\b(wire|nails|chain|rivets|gears?|brackets|arrowheads|ring band|leaf|foil|thread|plate|sheet|bell|blade blank|axe head|hammer head|spearhead|filigree|inlay|steel|bar)s?$'),
    ('Ingot', r'\bingot$|^(white gold|rose gold|electrum)$'),
    ('Magic stone', r'^(uncut|cut|polished) |\b(pearl|amber|quartz|crystal|garnet|opal|jade|lapis|turquoise|moonstone|onyx|peridot|aquamarine|ruby|sapphire|emerald|topaz|amethyst|diamond|diamond dust|moon tear|star shard|sun shard|void shard|voidstone|fossil|gem)s?$'),
    ('Stone and earth', r'\b(stone|stones|marble|basalt|granite|limestone|sandstone|obsidian|block|column|bricks|flagstones|clay|sand|chalk|flint|sulphur|pigment|tar|cement|coal|salt|ash|glass|beads|bottle|vial|lens|prism)$'),
    ('Leather and hide', r'\b(leather|hide|pelt|fur|snakeskin|skin|dragonscale|scale|scales)$'),
    ('Cloth and thread', r'\b(cloth|linen|wool|silk|velvet|string|cord|rope|ribbon|bowstring|yarn|dye|felt|line)$'),
    ('Bone and horn', r'\b(bones?|skull|fang|claw|talon|horn|antler|beak|shell|tooth|stinger|foot|tail)s?$'),
    ('Monster part', r'\b(wing|eye|heart|tentacle|blood|dust|feather|egg|beard|hair|gel|venom|resin|mask|jelly|fat|flesh|guano|web|slime|tear|mane|hoof|brain|spine|ink|scarab)s?$'),
    ('Paper and ink', r'\b(parchment|page|book|scroll|paper|quill|ledger|notes|diary|contract|blank|wax|candle|incense)$'),
    ('Treasure', r'\b(coins?|crown|ring|idol|medal|trophy|key|goblet|chalice|doubloon|signet|blade|cutlass|urn|hoard|jewels|strongbox|lamp|bracelet|neck ring|compass|lantern|tricorn|collar|hammer|purse)$'),
    ('Meat', r'\b(meat|beef|chicken|steak)$'),
    ('Fish', r'^raw |\bfish$|\b(koi|carp|jellyfish|kelp|seaweed|oyster|conch shell|squid|coral)$'),
]
GAME = {'Wood': 'Wood', 'Plank': 'Plank and frame', 'Ore': 'Ore', 'Ingot': 'Ingot', 'Gem': 'Gem', 'Stone': 'Stone and earth',
        'Seed': 'Seed', 'Meat': 'Meat', 'Fish': 'Fish', 'Seafood': 'Fish', 'Herb': 'Crop', 'Fruit': 'Crop', 'Vegetable': 'Crop',
        'Berry': 'Crop', 'Grain': 'Crop', 'Potion': 'Potion', 'Elixir': 'Potion', 'Drink': 'Food and drink', 'Cooked': 'Food and drink',
        'Food': 'Food and drink', 'Weapon': 'Weapon', 'Armour': 'Armour', 'Shield': 'Armour', 'Trinket': 'Trinket', 'Ring': 'Trinket',
        'Amulet': 'Trinket', 'Tool': 'Tool', 'Ammo': 'Ammo', 'Arrow': 'Ammo', 'Lure': 'Bait and lure', 'Bait': 'Bait and lure', 'Dairy': 'Cooking ingredient', 'Baking': 'Cooking ingredient'}
GAME_ORDER = ['Lure', 'Bait', 'Dairy', 'Baking', 'Seed', 'Plank', 'Wood', 'Ore', 'Ingot', 'Stone', 'Meat', 'Fish', 'Seafood', 'Potion', 'Elixir', 'Ammo', 'Arrow', 'Weapon',
              'Shield', 'Armour', 'Ring', 'Amulet', 'Trinket', 'Tool', 'Herb', 'Fruit', 'Vegetable', 'Berry', 'Grain', 'Drink', 'Cooked', 'Food']
ORDER = ['Wood', 'Plank and frame', 'Ore', 'Ingot', 'Metal part', 'Valuable gem', 'Low-value gem', 'Magic stone', 'Stone and earth', 'Leather and hide', 'Cloth and thread', 'Bone and horn',
         'Monster part', 'Mote and essence', 'Paper and ink', 'Treasure', 'Crop', 'Seed', 'Meat', 'Fish', 'Cooking ingredient', 'Food and drink', 'Potion', 'Bait and lure', 'Offering', 'Map',
         'Weapon', 'Armour', 'Trinket', 'Tool', 'Ammo', 'Other material']


# The owner's gem rule: six valuable gems for jewellery, used sparingly; low-value gems are one plain item each, used in bulk.
LOW_GEMS = ('quartz', 'rose quartz', 'amber', 'jade', 'turquoise', 'onyx', 'pearl')
VALUABLE = r'^(uncut |cut )(amethyst|topaz|ruby|sapphire|emerald|diamond)$|^diamond dust$'


def item_type(name, kind, tags=(), farmed=False):
    """The one material type an item is listed under."""
    kind = (kind or '').lower()
    n = name.lower()
    if n in LOW_GEMS: return 'Low-value gem'
    if re.match(VALUABLE, n): return 'Valuable gem'
    if n in ('black pearl', 'amber fossil', 'polished amber fossil', 'black coral', 'polished black coral'): return 'Treasure'
    for t in GAME_ORDER:
        if t in (tags or ()):
            return GAME[t]
    parts = [p.strip() for p in kind.split(',')]
    first = parts[0]
    if 'trinket' in parts: return 'Trinket'
    if first in ('weapon',): return 'Weapon'
    if first in ('armor', 'armour', 'off-hand', 'hat', 'chest', 'gloves', 'boots', 'cape'): return 'Armour'
    if first in ('ring', 'amulet', 'trinket'): return 'Trinket'
    if first == 'tool': return 'Tool'
    if first in ('ammo', 'arrow'): return 'Ammo'
    if first in ('potion', 'elixir'): return 'Potion'
    if first in ('food', 'drink'): return 'Food and drink'
    if n in ('cut stone', 'flagstones'): return 'Stone and earth'
    for label, rx in RULES:
        if re.search(rx, n):
            return label
    return 'Crop' if farmed else 'Other material'


# The game-style tags a new idea would carry, by its material type.
TAGS = {'Wood': ['Wood'], 'Plank and frame': ['Material', 'Plank'], 'Ore': ['Ore', 'Metal'], 'Ingot': ['Ingot', 'Metal'], 'Metal part': ['Material', 'Metal'],
        'Valuable gem': ['Gem'], 'Low-value gem': ['Gem', 'Material'], 'Magic stone': ['Material', 'Magic'], 'Stone and earth': ['Stone'], 'Leather and hide': ['Material', 'Leather'], 'Cloth and thread': ['Material', 'Cloth'],
        'Bone and horn': ['Material', 'Bone'], 'Monster part': ['Material', 'Monster'], 'Mote and essence': ['Material', 'Magic'],
        'Paper and ink': ['Material', 'Paper'], 'Treasure': ['Treasure'], 'Crop': ['Crop'], 'Seed': ['Seed'], 'Meat': ['Meat', 'Raw'], 'Fish': ['Fish', 'Raw'],
        'Cooking ingredient': ['Ingredient'], 'Food and drink': ['Food'], 'Potion': ['Potion'], 'Bait and lure': ['Lure'], 'Offering': ['Offering'],
        'Map': ['Map'], 'Weapon': ['Weapon'], 'Armour': ['Armour'], 'Trinket': ['Trinket'], 'Tool': ['Tool'], 'Ammo': ['Ammo'], 'Other material': ['Material']}
