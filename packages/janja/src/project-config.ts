import type { Filters } from './types';

export const PROJECT_CONFIG = 'janja.json';

export interface ProjectFilterDoc {
  signature: string;
  description: string;
}

/** Read host-provided filter names from a data-only project marker. */
export function parseProjectFilters(json: string): string[] {
  try {
    const config = JSON.parse(json) as { filters?: unknown } | null;

    if (!Array.isArray(config?.filters)) {
      return [];
    }

    return [
      ...new Set(
        config.filters.filter(
          (name): name is string =>
            typeof name === 'string' && /^[A-Za-z_$][\w$]*$/.test(name),
        ),
      ),
    ];
  } catch {
    return [];
  }
}

/** Read optional hover documentation for host-provided filters. */
export function parseProjectFilterDocs(
  json: string,
): Record<string, ProjectFilterDoc> {
  try {
    const config = JSON.parse(json) as { filter_docs?: unknown } | null;
    const docs = config?.filter_docs;

    if (!docs || typeof docs !== 'object' || Array.isArray(docs)) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(docs).flatMap(([name, value]) => {
        if (
          !/^[A-Za-z_$][\w$]*$/.test(name) ||
          !value ||
          typeof value !== 'object' ||
          typeof (value as ProjectFilterDoc).signature !== 'string' ||
          typeof (value as ProjectFilterDoc).description !== 'string'
        ) {
          return [];
        }

        const { signature, description } = value as ProjectFilterDoc;

        return [[name, { signature, description }]];
      }),
    );
  } catch {
    return {};
  }
}

/** For validation only; the host still registers the implementations. */
export function validationFilters(names: readonly string[]): Filters {
  return Object.fromEntries(
    names.map((name) => [
      name,
      () => {
        throw new Error(
          `No runtime implementation for project filter "${name}"`,
        );
      },
    ]),
  );
}
