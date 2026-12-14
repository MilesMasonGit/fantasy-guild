/**
 * Whether a Token definition is an enemy, a creature a hero can fight: it carries an enemy block
 * with a level. The level is what the CMS's Enemy section always writes and what the fight reads
 * first (`enemyProfile.enemyProfileOf`), so a block without one is not an enemy anywhere.
 *
 * ⚠️ Imports nothing, so the Token registry, the content checks the CMS runs in plain Node and the
 * CMS's ledger can all ask it without loading the registries `enemyProfile.js` loads. Every "is
 * this an enemy" in the game and the CMS asks here; `IsEnemyDefOneRule.test.js` holds them to it.
 *
 * @param {object|null|undefined} def a Token definition
 * @returns {boolean}
 */
export function isEnemyDef(def) {
    return def?.enemy?.level != null;
}
