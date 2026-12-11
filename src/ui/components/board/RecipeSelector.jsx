import { ItemIcon } from '../base/ItemIcon.jsx';
import { TokenSprite, TOKEN_SURFACE } from '../base/TokenSprite.jsx';
import { ChoiceFace, CHOICE_PICTURE_PX } from './TargetSelector.jsx';
import { useGameState } from '../../hooks/useGameState.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import * as Summons from '../../../systems/board/Summons.js';
import { lookUpRecipe } from '../encyclopedia/encyclopediaLink.js';
import { t } from '../../../i18n/index.js';
import { CARD_TITLE_TEXT } from './cardParts.jsx';
import { ScrollingName } from '../base/ScrollingName.jsx';

/**
 * The recipe selector's card face, the sibling of the target selector's (`TargetSelector.jsx`): the
 * same {@link ChoiceFace}, its pick the recipe's name ({@link RecipeName}) and its picture the
 * recipe's main output drawn large. The list face is `RecipeList.jsx`.
 */

/** The recipe's main output as the choice's picture: a Token it builds or calls, else the item. */
export const RecipeOutput = ({ out }) => {
    if (!out) return null;
    if (out.typeId) return <TokenSprite typeId={out.typeId} surface={TOKEN_SURFACE.INSPECT} size={CHOICE_PICTURE_PX} alt="" />;
    return <ItemIcon item={out.itemId} size={CHOICE_PICTURE_PX} />;
};

/** The recipe picked, on one line, as a link to its Encyclopedia page, with a line under it (what a summon works). */
export const RecipeName = ({ recipeId, name, sub }) => (
    <span className="flex flex-col min-w-0 leading-tight">
        {recipeId ? (
            <ScrollingName
                as="button"
                type="button"
                data-card-recipe-link={recipeId}
                data-card-title
                aria-label={`${name}: ${t('encyclopedia.lookUp')}`}
                textProps={CARD_TITLE_TEXT}
                onClick={(e) => { e.stopPropagation(); lookUpRecipe(recipeId); }}
                className="self-stretch ui-text-body font-bold text-white hover:underline cursor-pointer text-left"
            >
                {name}
            </ScrollingName>
        ) : (
            <ScrollingName data-card-title textProps={CARD_TITLE_TEXT} className="ui-text-body font-bold text-white">
                {name}
            </ScrollingName>
        )}
        {sub && <span data-card-recipe-sub className="ui-text-small text-gi-muted">{sub}</span>}
    </span>
);

/** A Summoning Circle's Summoned worker and its charges left, while one it called stands. */
export const CircleSummonLine = ({ instanceId }) => {
    const summon = useGameState(
        () => {
            const record = Summons.summonOfCircle(instanceId);
            return record ? { name: record.name, charges: Summons.chargesOf(record.id) } : null;
        },
        [BOARD_EVENTS.SUMMON_CHANGED, ENGINE_EVENTS.HEROES_UPDATED, ENGINE_EVENTS.GAME_RESET],
        null,
        { deps: [instanceId] }
    );
    if (!summon) return null;
    return (
        <span data-card-summon className="ui-text-body text-gi-gold">
            {t('summon.ofCircle', { name: summon.name, charges: t('summon.charges', { count: summon.charges }) })}
        </span>
    );
};

/** The recipe picked and the button that changes it. Nothing for a Token with no choice. */
export const RecipeChoice = ({ block, instanceId, onChangeRecipe }) => {
    if (!block.recipeName && !block.recipeId && !block.change) return null;
    return (
        <ChoiceFace
            mark="recipe"
            block="recipe"
            heading={block.heading}
            picture={block.out ? <RecipeOutput out={block.out} /> : null}
            pick={block.recipeName ? <RecipeName recipeId={block.recipeId} name={block.recipeName} sub={block.sub} /> : (block.recipeId ? <span /> : null)}
            noneText={block.change?.empty}
            changeLabel={block.change && instanceId != null ? block.change.label : null}
            onChange={onChangeRecipe}
        >
            {instanceId != null && <CircleSummonLine instanceId={instanceId} />}
        </ChoiceFace>
    );
};
