import type { Filters } from './types';

export const PROJECT_CONFIG = 'janja.json';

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
