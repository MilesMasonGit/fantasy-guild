Status: briefed 2026-12-10 (approved 2026-12-10; brief [1230](briefs/1230_start_area.md))

# A new start area

*Owner interview 2026-12-10 (planning).*

**The problem.** The game still opens on the old Starter Camp: 17 hand-placed Tokens, laid out on 26 November in `data/starterCamp.json`. That list still has:
- the Scrap Heap and lone Oak Trees;
- ground that is grown around the Tokens afterwards, a pond and a Stone patch from the region seed (`starterCampTerrain`, `StarterCamp.js`).

The game has moved on since then. Ground generation is richer, the node lifecycle places Forests rather than lone trees (brief 1140), and the opening drops free tools and the Scrap Heap (brief 960). The start area should be remade on today's ground.

## Rulings (owner 2026-12-10)

1. **Pick, then place.**
   - The builder generates **4 to 6 candidate start places** with today's ground and terrain system and shows them on a **pick page**.
   - The owner picks one, then places the Tokens on it with the existing **"Save this mat as the Starter Camp"** QA button and a CMS Sync.
2. **What kind of place.**
   - A **Meadow from the normal generator**, made the way every place is made. **Amended 2026-12-10:** no Forest edge and no new forest-floor ground. Forest is an existing biome colour, and Forests stand on it as Tokens. The made ground is stored, so a later generator change leaves the start place alone.
   - It should feel like a gentle home that covers the first skills: Woodcutting, Mining, Fishing and Farming.
   - It meets the 10 % terrain floor (it replaces T-812).
3. **The Tokens: the content agent replans them** by today's rules:
   - Forests, not lone trees;
   - no Scrap Heap and no rusty tools;
   - what the lessons point at.

   The goal stays the first copper tool and the first goblin beaten. The new list is staged with the opening pack (T-785), so the owner places one final list. Lessons that point at retired Tokens change with it (brief 960 O2).
4. **The same start in every game.**
   - The start place, its ground and its Tokens are fixed, so the tutorial and the first hour play the same for everyone.
   - **The world around it still follows the world seed.**
   - Where the fixed start place meets the generated world, the ground should blend without a hard seam.

## Open for the content agent

Whether the start holds anything from the old plan's 25 endgame ruins (`concept_basic_content.md`).
