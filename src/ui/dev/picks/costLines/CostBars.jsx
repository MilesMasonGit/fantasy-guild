import { EntityRibbon } from '../../../components/base/EntityRibbon.jsx';
import { SkillIcon } from '../../../components/base/SkillIcon.jsx';
import { countShort, countFull } from '../../../../utils/Formatters.js';
import { cn } from '../../../utils/cn.js';
import { SKILLS } from '../../../../config/registries/skillRegistry.js';
import { LOOKS } from './looks.js';

/** The plain line under a bar: short form, the exact number on hover. */
const UnderLine = ({ look, text, exact, tint }) => {
    const u = LOOKS[look].under;
    return (
        <div
            data-cl-under
            data-tip={exact}
            className={cn('font-pixel leading-tight pt-0.5 tabular-nums', u.cls)}
            style={{ color: tint || u.colour, paddingLeft: u.indent ? 50 : 4 }}
        >
            {text}
        </div>
    );
};

/** The item-cost line: the shared bar with the amount needed, then "In bank: 1k" under it. */
export const ItemCostLine = ({ look, itemId, need, have }) => {
    const key = have >= need ? 'ok' : 'short';
    const u = LOOKS[look];
    return (
        <div data-cl-row>
            <EntityRibbon
                kind="item"
                id={itemId}
                amount={need}
                size="sm"
                wrap
                data-cl={`${look}-item-${key}`}
            />
            <UnderLine
                look={look}
                text={`In bank: ${countShort(have)}`}
                exact={`In bank: ${countFull(have)}`}
                tint={u.under.tinted ? u.item[key].count : null}
            />
        </div>
    );
};

/** The skill-requirement line: the skill's icon and name, the level needed, and an optional "Best hero: 12". */
export const SkillLine = ({ look, skillId, need, best, withUnder }) => {
    const key = best >= need ? 'met' : 'unmet';
    const u = LOOKS[look];
    return (
        <div data-cl-row>
            <EntityRibbon
                kind="item"
                id={skillId}
                name={SKILLS[skillId].name}
                icon={<SkillIcon skillId={skillId} size={32} />}
                countText={`Lv ${need}`}
                title={null}
                size="sm"
                wrap
                data-cl={`${look}-skill-${key}`}
            />
            {withUnder && (
                <UnderLine
                    look={look}
                    text={`Best hero: ${best}`}
                    exact={`Best hero: ${best}`}
                    tint={u.under.tinted ? u.skill[key].count : null}
                />
            )}
        </div>
    );
};
