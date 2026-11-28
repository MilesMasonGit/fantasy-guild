Status: draft

# How the balance numbers are worked out: a review

The owner's concern (2026-11-28): **bad data coming in**. The read-out and the rules must not use
an impossible or unlikely scenario as the baseline. This doc collects the owner's answers from the
interview, topic by topic. Nothing here is built yet; once the interview is done the rulings move
into [`BALANCE_RULES.md`](../reference/BALANCE_RULES.md) and the read-out changes become tickets
for the director.

## What started it

The read-out said iron arrives 40 % late: Mining 20 takes 1 h 46, then 39 minutes to earn the
place's coins. It **adds** the two, as if the hero sold nothing while climbing. A hero does sell
part of what the climb gathers. A pack that cut ring 1's price on that reading was withdrawn before
the owner accepted it.

## Answers so far (owner, 2026-11-28)

| Topic | The read-out today | The owner's answer |
|---|---|---|
| A place's coins | Coin time added on top of level time | A hero sells **some** of what they gather on the way; the rest is used (ore smelted into gear, food eaten in combat, herbs brewed). Counted with **one dial: the share sold**, the same everywhere. |
| What the baseline hero does | Only the one skill the place asks | **Focused, with the needed detours**: the asked skill plus what the route forces (the tool, the Hall ranks worth buying, the place before). A fast but possible player. |
| The clock | Heroes work every minute, around the clock | **Keep it, and say so**: every number is hero-work time. No guess about play habits. |
| Who the curve is tuned to | The maxed hero, every boost bought at once | **The typical player**: the one who buys the boosts that pay back. Maxed becomes the how-much-faster check. |
| The guild on one chain | The whole guild feeds one maker | **Pace when fed, plus a supply check.** A skill's pace is one hero doing it with ingredients on hand. Separately: does a gatherer levelling normally make enough for the makers who depend on them, and what is left to sell. A helper's hour is not lost: it earns their own XP, goods and side drops ("the game is an economy of effort"). |
| A supply gap | Not checked | **Fine up to a ratio**: a maker may need more than one gatherer's output, up to a limit the balancer proposes; past it, a number to fix. |
| Hero count | One hero a stage, as the curve reaches each | The player builds up to **the 8-hero maximum within the first month** of play. |
| Checking against real play | None | Not by the owner's stopwatch: play varies too much, mostly in travel. The balancer **calculates** good, average and poor Token setups from hero speed, a camp's reach, and how fast Tokens work and respawn. |
| Which setup is the baseline | Sparse and dense layouts, compared | **Average**, with good and poor shown as a range and a warning where the range is wide. |

## Still to ask

- The starting value of the share sold, and whether the supply check's leftover should set it.
- The supply ratio's limit.
- Re-tuning the pace curve round the typical player: what moves, and what the days to 99 become.
- Other unlikely baselines: boosts bought the moment they exist, drinks always in stock, a skill's
  last levels on one item, the price of goods a place asks not counted.
- What a good, an average and a poor setup are, in tiles and Tokens.
