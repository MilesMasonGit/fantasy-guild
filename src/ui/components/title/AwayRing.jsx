import { cn } from '../../utils/cn.js';

/**
 * The time away as a ring that fills up to the limit of time caught up (a full ring is the whole
 * limit, `CATCH_UP.CAP_MS`), the time in its middle (`slotAway`). `size` and `stroke` are whole
 * CSS pixels.
 */
export function AwayRing({ away, size, stroke, label, tip, className, textClassName = 'ui-text-body' }) {
    const r = (size - stroke) / 2;
    const round = 2 * Math.PI * r;
    const fraction = Math.min(1, Math.max(0, away.fraction || 0));
    return (
        <div
            role="img"
            aria-label={label}
            data-tip={tip}
            data-away-ring={Math.round(fraction * 1000) / 1000}
            className={cn('relative shrink-0', className)}
            style={{ width: size, height: size }}
        >
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
                <circle cx={size / 2} cy={size / 2} r={r} fill="rgba(0,0,0,0.35)" stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} />
                {fraction > 0 && (
                    <circle
                        data-away-ring-fill
                        cx={size / 2}
                        cy={size / 2}
                        r={r}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={stroke}
                        strokeDasharray={round}
                        strokeDashoffset={round * (1 - fraction)}
                        transform={`rotate(-90 ${size / 2} ${size / 2})`}
                        className="text-gi-gold"
                    />
                )}
            </svg>
            {/* Hours over minutes (`3h` over `12m`), so a two-part time fits inside a small ring. */}
            <div data-away-ring-time aria-hidden="true" className={cn('absolute inset-0 flex flex-col items-center justify-center font-bold text-white whitespace-nowrap leading-none', textClassName)}>
                {away.text.split(' ').map(part => <span key={part}>{part}</span>)}
            </div>
        </div>
    );
}
