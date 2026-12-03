# Brief 1120 — Thorns: a fight status that hurts whoever hits its bearer

*Written 2026-12-02 by the planning agent from the owner's interview
([concept_thorns.md](../concept_thorns.md)). Tickets T-882 (engine) and
T-883 (content).*

**What the player gets.** A hero in Bramble Mail, or one who drinks an Elixir
of Brambles, hurts every enemy that hits them. Some enemies do the same, so
fast attackers think twice. The fight window shows "Thorns 5", and each
prick appears in the log.

## Rulings (owner)

1. **Thorns is a status with a strength**, on heroes or enemies.
2. **Every hit** the bearer takes deals the bearer's Thorns as damage to the
   attacker; a miss deals nothing.
3. **Plain damage**: ignores resistances, never crits, can defeat (an enemy
   or a hero).
4. **Sources add up** (armour 2 + elixir 3 = Thorns 5).
5. Sources: a Thorns armour piece (every fight), an Elixir of Brambles (Drink
   slot, its fights), enemy moves that give an enemy Thorns for the fight. The
   **Thorn Elemental moves to the status** (its 10%-chance When Struck rule
   retires).
6. **The Redberry Bush's mat rule is renamed "Prickly"** and keeps working as
   it does.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, GDD §6 to §7 (Boss moves, the fight moments,
statuses). Code: the status system (Venom, Burn, Enrage: how a status holds
stacks or strength, `STATUS_MAX_STACKS`, `STATUS_IMMUNITY`), `combat/`
(`CombatAttackProcessor.js` hit resolution, When Struck), `HeroEffects`,
gear and elixir rules (an elixir's fights, the Drink slot, brief 910),
`effect_thorns_struck` and `effect_thorns` in the data, the fight window
(`FightPanel.jsx`, the statuses row). **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| T1 | T-882 | **The Thorns status**: strength from every source adds up; on each landed hit the attacker takes the sum, ignoring resistances, never a crit, able to defeat; heroes and enemies alike; gear gives it for every fight, an elixir for its fights, an enemy move for the fight; Status Immunity and Stack Limit treat it like any status. Report first how strength maps onto today's statuses | engineer | — |
| T2 | T-882 | **Seeing it**: Thorns N in the fight window's status row (both sides), its damage in the log and as a damage splash on the attacker (brief 1100's splash, if built); the effect line by TERMS.md ("Gives the hero Thorns 2: attackers take 2 damage each hit.") | builder | T1 |

## Done when

- The gate passes. **WORK CHANGED** is likely where a bench fight has the
  Thorn Elemental (its rule changes); explain it.
- In the running game (QA): give a hero Bramble Mail (Thorns 2) and an Elixir
  of Brambles (Thorns 3). A Goblin that hits them five times takes 25 Thorns
  damage, shown in the log; misses deal none. A Goblin at 2 health that hits
  them is defeated by Thorns. A hero fighting the Thorn Elemental takes its
  Thorns on every hit. A Redberry Bush's rule reads "Prickly".
- **Eye-check: yes**, one short look at the fight window.

## Owner CMS to-do

Accept the content agent's Thorns pack (T-883): the armour piece, the Elixir
of Brambles, the Thorn Elemental's change and the new Thorns enemies, and
Prickly's name.
