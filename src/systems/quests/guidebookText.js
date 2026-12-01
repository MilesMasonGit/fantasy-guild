// Every word of the Guidebook, the help window Limes opens from the navigation bar
//
// Topics in the order the list shows them. Each page is a list of blocks:
//   { p: '...' }                  a paragraph
//   { list: ['...', ...] }        a bulleted list; an item may be { text: '...', sub: ['...'] }
//   { steps: ['...', ...] }       a numbered list
// **Words in double stars** are drawn bold. Which topic opens on which screen is `limesTips.js`.

export const GUIDEBOOK_TEXT = Object.freeze({
    title: 'Guidebook',
    topics: Object.freeze([
        { id: 'start', title: 'Getting started', page: [] },
        { id: 'heroes', title: 'Heroes and orders', page: [] },
        { id: 'mat', title: 'The mat, reach and moving', page: [] },
        { id: 'gathering', title: 'Gathering', page: [] },
        { id: 'making', title: 'Making', page: [] },
        { id: 'fields', title: 'Fields and farming', page: [] },
        { id: 'fishing', title: 'Fishing', page: [] },
        { id: 'combat', title: 'Combat', page: [] },
        { id: 'drinks', title: 'Drinks, potions and effects', page: [] },
        { id: 'gear', title: 'Gear and tools', page: [] },
        { id: 'coins', title: 'Coins and selling', page: [] },
        { id: 'bank', title: 'The Bank', page: [] },
        { id: 'hall', title: 'The Guild Hall and stars', page: [] },
        { id: 'atlas', title: 'The Atlas and settling places', page: [] },
        { id: 'events', title: 'Events', page: [] },
        { id: 'mastery', title: 'Mastery and Science', page: [] },
        { id: 'encyclopedia', title: 'The Encyclopedia', page: [] },
        { id: 'away', title: 'Time away', page: [] }
    ].map(t => Object.freeze(t)))
});

/** The topic ids, in the list's order. */
export const GUIDEBOOK_TOPICS = Object.freeze(GUIDEBOOK_TEXT.topics.map(t => t.id));
