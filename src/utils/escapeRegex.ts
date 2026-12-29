/** Lets user text be used in a regular expression as plain text. */
export const escapeRegex = (value: string): string => value.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
