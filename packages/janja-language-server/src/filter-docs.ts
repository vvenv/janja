/**
 * Public signatures for the built-in filters. Keep these in sync with
 * packages/janja/src/filters.ts; the runtime functions do not retain their
 * TypeScript parameter and return types.
 */
export const filterDocs: Record<
  string,
  { signature: string; description: string }
> = {
  abs: {
    signature: '(value: number): number',
    description: 'Returns the absolute value.',
  },
  add: {
    signature: '(value: number, addend?: number): number',
    description: 'Adds a number to the piped value.',
  },
  capitalize: {
    signature: '(value?: string): string',
    description: 'Capitalizes the first letter of each word.',
  },
  ceil: {
    signature: '(value?: number): number',
    description: 'Rounds up to the nearest integer.',
  },
  chunk: {
    signature: '(value: unknown[], size: number): unknown[][]',
    description: 'Splits an array into chunks of the given size.',
  },
  compact: {
    signature: '(value?: unknown[]): unknown[]',
    description: 'Removes null and undefined values from an array.',
  },
  currency: {
    signature:
      '(value: number, currencyCode?: string, locale?: string): string',
    description: 'Formats a number as a localized currency.',
  },
  date: {
    signature: '(value: Date | string, format?: string): string',
    description:
      'Formats a date; supported formats include ISO, date, time and locale.',
  },
  defaults: {
    signature:
      '(value: Record<string, unknown>, defaultValues: Record<string, unknown>): Record<string, unknown>',
    description: 'Fills missing object properties from the defaults.',
  },
  delay: {
    signature: '(value: unknown, ms: number): Promise<unknown>',
    description: 'Delays and then returns the piped value.',
  },
  div: {
    signature: '(value?: number, divisor?: number): number',
    description: 'Divides the piped value by a divisor.',
  },
  entries: {
    signature: '(value?: Record<string, unknown>): [string, unknown][]',
    description: 'Returns an array of an object’s key-value pairs.',
  },
  even: {
    signature: '(value?: number | string): boolean',
    description: 'Tests whether a number is even.',
  },
  escape: {
    signature: '(value: unknown): string',
    description: 'Escapes a value for safe HTML output.',
  },
  fallback: {
    signature:
      '(value: unknown, defaultValue: unknown, anyFalsy?: boolean): unknown',
    description:
      'Uses a fallback for nullish values, or for all falsy values when requested.',
  },
  fetchUrl: {
    signature: '(url: string, options?: RequestInit): Promise<string>',
    description: 'Fetches a URL and returns the response body as text.',
  },
  first: {
    signature: '(value?: string | unknown[]): unknown',
    description: 'Returns the first character or array item.',
  },
  fixed: {
    signature: '(value: number, decimals?: number): string',
    description: 'Formats a number with a fixed number of decimal places.',
  },
  get: {
    signature: '(value: Record<string, unknown>, ...path: string[]): unknown',
    description: 'Reads a nested property by a path of keys.',
  },
  groupby: {
    signature:
      '(value: Record<string, unknown>[], key: string): Record<string, Record<string, unknown>[]>',
    description: 'Groups array items by the given property.',
  },
  invert: {
    signature: '(value: Record<string, unknown>): Record<string, string>',
    description: 'Swaps an object’s keys and values.',
  },
  join: {
    signature: '(value: string | string[], separator?: string): string',
    description: 'Joins characters or array items into a string.',
  },
  json: {
    signature: '(value?: unknown, indent?: number): Safe',
    description:
      'Serializes a value as JSON and marks it safe for HTML output.',
  },
  keys: {
    signature: '(value?: Record<string, unknown>): string[]',
    description: 'Returns an object’s keys.',
  },
  last: {
    signature: '(value?: string | unknown[]): unknown',
    description: 'Returns the last character or array item.',
  },
  length: {
    signature: '(value?: { length: number }): number',
    description: 'Returns the length of a string or array.',
  },
  lower: {
    signature: '(value?: string): string',
    description: 'Converts a string to lowercase.',
  },
  map: {
    signature:
      '(value: Record<string, unknown>[], key: string, defaultValue?: unknown): unknown[]',
    description: 'Maps an array of objects to the selected property.',
  },
  max: {
    signature: '(value?: number, ...rest: number[]): number',
    description: 'Returns the largest of the supplied numbers.',
  },
  merge: {
    signature:
      '(value: Record<string, unknown>, ...objects: Record<string, unknown>[]): Record<string, unknown>',
    description: 'Merges objects into a new object from left to right.',
  },
  min: {
    signature: '(value?: number, ...rest: number[]): number',
    description: 'Returns the smallest of the supplied numbers.',
  },
  mul: {
    signature: '(value?: number, multiplier?: number): number',
    description: 'Multiplies the piped value by a multiplier.',
  },
  odd: {
    signature: '(value?: number | string): boolean',
    description: 'Tests whether a number is odd.',
  },
  omit: {
    signature:
      '(value?: Record<string, unknown>, ...keys: string[]): Record<string, unknown>',
    description: 'Returns a copy of an object without the selected keys.',
  },
  percent: {
    signature: '(value: number, decimals?: number): string',
    description: 'Formats a number as a percentage.',
  },
  pick: {
    signature:
      '(value: Record<string, unknown>, ...keys: string[]): Record<string, unknown>',
    description: 'Returns an object containing only the selected keys.',
  },
  pluck: {
    signature: '(value: Record<string, unknown>[], key: string): unknown[]',
    description: 'Returns the selected property from each array item.',
  },
  repeat: {
    signature: '(value?: string, count?: number): string',
    description: 'Repeats a string the given number of times.',
  },
  replace: {
    signature: '(value: string, search: string, replacement: string): string',
    description: 'Replaces every match of a regular-expression pattern.',
  },
  reverse: {
    signature: '(value: string | unknown[]): string | unknown[]',
    description: 'Returns a reversed copy of a string or array.',
  },
  round: {
    signature: '(value: number, decimals?: number): number',
    description: 'Rounds a number to the requested decimal places.',
  },
  safe: {
    signature: '(value?: string): Safe',
    description: 'Marks a string as safe HTML, bypassing automatic escaping.',
  },
  shuffle: {
    signature: '(value: unknown[]): unknown[]',
    description: 'Returns a randomly shuffled copy of an array.',
  },
  slice: {
    signature: '(value?: string, start?: number, end?: number): string',
    description: 'Returns a substring between the given indexes.',
  },
  slugify: {
    signature: '(value: string): string',
    description: 'Converts a string to a URL-friendly slug.',
  },
  sort: {
    signature: '(value: string | unknown[]): string | unknown[]',
    description: 'Returns a sorted copy of a string or array.',
  },
  split: {
    signature: '(value?: string, separator?: string): string[]',
    description: 'Splits a string into an array.',
  },
  stripTags: {
    signature: '(value: string): string',
    description: 'Removes HTML tags from a string.',
  },
  sub: {
    signature: '(value?: number, subtrahend?: number): number',
    description: 'Subtracts a number from the piped value.',
  },
  sum: {
    signature: '(value?: number[]): number',
    description: 'Returns the sum of an array of numbers.',
  },
  timeAgo: {
    signature: '(value: Date | string): string',
    description: 'Formats a date as a relative time such as “2 days ago”.',
  },
  trim: {
    signature: '(value: string): string',
    description: 'Removes whitespace from both ends of a string.',
  },
  truncate: {
    signature:
      '(value: string, maxLength: number, truncateStr?: string): string',
    description: 'Shortens a string to a maximum length.',
  },
  unique: {
    signature: '(value: string | unknown[]): string | unknown[]',
    description: 'Returns a copy with duplicate characters or items removed.',
  },
  upper: {
    signature: '(value?: string): string',
    description: 'Converts a string to uppercase.',
  },
  urlencode: {
    signature: '(value: string): string',
    description: 'Encodes a string for use in a URL.',
  },
  urldecode: {
    signature: '(value: string): string',
    description: 'Decodes a URL-encoded string.',
  },
  values: {
    signature: '(value?: Record<string, unknown>): unknown[]',
    description: 'Returns an object’s values.',
  },
  wordCount: {
    signature: '(value: string): number',
    description: 'Counts the words in a string.',
  },
};
