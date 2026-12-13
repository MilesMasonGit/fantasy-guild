let counter = Date.now();

/** A unique id, `<prefix>_<counter>`: the counter starts at the page's load time, so a later session does not reissue an earlier one's ids. */
export function generateId(prefix = 'entity') {
  counter += 1;
  return `${prefix}_${counter.toString(36)}`;
}

/** `name` as a lowercase snake_case slug for an id, after `prefix_` when one is given. */
export function slugify(name, prefix = '') {
  if (!name) return prefix;
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return prefix ? `${prefix}_${slug}` : slug;
}

