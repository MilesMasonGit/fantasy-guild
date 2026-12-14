// Tests: the save bank. Real saves, made through the engine the way a player makes them, kept per
// version in `saveBank/<version>/` as the game wrote them. `SaveBank.test.js` loads every one on
// every run; `node scripts/bankSaves.mjs` banks this version's (TESTING.md, "The save bank").

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';
import { GAME_VERSION } from '../../state/StateSchema.js';
import { GameState } from '../../state/GameState.js';
import { EngineBootstrap } from '../../systems/core/EngineBootstrap.js';
import { GameLoop } from '../../systems/core/GameLoop.js';
import { SaveManager } from '../../systems/core/SaveManager.js';
import { InventoryManager } from '../../systems/inventory/InventoryManager.js';
import { GuildUpgradeManager } from '../../systems/progression/GuildUpgradeManager.js';
import { authoredStars } from '../../config/guildUpgrades.js';
import { COIN_ITEM_ID } from '../../config/registries/coinCosts.js';
import { giveItem } from '../../systems/core/DevTools.js';
import * as BoardState from '../../systems/board/BoardState.js';
import * as Flags from '../../systems/board/Flags.js';
import * as SpriteLayer from '../../systems/board/SpriteLayer.js';
import { equipItem } from '../../systems/equipment/EquipmentManager.js';
import { getAllItems, getItem } from '../../config/registries/itemRegistry.js';
import { starterToolIds, toolOf } from '../../config/registries/toolKinds.js';
import * as Atlas from '../../systems/atlas/Atlas.js';
import * as Settling from '../../systems/world/Settling.js';
import { CELL_STATE } from '../../systems/world/frontier.js';
import { guildHeroes } from '../../systems/hero/summoned.js';
import { devBankEveryKind, hireHero, levelAllHeroes, spawnParty } from '../../ui/dev/qaTools.js';

export const BANK_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'saveBank');

/** The saves banked for each version, in the order they are made. */
export const BANKED_NAMES = Object.freeze(['new_game', 'hour_in', 'late_guild']);

const SLOT = 0;
/** The catch-up's step: an hour is 3,600 of them. */
const STEP_MS = 1000;
const MIN = 60_000;
/** The wall clock the bank is made on: fixed, and moving only with the game, so a remake is the same save. */
const BANK_EPOCH = 1_800_000_000_000;

/** Every banked save as stored, `{ version, name, file, text }`, version by version. */
export function bankedSaves() {
    if (!fs.existsSync(BANK_DIR)) return [];
    const out = [];
    for (const version of fs.readdirSync(BANK_DIR).sort()) {
        const dir = path.join(BANK_DIR, version);
        if (!fs.statSync(dir).isDirectory()) continue;
        for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
            out.push({ version, name: file.replace(/\.json$/, ''), file: path.join(dir, file), text: fs.readFileSync(path.join(dir, file), 'utf8') });
        }
    }
    return out;
}

/** Write this version's bank: each save's text as the game wrote it. Returns the files written. */
export function writeBank(saves) {
    const dir = path.join(BANK_DIR, GAME_VERSION);
    fs.mkdirSync(dir, { recursive: true });
    return Object.entries(saves).map(([name, text]) => {
        const file = path.join(dir, `${name}.json`);
        fs.writeFileSync(file, text, 'utf8');
        return file;
    });
}

let now = BANK_EPOCH;

/** From here the wall clock reads the bank's, moving only as {@link play} plays. Undo with `vi.restoreAllMocks`. */
export function holdTheClock() {
    now = BANK_EPOCH;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
}

/** Play `ms` of game time in the catch-up's 1 s steps, the wall clock moving with it. */
function play(ms) {
    for (let t = 0; t < ms; t += STEP_MS) {
        now += STEP_MS;
        GameLoop.runHandlers(STEP_MS);
    }
}

/** A new game in the slot, as the new-game screen starts one, its opening saved; the loop stopped. */
async function newGame(setup) {
    localStorage.clear();
    GameState.initNew();
    if (!(await EngineBootstrap.startSlot(SLOT, { setup }))) throw new Error('the new game did not start');
    GameLoop.stop();
}

/**
 * Each hero with no order is sent to a Token on the mat they can work and no one else works: one of
 * a kind no hero works yet if they can, in arrival order, so the guild's work is varied.
 */
function putEveryoneToWork() {
    const flags = Object.values(BoardState.getFlags());
    const taken = new Set(flags.map(f => f?.pinnedTo).filter(Boolean));
    const kinds = new Set([...taken].map(id => BoardState.getTokenById(id)?.typeId));
    const byArrival = [...BoardState.tokens()].sort((a, b) => (a.placedAt ?? 0) - (b.placedAt ?? 0));
    for (const hero of guildHeroes(GameState.state.heroes)) {
        if (BoardState.flagOf(hero.id)) continue;
        const choices = [...byArrival.filter(t => !kinds.has(t.typeId)), ...byArrival.filter(t => kinds.has(t.typeId))];
        for (const token of choices) {
            if (taken.has(token.id) || !Flags.orderToken(hero.id, token).success) continue;
            taken.add(token.id);
            kinds.add(token.typeId);
            break;
        }
    }
}

/** The game saved to its slot, and the text the slot holds. */
function savedText() {
    if (!SaveManager.save(false)) throw new Error('the game did not save');
    return localStorage.getItem(SaveManager.getSlotKey(SLOT));
}

/** A new game's one save: the opening, before anything is played. */
export async function makeNewGame() {
    await newGame({ guildName: 'The Lantern Company', worldSeed: 1250, lessons: true, hero: { name: 'Ada' } });
    return localStorage.getItem(SaveManager.getSlotKey(SLOT));
}

/** Each hero in turn takes the next of `tools` from the Bank, as the player hands them out. */
function handOut(tools) {
    guildHeroes(GameState.state.heroes).forEach((hero, i) => {
        if (i < tools.length && !equipItem(hero.id, tools[i]).success) throw new Error(`${hero.name} could not take ${tools[i]}`);
    });
}

const inBank = (id) => InventoryManager.getItemCount(id) > 0;

/** The starter tools the Bank holds. */
const starterTools = () => starterToolIds(getAllItems()).filter(inBank);

/** The best tool of each kind the Bank holds. */
function bestToolOfEachKind() {
    const best = new Map();
    for (const id of Object.keys(GameState.state.inventory.items).sort()) {
        const tool = toolOf(getItem(id));
        if (!tool || !inBank(id)) continue;
        if (!best.has(tool.kind) || tool.tier > best.get(tool.kind).tier) best.set(tool.kind, { id, tier: tool.tier });
    }
    return [...best.values()].map(b => b.id);
}

/** The kinds of gear a hero wears besides a tool, as `[item type, equip slot]`. */
const GEAR_KINDS = [['weapon', 'hand'], ['armor', 'hat'], ['armor', 'chest'], ['armor', 'trinket'], ['food', 'food'], ['drink', 'drink']];

/** Each hero tries the next piece of each kind of gear the Bank holds; a piece they cannot wear is passed over. */
function dressEveryone() {
    const pools = GEAR_KINDS.map(([type, slot]) => Object.values(getAllItems())
        .filter(item => item?.type === type && item.equipSlot === slot && inBank(item.id)).map(item => item.id).sort());
    let worn = 0;
    guildHeroes(GameState.state.heroes).forEach((hero, h) => {
        for (const pool of pools) if (pool.length && equipItem(hero.id, pool[h % pool.length]).success) worn++;
    });
    if (!worn) throw new Error('no hero could wear any gear from the Bank');
}

/** Play `ms` in ten-minute stretches, the idle sent to work before each and the floor's loot picked up after. */
function playAndTend(ms) {
    for (let t = 0; t < ms; t += 10 * MIN) {
        putEveryoneToWork();
        play(Math.min(10 * MIN, ms - t));
        SpriteLayer.collectAll();
    }
}

/**
 * About an hour in: the first hero and one hired, each with a starter tool, working the Starter
 * Camp, Limes's lessons on; the loot on the floor picked up every ten minutes.
 */
export async function makeHourIn() {
    await newGame({ guildName: 'Hour Hands', worldSeed: 2500, lessons: true, hero: { name: 'Bram' } });
    hireHero();
    handOut(starterTools());
    playAndTend(60 * MIN);
    return savedText();
}

/** A cell of the frontier, the nearest ring first, then by id: the next place a big guild settles. */
function nextFrontierCell() {
    const world = Settling.growWorld();
    const states = Settling.cellStatesNow(world);
    return world.cells
        .filter(c => states.get(c.id) === CELL_STATE.FRONTIER)
        .sort((a, b) => a.ring - b.ring || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0] || null;
}

/** Settle the next frontier place, its price given to the guild first. */
function settleNext() {
    const cell = nextFrontierCell();
    if (!cell) throw new Error('no frontier place to settle');
    const price = Settling.priceOf(cell);
    for (const row of price.items) if (row.short) giveItem(row.itemId, row.need - row.have);
    if (price.coins?.short) giveItem(COIN_ITEM_ID, price.coins.need - price.coins.have);
    const settled = Settling.settleCell(cell.id);
    if (!settled.success) throw new Error(`settling ${cell.id} was refused: ${settled.reason}`);
    return settled.region;
}

/**
 * A big late guild: eight heroes, high in every skill, with tools, weapons, armour, food and drink,
 * every Hall star held, a Bank of every kind of item and a purse of coins, four places settled beyond
 * the Starter Camp and worked, then home.
 */
export async function makeLateGuild() {
    await newGame({ guildName: 'The Long Table', worldSeed: 5000, lessons: false, hero: { name: 'Cato' } });
    spawnParty();
    while (guildHeroes(GameState.state.heroes).length < 8) hireHero();
    levelAllHeroes(40);
    const ranks = GuildUpgradeManager.getRanks();
    for (const star of authoredStars()) ranks[star.id] = Math.max(ranks[star.id] || 0, 1);
    GuildUpgradeManager.recompute();
    devBankEveryKind();
    giveItem(COIN_ITEM_ID, 25_000);
    for (const id of Object.keys(GameState.state.inventory.items)) InventoryManager.addItem(id, 40);
    handOut(bestToolOfEachKind());
    dressEveryone();

    playAndTend(20 * MIN);
    const home = Atlas.activeRegionId();
    for (let i = 0; i < 4; i++) {
        settleNext();
        playAndTend(15 * MIN);
    }
    const back = Atlas.travel(home, { save: false });
    if (!back.success) throw new Error(`the guild could not travel home: ${back.reason}`);
    playAndTend(20 * MIN);
    return savedText();
}

/** This version's saves, made in order: `{ name: text }`. */
export async function makeBank() {
    holdTheClock();
    const makers = { new_game: makeNewGame, hour_in: makeHourIn, late_guild: makeLateGuild };
    const out = {};
    for (const name of BANKED_NAMES) out[name] = await makers[name]();
    return out;
}

/** Whether the bank holds this version's saves. */
export function hasThisVersion(saves = bankedSaves()) {
    const names = new Set(saves.filter(s => s.version === GAME_VERSION).map(s => s.name));
    return BANKED_NAMES.every(n => names.has(n));
}
