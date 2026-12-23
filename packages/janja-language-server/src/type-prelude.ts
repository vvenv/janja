/**
 * Ambient declarations every generated file relies on. The filters mirror
 * packages/janja/src/filters.ts, with the type of the piped value carried
 * through; a parameter accepts null only where the filter does at run time.
 */
export const TYPE_PRELUDE = `
type __IsAny<T> = 0 extends 1 & T ? true : false;
type __Item<V> = __IsAny<V> extends true
  ? any
  : V extends null | undefined
    ? never
    : V extends Iterable<infer T>
      ? T
      : never;
type __Spread<T> = __IsAny<T> extends true
  ? any
  : T extends string | number | boolean | bigint | symbol | null | undefined
    ? {}
    : T;
type __Override<Base, Extra> = Omit<Base, keyof Extra> & Extra;
type __When<Value, T> = __IsAny<Value> extends true
  ? unknown
  : [Value] extends [never]
    ? unknown
    : T;
type __Unhandled<T> = string extends T ? any : never;

declare function __iterate<V extends Iterable<unknown> | null | undefined>(
  value: V,
): Array<__Item<V>>;
declare function __spread<T>(value: T): __Spread<T>;
declare function __outer<C, K extends string>(
  context: C,
  key: K,
): K extends keyof C ? C[K] : undefined;
declare function __scope(value: object): void;
declare function __provide<T>(data: T): void;
declare const __captured: string;
declare const __loop: {
  /** Zero-based position of the current item */
  index: number;
  /** Whether this is the first item */
  first: boolean;
  /** Whether this is the last item */
  last: boolean;
};

interface __BuiltinFilters {
  abs(value?: number): number;
  add(value?: number, addend?: number): number;
  capitalize(value?: string): string;
  ceil(value?: number): number;
  chunk<T>(value: readonly T[], size: number): T[][];
  compact<T>(value?: readonly T[]): NonNullable<T>[];
  currency(value: number, currencyCode?: string, locale?: string): string;
  date(value: Date | string | number, format?: string): string;
  fallback<V, D>(value: V, defaultValue: D, anyFalsy?: boolean): NonNullable<V> | D;
  first<V extends Iterable<unknown> | undefined>(value: V): __Item<V> | undefined;
  floor(value?: number): number;
  json(value?: unknown, indent?: number): string;
  keys(value?: object): string[];
  last<V extends Iterable<unknown> | undefined>(value: V): __Item<V> | undefined;
  length(value: { length: number } | undefined): number;
  lower(value?: string): string;
  max(value?: number, ...rest: number[]): number;
  min(value?: number, ...rest: number[]): number;
  mul(value?: number, multiplier?: number): number;
  percent(value: number, decimals?: number): string;
  repeat(value?: string, count?: number): string;
  replace(value: string, search: string, replacement: string): string;
  reverse<V extends string | readonly unknown[]>(value: V): V;
  round(value: number, decimals?: number): number;
  safe(value?: string): string;
  shuffle<T>(value: readonly T[]): T[];
  slice(value?: string, start?: number, end?: number): string;
  slugify(value: string): string;
  sort<V extends string | readonly unknown[]>(value: V): V;
  split(value?: string, separator?: string): string[];
  stripTags(value: string): string;
  sub(value?: number, subtrahend?: number): number;
  sum(value?: number[]): number;
  trim(value: string): string;
  truncate(value: string, maxLength: number, truncateStr?: string): string;
  unique<V extends string | readonly unknown[]>(value: V): V;
  upper(value?: string): string;
  urldecode(value: string): string;
  urlencode(value: string): string;
  wordCount(value: string): number;
}
declare const __builtin: __BuiltinFilters;
declare const __untyped: any;
`;

/** Built-in filters with a signature above; the others are not checked. */
export const typedBuiltinFilters = new Set(
  [
    ...TYPE_PRELUDE.slice(
      TYPE_PRELUDE.indexOf('interface __BuiltinFilters'),
    ).matchAll(/^ {2}(\w+)[<(]/gm),
  ].map(([, name]) => name),
);
