/** The parts of janja.json that describe the data templates receive. */

export interface TypesConfig {
  /** TypeScript module declaring the data, relative to janja.json */
  types: string | null;
  /** Template path pattern to type expression; `*` is what matched */
  contexts: [pattern: string, type: string][];
  /** Exported type declaring the project filters */
  filterTypes: string | null;
  /** Default-language translation files; the first one with a key wins */
  locales: string[];
  /**
   * Cross-template roots declared as `"imports": { namespace: "../root" }`.
   * Values are the raw paths from `janja.json`, resolved against its directory.
   */
  imports: [namespace: string, target: string][];
}

export function parseTypesConfig(json: string): TypesConfig {
  let config: Record<string, unknown> = {};

  try {
    config = (JSON.parse(json) as Record<string, unknown> | null) ?? {};
  } catch {
    // Being edited
  }

  const string = (value: unknown) =>
    typeof value === 'string' && value ? value : null;
  const { contexts, locales, imports } = config;
  const namespacePattern = /^[a-z][a-z0-9_-]*$/;

  return {
    types: string(config.types),
    contexts:
      contexts && typeof contexts === 'object'
        ? Object.entries(contexts).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          )
        : [],
    filterTypes: string(config.filter_types),
    locales: Array.isArray(locales)
      ? locales.filter((file): file is string => typeof file === 'string')
      : [],
    imports:
      imports && typeof imports === 'object' && !Array.isArray(imports)
        ? Object.entries(imports).filter(
            (entry): entry is [string, string] =>
              namespacePattern.test(entry[0]) &&
              typeof entry[1] === 'string' &&
              (entry[1] as string).trim().length > 0,
          )
        : [],
  };
}

/** The type for a template path such as `sections/header`. */
export function contextType(
  contexts: TypesConfig['contexts'],
  path: string,
): string | null {
  for (const [pattern, type] of contexts) {
    const [before, after] = pattern.split('*');

    if (after === undefined) {
      if (pattern === path) {
        return type;
      }
    } else if (
      path.length >= before.length + after.length &&
      path.startsWith(before) &&
      path.endsWith(after)
    ) {
      return type.replaceAll(
        '*',
        path.slice(before.length, path.length - after.length),
      );
    }
  }

  return null;
}
