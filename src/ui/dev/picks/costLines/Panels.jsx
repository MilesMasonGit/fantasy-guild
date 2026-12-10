import { ItemCostLine, SkillLine } from './CostBars.jsx';
import { Section, Heading } from '../../../components/board/cardParts.jsx';

/** A mix of rows: some covered, some short, one large number that needs the short form. */
export const ITEM_ROWS = [
    { itemId: 'item_copper_ore', need: 5, have: 8 },
    { itemId: 'item_oak_plank', need: 12, have: 3 },
    { itemId: 'item_cut_stone', need: 1250, have: 1034 },
    { itemId: 'item_coins', need: 300, have: 2450 }
];
export const SKILL_ROWS = [
    { skillId: 'mining', name: 'Mining', need: 12, best: 15 },
    { skillId: 'logging', name: 'Logging', need: 8, best: 5 },
    { skillId: 'smithing', name: 'Smithing', need: 20, best: 12 }
];

const headingCls = 'font-pixel ui-text-small uppercase tracking-wide text-white/60';

/** The Atlas side panel's Price list, in a panel of the drawer's look and width. */
export const AtlasPanel = ({ look, line, withUnder }) => (
    <div data-cl-panel="atlas" className="flex flex-col bg-[#101217] border border-gi-border/40" style={{ width: 340 }}>
        <header className="shrink-0 px-3 border-b border-gi-border/40 min-h-[44px] py-1.5 flex flex-col justify-center">
            <h2 className="m-0 font-pixel ui-text-title text-white">Copper Hollow</h2>
            <div className="font-pixel ui-text-body text-white/70">Meadow</div>
        </header>
        <div className="flex flex-col gap-1 px-3 py-2">
            <h3 className={headingCls}>Price</h3>
            {line === 'item'
                ? ITEM_ROWS.map(r => <ItemCostLine key={r.itemId} look={look} {...r} />)
                : SKILL_ROWS.map(r => <SkillLine key={r.skillId} look={look} {...r} withUnder={withUnder} />)}
        </div>
    </div>
);

/** A Token card's Requires section, in the card's own section and heading. */
export const TokenPanel = ({ look, line, withUnder }) => (
    <div data-cl-panel="card" className="flex flex-col bg-[#101217] border border-gi-border/40" style={{ width: 320 }}>
        <div className="px-2 py-1.5 font-pixel ui-text-title text-white border-b-2 border-white/15">Smelter</div>
        <Section>
            <Heading>Requires</Heading>
            <div className="flex flex-col gap-1">
                {line === 'item'
                    ? ITEM_ROWS.slice(0, 3).map(r => <ItemCostLine key={r.itemId} look={look} {...r} />)
                    : SKILL_ROWS.map(r => <SkillLine key={r.skillId} look={look} {...r} withUnder={withUnder} />)}
            </div>
        </Section>
    </div>
);
