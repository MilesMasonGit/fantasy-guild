import { describe, it, expect, beforeAll } from 'vitest';
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';

/**
 * No browser tooltips in the game's UI: the lint rule in `eslint.config.js` that keeps them out,
 * run on samples, so the rule itself cannot quietly stop matching. The whole of `src/ui` passing
 * it is `npm run lint`.
 */
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
let eslint;
// The first lint loads the config and its plugins, seconds on a busy PC: paid once here, not in a test.
beforeAll(async () => {
    eslint = new ESLint({ cwd: ROOT });
    await eslint.lintText('', { filePath: `${ROOT}src/ui/components/Sample.jsx` });
}, 20000);

async function flagged(code, file = 'src/ui/components/Sample.jsx') {
    const [result] = await eslint.lintText(code, { filePath: `${ROOT}${file}` });
    return result.messages.filter(m => m.ruleId === 'no-restricted-syntax').length;
}

describe('the lint keeps browser tooltips out of the game UI', () => {
    it('flags a title on a DOM element', async () => {
        expect(await flagged('export const A = () => <button title="Close">x</button>;')).toBe(1);
        expect(await flagged('export const A = ({ n }) => <span data-x title={n}>{n}</span>;')).toBe(1);
    });

    it('flags a title on a component that passes it to its button', async () => {
        expect(await flagged('import { KitButton } from "./KitButton.jsx";\nexport const A = () => <KitButton title="Go">Go</KitButton>;')).toBe(1);
        expect(await flagged('import { CloseX } from "./CloseX.jsx";\nexport const A = () => <CloseX title="Close" />;')).toBe(1);
    });

    it('flags an SVG title and a title set from script', async () => {
        expect(await flagged('export const A = () => <svg><title>Map</title></svg>;')).toBe(1);
        expect(await flagged('export function a(el) { el.setAttribute("title", "Hi"); }')).toBe(1);
        expect(await flagged('export function a(el) { el.title = "Hi"; }')).toBe(1);
    });

    it('lets the game tooltip and component title props through', async () => {
        expect(await flagged('export const A = () => <button data-tip="Look it up" aria-label="Look it up">x</button>;')).toBe(0);
        expect(await flagged('import { Tooltip } from "./Tooltip.jsx";\nexport const A = () => <Tooltip title="Hi"><span>x</span></Tooltip>;')).toBe(0);
        expect(await flagged('import { GIModal } from "./GIModal.jsx";\nexport const A = () => <GIModal title="Settings" />;')).toBe(0);
    });

    it('covers the game UI folder only', async () => {
        expect(await flagged('export const A = () => <button title="Close">x</button>;', 'src/ui/modals/Sample.jsx')).toBe(1);
        expect(await flagged('export const A = () => <button title="Close">x</button>;', 'src/utils/Sample.jsx')).toBe(0);
    });
});
