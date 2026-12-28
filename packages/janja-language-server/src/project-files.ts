import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { parseProjectFilters, PROJECT_CONFIG } from 'janja';
import { parseTemplateParams } from './template-params.js';
import type { Root, TemplateServiceOptions } from './template-service-types.js';
import { contextType, parseTypesConfig } from './types-config.js';
import type { TemplateContext } from './virtual-code-types.js';

const EXTENSIONS = ['.janja', '.html'];

const NAMESPACE_PATTERN = /^[a-z][a-z0-9_-]*$/;

export const unixPath = (path: string) => path.replaceAll('\\', '/');

export interface ResolvedTemplate {
  /** Absolute path to the template file (extension already appended). */
  file: string;
  /** Absolute root the path was resolved against. */
  root: string;
  /** Namespace used, or `null` for the project root itself. */
  namespace: string | null;
}

/**
 * Resolves an include name against the project root and its declared import
 * roots (`janja.json` `"imports"`). Returns `null` for an undeclared namespace,
 * an escape attempt or a missing template.
 */
function resolveTemplate(
  root: Root,
  name: string,
  exists: (file: string) => boolean,
): ResolvedTemplate | null {
  if (!name || name.includes('\0')) {
    return null;
  }

  const colon = name.indexOf(':');

  if (colon === -1) {
    const base = resolveInside(root.directory, name);
    const file = base && findTemplate(base, name, exists);

    return file ? { file, root: root.directory, namespace: null } : null;
  }

  const namespace = name.slice(0, colon);
  const relative = name.slice(colon + 1);

  if (!NAMESPACE_PATTERN.test(namespace) || !relative) {
    return null;
  }

  const declared = root.config.imports.find(
    ([alias]) => alias === namespace,
  )?.[1];

  if (!declared) {
    return null;
  }

  const importRoot = resolve(root.directory, declared);
  const base = resolveInside(importRoot, relative);
  const file = base && findTemplate(base, relative, exists);

  return file ? { file, root: importRoot, namespace } : null;
}

/** Joins `relative` onto `baseRoot` and rejects `..` escapes. */
function resolveInside(baseRoot: string, relative: string): string | null {
  if (relative.includes('..')) {
    return null;
  }

  const root = resolve(baseRoot);
  const base = resolve(root, relative);

  if (base !== root && !base.startsWith(`${root}${sep}`)) {
    return null;
  }

  return base;
}

function findTemplate(
  base: string,
  name: string,
  exists: (file: string) => boolean,
): string | null {
  const candidates = extname(name)
    ? [base]
    : EXTENSIONS.map((extension) => `${base}${extension}`);

  for (const file of candidates) {
    if (exists(file)) {
      return file;
    }
  }

  return null;
}

/** Files of the projects templates are in, as open editors have them. */
export class ProjectFiles {
  #readOpenFile: TemplateServiceOptions['readOpenFile'];

  #files = new Map<string, { stamp: number; text: string }>();

  #roots = new Map<string, { source: string; root: Root }>();

  constructor(readOpenFile: TemplateServiceOptions['readOpenFile']) {
    this.#readOpenFile = readOpenFile;
  }

  read(file: string): string | null {
    const open = this.#readOpenFile?.(file);

    if (open !== undefined) {
      return open;
    }

    try {
      const stamp = statSync(file).mtimeMs;

      let cached = this.#files.get(file);

      if (cached?.stamp !== stamp) {
        cached = { stamp, text: readFileSync(file, 'utf8') };
        this.#files.set(file, cached);
      }

      return cached.text;
    } catch {
      return null;
    }
  }

  root(file: string): Root | null {
    let directory = dirname(resolve(file));

    while (true) {
      const source = this.read(join(directory, PROJECT_CONFIG));

      if (source !== null) {
        let cached = this.#roots.get(directory);

        if (cached?.source !== source) {
          cached = {
            source,
            root: {
              directory,
              config: parseTypesConfig(source),
              filters: new Set(parseProjectFilters(source)),
            },
          };
          this.#roots.set(directory, cached);
        }

        return cached.root;
      }

      const parent = dirname(directory);

      if (parent === directory) {
        return null;
      }

      directory = parent;
    }
  }

  templateFile(root: Root, path: string): string | null {
    return this.resolveTemplate(root, path)?.file ?? null;
  }

  /** Namespace-aware counterpart of {@link templateFile}. */
  resolveTemplate(root: Root, path: string): ResolvedTemplate | null {
    return resolveTemplate(root, path, (file) => this.read(file) !== null);
  }

  /** Paths of all templates of a project, as an include names them. */
  templates(root: Root, directory = ''): string[] {
    return listDirectory(join(root.directory, directory), true).flatMap(
      (name) => {
        const path = directory ? `${directory}/${name}` : name;

        if (name.endsWith('/')) {
          return name === 'node_modules/' || name.startsWith('.')
            ? []
            : this.templates(root, path.slice(0, -1));
        }

        const extension = EXTENSIONS.find((end) => name.endsWith(end));

        return extension ? [path.slice(0, -extension.length)] : [];
      },
    );
  }

  /**
   * Templates reachable under an include `prefix`, including a declared
   * `namespace:` root. Bare prefixes list the active project only.
   */
  includeTemplates(root: Root, prefix: string): string[] {
    const colon = prefix.indexOf(':');

    if (colon === -1) {
      return this.templates(root).filter((name) => name.startsWith(prefix));
    }

    const namespace = prefix.slice(0, colon);
    const declared = root.config.imports.find(
      ([alias]) => alias === namespace,
    )?.[1];

    if (!NAMESPACE_PATTERN.test(namespace) || !declared) {
      return [];
    }

    const importRoot = resolve(root.directory, declared);

    // Listing the whole imported root and filtering by the full prefix handles
    // both directory prefixes (`ns:snippets/`) and partial names (`ns:sh`).
    return this.templates({ ...root, directory: importRoot })
      .map((name) => `${namespace}:${name}`)
      .filter((name) => name.startsWith(prefix));
  }

  context(root: Root, path: string, text: string): TemplateContext {
    return {
      type: contextType(root.config.contexts, path.replace(/\.\w+$/, '')),
      params: parseTemplateParams(text),
    };
  }
}

export function listDirectory(
  directory: string,
  markDirectories = false,
): string[] {
  try {
    return readdirSync(directory, { withFileTypes: true })
      .map((entry) =>
        markDirectories && entry.isDirectory() ? `${entry.name}/` : entry.name,
      )
      .sort();
  } catch {
    return [];
  }
}
