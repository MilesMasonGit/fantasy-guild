import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import './fixtures/testTokens.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { MODIFIER_PALETTE, getPaletteEntry, effectExplains } from '../config/registries/modifierPalette.js';
import { KEYWORD, makeStatement, paletteForKeyword } from '../systems/effects/statements.js';
import { renderStatement, momentLineOf } from '../systems/effects/statementText.js';
import { effectTag } from '../config/registries/effectWords.js';
import { specialsFindings, pendingRowsIn, SPECIALS_RULE } from '../systems/core/specialsRule.js';
import { nextTierOf, refinedByOf, refineYieldOf, refineProblemOf, REFINE_PROBLEM } from '../config/registries/lootLinks.js';
import { goldenTouchSells, GOLDEN_TOUCH_CHOICE, REFINE_CHOICE, BERSERK_CHOICE, GOLDEN_TOUCH_SELLS, BERSERK_DOUBLES } from '../config/specialsChoices.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { auditContent } from '../systems/core/ContentAudit.js';
import { validatePack } from '../../cms/src/engine/changePacks.js';
import { gameRuleFindings } from '../../cms/src/engine/ledgerReport.js';
import { auditConnectivity } from '../../cms/src/engine/connectivityAuditor.js';
import { slotsOf } from '../../cms/src/engine/ledger/statementSlots.js';
import { specialsFindings as cmsSpecialsFindings } from '../../cms/src/utils/constants.js';
import itemsJson from '../../data/items.json';
import tokensJson from '../../data/tokens.json';
import effectsJson from '../../data/effects.json';
import recipesJson from '../../data/tokenRecipes.json';
import hallStarsJson from '../../data/hallStars.json';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * The specials' groundwork: eleven new effect rows, each `pending` until its reader is built, so
 * nothing a player or an author can reach changes before then. A pending row is never offered by the
 * editor, is refused in a pack and blocks the pack gate, and is an error in the boot audit. Their
 * lines, tags and hover definitions are in, as are the loot links Transmute and Refine follow and
 * the check on them. Every one is read now (`WorkSpecials*`, `SpecialsBlow`, `SpecialsOnHit`,
 * `SpecialsBounty`) and live, so the rules about a pending row hold one pending inside the test.
 */

const HERO = ['hero'];
const ROWS = {
    OVERREACH: { label: 'Overreach', shape: 'deterministic', scales: 'value', categories: 'skill', heroOrGuild: true, group: 'Support' },
    TRANSMUTE: { label: 'Transmute', shape: 'proc', scales: 'value', categories: 'skill', heroOrGuild: true, group: 'Support' },
    REFINE: { label: 'Refine', shape: 'deterministic', flag: true, categories: 'skill', heroOrGuild: true, group: 'Support' },
    GOLDEN_TOUCH: { label: 'Golden Touch', shape: 'deterministic', scales: 'value', categories: 'skill', heroOrGuild: true, neverOnGuild: true, group: 'Support' },
    TREASURE_FIND: { label: 'Treasure Find', shape: 'proc', scales: 'value', categories: 'skill', heroOrGuild: true, group: 'Support' },
    WALK_SPEED: { label: 'Swift Feet', shape: 'deterministic', scales: 'value', heroOrGuild: true, group: 'Support' },
    BERSERK: { label: 'Berserk', shape: 'deterministic', flag: true, heroOnly: true, fightSides: HERO, group: 'Combat' },
    ELEMENTAL_EDGE: { label: 'Elemental Edge', shape: 'deterministic', flag: true, categories: 'damageType', heroOnly: true, fightSides: HERO, group: 'Combat' },
    VAMPIRIC: { label: 'Vampiric', shape: 'deterministic', scales: 'value', categories: 'combatStyle', heroOnly: true, fightSides: HERO, fromGuild: true, group: 'Combat' },
    PICKPOCKET: { label: 'Pickpocket', shape: 'proc', scales: 'value', categories: 'combatStyle', heroOnly: true, fightSides: HERO, fromGuild: true, group: 'Combat' },
    BOUNTY: { label: 'Bounty Hunter', shape: 'deterministic', scales: 'value', categories: 'combatStyle', heroOnly: true, fightSides: HERO, neverOnGuild: true, group: 'Combat' }
};
const TYPES = Object.keys(ROWS);
/** Every row is live: its reader is built. */
const LIVE = new Set(TYPES);
/** The combat specials, which a building may also lend to the heroes fighting in its reach. */
const LENT_IN_FIGHTS = ['BERSERK', 'ELEMENTAL_EDGE', 'VAMPIRIC', 'PICKPOCKET', 'BOUNTY'];
/**
 * A row held pending for one test, whichever rows are live by then: the rules about a pending row
 * are read off the flag, so the example keeps working now that every special is live.
 */
function heldPending(type) {
    const entry = getPaletteEntry(type);
    const was = entry.pending;
    entry.pending = true;
    return () => { if (was) entry.pending = was; else delete entry.pending; };
}
const FLAGS = ['flag', 'scales', 'categories', 'heroOrGuild', 'heroOnly', 'fightSides', 'fromGuild', 'neverOnGuild', 'lentInReach', 'guildOnly', 'retired'];

const provides = (type, value, extra = {}) => ({ ...makeStatement(KEYWORD.PROVIDES), payload: { type, bucket: 'flat', value, ...extra }, to: null });
const line = (type, value, extra = {}, names = { carried: true }) => renderStatement(provides(type, value, extra), names);

describe('⭐ the eleven rows exist, every one live', () => {
    it('one row a type, shaped as the design note says, none pending', () => {
        for (const type of TYPES) {
            expect(EFFECT_TYPES[type], type).toBe(type);
            const entry = getPaletteEntry(type);
            expect(entry, type).toBeTruthy();
            expect(MODIFIER_PALETTE.filter(e => e.type === type), type).toHaveLength(1);
            const want = ROWS[type];
            expect(entry.pending, type).toBe(LIVE.has(type) ? undefined : true);
            expect(entry.when, type).toBe('never');
            expect(entry.buckets, type).toEqual(['flat']);
            expect(entry.label, type).toBe(want.label);
            expect(entry.shape, type).toBe(want.shape);
            expect(entry.group, type).toBe(want.group);
            for (const flag of FLAGS) expect(entry[flag], `${type}.${flag}`).toEqual(want[flag]);
        }
    });

    it('no live row is pending', () => {
        expect(MODIFIER_PALETTE.filter(e => e.pending).map(e => e.type)).toEqual([]);
    });

    it('a row that cannot reach the guild says why, as Coin Find does', () => {
        expect(getPaletteEntry('GOLDEN_TOUCH').guildWhy).toBe(getPaletteEntry('COIN_FIND').guildWhy);
        expect(getPaletteEntry('BOUNTY').guildWhy).toBe(getPaletteEntry('COIN_FIND').guildWhy);
    });
});

describe('⭐ a pending row is never offered', () => {
    it('the editor\'s effect list leaves a pending row out, on a Token and off one', () => {
        const release = heldPending('PICKPOCKET');
        try {
            for (const onToken of [false, true]) {
                const offered = paletteForKeyword(KEYWORD.PROVIDES, undefined, { onToken }).map(e => e.type);
                expect(offered, `onToken=${onToken}`).not.toContain('PICKPOCKET');
                expect(offered).toContain('YIELD');
            }
        } finally { release(); }
    });

    it('a live row is offered: every one on an item or an effect, a combat one on a Token lending to heroes in reach', () => {
        const onItem = paletteForKeyword(KEYWORD.PROVIDES, undefined, { onToken: false }).map(e => e.type);
        for (const type of LIVE) expect(onItem, type).toContain(type);
        const onToken = paletteForKeyword(KEYWORD.PROVIDES, undefined, { onToken: true }).map(e => e.type);
        for (const type of LENT_IN_FIGHTS) expect(onToken, type).toContain(type);
        const slot = slotsOf(provides('BERSERK', 1), { onToken: false }).find(s => s.id === 'type');
        expect(slot.options.filter(o => o.id === 'BERSERK').map(o => o.label)).toEqual(['Berserk']);
    });

    it('a rule already holding one shows it, marked, so it can be seen and deleted', () => {
        const release = heldPending('PICKPOCKET');
        try {
            for (const onToken of [false, true]) {
                const slot = slotsOf(provides('PICKPOCKET', 10), { onToken }).find(s => s.id === 'type');
                const shown = slot.options.filter(o => o.id === 'PICKPOCKET');
                expect(shown).toHaveLength(1);
                expect(shown[0].label).toBe('Pickpocket (not in the game yet)');
            }
        } finally { release(); }
    });
});

describe('⭐ a pending row is refused wherever content is checked', () => {
    let release;
    beforeEach(() => { release = heldPending('PICKPOCKET'); });
    afterEach(() => release());
    const fx = { id: 'sg_fx_pickpocket', name: 'Light Fingers', statements: [provides('PICKPOCKET', 10, { category: 'melee' })] };
    const scroll = { id: 'sg_scroll', name: 'Scroll of Light Fingers', type: 'consumable', equipSlot: 'scroll', effects: [{ effectId: fx.id }] };
    const tower = { id: 'sg_tower', name: 'Thieves Den', tokenType: 'buff', rarity: 'common', theme: 'fixture', sprite: 's_occult', statements: [provides('PICKPOCKET', 10, { side: 'hero' })] };
    // A live row is no finding, wherever it is carried.
    const fxBerserk = { id: 'sg_fx_berserk', name: 'Raging', statements: [provides('BERSERK', 1)] };
    const rageTower = { id: 'sg_rage_tower', name: 'Rage Tower', tokenType: 'buff', rarity: 'common', theme: 'fixture', sprite: 's_occult', statements: [provides('BERSERK', 1, { side: 'hero' })] };

    it('names the rows a list of rules gives, through the effects it applies', () => {
        const applies = { ...makeStatement(KEYWORD.APPLIES), when: { event: 'WORK_START', scope: 'self' }, target: { role: 'actor' }, payload: { effectId: fx.id, forCycle: true, chance: 100 } };
        expect(pendingRowsIn([applies], { [fx.id]: fx }).map(e => e.type)).toEqual(['PICKPOCKET']);
        expect(pendingRowsIn([provides('YIELD', 0.1)], {})).toEqual([]);
    });

    it('the rule: on the effect, the item and the Token carrying it, and a Guild Hall star, each a Block', () => {
        const sky = { constellations: {}, stars: { sg_star: { id: 'sg_star', name: 'Lucky Hands', constellation: 'c', links: ['hall'], ranks: [{ tier: 0, price: [], rules: [provides('PICKPOCKET', 2)], lines: [] }] } } };
        const found = specialsFindings({
            effects: { [fx.id]: fx, [fxBerserk.id]: fxBerserk }, items: { [scroll.id]: scroll }, tokens: { [tower.id]: tower, [rageTower.id]: rageTower }, sky
        }).filter(f => f.rule === SPECIALS_RULE.PENDING);
        expect(found.map(f => [f.entityType, f.entityId, f.severity ?? 'block']).sort()).toEqual([
            ['Effect', fx.id, 'block'], ['Hall star', 'sg_star', 'block'], ['Item', scroll.id, 'block'], ['Token', tower.id, 'block']
        ]);
        expect(found.find(f => f.entityId === scroll.id).message).toMatch(/Pickpocket.*not read yet/);
    });

    it('the boot audit: an error, never "(allowed)"', () => {
        registerEffects({ [fx.id]: fx });
        registerItems({ [scroll.id]: scroll });
        const lines = auditContent().filter(f => /not read yet/.test(f.what));
        expect(lines.map(f => f.where).sort()).toEqual([`Effect "${fx.name}"`, `Item "${scroll.id}"`]);
        expect(lines.every(f => !f.what.startsWith('(allowed)'))).toBe(true);
    });

    it('the CMS refuses a pack that brings one', () => {
        const check = validatePack({
            format: 'fantasy-guild-change-pack', version: 1, id: 'sg-pending', createdAt: '2026-12-03T10:00:00Z', asked: 'specials',
            entries: [
                { op: 'create', kind: 'effect', id: fx.id, value: fx, note: 'test' },
                { op: 'create', kind: 'token', id: tower.id, value: tower, note: 'test' },
                { op: 'create', kind: 'effect', id: fxBerserk.id, value: fxBerserk, note: 'test' }
            ]
        });
        expect(check.ok).toBe(false);
        expect(check.errors.join('\n')).toMatch(/Entry 1 \(sg_fx_pickpocket\).*Pickpocket.*not read yet/);
        expect(check.errors.join('\n')).toMatch(/Entry 2 \(sg_tower\).*Pickpocket.*not read yet/);
        expect(check.errors.join('\n')).not.toMatch(/sg_fx_berserk/);
    });

    it('the agents\' pack tool refuses it too, in plain Node', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-pack-'));
        const file = path.join(dir, 'sg-cli.json');
        try {
            fs.writeFileSync(file, JSON.stringify({
                format: 'fantasy-guild-change-pack', version: 1, id: 'sg-cli', createdAt: '2026-12-03T10:00:00Z', asked: 'specials',
                entries: [{ op: 'create', kind: 'effect', id: fx.id, value: fx, note: 'test' }]
            }));
            const here = path.dirname(fileURLToPath(import.meta.url));
            const root = path.resolve(here, '..', '..');
            // The tool runs in its own process: the row is held pending there too, by a preload.
            const hold = pathToFileURL(path.join(here, 'fixtures', 'holdPendingPreload.mjs')).href;
            const check = (env) => spawnSync(process.execPath, ['--import', hold, path.join(root, 'cms', 'changePackTool.mjs'), 'check', file], {
                encoding: 'utf8', timeout: 60000, env: { ...process.env, ...env }
            });
            const held = check({ FG_HOLD_PENDING: 'PICKPOCKET' });
            expect(held.status, held.stderr).not.toBe(0);
            expect(held.stdout + held.stderr).toMatch(/Pickpocket, which the game does not read yet/);
            // Live, as every row is, the same pack is not refused for it.
            const live = check({ FG_HOLD_PENDING: '' });
            expect(live.stdout + live.stderr).not.toMatch(/does not read yet/);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('the pack gate blocks it (the ledger\'s game rules), and the data tab calls it Critical', () => {
        const state = {
            effects: { [fx.id]: fx, [fxBerserk.id]: fxBerserk }, items: { [scroll.id]: scroll }, tokens: { [tower.id]: tower, [rageTower.id]: rageTower }, recipePools: {}
        };
        const found = gameRuleFindings(state).filter(f => /not read yet/.test(f.message));
        expect(found.map(f => [f.key, f.severity]).sort()).toEqual([
            [`effect:${fx.id}`, 'block'], [`item:${scroll.id}`, 'block'], [`token:${tower.id}`, 'block']
        ]);
        const issues = auditConnectivity(state).filter(i => /not read yet/.test(i.details));
        expect(issues.map(i => [i.entityId, i.severity]).sort()).toEqual([
            [fx.id, 'Critical'], [scroll.id, 'Critical'], [tower.id, 'Critical']
        ]);
        expect(cmsSpecialsFindings).toBe(specialsFindings);
    });

    it('the shipped data holds no pending row and no loot link', () => {
        const keyed = (json) => Object.fromEntries(Object.entries(json).map(([id, def]) => [id, { ...def, id: def.id || id }]));
        const found = specialsFindings({
            items: keyed(itemsJson), tokens: keyed(tokensJson), effects: keyed(effectsJson), recipes: recipesJson, sky: hallStarsJson
        });
        expect(found).toEqual([]);
        expect(Object.values(itemsJson).filter(def => nextTierOf(def) || refinedByOf(def))).toEqual([]);
    });
});

describe('⭐ every line renders as drafted', () => {
    it('the work specials, on what a hero carries', () => {
        expect(line('OVERREACH', 8, { category: 'mining' })).toBe('Hero works Mining tasks up to 8 levels above their level.');
        expect(line('OVERREACH', 1, { category: 'mining' })).toBe('Hero works Mining tasks up to 1 level above their level.');
        expect(line('OVERREACH', 8)).toBe('Hero works tasks up to 8 levels above their level.');
        expect(line('TRANSMUTE', 10, { category: 'mining' })).toBe('10% chance a Mining cycle\'s loot comes one step up.');
        expect(line('TRANSMUTE', 10, { category: 'alchemy' })).toBe('10% chance an Alchemy cycle\'s loot comes one step up.');
        expect(line('REFINE', 1, { category: 'mining' })).toBe('Hero\'s Mining loot comes processed.');
        expect(line('GOLDEN_TOUCH', 25, { category: 'mining' })).toBe('Turns hero\'s Mining loot into coins, 25% over its sell price.');
        expect(line('TREASURE_FIND', 2, { category: 'mining' })).toBe('2% chance a Mining cycle also gives a Mining Treasure Chest.');
        expect(line('TREASURE_FIND', 2)).toBe('2% chance a cycle also gives a Treasure Chest.');
        expect(line('WALK_SPEED', 200)).toBe('Hero walks three times as fast.');
        expect(line('WALK_SPEED', 100)).toBe('Hero walks twice as fast.');
        expect(line('WALK_SPEED', 50)).toBe('Increases hero\'s walking speed by 50%.');
    });

    it('the combat specials, on what a hero carries, with the moment line above three', () => {
        expect(line('BERSERK', 1)).toBe('Hero deals and takes twice the damage.');
        expect(line('ELEMENTAL_EDGE', 1, { category: 'fire' })).toBe('Hero\'s hits deal Fire damage.');
        expect(line('VAMPIRIC', 20)).toBe('Hero heals 20% of the damage dealt.');
        expect(line('PICKPOCKET', 10)).toBe('10% chance hero takes an item from the enemy\'s loot.');
        expect(line('BOUNTY', 5)).toBe('Gives the guild 5 coins.');
        expect(line('BOUNTY', 1)).toBe('Gives the guild 1 coin.');
        expect(momentLineOf(provides('VAMPIRIC', 20))).toBe('Used on hit');
        expect(momentLineOf(provides('PICKPOCKET', 10))).toBe('Used on hit');
        expect(momentLineOf(provides('BOUNTY', 5))).toBe('Used on defeat');
        expect(momentLineOf(provides('BERSERK', 1))).toBe(null);
        expect(momentLineOf(provides('YIELD', 0.1))).toBe(null);
    });

    it('a rule nobody carries says every hero, and a building\'s names who it changes', () => {
        const names = {};
        expect(line('OVERREACH', 8, { category: 'mining' }, names)).toBe('Every hero works Mining tasks up to 8 levels above their level.');
        expect(line('REFINE', 1, { category: 'mining' }, names)).toBe('Every hero\'s Mining loot comes processed.');
        expect(line('GOLDEN_TOUCH', 25, { category: 'mining' }, names)).toBe('Turns every hero\'s Mining loot into coins, 25% over its sell price.');
        expect(line('WALK_SPEED', 200, {}, names)).toBe('Every hero walks three times as fast.');
        expect(line('BERSERK', 1, { side: 'hero' }, names)).toBe('Heroes fighting in reach deal and take twice the damage.');
        expect(line('VAMPIRIC', 20, {}, names)).toBe('Hero heals 20% of the damage dealt (on an item, for the hero who has it; on an enemy, for the hero fighting it).');
    });

    it('below nothing and at nothing', () => {
        expect(line('TRANSMUTE', -5, { category: 'mining' })).toBe('Decreases chance a Mining cycle\'s loot comes one step up by 5 points.');
        expect(line('WALK_SPEED', -50)).toBe('Decreases hero\'s walking speed by 50%.');
        expect(line('REFINE', 0)).toBe('Refine does nothing.');
        expect(line('BERSERK', 0)).toBe('Berserk does nothing.');
        expect(line('OVERREACH', 0)).toBe('No change to Overreach.');
    });

    it('the short tags: name, then number', () => {
        const tag = (type, value) => effectTag(getPaletteEntry(type), { type, bucket: 'flat', value }).text;
        expect([
            tag('OVERREACH', 8), tag('TRANSMUTE', 10), tag('REFINE', 1), tag('GOLDEN_TOUCH', 25), tag('TREASURE_FIND', 2), tag('WALK_SPEED', 200),
            tag('BERSERK', 1), tag('ELEMENTAL_EDGE', 1), tag('VAMPIRIC', 20), tag('PICKPOCKET', 10), tag('BOUNTY', 5)
        ]).toEqual([
            'Overreach +8', 'Transmute 10%', 'Refine', 'Golden Touch +25%', 'Treasure Find 2%', 'Swift Feet +200%',
            'Berserk', 'Elemental Edge', 'Vampiric 20%', 'Pickpocket 10%', 'Bounty Hunter +5'
        ]);
    });

    it('the hover definitions', () => {
        expect(Object.fromEntries(TYPES.map(t => [t, effectExplains(t)]))).toEqual({
            OVERREACH: 'Tasks above the hero\'s level',
            TRANSMUTE: 'Loot comes one step up (Copper Ore as Iron Ore)',
            REFINE: 'Raw loot arrives one step processed, without the station (Wheat as Flour)',
            GOLDEN_TOUCH: 'All loot but Rare Loot comes as coins, over its sell price',
            TREASURE_FIND: 'A chance to find a Treasure Chest, opened from the Bank',
            WALK_SPEED: 'Faster walking',
            BERSERK: 'Double damage dealt and taken',
            ELEMENTAL_EDGE: 'Hits deal one damage type',
            VAMPIRIC: 'Healing from damage dealt',
            PICKPOCKET: 'A chance to take an item from the enemy\'s loot',
            BOUNTY: 'Coins on each defeat'
        });
    });

    it('no word a player reads says tier', () => {
        const words = TYPES.flatMap(t => [getPaletteEntry(t).label, effectExplains(t), line(t, 10, { category: 'mining' }), line(t, 10, {}, {})]);
        expect(words.filter(w => /\btiers?\b/i.test(w))).toEqual([]);
    });
});

describe('the loot links', () => {
    const ingot = { id: 'r_ingot', skill: 'smithing', levelRequirement: 1, inputs: [{ itemId: 'ore', quantity: 2 }, { itemId: 'coal', quantity: 1 }], outputs: [{ itemId: 'ingot', chance: 100, minQty: 1, maxQty: 1 }] };

    it('reads an item\'s two links, blank as none', () => {
        expect(nextTierOf({ nextTier: 'iron' })).toBe('iron');
        expect(refinedByOf({ refinedBy: 'r_ingot' })).toBe('r_ingot');
        expect(nextTierOf({ nextTier: '' })).toBe(null);
        expect(refinedByOf({})).toBe(null);
    });

    it('Refine at the recipe\'s own rate: 2 ore make 1 ingot', () => {
        expect(refineYieldOf('ore', ingot)).toEqual({ itemId: 'ingot', perUnit: 0.5 });
        expect(refineYieldOf('ore', { ...ingot, outputs: [{ itemId: 'ingot', chance: 100, minQty: 1, maxQty: 2 }] })).toEqual({ itemId: 'ingot', perUnit: 0.75 });
        expect(refineYieldOf('wood', ingot)).toBe(null);
        expect(refineProblemOf('wood', ingot)).toBe(REFINE_PROBLEM.NOT_CONSUMED);
        expect(refineProblemOf('ore', { ...ingot, foundationKinds: ['wood'] })).toBe(REFINE_PROBLEM.BUILD);
        expect(refineProblemOf('ore', { ...ingot, crop: {} })).toBe(REFINE_PROBLEM.CROP);
        expect(refineProblemOf('ore', { ...ingot, offering: { litMs: 1 } })).toBe(REFINE_PROBLEM.OFFERING);
        expect(refineProblemOf('ore', { ...ingot, outputs: [{ itemId: 'ingot', chance: 50 }] })).toBe(REFINE_PROBLEM.NO_SURE_ITEM);
        expect(refineProblemOf('ore', { ...ingot, outputs: [{ tokenId: 't', chance: 100 }] })).toBe(REFINE_PROBLEM.BUILD);
    });

    it('the open choices, each in one place: Refine as recommended, Golden Touch as the owner ruled', () => {
        expect(REFINE_CHOICE).toMatchObject({ takesOtherInputs: false, givesXp: false });
        expect(GOLDEN_TOUCH_CHOICE.sells).toBe(GOLDEN_TOUCH_SELLS.ALL_BUT_RARE);
        expect(BERSERK_CHOICE.doubles).toBe(BERSERK_DOUBLES.HITS);
        expect(goldenTouchSells({ itemId: 'ore', chance: 100 })).toBe(true);
        expect(goldenTouchSells({ itemId: 'ore' })).toBe(true);
        expect(goldenTouchSells({ itemId: 'seed', chance: 43 })).toBe(true);
        expect(goldenTouchSells({ itemId: 'map', chance: 100 }, { rare: true })).toBe(false);
        expect(getPaletteEntry('REFINE').hint).toContain(REFINE_CHOICE.says);
        expect(getPaletteEntry('GOLDEN_TOUCH').hint).toContain(GOLDEN_TOUCH_CHOICE.says);
        expect(getPaletteEntry('BERSERK').hint).toContain(BERSERK_CHOICE.says);
    });
});

describe('the check on the loot links', () => {
    const recipes = [
        { id: 'r_ingot', skill: 'smithing', levelRequirement: 1, inputs: [{ itemId: 'ore', quantity: 2 }], outputs: [{ itemId: 'ingot', chance: 100, minQty: 1, maxQty: 1 }] },
        { id: 'r_build', skill: 'construction', levelRequirement: 1, foundationKinds: ['wood'], inputs: [{ itemId: 'oak', quantity: 5 }], outputs: [{ tokenId: 't_hut', chance: 100 }] },
        { id: 'r_crop', skill: 'farming', levelRequirement: 1, crop: {}, inputs: [{ itemId: 'seed', quantity: 1 }], outputs: [{ itemId: 'wheat', chance: 100 }] },
        { id: 'r_offer', skill: 'faith', levelRequirement: 1, offering: { litMs: 1000 }, inputs: [{ itemId: 'oak', quantity: 1 }], outputs: [] },
        { id: 'r_maybe', skill: 'smithing', levelRequirement: 1, inputs: [{ itemId: 'iron', quantity: 1 }], outputs: [{ itemId: 'ingot', chance: 50 }] }
    ];
    const node = (id, skill, level, itemId) => ({ id, name: id, tokenType: 'resource', config: { skill, skillRequired: level, outputs: [{ itemId, chance: 100, minQty: 1, maxQty: 1 }] } });
    const tokens = {
        copper: node('copper', 'mining', 1, 'ore'), ironVein: node('ironVein', 'mining', 10, 'iron'),
        tree: node('tree', 'forestry', 1, 'oak'), field: node('field', 'farming', 1, 'seed')
    };
    const of = (items) => specialsFindings({ items, tokens, recipes }).map(f => [f.entityId, f.rule, f.severity ?? 'block']);

    it('passes good links and an item with none', () => {
        expect(of({ ore: { name: 'Ore', nextTier: 'iron', refinedBy: 'r_ingot' }, iron: { name: 'Iron' }, ingot: { name: 'Ingot' } })).toEqual([]);
    });

    it('refuses a next tier that is no item, itself, or comes back round', () => {
        const found = of({
            ore: { name: 'Ore', nextTier: 'nope' }, iron: { name: 'Iron', nextTier: 'iron' },
            oak: { name: 'Oak', nextTier: 'seed' }, seed: { name: 'Seed', nextTier: 'oak' }
        }).filter(([, rule]) => rule === SPECIALS_RULE.NEXT_TIER);
        expect(found.sort()).toEqual([['iron', 'next-tier', 'block'], ['oak', 'next-tier', 'block'], ['ore', 'next-tier', 'block'], ['seed', 'next-tier', 'block']]);
    });

    it('refuses a Refined by recipe that is missing, a build, a crop, an offering, not consuming it, or unsure', () => {
        const found = of({
            ore: { name: 'Ore', refinedBy: 'r_none' }, oak: { name: 'Oak', refinedBy: 'r_build' }, seed: { name: 'Seed', refinedBy: 'r_crop' },
            iron: { name: 'Iron', refinedBy: 'r_maybe' }, wheat: { name: 'Wheat', refinedBy: 'r_ingot' }
        }).filter(([, rule]) => rule === SPECIALS_RULE.REFINED_BY);
        expect(found.map(([id]) => id).sort()).toEqual(['iron', 'oak', 'ore', 'seed', 'wheat']);
        expect(found.every(([, , severity]) => severity === 'block')).toBe(true);
        const offering = specialsFindings({ items: { oak: { name: 'Oak', refinedBy: 'r_offer' } }, tokens, recipes });
        expect(offering.map(f => f.message).join(' ')).toMatch(/offering/);
    });

    it('warns of a link no work cycle reads, and of a next tier at no higher level or another skill', () => {
        const found = of({
            gem: { name: 'Gem', nextTier: 'ore' },
            iron: { name: 'Iron', nextTier: 'ore' },
            oak: { name: 'Oak', nextTier: 'iron' },
            ore: { name: 'Ore' }
        });
        expect(found.sort()).toEqual([
            ['gem', SPECIALS_RULE.UNREAD_LINK, 'warning'],
            ['iron', SPECIALS_RULE.NEXT_TIER_STEP, 'warning'],
            ['oak', SPECIALS_RULE.NEXT_TIER_STEP, 'warning']
        ]);
    });

    it('warns of a work special narrowed to a combat style, and a Swift Feet drink naming a skill', () => {
        const fxCombat = { id: 'fx_c', name: 'Odd', statements: [provides('TRANSMUTE', 10, { category: 'melee' }), provides('OVERREACH', 5, { category: 'magic' })] };
        const fxFeet = { id: 'fx_feet', name: 'Swift', statements: [provides('WALK_SPEED', 200)] };
        const onWork = { ...makeStatement(KEYWORD.APPLIES), when: { event: 'WORK_START', scope: 'self', skill: 'mining' }, target: { role: 'actor' }, payload: { effectId: 'fx_feet', forCycle: true, chance: 100 } };
        const fxDrink = { id: 'fx_drink', name: 'Swift Drink', statements: [onWork] };
        const drink = { id: 'tea', name: 'Tea', equipSlot: 'drink', effects: [{ effectId: 'fx_drink' }] };
        const found = specialsFindings({ effects: { fx_c: fxCombat, fx_feet: fxFeet, fx_drink: fxDrink }, items: { tea: drink } })
            .filter(f => f.severity === 'warning');
        expect(found.map(f => [f.entityId, f.rule]).sort()).toEqual([
            ['fx_c', SPECIALS_RULE.COMBAT_STYLE], ['fx_c', SPECIALS_RULE.COMBAT_STYLE], ['tea', SPECIALS_RULE.SWIFT_FEET_SKILL]
        ]);
    });
});

describe('the corpus walks the new rows', () => {
    it('registers a fixture Token with one, rendering without a throw', () => {
        registerTokenTypes({ sg_fixture: { id: 'sg_fixture', name: 'Fixture', tokenType: 'buff', statements: TYPES.map(t => provides(t, 1)) } });
        for (const type of TYPES) expect(() => line(type, 3, { category: 'melee', side: 'enemy' }, {})).not.toThrow();
    });
});
