import { useState } from 'react';
import { useEscapeLayer } from '../../utils/escapeLayers.js';
import { cn } from '../../utils/cn.js';
import { TokenSprite, TOKEN_SURFACE } from '../base/TokenSprite.jsx';
import { Section, Heading, CARD_TITLE_TEXT } from './cardParts.jsx';
import { ScrollingName } from '../base/ScrollingName.jsx';

/**
 * The target selector: the one card part a station uses to pick a target in its reach (a Hideout
 * its camp, a Laboratory its kind), a sibling of the recipe selector (`RecipeChoice` and
 * `RecipeList`): the card face names the pick with a Change button that flips the card to the list,
 * and the list's rows are picked with one click, the pick outlined gold, the hovered row white.
 * With one option the engine picks it itself (`AutoPicks.js`); the selector only shows it.
 *
 * `mark` names a station's own data attributes (`camp`, `node`), so its tests and the eye-check
 * read it by name: `data-<mark>-list`, `data-<mark>-option`, `data-<mark>-selected`, `data-<mark>-back`,
 * `data-<mark>-empty`, and `data-card-change-<mark>` on the face.
 */

const GOLD = 'var(--color-ui-gold)';
const WHITE = 'var(--color-ui-white)';

const attr = (name, value = '') => ({ [name]: value });

/** The choice's own picture: a Token's art on the inspect surface, an item's icon at the same size. */
export const CHOICE_PICTURE_PX = 64;

/** A target: its art (left out where the face draws it large, the name then one line, a title), its name, and a line under it. */
export const TargetName = ({ target, art = true }) => (
    <span className="flex items-center gap-2 min-w-0">
        {art && (
            <span className="w-8 h-8 shrink-0 flex items-center justify-center bg-black border border-white/10">
                <TokenSprite typeId={target.typeId} surface={TOKEN_SURFACE.CATALOGUE} alt="" />
            </span>
        )}
        <span className="flex flex-col min-w-0 flex-1 leading-tight">
            {art
                ? <ScrollingName className="ui-text-body font-bold text-white">{target.name}</ScrollingName>
                : (
                    <ScrollingName data-card-title textProps={CARD_TITLE_TEXT} className="ui-text-body font-bold text-white">
                        {target.name}
                    </ScrollingName>
                )}
            {target.sub && <span className="ui-text-small text-gi-muted">{target.sub}</span>}
        </span>
    </span>
);

/**
 * The one choice face every card's choice uses, a recipe's or a target's: the heading, then the
 * choice's own picture drawn large (what it makes, builds, calls, robs or studies; apart from the
 * Loot below) with, beside it, the pick (`pick`) or the gold `noneText`, the Change button
 * (`changeLabel`) under the name (owner 2026-11-30), and the station's own lines (`children`).
 */
export const ChoiceFace = ({ mark, block, heading, picture, pick, noneText, noneAttr, changeLabel, onChange, children, ...rest }) => (
    <Section data-card-block={block} data-choice-face={mark} {...rest}>
        <Heading>{heading}</Heading>
        <div className="flex items-start gap-2 min-w-0">
            {picture && (
                <span data-choice-picture className="shrink-0 flex items-center justify-center bg-black/60 border border-white/10" style={{ width: CHOICE_PICTURE_PX + 8, height: CHOICE_PICTURE_PX + 8 }}>
                    {picture}
                </span>
            )}
            <span data-choice-words className="flex flex-col gap-1 min-w-0 flex-1">
                {pick || <span data-target-none {...noneAttr} className="ui-text-body" style={{ color: GOLD }}>{noneText}</span>}
                {changeLabel && (
                    <button
                        type="button"
                        {...attr(`data-card-change-${mark}`)}
                        onClick={(e) => { e.stopPropagation(); onChange?.(); }}
                        className="ui-frame-chamfer self-start px-3 py-1 ui-text-body font-bold cursor-pointer"
                        style={{ color: GOLD }}
                    >
                        {changeLabel}
                    </button>
                )}
                {children}
            </span>
        </div>
    </Section>
);

/**
 * The target selector's card face: {@link ChoiceFace} with the target (`chosen`, a {@link TargetName}
 * target, with `chosenAttr` its data attributes) as its pick and its art as the picture.
 */
export const TargetChoice = ({ mark, block, heading, chosen, chosenAttr, noneText, noneAttr, changeLabel, onChange, children }) => (
    <ChoiceFace
        mark={mark}
        block={block}
        heading={heading}
        data-target-choice={mark}
        picture={chosen ? <TokenSprite typeId={chosen.typeId} surface={TOKEN_SURFACE.INSPECT} size={CHOICE_PICTURE_PX} alt="" /> : null}
        pick={chosen ? <span data-target-chosen={chosen.id} {...chosenAttr} className="flex min-w-0"><TargetName target={chosen} art={false} /></span> : null}
        noneText={noneText}
        noneAttr={noneAttr}
        changeLabel={changeLabel}
        onChange={onChange}
    >
        {children}
    </ChoiceFace>
);

/**
 * One row of the list: the target, the station's words on the right (`aside`), the pick outlined
 * gold on a gold tint and the hovered row white, as a recipe row is. `refusal`: shown greyed, not
 * pickable, its words in place of `aside`.
 */
const TargetRow = ({ mark, option, selected, onChoose }) => {
    const pickable = !option.refusal;
    const [hover, setHover] = useState(false);
    return (
        <button
            type="button"
            disabled={!pickable}
            data-target-option={option.id}
            {...attr(`data-${mark}-option`, option.id)}
            {...(selected ? attr(`data-${mark}-selected`, 'true') : null)}
            {...(option.refusal ? attr(`data-${mark}-refusal`, option.refusal) : null)}
            onClick={(e) => { e.stopPropagation(); if (pickable) onChoose(option.id); }}
            className={cn(
                'flex items-center gap-2 px-2 py-1 text-left',
                pickable ? 'cursor-pointer' : 'opacity-50 cursor-default',
                selected && 'bg-gi-gold/15'
            )}
            style={{ outline: hover && pickable ? `2px solid ${WHITE}` : (selected ? `2px solid ${GOLD}` : 'none'), outlineOffset: -2 }}
            onPointerEnter={() => setHover(true)}
            onPointerLeave={() => setHover(false)}
        >
            <TargetName target={option} />
            <span className="flex-1" />
            {option.refusalText
                ? <span className="ui-text-small text-gi-muted">{option.refusalText}</span>
                : option.aside}
        </button>
    );
};

/**
 * The selector's list face: its title and Back (Escape too), then one row per option in reach,
 * nearest first (`options`: {@link TargetName} targets with `id`, `aside`, `refusal`,
 * `refusalText`), the pick (`selectedId`) outlined; `emptyText` with none.
 */
export const TargetList = ({ mark, title, options, selectedId, emptyText, onChoose, onBack }) => {
    useEscapeLayer(!!onBack, () => onBack?.());
    return (
        <div data-target-list={mark} {...attr(`data-${mark}-list`)} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
                <span className="flex-1 ui-text-body font-bold text-white">{title}</span>
                {onBack && (
                    <button
                        type="button"
                        {...attr(`data-${mark}-back`)}
                        onClick={(e) => { e.stopPropagation(); onBack(); }}
                        className="shrink-0 bg-black/65 px-2 py-1 ui-text-body text-gi-muted hover:text-white cursor-pointer"
                    >
                        Back
                    </button>
                )}
            </div>
            <div className="bg-black/65 py-1 flex flex-col">
                {!options.length && (
                    <div {...attr(`data-${mark}-empty`)} className="px-2 py-3 ui-text-body text-gi-muted">{emptyText}</div>
                )}
                {options.map(o => (
                    <TargetRow key={o.id} mark={mark} option={o} selected={o.id === selectedId} onChoose={onChoose} />
                ))}
            </div>
        </div>
    );
};
