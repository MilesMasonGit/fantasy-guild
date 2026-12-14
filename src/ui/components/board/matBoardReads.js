import { walkerSortY } from './matLayers.js';
import { strikesLive, hitSkillOf, hitsOnAttack } from './hitAnimations.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as Flags from '../../../systems/board/Flags.js';
import * as HeroMotion from '../../../systems/board/HeroMotion.js';
import * as EnemyMotion from '../../../systems/board/EnemyMotion.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';

/**
 * What `MatBoard` reads of the engine, as its `useGameState` selectors. Each builds a flat
 * projection afresh (the hook's selector contract) and holds no state of its own.
 */

/**
 * Every Token on the mat: where it is, and nothing about how it is doing.
 * ⚠️ A walking enemy's steps do not redraw the mat. For a Token that is walking this tick,
 * `x` is null and `y` is only its place in the stack (`walkerSortY`), which holds still
 * until it crosses another Token or flag; its box follows the engine by itself
 * (`MatToken`). So a step re-renders MatBoard only when it changes who is in front of
 * whom, or the walk starts, stops or turns.
 */
export function readMatTokens() {
    const all = BoardState.tokens();
    const facing = all.map(t => EnemyMotion.walkFacingOf(t.id));
    if (!facing.some(f => f != null)) {
        return all.map(t => ({ id: t.id, typeId: t.typeId, x: t.x, y: t.y, placedAt: t.placedAt ?? 0, walkFacing: null }));
    }
    const flagYs = [];
    for (const [heroId] of BoardState.heroesOnBoard()) {
        const flag = BoardState.flagOf(heroId);
        if (flag) flagYs.push(flag.y);
    }
    return all.map((t, i) => {
        // An enemy walking by its spawner glides from step to step, facing the way it
        // goes. Null for everything standing still.
        const walkFacing = facing[i];
        if (walkFacing == null) {
            return { id: t.id, typeId: t.typeId, x: t.x, y: t.y, placedAt: t.placedAt ?? 0, walkFacing };
        }
        const others = flagYs.slice();
        for (const o of all) if (o !== t) others.push(o.y);
        return { id: t.id, typeId: t.typeId, x: null, y: walkerSortY(t.y, others), placedAt: t.placedAt ?? 0, walkFacing };
    });
}

/**
 * Every hero on the mat is drawn by `MatBoard`, where they really are: their body's position from
 * `HeroMotion` (walking, working beside a Token, or idle beside their flag). One component
 * per hero in every state, so a hero is never swapped between layers mid-walk.
 * `HEROES_WALKED` redraws as they step.
 */
export function readMatHeroes(state) {
    const roster = state.heroes || [];
    const out = [];
    // Heroes with an order in planting order, then heroes with none, walking home or
    // waiting at the Hall: they have a body but no order.
    const ids = BoardState.heroesOnBoard().map(([heroId]) => heroId);
    for (const [heroId] of BoardState.heroBodies()) if (!ids.includes(heroId)) ids.push(heroId);
    for (const heroId of ids) {
        const status = Flags.statusOf(heroId);
        const body = HeroMotion.bodyView(heroId);
        if (!body) continue;
        const worked = status.state === 'working' ? BoardState.getTokenById(status.instanceId) : null;
        const hero = roster.find(h => h?.id === heroId);
        out.push({
            heroId,
            state: status.state,
            tokenId: worked?.id || null,
            // The Token they stand beside to work it: a Hideout's thief, the camp robbed.
            siteId: worked ? BoardState.workSiteOf(heroId) : null,
            // No point while moving: the figure follows its steps by itself
            // (`MatHero`), so a step does not redraw `MatBoard`. It comes back when they
            // stop.
            x: body.moving ? null : body.x,
            y: body.moving ? null : body.y,
            moving: body.moving,
            facing: body.facing,
            limp: body.limp,
            name: hero?.name || 'Hero',
            sprite: hero?.spriteId || null,
            // Not working productively: the Token it holds is stuck. Such a hero gets
            // no glow (the Token's problem mark says it alone) and stands idle instead
            // of swinging. The same test as the Token's own hit reaction (`strikesLive`).
            stuck: !!worked && !strikesLive(heroId, worked.alert),
            // Fighting: idle, one attack per real attack.
            combat: !!worked && hitsOnAttack(hitSkillOf(getTokenType(worked.typeId))),
            // Below full health: the health bar shows.
            hurt: !!hero?.hp && hero.hp.current < hero.hp.max,
            // The Token their order names (waiting beside it stands in front of it), and
            // whether that Token is gone for good.
            jobId: status.order === 'token' ? (status.flag?.pinnedTo ?? null) : null,
            needsJob: !!status.needsJob,
            // Healing: not idle, though at home with nothing to do.
            wounded: hero?.status === 'wounded'
        });
    }
    return out;
}

/**
 * Every spot order's flag point, in planting order; they sort with the Tokens. A Token order's
 * flag is drawn one above its own Token instead (`FlagLayer`).
 */
export function readFlagPoints() {
    const out = [];
    for (const [heroId] of BoardState.heroesOnBoard()) {
        const flag = BoardState.flagOf(heroId);
        if (!flag || Flags.pinnedTokenOf(heroId)) continue;
        out.push({ heroId, y: flag.y });
    }
    return out;
}
