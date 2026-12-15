import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { auditSaveContent, reportSaveContent } from '../systems/core/ContentAudit.js';
import { logger } from '../utils/Logger.js';
import { resetMissingContentWarnings } from '../utils/missingContent.js';
import { listRecipes } from '../config/registries/recipePoolRegistry.js';

// A control item that resolves, so the tests below can prove the audit stays
// quiet about content it recognises. `fixtures/testTokens.js` is deliberately
// NOT imported: this suite audits *authored* content, and the fixture Tokens
// would become part of what it walks. See `fixtures/fixtureItems.js`.
import './fixtures/fixtureItems.js';

/**
 * the ghosts a save carries after a rename.
 */

/** A save shaped like the real thing, with only the fields this pass reads. */
function saveWith(board = {}, rest = {}) {
    return {
        board: { tokens: {}, ...board },
        inventory: { items: {} },
        heroes: [],
        ...rest
    };
}

let warn;

/**
 * A mat holding one Token of each type named. (The Token tray and the Token
 * Vault were two more places a save held Tokens until both retired in Token
 * Lifecycle 9.3; these tests used them and now use the mat.)
 */
const mat = (...typeIds) => ({
    tokens: Object.fromEntries(typeIds.map((typeId, i) => [`tok_${i}`, { id: `tok_${i}`, typeId, x: 100 + i * 100, y: 100 }]))
});

/** Only the lines this feature produces. */
function ghostWarnings() {
    return warn.mock.calls.filter(([, text]) =>
        typeof text === 'string' && text.includes('does not exist, so'));
}

beforeEach(() => {
    resetMissingContentWarnings();
    warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    warn.mockRestore();
});

describe('Finding what a save is still holding', () => {
    it('names a Token on the mat that no longer exists', () => {
        const ghosts = auditSaveContent(saveWith(mat('token_forest')));

        expect(ghosts).toHaveLength(1);
        expect(ghosts[0]).toMatchObject({ kind: 'Token', id: 'token_forest' });
        expect(ghosts[0].places).toEqual(['on the playmat']);
    });

    it('says nothing about a Token that does exist', () => {
        const ghosts = auditSaveContent(saveWith(mat('token_guild_hall', 'token_oak_forest')));

        expect(ghosts).toEqual([]);
    });

    it('looks at every Token on the mat, the one place a save holds them now', () => {
        const ghosts = auditSaveContent(saveWith(mat('token_grandma_s_kitchen', 'token_forest', 'token_oakwood_grove')));

        // `board.maps` (9.1), the Token tray and the Token Vault (9.3) were
        // the other places; `migrateState` drops all three now.
        expect(ghosts.map(g => g.id).sort()).toEqual([
            'token_forest', 'token_grandma_s_kitchen', 'token_oakwood_grove'
        ]);
    });

    it('no longer reads the Token tray or the Token Vault of a pre-9.3 save', () => {
        const ghosts = auditSaveContent(saveWith({
            tray: [{ typeId: 'token_forest' }],
            tokenBank: { token_oakwood_grove: [{ usesRemaining: 5 }] }
        }));
        expect(ghosts).toEqual([]);
    });

    it('gathers one id found in two places into a single entry naming both', () => {
        // One rename is one thing to fix. Reporting it twice reads as two
        // problems and buries the count.
        const ghosts = auditSaveContent(saveWith({}, {
            inventory: { items: { ghost_item: { quantity: 4 } } },
            heroes: [{ name: 'Brannor', equipment: ['ghost_item'] }]
        }));

        expect(ghosts).toHaveLength(1);
        expect(ghosts[0].places).toEqual(['in the Bank', 'equipped by Brannor']);
    });

    it('finds a stale ITEM in the Bank and on a hero', () => {
        const ghosts = auditSaveContent(saveWith({}, {
            inventory: { items: { ghost_item: { quantity: 4 } } },
            heroes: [{ name: 'Brannor', equipment: ['ghost_blade', null, 'fixture_control_item'] }]
        }));

        expect(ghosts.map(g => g.id).sort()).toEqual(['ghost_blade', 'ghost_item']);
        const blade = ghosts.find(g => g.id === 'ghost_blade');
        expect(blade.kind).toBe('item');
        expect(blade.places).toEqual(['equipped by Brannor']);
    });

    it('treats an empty slot as empty, not as broken', () => {
        // A mat entry with no type and a hero with bare hands are normal.
        const ghosts = auditSaveContent(saveWith({
            tokens: { a: null, b: { typeId: '' }, c: { typeId: null } }
        }, {
            heroes: [{ name: 'Nobody', equipment: [null, null] }]
        }));

        expect(ghosts).toEqual([]);
    });
});

describe('Saying it out loud', () => {
    it('reads as a sentence about the game, not as a stack trace', () => {
        reportSaveContent(saveWith(mat('token_forest')));

        const lines = ghostWarnings();
        expect(lines).toHaveLength(1);
        expect(lines[0][0]).toBe('Saved game');

        const text = lines[0][1];
        expect(text).toContain('The Token "token_forest" does not exist');
        expect(text).toContain('on the playmat');
        expect(text).not.toContain('undefined');
    });

    it('promises, in the message itself, that nothing was removed', () => {
        // The owner refused pruning. The report has to say so, or the first
        // reading of it is "what did it just throw away?".
        reportSaveContent(saveWith(mat('token_forest')));
        expect(ghostWarnings()[0][1]).toContain('Nothing has been removed from your saved game');
    });

    it('does NOT send the reader to the boot audit, which cannot see saves', () => {
        // The four runtime call sites end by pointing at the start-up content
        // check. For a save id that check lists nothing, and sending someone to
        // look for it there is worse than saying nothing.
        reportSaveContent(saveWith(mat('token_forest')));
        expect(ghostWarnings()[0][1]).not.toContain('The content check at start-up lists them all');
    });

    it('says it once, however many saves are loaded', () => {
        // Slots 0 and 1 hold the same four ghosts. Loading both should not
        // double the report.
        const save = saveWith(mat('token_forest'));
        reportSaveContent(save);
        reportSaveContent(save);
        reportSaveContent(saveWith(mat('token_forest', 'token_guild_hall')));

        expect(ghostWarnings()).toHaveLength(1);
    });

    it('stays completely silent on a save with nothing wrong', () => {
        reportSaveContent(saveWith(mat('token_guild_hall')));
        expect(warn).not.toHaveBeenCalled();
    });
});

describe('It reports. It never repairs.', () => {
    it('leaves the save byte-for-byte identical', () => {
        // A deleted fishing spot kind's clock is kept, as a Token of a deleted type is: if the
        // content comes back with its id, the clock goes on where it stood.
        const save = saveWith({
            tokens: {
                tok_a: { id: 'tok_a', typeId: 'token_sawmill', x: 544, y: 64, usesRemaining: 12 },
                tok_b: { id: 'tok_b', typeId: 'token_forest', x: 700, y: 64, usesRemaining: 100 }
            },
            spotClocks: { token_ghost_spot: { ms: 10, waitMs: 20 } }
        }, {
            inventory: { items: { ghost_item: { quantity: 4 } } },
            heroes: [{ name: 'Brannor', equipment: ['ghost_blade'] }],
            progress: { starterTools: ['ghost_sickle'] },
            collection: {
                discoveredItems: { ghost_found: true }, itemLifetimeCounts: { ghost_found: 9 },
                enemyKillCounts: { token_ghost_beaten: 3 }, recipesMade: { recipe_ghost_made: true }
            }
        });
        const before = JSON.stringify(save);

        const reported = reportSaveContent(save);

        expect(JSON.stringify(save)).toBe(before);
        expect(reported.map(g => g.id)).toEqual(expect.arrayContaining(
            ['ghost_sickle', 'token_ghost_spot', 'ghost_found', 'token_ghost_beaten', 'recipe_ghost_made']));
    });

    it('never throws, whatever it is handed', () => {
        // This runs on every load. An exception here would break loading a
        // game in order to report on it.
        const warnConsole = vi.spyOn(console, 'warn').mockImplementation(() => {});
        for (const junk of [undefined, null, {}, { board: null }, { board: { tray: 'nope' } },
            { heroes: 'nope' }, { inventory: { items: null } },
            { board: { spotClocks: null } }, { board: { spotClocks: 'nope' } }, { progress: null }, { progress: { starterTools: 'nope' } },
            { collection: null }, { collection: 'nope' }, { collection: [] },
            { collection: { discoveredItems: null, tokensHad: 'nope', enemyKillCounts: ['token_x'], recipesMade: 7, cyclesByTokenType: true } }]) {
            expect(() => reportSaveContent(junk)).not.toThrow();
        }
        warnConsole.mockRestore();
    });
});

describe('every place a save holds content, not only the mat the guild is on', () => {
    it('names a Token or loot on the mat of a Region the guild is not in', () => {
        const ghosts = auditSaveContent(saveWith({}, {
            atlas: {
                regions: {
                    region_1: { id: 'region_1', kind: 'starter', board: null },
                    region_2: {
                        id: 'region_2', flavourName: 'Mossy Hollow', cellId: '1,0',
                        board: {
                            tokens: { t: { id: 't', typeId: 'token_forest' } },
                            sprites: [{ kind: 'item', refId: 'ghost_item', quantity: 2 }]
                        }
                    }
                }
            }
        }));
        expect(ghosts.find(g => g.id === 'token_forest')).toMatchObject({ kind: 'Token', places: ['on the mat of Mossy Hollow'] });
        expect(ghosts.find(g => g.id === 'ghost_item')).toMatchObject({ kind: 'item', places: ['lying on the mat of Mossy Hollow'] });
    });

    it('names loot lying on the mat the guild is on', () => {
        const ghosts = auditSaveContent(saveWith({ sprites: [{ kind: 'item', refId: 'ghost_item', quantity: 2 }, { kind: 'gold', refId: 'gold' }] }));
        expect(ghosts).toEqual([{ kind: 'item', id: 'ghost_item', places: ['lying on the playmat'] }]);
    });

    it('names what a place on the world map not yet settled would bring, and what it asks for', () => {
        const ghosts = auditSaveContent(saveWith({}, {
            atlas: { regions: { region_2: { id: 'region_2', cellId: '1,0', board: { tokens: {} } } } },
            world: {
                cells: [
                    { id: '0,0', ring: 0, origins: [{ id: 'token_ghost_hall_origin' }] },
                    { id: '1,0', ring: 1, origins: [{ id: 'token_ghost_settled' }] },
                    {
                        id: '1,-1', ring: 1,
                        origins: [{ id: 'token_ghost_origin' }], camps: ['token_ghost_camp'], extras: [{ id: 'token_ghost_chest' }],
                        requires: { items: [{ itemId: 'ghost_ore', qty: 40 }] }
                    }
                ]
            }
        }));
        const byId = Object.fromEntries(ghosts.map(g => [g.id, g]));
        expect(byId.token_ghost_origin.places).toEqual(['waiting at a place on the world map']);
        expect(byId.token_ghost_camp.places).toEqual(['waiting at a place on the world map']);
        // An old save's chest never comes onto a mat, so it is no ghost to warn of.
        expect(byId.token_ghost_chest).toBeUndefined();
        expect(byId.ghost_ore).toMatchObject({ kind: 'item', places: ['asked as the price of a place on the world map'] });
        // A settled place, and the Hall's own, are history: what they held is on a Region's mat now.
        expect(byId.token_ghost_settled).toBeUndefined();
        expect(byId.token_ghost_hall_origin).toBeUndefined();
    });

    it('names a fishing spot kind\'s arrival clock left by a kind that no longer exists, on the playmat and on a Region\'s mat', () => {
        const clock = { ms: 10, waitMs: 20 };
        const ghosts = auditSaveContent(saveWith({ spotClocks: { token_ghost_spot: clock, token_guild_hall: clock } }, {
            atlas: {
                regions: {
                    region_2: { id: 'region_2', flavourName: 'Mossy Hollow', board: { tokens: {}, spotClocks: { token_ghost_spot: clock } } },
                    region_3: { id: 'region_3', board: { tokens: {} } }
                }
            }
        }));
        expect(ghosts).toEqual([{
            kind: 'Token', id: 'token_ghost_spot',
            places: ['as a fishing spot\'s arrival clock on the playmat', 'as a fishing spot\'s arrival clock on the mat of Mossy Hollow']
        }]);
    });

    it('names a starter tool the guild was given that no longer exists; a record from before the list is no list of ids', () => {
        const ghosts = auditSaveContent(saveWith({}, { progress: { starterTools: ['ghost_sickle', 'fixture_control_item'] } }));
        expect(ghosts).toEqual([{ kind: 'item', id: 'ghost_sickle', places: ['in the list of starter tools already given'] }]);
        expect(auditSaveContent(saveWith({}, { progress: { starterTools: true } }))).toEqual([]);
    });

    it('says so in the same sentence as every other place', () => {
        reportSaveContent(saveWith({ spotClocks: { token_ghost_spot: { ms: 10, waitMs: 20 } } }, { progress: { starterTools: ['ghost_sickle'] } }));
        const texts = ghostWarnings().map(([, text]) => text);
        expect(texts).toHaveLength(2);
        expect(texts.find(t => t.includes('"token_ghost_spot"'))).toContain(
            'The Token "token_ghost_spot" does not exist, so your saved game still holds it as a fishing spot\'s arrival clock on the playmat, and it can no longer be used');
        expect(texts.find(t => t.includes('"ghost_sickle"'))).toContain(
            'The item "ghost_sickle" does not exist, so your saved game still holds it in the list of starter tools already given, and it can no longer be used');
        for (const text of texts) expect(text).toContain('Nothing has been removed from your saved game');
    });

    it('no longer promises that a renamed id starts working again by itself', () => {
        reportSaveContent(saveWith(mat('token_forest')));
        const text = ghostWarnings()[0][1];
        expect(text).not.toContain('start working again');
        expect(text).not.toContain('the moment the new name matches');
        expect(text).toContain('Renames made in the CMS are followed when a save loads');
    });
});

describe('what the guild has found, made and beaten: the collection\'s records', () => {
    const RECORDS = 'in the Encyclopedia\'s records';
    const CYCLES = 'in the count of cycles each kind of Token has worked';
    const realRecipe = () => listRecipes()[0].id;

    it('names an item, a Token and a recipe the records still hold that no longer exist, and nothing that does', () => {
        const ghosts = auditSaveContent(saveWith({}, {
            collection: {
                discoveredItems: { ghost_found: true, fixture_control_item: true },
                itemLifetimeCounts: { ghost_found: 12, fixture_control_item: 4 },
                discoveredEnemies: { token_ghost_enemy: true },
                enemyKillCounts: { token_ghost_enemy: 2, token_guild_hall: 1 },
                cyclesByTokenType: { token_ghost_node: 40 },
                tokensHad: { token_ghost_node: true, token_guild_hall: true },
                tokensBuilt: { token_ghost_house: 1 },
                recipesMade: { recipe_ghost: true, [realRecipe()]: true }
            }
        }));
        expect(ghosts).toEqual([
            { kind: 'item', id: 'ghost_found', places: [RECORDS] },
            { kind: 'Token', id: 'token_ghost_enemy', places: [RECORDS] },
            { kind: 'Token', id: 'token_ghost_node', places: [RECORDS, CYCLES] },
            { kind: 'Token', id: 'token_ghost_house', places: [RECORDS] },
            { kind: 'recipe', id: 'recipe_ghost', places: [RECORDS] }
        ]);
    });

    it('says one line for each id, however many records and places name it', () => {
        const everywhere = Object.fromEntries(
            ['discoveredEnemies', 'enemyKillCounts', 'cyclesByTokenType', 'tokensHad', 'tokensBuilt'].map(map => [map, { token_forest: 1 }]));
        reportSaveContent(saveWith(mat('token_forest'), { collection: everywhere }));

        const texts = ghostWarnings().map(([, text]) => text);
        expect(texts).toHaveLength(1);
        expect(texts[0]).toContain(
            `The Token "token_forest" does not exist, so your saved game still holds it on the playmat, ${RECORDS} and ${CYCLES}, and it can no longer be used`);
    });

    it('a guild that found many things since deleted gets one line for each, never one for each record', () => {
        const ids = Array.from({ length: 40 }, (_, i) => `ghost_item_${i}`);
        const record = (value) => Object.fromEntries(ids.map(id => [id, value]));
        reportSaveContent(saveWith({}, { collection: { discoveredItems: record(true), itemLifetimeCounts: record(5) } }));
        expect(ghostWarnings()).toHaveLength(ids.length);
    });

    it('says a recipe in the same sentence as every other kind', () => {
        reportSaveContent(saveWith({}, { collection: { recipesMade: { recipe_ghost: true } } }));
        const texts = ghostWarnings().map(([, text]) => text);
        expect(texts).toHaveLength(1);
        expect(texts[0]).toContain(
            `The recipe "recipe_ghost" does not exist, so your saved game still holds it ${RECORDS}, and it can no longer be used`);
        expect(texts[0]).toContain('Nothing has been removed from your saved game');
    });

    it('reads a record only when it is a map of ids', () => {
        expect(auditSaveContent(saveWith({}, {
            collection: { discoveredItems: ['ghost_found'], tokensHad: 'token_forest', enemyKillCounts: null, recipesMade: 3 }
        }))).toEqual([]);
    });
});
