import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CombatGlyph } from './CombatGlyph.jsx';
import { damageTypeGlyph } from './combatGlyphs.js';
import { subscribeMoments, MOMENT } from './fightWatch.js';
import {
    LANDED_MS, MOVE_MS, LANDED_TONE, SPLASH_POSES, SPLASH_DROP_PX,
    landedDelayMs, landedIcon, landedToneName, splashDropPoses
} from './hitLook.js';
import { placeSplashLines } from './splashPlace.js';
import { heldPoses } from '../board/fx/pixelSteps.js';
import { animateFx } from '../board/fx/oneShot.js';
import { t } from '../../../i18n/index.js';

/**
 * What lands in a fight, splashed over its fighter in the fight window and on a minimized window's
 * tab, the way the mat splashes it (`fightFloats.js`): one look and one length (`hitLook.js`).
 */

const NONE = Object.freeze({ hero: null, enemy: null, move: null });

/**
 * What just landed in this hero's fight: the last moment on each side, and the enemy's last named
 * move, each shown when and for as long as the mat shows it. Only while `live`, so a finished fight
 * or a window not drawn listens to nothing.
 */
export function useLanded(heroId, live) {
    const [landed, setLanded] = useState(NONE);
    useEffect(() => {
        if (!live || !heroId) return undefined;
        const timers = new Map();
        const waiting = new Set();
        let n = 0;
        const show = (slot, value, ms) => {
            clearTimeout(timers.get(slot));
            setLanded(prev => ({ ...prev, [slot]: value }));
            timers.set(slot, setTimeout(() => setLanded(prev => (prev[slot] === value ? { ...prev, [slot]: null } : prev)), ms));
        };
        const off = subscribeMoments((m) => {
            if (m?.heroId !== heroId) return;
            if (m.move) show('move', { text: m.move, n: ++n }, MOVE_MS);
            if (m.kind === MOMENT.MOVE) return;
            const slot = m.on === 'hero' ? 'hero' : 'enemy';
            // Each moment its own object, so the same hit twice splashes twice.
            const shown = { ...m, n: ++n };
            const delay = landedDelayMs(m);
            if (!delay) {
                show(slot, shown, LANDED_MS);
                return;
            }
            const id = setTimeout(() => {
                waiting.delete(id);
                show(slot, shown, LANDED_MS);
            }, delay);
            waiting.add(id);
        });
        return () => {
            off();
            for (const id of timers.values()) clearTimeout(id);
            for (const id of waiting) clearTimeout(id);
        };
    }, [heroId, live]);
    return live ? landed : NONE;
}

/** Play held poses on `el` for a splash, nothing held after; none while drawing is paused. */
function playSplashPoses(el, poses, unit) {
    const { keyframes, duration } = heldPoses(poses, { unit, rest: poses[0].visibility ? { visibility: 'hidden' } : null });
    return animateFx(el, keyframes, { duration, fill: 'none' });
}

/**
 * A moment splashed over its fighter, its middle at (`cx`, `cy`) in its box's pixels: the number
 * (or Miss, or Crit! over it, or a tick's drop or flame before it), Weak! or Resisted, the hit's
 * types, in the mat's colours. It drops in, bounces a pixel and holds still, four drops flying off
 * its corners (none for a miss) (`SPLASH_POSES`, `splashDropPoses`), `unit` screen pixels to an art pixel. Centred on
 * whole pixels by measure (`placeSplashLines`). `small` draws the number a size down, for a tab.
 */
export const Splash = ({ m, cx, cy, unit = 1, small = false }) => {
    const numberRef = useRef(null);
    const dropsRef = useRef(null);
    useLayoutEffect(() => {
        const el = numberRef.current;
        if (!m || !el) return undefined;
        const { w, h, dx, dy } = placeSplashLines(el, 1, true);
        el.style.translate = `${dx}px ${dy}px`;
        const anims = [playSplashPoses(el, SPLASH_POSES, unit)];
        const drops = dropsRef.current ? [...dropsRef.current.children] : [];
        splashDropPoses(w / 2 / unit, h / 2 / unit).forEach((poses, i) => {
            if (drops[i]) anims.push(playSplashPoses(drops[i], poses, unit));
        });
        return () => { for (const a of anims) a?.cancel?.(); };
    }, [m, unit]);
    if (!m) return null;
    const heal = m.kind === MOMENT.HEAL;
    const look = LANDED_TONE[landedToneName(m)];
    const icon = landedIcon(m);
    const verdict = m.verdict === 'weak' ? t('fight.float.weak') : m.verdict === 'resisted' ? t('fight.float.resisted') : null;
    const drop = SPLASH_DROP_PX * unit;
    return (
        <span
            data-fight-landed={m.on}
            data-fight-landed-kind={m.kind}
            data-fight-splash-tone={landedToneName(m)}
            className="absolute pointer-events-none"
            style={{ left: Math.round(cx), top: Math.round(cy), width: 0, height: 0, zIndex: 2 }}
        >
            <span ref={dropsRef} aria-hidden="true">
                {m.kind !== MOMENT.MISS && [0, 1, 2, 3].map(i => (
                    <span
                        key={i}
                        data-fight-splash-drop
                        className="absolute"
                        style={{ left: -drop / 2, top: -drop / 2, width: drop, height: drop, background: look.css, boxShadow: `0 0 0 ${Math.max(1, Math.round(unit))}px #000`, visibility: 'hidden' }}
                    />
                ))}
            </span>
            <span ref={numberRef} className="absolute left-0 top-0 flex flex-col items-start font-bold leading-none whitespace-nowrap ui-text-outline-2">
                {m.kind === MOMENT.CRIT && <span className="ui-text-small" style={{ color: 'var(--color-ui-gold)' }}>{t('fight.float.crit')}</span>}
                {verdict && (
                    <span className="ui-text-small" data-fight-landed-verdict={m.verdict} style={{ color: m.verdict === 'weak' ? 'var(--color-ui-gold)' : 'var(--color-ui-muted)' }}>
                        {verdict}
                    </span>
                )}
                <span className={`inline-flex items-center gap-1 ${small ? 'ui-text-body' : 'ui-text-title'}`} data-fight-landed-number style={{ color: look.css }}>
                    {icon && (
                        <span className="inline-flex" data-fight-landed-icon={icon}>
                            <CombatGlyph name={icon} colour={look.glyph} />
                        </span>
                    )}
                    {m.kind === MOMENT.MISS ? t('fight.float.miss') : `${heal ? '+' : ''}${m.amount ?? ''}`}
                    {(m.types || []).map(type => (
                        <span key={type} className="inline-flex" data-fight-landed-type={type}>
                            <CombatGlyph name={damageTypeGlyph(type)} colour={look.glyph} />
                        </span>
                    ))}
                </span>
            </span>
        </span>
    );
};
