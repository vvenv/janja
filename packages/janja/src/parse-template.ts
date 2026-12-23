import * as filters from './filters';
import { compilerOptions, mergeOptions } from './options';
import { Parser } from './parser';
import { plugins } from './plugins';
import type { RootNode } from './syntax-nodes';
import type { CompilerOptions } from './types';

/**
 * Parse a template into its syntax tree for tools. Errors are collected
 * rather than thrown, and whatever could be parsed around them is returned.
 */
export function parseTemplate(
  template: string,
  options: CompilerOptions = {},
): { root: RootNode | null; errors: unknown[] } {
  const errors: unknown[] = [];
  const parser = new Parser(
    mergeOptions(compilerOptions, { filters, plugins }, options, {
      debug: (error: unknown) => errors.push(error),
    }),
  );

  try {
    return { root: parser.parse(template), errors };
  } catch (error) {
    errors.push(error);

    return { root: null, errors };
  }
}
