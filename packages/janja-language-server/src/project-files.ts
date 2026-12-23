import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { parseProjectFilters, PROJECT_CONFIG } from 'janja';
import { parseTemplateParams } from './template-params.js';
import type { Root, TemplateServiceOptions } from './template-service-types.js';
import { contextType, parseTypesConfig } from './types-config.js';
import type { TemplateContext } from './virtual-code-types.js';

const EXTENSIONS = ['.janja', '.html'];

export const unixPath = (path: string) => path.replaceAll('\\', '/');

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
    const candidates = extname(path)
      ? [path]
      : EXTENSIONS.map((extension) => `${path}${extension}`);

    for (const candidate of candidates) {
      const file = resolve(root.directory, candidate);

      if (this.read(file) !== null) {
        return file;
      }
    }

    return null;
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
