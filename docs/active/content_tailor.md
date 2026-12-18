Status: approved 2026-11-04 (Planned entries staged 2026-11-26 in the `2026-11-26-planned-*` packs, T-305; the owner reviews and Syncs)

# Content roadmap: Tailor

*A new skill (owner, 2026-11-04; T-304). Part of session 7 of [concept_content_roadmap.md](concept_content_roadmap.md). Planning agent's list from the owner's answers. Names and rough levels are decided here; numbers are the ledger's.*

## The owner's rulings (2026-11-04)

- **"Primarily the stealth and magic armor (fine clothes and wizard robes)."**
- **"Crafting will be too crowded with 3 combat skills worth of gear in it."** Ranged gear stays in Crafting, Melee in Smithing.
- **"Various cloth materials that are used in structures."** Sacks and sails included. **Parchment and books are Crafting. No banners.**
- **Three tiers of fabric.**
- **Hat, chest, gloves and boots per tier for each of Magic and Stealth, and "capes as well, we'll have various cloaks that can occupy that slot too."**

## The owner's review (from 2026-12-18)

- **Four special pieces came over from Crafting** (owner, 2026-12-18: "Should be a Tailor item"): the Bandit Mask (35; Wool Cloth, Hard Leather), Archer's Gloves (41; Silk Cloth, Hard Leather), Feathered Hat (54; Silk Cloth, Feather) and Marksman's Coat (55; Silk Cloth, Studded Leather). Levels and cloth are the content agent's call: each takes an open Tailor level and keeps one leather part, as the Hunter's Cloak does. Their effects are unchanged and read in code only.
- **First pass over Tailor** (owner, 2026-12-18), from verdicts on the first two tiers, "interpreted to reflect the rest":
  - **"Linen items should be called Fine instead"**: Fine Hood, Fine Robe. The fabric stays Linen; the other tiers keep Wool, Silk, Moon and Void.
  - **"We should have Gloves not grips"** and **"just have slippers instead of soft boots"**: one pair of Gloves and one of Slippers per tier, for both sets. The Grips and Soft Boots are cut.
  - **The Hat and the Tunic are cut, and there are two sets after all** (multiple choice): Magic is Hood and Robe; Stealth is a Bandana and a Vest, the content agent's suggested names, in the Hat's and Tunic's places and under their ids. Seven pieces a tier: Bandana, Hood, Gloves, Slippers, Robe, Vest, Cape.
  - **Canvas and Sack are cut**; Sail and Drapes go with them (content agent's reading: nothing builds with them).
  - **"Tailor will have many capes, that can benefit different combat styles"**: six new ones drafted beside the Hunter's Cloak, Shadow Cloak and Mage's Mantle, which get an effect: Squire's 14, Apprentice's 16, Duelist's 36, Ranger's Cloak 56, Knight's 75, Assassin's Shroud 93. ⚠️ Every cape effect is new and unchecked against the fight rules; the owner reviews them before anything goes to the director.
  - **"I want one cape as the level 99 recipe for each skill, just like in Runescape. This will have very powerful effects."** Sixteen drafted, one per skill, made by the skill itself. **"I don't want the skillcapes to rely on Tailor. They'll consume a large quantity of valuable items from that skill. For example, a Mining skillcape will take a lot of Darkmetal Ore and Coal. It doesn't need to make logical sense."** (owner, same day; this replaces the Void Cape recipe.) Two valuables each, the content agent's picks; how many is the balancer's. Faith, Summoning, Crime and Science name their items at their own reviews. **Named by their skill** (owner): "Cooking Cape", "Enchanting Cape". **The effects get a review of their own later** (owner). Cooking, Smithing, Crafting and Fletching already hold another recipe at 99, which stays beside the cape. Open: capes for the four combat styles, which have no recipes.
  - Open Tailor levels: 6, 8, 12, 13, 15, 17 to 19, 21, 22, 26, 28, 32, 34, 37 to 39, 42, 46, 48, 52, 57 to 62, 66, 68, 72, 74, 76 to 82, 86, 88, 92, 94 to 98.
- **Second look (owner, 2026-12-18): agreed**, all needing art: the Bandana and Vest names, the nine style capes, the four pieces from Crafting. **Sail is cut; Drapes stay** (the cut was refused; ⚠️ nothing uses them yet). The Grips and Soft Boots are cut in the Fine, Silk, Moon and Void tiers; the Wool pair was marked Needs Art, read as a slip against the owner's own rule, and stays cut unless they say otherwise.

## The shape

- **Fabrics**: Linen from Flax (Farming), Wool Cloth from Wool, Silk Cloth from Silk. Tiers 4 and 5 are Silk with Motes, so Enchanting feeds the top of Tailor.
- **String from Flax at level 1**, so the first bow is possible early. *Confirmed 2026-11-21 (T-572): Fletching's Oak Bow at level 1 and every bow and crossbow after it need String, and Crafting's rods use it too, so String is one of the first recipes to build. Flax opens at Farming 3.*
- **Nine pieces per armour tier, at the same place in each**, 20 levels apart, as in Smithing: Magic Hat, Stealth Hood, Gloves, Grips, Slippers, Soft Boots, Robe, Tunic, Cape.
- **56 recipes, 43 levels open**, for what Construction and later skills turn out to need.

*This list (56 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Tailor. The rulings and reasoning stay on this page.*

**Art: 6 have, 40 adapt, 10 new.** You have `hat_mage`, `body_mage`, `body_sneak`, `boot_slipper`, `cape` and `cloak_blue`. To draw: a hood, gloves, grips and soft boots, then recolours; plus the fabrics and structure materials. `body_mage_plus` and `hat_mage_plus` suit enchanted versions, `body_royal` a fine piece.

## Planning agent's calls

- **Moon and Void are names for tiers 4 and 5**: Silk with Water or Dark Motes. They're suggestions, and keep fabrics at three.
- **Three style cloaks** beside the plain Cape, one each for Ranged, Stealth and Magic, as your "various cloaks". Melee's could come from Enchanting.
- **Structure materials are few**: Canvas, Sack, Sail, Drapes. They keep a place only if the wood and buildings session uses them.

## What this needs

- ⚠️ **A cape slot**: a third new slot, beside gloves and boots (T-303).
- **Sources**: Flax (Farming, a new crop), Wool (a Sheep enemy's drop, owner 2026-11-22; Taming is cut), Silk (spiders, from the enemy session).
- **A station**: a Loom or Tailor's Bench (wood and buildings). T-304 covers the skill itself.
- **Crafting keeps** Ranged's leather gear and Parchment; its old notes on cloth armour and String change.
- **Enchanting** has open levels for these pieces.
