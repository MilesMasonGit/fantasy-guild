# Kickoff: code clean-up and optimisation pass

*Written by the director, 13 Dec 2026, at the owner's request. Paste the block below into a fresh session opened in `C:\Users\16048\Projects\fantasy_guild_v2` (Fable, as for the director).*

```
You are running a code clean-up and optimisation pass on Tabletop Guild. The owner
does not code: report in plain words, name things by what they do for the player,
and ask design questions as multiple choice with your recommendation first.

READ FIRST: CLAUDE.md (the rules, all of them apply), docs/active/HANDOFF.md,
docs/reference/ARCHITECTURE.md, docs/reference/TESTING.md,
docs/reference/PERFORMANCE.md, and the tiers in .claude/agents/.

THE GOAL: the same game, in less and clearer code, that runs at least as fast.
Nothing a player can see or feel may change. No new features, no look changes,
no wording changes, no balance changes.

WHERE YOU WORK
- Cut a branch cleanup/1213 from the tag eye1210-25 in its own short-path worktree
  (.claude/worktrees/cl2) with both node_modules junctions. Do NOT cut from main:
  main is 127 commits behind the eye-check branch (eye/features-1128), and a
  clean-up based on main would collide with all of it.
- Never commit to main or to eye/features-1128, and never merge your branch
  anywhere: the director merges it after the owner's eye-check lands. If
  eye/features-1128 moves (eye-check fixes), merge it into your branch.
- The main checkout stays on main. Leave every other worktree alone.

HOW YOU WORK
1. Survey first, read-only, with subagents in parallel (the owner has spare usage,
   so read widely): dead code and unused exports, files and i18n keys; duplicated
   logic that should be one function; oversized files and components; comments
   that describe machinery that no longer exists; leftover QA scenes and fixtures;
   slow tests and the slowest parts of the suite; unused dependencies; and, from
   PERFORMANCE.md and the benches, the real hot paths in the tick and in drawing.
   Verify every finding yourself before it goes on the list: a comment is a
   hypothesis, and subagent reports here are often confidently wrong.
2. Show the owner one ranked list (what, why it is safe, rough size, risk), as
   multiple choice for the order. Then work in small slices.
3. One slice = one kind of change in one area, on its own commit(s). You direct;
   subagents build (at most two code subagents at once plus one read-only), each
   told which files the others hold. Read every diff yourself.
4. The gate for every slice, run by you, one heavy thing at a time: npm test,
   npm run cycles, npm run depcruise, npm run lint, the cms build, npm run build,
   and the engine work check `npm run bench -- --compare`, which must read
   SAME WORK. A work change means the slice changed behaviour: revert or fix it,
   never accept the fingerprint.
5. An optimisation only counts with a measurement: a per-slice A/B
   (bench/README.md), run only in the owner's downtime (weekdays 13:00 to 17:00
   and 01:00 to 07:00 Vancouver; the PC clock is Mountain, one hour ahead), with
   a control run when a timing verdict surprises you. Subagents never run benches.
   No measured gain, no merge of that slice.
6. Anything you find that would change behaviour, look or text is not yours to
   fix: write it down as a ticket candidate for the planning agent.

HARD LIMITS
- Never edit data/ or public/assets/. Leave the text-only files (src/i18n/en.json,
  limesText.js) to the writer, except deleting a key you have proven unused.
- Stage files by name; no git add -A or git add .; no force-push; no --no-verify;
  no double quotes in commit messages; check the branch before every commit.
- Do not delete the temporary Atlas QA scene or anything the open eye-check tabs
  use: the owner has not looked yet.
- A running Tabletop Guild.exe is the owner's: never close it. Stop only
  processes you started, by their id.

KEEP THE OWNER INFORMED: a short STATUS summary on main at each batch's edges
(docs/active/STATUS.md, a new section for this pass), and every report ends with
what is being built now and what comes next. Start with the survey.
```
