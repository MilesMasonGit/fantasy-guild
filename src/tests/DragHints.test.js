import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import * as WorkCheck from '../systems/board/WorkCheck.js';
import * as Demolition from '../systems/board/Demolition.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems, getAllItems } from '../config/registries/itemRegistry.js';
import { neededToolOf, toolItemFor } from '../config/registries/toolKinds.js';
import {
    marksFor, setHintTarget, hintsOf, hintsShowing, subscribeHints, requirementOf, requirementWords, barMarkOf, barHintOf,
    missingWords, BAR_REST_MS
} from '../ui/components/board/dragHints.js';
import { RING_REST_MS } from '../ui/components/board/hoverRest.js';
import { getSkill } from '../config/registries/skillRegistry.js';

/** A skill's name as the game writes it (a fixture skill may have none: its id). */
const named = (id) => getSkill(id)?.name || id;

/**
 * ⭐ The drag hints: while a hero is carried over a Token, the Token says what it asks ("Req.
 * Mining 50, Pickaxe"), the carried hero alone shows the tool and the skill, each passing or failing
 * by the game's own gates (`WorkCheck.heroReason`), or over an enemy the items in their hands, and
 * after the hover moment's rest the hero bar marks who qualifies. The level is always the work's
 * own (the selected recipe's), never a hero's.
 */

const hand = (id, extra) => ({ id, name: id, type: 'tool', equipSlot: 'hand', stackable: true, sprite: 'i_pick_copper', ...extra });
registerItems({
    dh_pick: hand('dh_pick', { tool: { kind: 'pickaxe', tier: 1 } }),
    dh_iron_pick: hand('dh_iron_pick', { tool: { kind: 'pickaxe', tier: 2 } }),
    dh_rod: hand('dh_rod', { tool: { kind: 'fishing_rod', tier: 1 } }),
    dh_net: hand('dh_net', { tool: { kind: 'fishing_net', tier: 3 } }),
    dh_sword: hand('dh_sword', { type: 'weapon' }),
    dh_shield: hand('dh_shield', { type: 'armor', offHand: true }),
    dh_greatsword: hand('dh_greatsword', { type: 'weapon', hands: 2 }),
    dh_ring: { id: 'dh_ring', name: 'dh_ring', type: 'armor', equipSlot: 'trinket', stackable: true }
});

const worked = (id, skill, needsTool, skillRequired = 1, extra = {}) => ({
    id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: 10, size: 1, sprite: 's_nature',
    ...(needsTool ? { needsTool } : {}),
    config: skill ? { skill, skillRequired, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] } : null,
    ...extra
});
const catches = [{ itemId: 'dh_ring', weight: 1 }];
registerTokenTypes({
    dh_vein: worked('dh_vein', 'mining', { kind: 'pickaxe', minTier: 1 }),
    dh_deep_vein: worked('dh_deep_vein', 'mining', { kind: 'pickaxe', minTier: 2 }),
    dh_gated_vein: worked('dh_gated_vein', 'mining', { kind: 'pickaxe', minTier: 1 }, 20),
    dh_bush: worked('dh_bush', 'foraging', null, 5),
    dh_rock: worked('dh_rock', null, { kind: 'pickaxe', minTier: 1 }),
    dh_water: worked('dh_water', 'fishing', null, 1, {
        catchPools: [{ tool: 'fishing_rod', catches }, { tool: 'fishing_net', catches }]
    }),
    dh_wolf: {
        id: 'dh_wolf', name: 'dh_wolf', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, size: 1,
        sprite: 's_nature', enemy: { level: 2, style: 'melee' }
    }
});

/** A hero holding `equipment` (copies of their own, so every tool counts) with these skills. */
function hero(id, skills, equipment = []) {
    const out = {};
    for (const [s, level] of Object.entries(skills)) out[s] = { level, xp: 0 };
    return {
        id, name: id, status: 'idle', level: 1, skills: out, hp: { current: 100, max: 100 },
        equipment, heldCopies: equipment.map(Boolean)
    };
}

let n = 0;
const token = (typeId) => ({ id: `dh_${++n}`, typeId, x: 0, y: 0 });

/** heroReason's verdict, to check the marks against the game's own answer. */
const reason = (heroId, instance) => WorkCheck.heroReason(heroId, getTokenType(instance.typeId).config, instance);

beforeEach(() => {
    GameState.initNew();
    setHintTarget(null);
});

describe('a worked Token: the tool and the skill, each pass or fail', () => {
    it('the right tool and the level: both green, the hero\'s own tool shown', () => {
        GameState.state.heroes = [hero('a', { mining: 5 }, ['dh_pick'])];
        const vein = token('dh_vein');
        expect(marksFor('a', vein)).toEqual({
            kind: 'work',
            tool: { itemId: 'dh_pick', pass: true },
            skill: { skillId: 'mining', level: 1, pass: true }
        });
        expect(reason('a', vein)).toBeNull();
    });

    it('no tool: the lowest tier that will do, red; the skill still green', () => {
        GameState.state.heroes = [hero('a', { mining: 5 }, [])];
        const vein = token('dh_vein');
        const m = marksFor('a', vein);
        expect(m.tool).toEqual({ itemId: toolItemFor(neededToolOf(getTokenType('dh_vein')), getAllItems()), pass: false });
        expect(m.skill.pass).toBe(true);
        expect(reason('a', vein)).toBe(ALERT.NO_TOOL);
    });

    it('a tool too weak (a copper pickaxe on an iron vein): red, showing the tier that will do', () => {
        GameState.state.heroes = [hero('a', { mining: 5 }, ['dh_pick'])];
        const deep = token('dh_deep_vein');
        const m = marksFor('a', deep);
        expect(m.tool.pass).toBe(false);
        expect(m.tool.itemId).not.toBe('dh_pick');
        expect(getAllItems()[m.tool.itemId].tool.tier).toBe(2);
        expect(reason('a', deep)).toBe(ALERT.NO_TOOL);

        GameState.state.heroes = [hero('b', { mining: 5 }, ['dh_pick', 'dh_iron_pick'])];
        expect(marksFor('b', deep).tool).toEqual({ itemId: 'dh_iron_pick', pass: true });
    });

    it('the level too low: the skill red with the level the work asks, the tool read apart', () => {
        GameState.state.heroes = [hero('a', { mining: 3 }, ['dh_pick'])];
        const gated = token('dh_gated_vein');
        const m = marksFor('a', gated);
        expect(m.skill).toEqual({ skillId: 'mining', level: 20, pass: false });
        expect(m.tool).toEqual({ itemId: 'dh_pick', pass: true });
        expect(reason('a', gated)).toBe(ALERT.ACCESS);
    });

    it('the skill mark passes exactly when the level gate of heroReason does, the level shown the Token\'s', () => {
        GameState.state.heroes = [hero('lo', { mining: 19 }, ['dh_pick']), hero('hi', { mining: 20 }, ['dh_pick'])];
        const gated = token('dh_gated_vein');
        expect(marksFor('lo', gated).skill).toEqual({ skillId: 'mining', level: 20, pass: false });
        expect(marksFor('hi', gated).skill).toEqual({ skillId: 'mining', level: 20, pass: true });
        expect(reason('lo', gated)).toBe(ALERT.ACCESS);
        expect(reason('hi', gated)).toBeNull();
    });

    it('water takes any of its kinds at any tier, the hero\'s own shown; none held shows its first kind, red', () => {
        const water = token('dh_water');
        GameState.state.heroes = [
            hero('rod', { fishing: 1 }, ['dh_rod']),
            hero('net', { fishing: 1 }, ['dh_net']),
            hero('both', { fishing: 1 }, ['dh_net', 'dh_rod']),
            hero('none', { fishing: 1 }, ['dh_pick'])
        ];
        expect(marksFor('rod', water).tool).toEqual({ itemId: 'dh_rod', pass: true });
        expect(marksFor('net', water).tool).toEqual({ itemId: 'dh_net', pass: true });
        expect(marksFor('both', water).tool).toEqual({ itemId: 'dh_net', pass: true });
        const none = marksFor('none', water).tool;
        expect(none.pass).toBe(false);
        expect(getAllItems()[none.itemId].tool.kind).toBe('fishing_rod');
        for (const id of ['rod', 'net', 'both']) expect(reason(id, water)).toBeNull();
        expect(reason('none', water)).toBe(ALERT.NO_TOOL);
    });

    it('a Token with no tool need: the skill mark only', () => {
        GameState.state.heroes = [hero('a', { foraging: 9 }), hero('b', { foraging: 2 })];
        const bush = token('dh_bush');
        expect(marksFor('a', bush)).toEqual({ kind: 'work', tool: null, skill: { skillId: 'foraging', level: 5, pass: true } });
        expect(marksFor('b', bush).skill.pass).toBe(false);
    });

    it('a Token needing nothing (no skill named) shows nothing, as heroReason gates nobody there', () => {
        GameState.state.heroes = [hero('a', { mining: 9 })];
        const rock = token('dh_rock');
        expect(marksFor('a', rock)).toBeNull();
        expect(WorkCheck.heroReason('a', getTokenType('dh_rock').config, rock)).toBeNull();
    });

    it('a Token marked for demolition asks Construction and no tool', () => {
        GameState.state.heroes = [hero('a', { mining: 9 }, [])];
        const vein = token('dh_vein');
        expect(WorkCheck.toolNeedOf(vein)).toEqual({ kind: 'pickaxe', minTier: 1 });
        vein.demolish = true;
        expect(Demolition.isMarked(vein)).toBe(true);
        const m = marksFor('a', vein);
        expect(m.tool).toBeNull();
        expect(m.skill.skillId).toBe(Demolition.DEMOLITION_CONFIG.skill);
        expect(WorkCheck.toolNeedOf(vein)).toBeNull();
    });
});

describe('an enemy: the hand items, no pass or fail', () => {
    const wolf = () => token('dh_wolf');

    it('one-handed items one each, in grid order; nothing else worn', () => {
        GameState.state.heroes = [hero('a', { melee: 1 }, ['dh_ring', 'dh_sword', 'dh_shield'])];
        expect(marksFor('a', wolf())).toEqual({ kind: 'hands', items: ['dh_sword', 'dh_shield'] });
    });

    it('a two-handed weapon once', () => {
        GameState.state.heroes = [hero('a', { melee: 1 }, ['dh_greatsword'])];
        expect(marksFor('a', wolf())).toEqual({ kind: 'hands', items: ['dh_greatsword'] });
    });

    it('a tool in the hands is never shown over an enemy: only weapons and shields', () => {
        GameState.state.heroes = [
            hero('armed', { melee: 1 }, ['dh_pick', 'dh_sword', 'dh_shield']),
            hero('tools', { melee: 1 }, ['dh_pick', 'dh_rod'])
        ];
        expect(marksFor('armed', wolf())).toEqual({ kind: 'hands', items: ['dh_sword', 'dh_shield'] });
        expect(marksFor('tools', wolf())).toBeNull();
    });

    it('bare hands show nothing', () => {
        GameState.state.heroes = [hero('a', { melee: 1 }, ['dh_ring'])];
        expect(marksFor('a', wolf())).toBeNull();
    });
});

describe('the aimed Token\'s row: what its work asks, in one row', () => {
    it('⭐ the skill at the level the Token asks and the tool that will do: "Req. Mining 20, Pickaxe"', () => {
        const gated = token('dh_gated_vein');
        const req = requirementOf(gated);
        expect(req).toEqual({
            skill: { skillId: 'mining', level: 20 },
            tool: { itemId: toolItemFor(neededToolOf(getTokenType('dh_gated_vein')), getAllItems()), phrase: 'Pickaxe' }
        });
        const words = requirementWords(req);
        expect(words.text).toBe('Req. Mining 20, Pickaxe');
        // The skill's icon before its name, the tool's picture before its name.
        expect(words.parts).toEqual([
            { text: 'Req. ' }, { icon: 'mining' }, { text: 'Mining 20' }, { text: ', ' }, { item: req.tool.itemId }, { text: 'Pickaxe' }
        ]);
    });

    it('the same for every hero: no hero\'s own level is in it', () => {
        GameState.state.heroes = [hero('a', { mining: 3 }), hero('b', { mining: 70 })];
        expect(requirementWords(requirementOf(token('dh_gated_vein'))).text).toBe('Req. Mining 20, Pickaxe');
    });

    it('no tool asked: the skill alone; a Token asking level 1 or none says 1', () => {
        expect(requirementWords(requirementOf(token('dh_bush'))).text).toBe(`Req. ${named('foraging')} 5`);
        expect(requirementWords(requirementOf(token('dh_vein'))).text).toBe('Req. Mining 1, Pickaxe');
    });

    it('a stronger tool asked is named as a Token requirement is ("... or better")', () => {
        expect(requirementWords(requirementOf(token('dh_deep_vein'))).text).toBe('Req. Mining 1, dh_iron_pick or better');
    });

    it('water names any of its kinds', () => {
        expect(requirementWords(requirementOf(token('dh_water'))).text).toBe('Req. Fishing 1, Fishing Rod or Fishing Net');
    });

    it('an enemy and a Token naming no skill ask nothing: no row', () => {
        expect(requirementOf(token('dh_wolf'))).toBeNull();
        expect(requirementOf(token('dh_rock'))).toBeNull();
        expect(requirementWords(null)).toBeNull();
    });
});

describe('the hero bar\'s mark: green when a hero meets the needs, red with what they miss', () => {
    it('⭐ each hero by the game\'s own gates; the miss said as the need is ("Mining 20", "Pickaxe")', () => {
        GameState.state.heroes = [
            hero('ok', { mining: 25 }, ['dh_pick']),
            hero('low', { mining: 4 }, ['dh_pick']),
            hero('bare', { mining: 25 }, []),
            hero('neither', { mining: 4 }, [])
        ];
        const gated = token('dh_gated_vein');
        const ok = barMarkOf('ok', gated);
        expect(ok).toEqual({ pass: true, skillId: 'mining', skill: null, tool: null });
        expect(missingWords(ok)).toBeNull();
        expect(missingWords(barMarkOf('low', gated)).text).toBe('Mining 20');
        expect(missingWords(barMarkOf('bare', gated)).text).toBe('Pickaxe');
        expect(missingWords(barMarkOf('neither', gated)).text).toBe('Mining 20, Pickaxe');
        for (const id of ['ok', 'low', 'bare', 'neither']) {
            expect(barMarkOf(id, gated).pass).toBe(reason(id, gated) === null);
        }
    });

    it('an enemy and a Token naming no skill mark nobody', () => {
        GameState.state.heroes = [hero('a', { melee: 1 }, ['dh_sword'])];
        expect(barMarkOf('a', token('dh_wolf'))).toBeNull();
        expect(barMarkOf('a', token('dh_rock'))).toBeNull();
    });
});

describe('worked out once per Token entered: the carried hero at once, the bar after the rest', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { setHintTarget(null); vi.useRealTimers(); });

    it('the bar\'s rest is the hover moment\'s, 0.4 s', () => {
        expect(BAR_REST_MS).toBe(RING_REST_MS);
        expect(BAR_REST_MS).toBe(400);
    });

    it('⭐ only the carried hero gets marks; every hero\'s bar mark comes 0.4 s later, none after', () => {
        GameState.state.heroes = [hero('a', { mining: 5 }, ['dh_pick']), hero('b', { mining: 1 }, [])];
        let emits = 0;
        const off = subscribeHints(() => { emits++; });
        try {
            expect(hintsShowing()).toBe(false);
            const vein = token('dh_vein');
            setHintTarget(vein, 'b');
            expect(emits).toBe(1);
            expect(hintsShowing()).toBe(true);
            const b = hintsOf('b');
            expect(b.tool.pass).toBe(false);
            // Other heroes show no bubble.
            expect(hintsOf('a')).toBeNull();
            // The bar waits for the rest.
            expect(barHintOf('a')).toBeNull();
            vi.advanceTimersByTime(BAR_REST_MS - 1);
            expect(barHintOf('a')).toBeNull();
            expect(emits).toBe(1);
            vi.advanceTimersByTime(1);
            expect(emits).toBe(2);
            expect(barHintOf('a').pass).toBe(true);
            expect(barHintOf('b')).toEqual({ pass: false, skillId: 'mining', skill: null, tool: expect.objectContaining({ phrase: 'Pickaxe' }) });

            setHintTarget(vein, 'b');
            expect(emits).toBe(2);
            expect(hintsOf('b')).toBe(b);

            setHintTarget(null);
            expect(emits).toBe(3);
            expect(hintsOf('b')).toBeNull();
            expect(barHintOf('a')).toBeNull();
            expect(hintsShowing()).toBe(false);
        } finally { off(); }
    });

    it('leaving the Token before the rest marks nobody on the bar', () => {
        GameState.state.heroes = [hero('a', { mining: 5 }, ['dh_pick'])];
        setHintTarget(token('dh_vein'), 'a');
        vi.advanceTimersByTime(BAR_REST_MS / 2);
        setHintTarget(token('dh_bush'), 'a');
        vi.advanceTimersByTime(BAR_REST_MS / 2 + 1);
        expect(barHintOf('a')).toBeNull();
        vi.advanceTimersByTime(BAR_REST_MS);
        // The bush asks Foraging 5; the hero has none.
        expect(missingWords(barHintOf('a')).text).toBe(`${named('foraging')} 5`);
        setHintTarget(null);
        vi.advanceTimersByTime(BAR_REST_MS * 2);
        expect(barHintOf('a')).toBeNull();
    });

    it('a Token with nothing to show, and off again: nothing to redraw, no rest timed', () => {
        GameState.state.heroes = [hero('a', { mining: 5 }, ['dh_pick'])];
        let emits = 0;
        const off = subscribeHints(() => { emits++; });
        try {
            setHintTarget(token('dh_rock'), 'a');
            vi.advanceTimersByTime(BAR_REST_MS * 2);
            setHintTarget(null);
            expect(emits).toBe(0);
            expect(vi.getTimerCount()).toBe(0);
        } finally { off(); }
    });
});
