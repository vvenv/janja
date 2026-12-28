import { readFile } from 'fs/promises';
import { dirname, join, resolve, sep } from 'path';
import { PROJECT_CONFIG } from 'janja';

const NAMESPACE_PATTERN = /^[a-z][a-z0-9_-]*$/;

/**
 * Reads the `imports` map of the nearest `janja.json` at or above `startDir`.
 * Mirrors the language server / storefront convention:
 *
 * ```json
 * { "imports": { "shared": "../shared" } }
 * ```
 *
 * Returns an empty map when no manifest declares imports.
 */
export async function loadImports(
  startDir: string,
): Promise<Map<string, string>> {
  let dir = resolve(startDir);

  while (true) {
    try {
      const raw = await readFile(join(dir, PROJECT_CONFIG), 'utf8');
      const config = JSON.parse(raw) as { imports?: unknown };
      const imports = new Map<string, string>();

      if (
        config.imports &&
        typeof config.imports === 'object' &&
        !Array.isArray(config.imports)
      ) {
        for (const [namespace, target] of Object.entries(config.imports)) {
          if (
            NAMESPACE_PATTERN.test(namespace) &&
            typeof target === 'string' &&
            target.trim()
          ) {
            imports.set(namespace, resolve(dir, target));
          }
        }
      }

      return imports;
    } catch (error) {
      if ((error as { code?: string }).code !== 'ENOENT') {
        // A malformed manifest is treated like one without usable imports;
        // validation itself reports JSON problems elsewhere.
        if (error instanceof SyntaxError) {
          return new Map();
        }

        throw error;
      }
    }

    const parent = dirname(dir);

    if (parent === dir) {
      return new Map();
    }

    dir = parent;
  }
}

/**
 * Resolves an include name against a root and its declared import roots.
 * Returns the candidate base path (without extension) or `null` when the
 * namespace is undeclared or the path escapes its declared root.
 */
export function resolveImportPath(
  root: string,
  name: string,
  imports: Map<string, string>,
): string | null {
  if (!name || name.includes('\0')) {
    return null;
  }

  const colon = name.indexOf(':');

  if (colon === -1) {
    return safeInside(resolve(root), name);
  }

  const namespace = name.slice(0, colon);
  const relative = name.slice(colon + 1);

  if (!NAMESPACE_PATTERN.test(namespace) || !relative) {
    return null;
  }

  const importRoot = imports.get(namespace);

  if (!importRoot) {
    return null;
  }

  return safeInside(importRoot, relative);
}

/** Joins `relative` onto `root` and rejects `..` escapes. */
function safeInside(root: string, relative: string): string | null {
  if (relative.includes('..')) {
    return null;
  }

  const base = resolve(root, relative);

  if (base !== root && !base.startsWith(`${root}${sep}`)) {
    return null;
  }

  return base;
}
