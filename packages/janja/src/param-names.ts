export const CONTEXT = 'c';
export const ESCAPE = 'e';
export const FILTERS = 'f';
export const WRITE = 'w';
// Throws for a filter that is not registered
export const UNKNOWN_FILTER = 'u_';
// Holds the result of a filter call while checking whether to await it
export const RESULT = 'r_';
// Top-level render context; plain include always receives this, even when
// nested inside a for/with or an `include … with` partial.
export const TOP_CONTEXT = 'tc_';
