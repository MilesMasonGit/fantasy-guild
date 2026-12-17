Status: approved 2026-11-04 (Planned entries staged 2026-11-26 in the `2026-11-26-planned-*` packs, T-305; the owner reviews and Syncs)

# Content roadmap: food and drink

*Session 2 of [concept_content_roadmap.md](concept_content_roadmap.md). Planning agent's proposal, 2026-11-04, revised after the owner's first answers, for the
owner to edit. Names, ingredients and rough levels are decided here; quantities, times, heals and prices are the ledger's.
Built around the art in `public/assets/items/`: [the labelled sheet](research/food_art/food_art_sheet.png). Most names are suggestions.*

## Start here: the theming pass (owner, 2026-12-16)

The owner reviewed all of Cooking and cut most of it: **"they're not very interesting, or break our rules. Generally they seem too complicated, or created just because we have another item that needs a recipe (such as making Peach into Peach Juice)."** Cooking **"is going to need another pass from a content agent to refine the theming of our cooked items."** Nothing goes into a CMS pack until that pass is done.

**The owner's answers, 2026-12-16** (these replace the 2026-11-04 rulings of one recipe per level and of late food turning fantastical):

- **About 55 foods and drinks, and empty levels are fine.** The drinks may take it past that.
- **Late food is grand real dishes**: showpieces anyone knows, not magical versions.
- **"One drink per skill, gives a basic XP boost (maybe 5%). Good for when the player doesn't have any specific goal for the drinks slot."** The exact figure is the balancer's. Beer's old 10 % for every skill goes, or it would beat them all.
- **Strawberry and Emberroot stay; Leek and Corn are cut.**

**Approved 2026-12-16** (the owner's third look, 56 foods and drinks). Two packs:

- **`2026-12-17-cooking-review`**, staged and waiting for the owner: every cut, new name, simpler recipe and picture, the crab, Honey at 10 % from the Beehive (a first guess for the balancer), and the new dishes as Planned. Carrot Cake, Chamomile Tea and Root Beer are Planned until Egg, Chamomile and Sarsaparilla Root are in the game. Master's Draught takes Mead, not Root Beer, so it can still be made.
- **`2026-12-17-skill-drinks`**, staged 2026-12-17 and waiting for the owner: 5 % for every skill drink (the `effect_*_draught` effects, new ones for Mining and Fletching), each of the 13 drinks in the game pointed at its skill as listed below, Milk as a drink, Cherry Juice's name, Mead's yellow bottle, and the old bonuses Merry, Orchard Hands and Zest deleted. A drink names its skill, so other work never uses it up (agent's call). The seven Planned drinks get their effect when they go into the game.
- ⚠️ **The fighting drinks wait for T-1058**: today a drink works only on jobs, so Milk, Banana Smoothie, Mead and Piña Colada do nothing until the game lets a drink work in a fight. Their data is already written for it.
- **Milk shows the Water's picture** and needs its own: a glass bottle of milk.
- **For the balancer**: Lavender Tea moved from 59 to 18 with stand-in XP and time; Watermelon Cooler pays far over its neighbours with one fruit; plane 3 comes 18 % sooner with the long stew chains gone.

**The rulings behind the list**:

- **"We should have the basic skill drinks be fairly simple to make, Teas from Herbs and Juices from Fruits. Honey is a rarer ingredient"**, "a special rare ingredient". Only Mead and Honey Chicken use Honey now, and the Guildmaster's Feast through the chicken.
- **Cut**: Grape Juice ("Should just have Wine"), Eggnog ("too complicated and expensive, and doesn't fit the game's theming"), Cider, Hot Chocolate with the Cocoa ("Coffee Beans can stay for now"), Cheese Fondue, Chocolate Cake, Hog Roast, Wedding Cake, Lobster Bisque.
- **Everything crab is cut**: Crab Meat, the cooked Crab, the Crab enemy, Crab Rocks and its map. ⚠️ Crab Rocks is the Riverside's only small camp (`world` kits and camps name it), so the shore needs another enemy: for the Combat review. The code's side is T-1055.
- **Drinks**: Milk Melee, Apple Juice Farming, Redberry Tea Forestry, Chamomile Tea Faith (11, was 49), Mint Tea Fishing (12), Beer Mining, Lavender Tea Crafting (18), Sage Tea Alchemy (21), Cherry Juice Cooking (24), Coffee Science, Root Beer Smithing (34, the brown bottle), Strawberry Milkshake Tailor, Lemonade Construction, Orange Juice Fletching, Wine Enchanting, Banana Smoothie Ranged, Coconut Milk Summoning, Watermelon Cooler Crime, Mead Magic, Piña Colada Stealth. All but Mead are one or two ingredients. Water keeps its own small effect.
- **Food changed**: Hamburger is a Cheeseburger; Carrot Cake takes Egg, not Honey; the Guildmaster's Feast is Beef Wellington, Honey Chicken and Wine.
- **Potions**: Keen Eye, Numbing Poison and Shadow Draught take Grapes, not Grape Juice; Elixir of Mending takes Redberry, not Honey; Fury takes Beer, Dragonfire Emberroot, Transmuter's Draught Mead.
- **New crops**: Coffee Bush 28, Sarsaparilla Garden 34. They join the Farmland pack (brief 1260).
- **For the balancer**: the Beehive gives a Honey on every harvest from level 1, and Bees drop it 60 % of the time. It should give Beeswax Comb as its usual product and Honey rarely.
- Crime and Science have drinks here but no items of their own yet.

**What stood after the review (46 entries).** Each one is a food or drink anybody knows by name:

- **Drinks**: Water, Apple Juice, Redberry Tea, Beer, Grape Juice, Lemonade, Chamomile Tea, Orange Juice, Wine, Banana Smoothie, Coconut Milk, Watermelon Cooler, Mead.
- **Baking and dairy**: Dough, Bread, Garlic Bread, Banana Bread, Pizza, Pineapple Cake, the Blackberry, Apple, Blueberry and Cherry Pies, Butter, Cheese.
- **Meat and eggs**: Raw Chicken, Egg, Roast Meat, Steak, Roast Chicken, Honey Chicken, Chicken Soup, Omelette. Also the Baked Potato.
- **Fish**: Shrimp, Trout, Crab, Anchovy, Salmon, Tuna, Lobster, Shark.
- **Guildmaster's Feast** (99).
- **To rework**: Carrot Soup (**"Too boring"**), Braised Beef (marked Change, no note), Spiced Wine (**"Make this Root Beer instead, add a Sarsaparilla Root"**).

**What went (63, three of them this review's own proposals)**, and what that says. The first two points are the owner's words; the rest are the agent's reading of the cuts, to be confirmed:

- **No food made only to give a crop a use.** If a crop has no good dish, question the crop.
- **Not too complicated.**
- Every dish named as one thing and another went (Steak and Onions, Trout and Leek), and so did almost every soup, stew, cordial, punch and flavoured milk.
- **Every Emberroot and Voidcap dish went.** ⚠️ That goes against the 2026-11-04 ruling that late food turns fantastical, so ask before drawing up anything above level 80.

**What the pass had to settle** (answered above):

- **56 levels have no Cooking recipe**, 18 of them from 79 up. The 2026-11-04 rulings of one recipe per level and a drink for every skill no longer hold as written: ask whether Cooking should have fewer, better dishes instead.
- **Crops with no dish left**: Strawberry, Leek, Corn, Emberroot. Cut them or give them a real reason.
- **Guildmaster's Feast** names the Stuffed Voidcap, which is cut.
- **Fish**: Tropical Fish and Anglerfish are **magic ingredients, not food** (owner), so they lose the word Raw; their uses come with the magic skills. Cooked Stingray is cut, and the Stingray still goes into Deadly Poison.
- **Potions made with a cut drink**: Elixir of Fury (Stout), Elixir of Dragonfire and Transmuter's Draught (Dark Mead). Master's Draught follows Spiced Wine into Root Beer.
- **Sarsaparilla Root**: level and source.

## The earlier passes

**The owner's pass over Cooking, 2026-12-16**: "I like your proposed renames/reworks." The list below is agreed, except where these rulings change it:

- **Mirepoix and Sofrito are cut**, and **"generally the stews should be made into unique dishes"**: the Beef and Carrot Stew is a Pot Roast, the Potato Leek Stew a Potato Leek Soup, the Garden Stew a Mushroom Toast (not the Mushroom Stew below). Plain Stew is the one stew left.
- **"Fish are meant to be cooked and consumed as-is"**: eleven fish dishes go (Oyster Stew, Trout and Leek, Lemon Fish, Lavender Salmon, Buttered Lobster, Lobster Bisque, Coconut Swordfish, Swordfish in Sofrito, Ember Shark, Shark Soup, Seafood Platter).
- **Up for review**: five new dishes on the freed levels where an ingredient wanted one (Hunter's Skewer 16, Leek Quiche 27, Garlic Bread 51, Pizza 52, Meatballs 57), and the new recipes of what used Mirepoix, Sofrito or Shark.
- **Leek stays at Farming 27** after all: without Mirepoix nothing needs it sooner.
- ⚠️ **Six levels have nothing new** (67, 74, 79, 84, 92, 96), which amends the "99 recipes, one for every level" ruling until the second pass fills them.

**The first list, 2026-12-16**:

- **Six crops go**: Celery, Turnip, Cabbage, Peach, Raspberry, Lime, with their seeds, trees and bush, the Peach Pie and the Raspberry Tart. **Blueberry stays** after all: its pie, bush and seed are drawn, and its pie was parked only for want of a recipe it now has.
- **Leek moves from Farming 27 to 16**, so Mirepoix (16) can use it in Celery's place. ⚠️ The earlier idea of Garlic and Tomato in the Garden Stew (43) was wrong: they open at 51 and 52. It becomes the Mushroom Stew.
- **Three herb teas** take over the jobs of the lost fruit drinks: Sage Tea (44), Mint Tea (47), Chamomile Tea (49). The Omelette moves to 46. Every level from 1 to 99 still has something new.
- **No stronger copies** (the 2026-11-17 ruling): the Hearty and Royal stews become Shepherd's Pie, Potato Gratin, Braised Beef and Potato Dumplings; the Golden Stew becomes Cornbread; Ember Stew becomes Ember Curry, Void Stew the Stuffed Voidcap.
- **Tonic, Draught and Elixir are potion words**: Blueberry Juice, Elder Mead.
- **Families share a base picture**: juice glass, teacup, beer mug, iron bowl, pie slice. Wines and meads take the drawn wine bottles.
- **For the effects pass**: eight drinks from 77 up do exactly what Beer does (10 % more XP). **For the balancer**: several late fish heal less than early bread (Lobster 10, Swordfish Steak 8, Tropical Fish 4).

## The owner's rulings (2026-11-04)

- **"We need 99 Cooking recipes"**: one for every level, so Cooking has something new at each one. "There's going to be a lot of food and drink."
- **One bowl for every stew: iron.** "Probably will not have tiered soups like this. I'll pick one for our standard, and the different stews will just use that color."
- **Late food goes fantastical** (Emberroot, Voidcap, a Guildmaster's Feast).
- **Raw fruit needs no cooking and also goes into recipes** ("apples can be made into apple pie").
- **A drink for every skill, probably more.**
- **"We'll need to synchronize cooking recipe levels for the fish and the fishing level to catch it. If a salmon needs level 40 to be caught, it should be cooking level 40."** Each fish's first recipe is at its catch level ([Fishing](content_fishing.md)).
- **Tiers every 20 levels** (the ladder's amendment): this list now uses copper 1, iron 20, silver 30, mythril 40, gold 50, adamantine 60, darkmetal 80. Iron's crops and meat come from 15, as Cooking's Mirepoix and Steak sit there.

## Rules kept

From [concept_skill_loops.md](concept_skill_loops.md): food heals in fights; **drinks never heal**, they're work buffs; plain recipes; food at a Campfire or Kitchen, drinks at
a Brewery; better stations are faster, not new lists.

## The count

**66 foods, 28 drinks and 5 prepared ingredients.** Every one of the 20 skills has a drink; 8 more serve any work. A script checked that every ingredient is available by its recipe's level, that every prepared ingredient has a use, and that levels run 1 to 99 with no gaps.

## Copper (levels 1 to 19)

**New ingredients**

*This list (12 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

**Recipes**

*This list (19 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

## Iron (levels 20 to 29)

**New ingredients**

*This list (11 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

**Recipes**

*This list (10 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

## Silver (levels 30 to 39)

**New ingredients**

*This list (8 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

**Recipes**

*This list (10 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

## Mythril (levels 40 to 49)

**New ingredients**

*This list (6 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

**Recipes**

*This list (10 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

## Gold (levels 50 to 59)

**New ingredients**

*This list (4 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

**Recipes**

*This list (10 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

## Adamantine (levels 60 to 79)

**New ingredients**

*This list (4 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

**Recipes**

*This list (20 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

## Darkmetal (levels 80 to 99)

**New ingredients**

*This list (2 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

**Recipes**

*This list (20 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Cooking. The rulings and reasoning stay on this page.*

## Art

Recipes: **24 have, 48 adapt, 27 new** (H, A, N above). Adapt means a recolour or small change of an existing picture, for example a soup from the iron bowl or a pie from `pie_cherry`. Ingredients add Milk, Crab Meat, Oyster, Emberroot, Voidcap and about 11 seeds. `stew_copper`, `stew_gold`, `stew_bc_1`, `stew_bc_3`, `stew_pl_1` and `stew_pl_3` go unused, by the one-bowl ruling. Wine uses `potion_wine_grape`, so Grape Juice wants a picture of its own.

## Moved or changed from today

- **Fish recipes match their catch levels**: Shrimp 1, Trout 5, Oyster 25, Tropical Fish 30, Salmon 40, Lobster 50, Swordfish 63, Shark 83 (each waits for its Harpoon, 2026-11-07). Other recipes shift a level or so around them. Today's levels are placeholders: Swordfish cooks at 4, Trout at 35.
- **Steak moves up**: it heals 35 at level 1 today, more than anything.
- **The eight tier 3 fruits are placed**, closing that Open link; so are Lemonade and Limeade.
- **Limes's first fight still eats Redberries** (brief 480).
- **Which drink helps which skill replaces today's effects**, by the ledger; Beer's XP and Grape Juice's fishing buff are starting points.

## Open links

- **Enemies**: which enemies drop Game Meat and Crab Meat; the enemy session may add meats at higher rungs.
- **Wood and buildings**: a Chicken Coop, milking at the pasture, any station upgrades.
- **Cooking's final challenge**: whether it asks for the Feast (roll-up).
- **Herbs and potions**: Lavender at mythril; more herbs may join meals.
- **World lines**: the crops and waters lines' per-rung origins need updating (T-294).
- **The ledger**: 99 recipes means an XP curve and a heal curve to fit; a heal grade for each rung.

## Building it (2026-11-21, content agent)

- **In the Cooking pack**: every recipe whose ingredients have a source, on the plan's levels; the Cow gives Milk (half the time), so Butter, Cheese and the milk drinks can come in; a drink for every skill, each giving +10 % XP in its skill while it lasts (any-work drinks give Merry), the ledger to tune; today's Cooked Swordfish becomes the Swordfish Steak at 63.
- **Held**: dishes needing Raw Chicken or Eggs (no chicken enemy yet: Roast Chicken, Boiled Egg, Omelette, Chicken Soup, Honey Chicken, Orange Chicken, Royal Banquet) and those needing Oyster or Shark (the Fishing pack: Oyster Stew, Cooked Shark, Ember Shark, Shark Soup, Seafood Platter, Guildmaster's Feast).
- **Pictures**: stews and soups use the iron bowl, pies the cherry pie, drinks the juice or beer picture, until drawn; each is marked for art in the review.
- ⚠️ **Late walls the ledger flags, needing content not numbers**: Cooking 96 to 97, Farming 79 to 87 (the open levels).
