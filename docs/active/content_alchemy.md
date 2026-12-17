Status: approved 2026-11-04, amended 2026-11-21 (Planned entries staged 2026-11-26 in the `2026-11-26-planned-*` packs, T-305; the owner reviews and Syncs)

# Content roadmap: Alchemy

*Part of session 5 of [concept_content_roadmap.md](concept_content_roadmap.md). Planning agent's list from the owner's answers, 2026-11-04. Names and rough levels are decided here; how strong, how long and how many are the ledger's.*

**Up for review, 2026-12-16** (content review, 29 entries on the Art Board; none of this is approved yet):

- **Pictures**: eleven potions without one take a bottle already drawn; Sage, Nightshade, Wild Lavender and the Alchemy buildings get a described look.
- **Three poisons, three effects** (the 2026-11-21 ruling, now with names): Creeping (Venom), Numbing (crits), Corrosive (Sunder).
- **No second strengths** (the 2026-11-17 ruling): Greater Ironskin becomes the Elixir of Brambles, Greater Valor the Elixir of Vigor (heals on a kill), the Grand Scholar's Tonic the Thrifty Draught.
- **Recipes**: the Master's Draught (90) needed the Elder Draught (Cooking 97), now Spiced Wine; the Elixir of Legends gains a Blue Scale.
- **For the second pass**: more herbs, as the owner asked; nothing new to brew between 45 and 60, or after 90; no ward against Poison, Light or Dark.

**The owner's pass over Alchemy, 2026-12-16**: every proposal above is agreed, names and recipes included. The bottles of Valor, the Bountiful Draught and the Elixir of Brambles were flagged and re-picked. New rulings:

- **Small bottles for early potions** (owner): "I want to use the smaller styled ones for earlier potions." Tubes and small octagons up to about level 32, round flasks in the middle, shaped bottles late. Bottles already marked Looks right stay.
- **"We'll also need a wider variety of potions in the game."** And more herbs. This amends the 2026-11-04 "I don't want too many types of herbs. About eight".
- **A wild field or orchard uses the same Token as the grown one**, so Wild Lavender becomes a Lavender Garden once Farmland is rebuilt ([brief 1260](briefs/1260_farmland_lifecycle.md)).

**Agreed by the owner** (look and name; **"we'll review the specific effects and recipes in a later pass"**): 18 new potions and 6 herbs (Chamomile 8, Foxglove 25, Wolfsbane 46, Frostfern 55, Ghost Orchid 70, Dragon's Tongue 85). The shape behind them: **drinks give XP and yield, potions give everything stranger**. Each new potion uses an effect the engine already has; whether a potion can carry each one (Treasure Find, Golden Touch, Refine, Transmute, Quiet and Walk Speed most of all) is checked before its pack. None is a stronger copy of another.

**Pack** `2026-12-17-alchemy-review` (53 entries) waits in the CMS: every bottle, the renames, the two recipe fixes, the new potions and herbs as Planned entries, and the Coconut Grove's picture. Brambles (Thorns 3) and Vigor (heals 3 a kill) are placeholder amounts. The gardens and seeds go in the Farmland pack, after brief 1260. **For the balancer**: Alchemy 90 takes 22 days, three times the curve, once the Elixir of Legends asks for a Blue Scale. No potion helps Summoning, Faith or Enchanting yet: those reviews decide.

## The owner's rulings (2026-11-04)

- **"We'll have to plan out potion types and effects first."**
- **Three types: work potions, elixirs, poisons.**
- **"I don't want too many types of herbs."** About eight.
- **"Potions made with one or two herbs, a weird item to help act as a gate, and water or juice."**
- **Weird items**: first the items waiting for a job, then enemy drops.
- **Water early, juice for strong potions.**
- **Kept**: a hero carries potions and one is used automatically as work or a fight starts.

## Amended 2026-11-19 (owner)

- **Birdwatcher moves to level 1**, so a new hero can train Alchemy from the start (the balancing page found nothing to train before 5). Lavender stays on Farming 5, so the first potions wait on a Farming hero for about 15 minutes.
- **Its weird item becomes a Bird Nest** (agent's call): Feathers arrive with the Hollow Tree at Forestry 10, too late for level 1, while Bird Nests come from the Oak Tree from Forestry 1 and had no user. A potion that brings more nests while chopping, made from a nest, also suits it.

## Amended 2026-11-21 (Systems Audit, T-587, T-588)

The owner's ruling from the audit of Stealth ([A18](audit/A18_stealth.md)): "Optional consumable that can be used with stealth weapons. Works like a potion, providing a buff for a set of attacks if using a stealth weapon."

- **A poison works like an elixir, not a coating.** It is carried in a consumable cell and taken as a fight starts, but only by a hero holding a Stealth weapon; with any other weapon it stays in the bag.
- **Its buff lasts a set number of attacks** (a new "for N attacks" length in the CMS), not a number of fights. **Leftover attacks carry into later fights**; a new poison is taken only at a fight's start (owner 2026-11-21), so one that runs out mid-fight leaves the rest of that fight unpoisoned. Every attack counts, hit or miss.
- **Each poison says what it does**: Venom, more crit, Sunder and so on. So the three poisons on the list become three different effects, not three strengths of one, as the rule against ladders of one consumable asks (content agent's call which three; simplest: Venom, a crit poison and Sunder, at the levels they have).
- **Poisons are for Stealth only.** Ranged's poisoned arrows stay a possible Fletching recipe for later, a separate item.

## Types and effects

| Type | When it's used | Effects |
|---|---|---|
| **Work potion** | As a work cycle starts | Rare finds, more yield, faster work, more XP |
| **Elixir** | As a fight starts; lasts a few fights | Resist a damage type, more damage, more crit |
| **Poison** | As a fight starts, with a Stealth weapon only; lasts a set number of attacks, the rest carrying into later fights (amended 2026-11-21) | Each its own: Venom, more crit, Sunder |

## Herbs

Each Herb's Alchemy use opens at its Farming level. Planted at a Herb Garden, or wild in fitting places.

*This list (8 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Alchemy. The rulings and reasoning stay on this page.*

## Potions

*This list (21 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Alchemy. The rulings and reasoning stay on this page.*

**21 recipes, the rest of the levels open** for what enemies and later skills suggest.

**Art**: you've drawn 92 potion bottles, so most of these should be picks from what you have. New herbs: Mint, Sage, Nightshade, Mandrake, Moonpetal, Starflower, plus seeds.

## What this settles elsewhere

- **Jobs found**: Clay, Quartz, Seaweed, Mushrooms and Pearls now have users. Feathers and Bones gain another. Lizard Scale and Beeswax Comb, which lost their old recipes, take two of the late potions (2026-11-05).
- **Herbs join Farming's open levels** (5, 12, 20, 30, 35, 40, 60, 80).
- **Today's Shrimp Trawler Potion retires**; Birdwatcher's recipe changes; Ironskin and Valor move up.

## What this needs

- ~~Coating a weapon is new~~ Settled 2026-11-21 (T-587): a poison is taken like an elixir with a Stealth weapon, lasting a set number of attacks; the "for N attacks" length is new machinery (director). **Poison Arrows** could also be a Fletching recipe, at its open levels.
- **Enemy drops** for the late potions, from the enemy session.
- **Effects** need checking against the rules that exist; some may be new.

## Building it (2026-11-21, content agent)

- **In the Alchemy pack**: Birdwatcher (Lavender, Bird Nest, Water), Ironskin at 8 (Clay), Valor at 18 (Mint, Bones), the Prospector's Draught at 12 (Mint, Quartz: a small chance of an uncut gem while mining), Scholar's Tonic, Bountiful Draught, Greater Ironskin, Greater Valor, the Elixir of Legends and the Master's Draught; five herbs in Herb Gardens, their seeds in Bird Nests; the Giant Mushroom; Clay to the world's first ring and Quartz to the second, so Ironskin and the Prospector's Draught can be made where they open. The Shrimp Trawler Potion retires.
- **Numbers from the ledger's balance preview**: Birdwatcher's XP raised so Alchemy 1 to 8 trains; the work potions' boosts halved where they stacked past the target.
- **Held**: the three poisons (the "for N attacks" length, T-587); Angler's Luck and Green Thumb (Seaweed), Swift Hands (Feathers), the three wards (Motes), Keen Eye and the Grand Scholar's Tonic (Pearls); Sage and Nightshade, whose potions are all among those.

