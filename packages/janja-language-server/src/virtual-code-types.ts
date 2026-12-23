import type { TemplateParam } from './template-params.js';

export interface Mapping {
  /**
   * - `name`: an identifier or literal, usable in both directions
   * - `declaration`: where a definition leads to, not where a cursor is
   * - `span`: a whole expression, to place an error about it
   * - `data`: the data given to an included template
   * - `unhandled`: the values of a dynamic path that no template exists for
   * - `config`: type expressions from janja.json or `@param`
   */
  kind: 'name' | 'declaration' | 'span' | 'data' | 'unhandled' | 'config';
  genStart: number;
  genEnd: number;
  start: number;
  end: number;
  /** The included template, for `data` and `unhandled` */
  path?: string;
}

export interface StringSpan {
  value: string;
  /** Zero-based offsets, quotes included */
  start: number;
  end: number;
}

export interface TemplateContext {
  /** Type of the data the template is rendered with, before `@param`s */
  type: string | null;
  params: TemplateParam[];
}

export interface VirtualCodeOptions {
  /** Import specifier of the module the type names come from */
  typesModule: string;
  /** Type names that module exports */
  typeNames: ReadonlySet<string>;
  /** Name of the type declaring the project filters */
  filterTypes: string | null;
  projectFilters: ReadonlySet<string>;
  context: TemplateContext;
  /** What an included template expects; `null` when it does not exist */
  resolveInclude: (path: string) => TemplateContext | null;
  /** Template paths starting with a prefix, for `include "prefix" + name` */
  listIncludes: (prefix: string) => string[];
}

export interface VirtualCode {
  code: string;
  mappings: Mapping[];
  /** Literals piped into the translation filter */
  localeKeys: StringSpan[];
  /** Literal include paths */
  includes: StringSpan[];
  /** Local names in scope at each identifier, by its template offset */
  locals: Map<number, Map<string, string>>;
}

/** Names visible at a point of the template. */
export interface Scope {
  /** Expression for the data behind the names declared here */
  context: string;
  names: Map<string, string>;
  parent: Scope | null;
  root: Scope;
}
