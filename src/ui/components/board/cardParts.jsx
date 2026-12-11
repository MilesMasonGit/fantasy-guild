import { cn } from '../../utils/cn.js';

/** A card title's text, where the card measures how wide the title wants to be. */
export const CARD_TITLE_TEXT = Object.freeze({ 'data-card-title-text': '' });

/** One section of a Token card's panel; a rule parts it from the one above. */
export const Section = ({ children, className, ...rest }) => (
    <section className={cn('px-2 py-1.5 flex flex-col gap-1 border-t-2 border-white/15 first:border-t-0', className)} {...rest}>
        {children}
    </section>
);

/** A section's heading, in the card's small muted capitals. */
export const Heading = ({ children }) => (
    <span className="ui-text-small font-bold gi-caps tracking-wider text-gi-muted">{children}</span>
);
