import { basename, dirname, join, resolve } from 'node:path';
import { filters as builtinFilters, PROJECT_CONFIG } from 'janja';
import { type LocaleEntry, parseLocaleEntries } from './locales.js';
import { listDirectory, ProjectFiles, unixPath } from './project-files.js';
import { location, spanAt } from './spans.js';
import type {
  Root,
  TemplateCompletion,
  TemplateDefinition,
  TemplateDiagnostic,
  TemplateHover,
  TemplateServiceOptions,
  TypedTemplate,
} from './template-service-types.js';
import { loadTypeScript, TypeProgram } from './type-program.js';
import type { StringSpan } from './virtual-code-types.js';
import { generateVirtualCode } from './virtual-code.js';

export type {
  TemplateCompletion,
  TemplateDefinition,
  TemplateDiagnostic,
  TemplateHover,
  TemplateLocation,
  TemplateServiceOptions,
} from './template-service-types.js';

const CURSOR = '__cursor__';

/**
 * What the editor features know about a template from the project it is in:
 * the types of its data and its translations, configured in janja.json.
 */
export class TemplateService {
  #typescriptFallback: string | undefined;

  #programs = new Map<string, TypeProgram>();

  #files: ProjectFiles;

  #locales = new Map<
    string,
    { text: string; entries: Map<string, LocaleEntry> }
  >();

  constructor(options: TemplateServiceOptions = {}) {
    this.#files = new ProjectFiles(options.readOpenFile);
    this.#typescriptFallback = options.typescriptFallback;
  }

  /**
   * Load the templates about to be checked at once, which is much faster
   * than having the program grow by one with every call.
   */
  prepare(files: readonly string[]) {
    for (const file of files) {
      const text = this.#files.read(file);

      if (text !== null) {
        this.#typed(file, text);
      }
    }
  }

  /** Look at the files on disk again now rather than within a second. */
  refresh() {
    for (const program of this.#programs.values()) {
      program.refresh();
    }
  }

  /** Forget a template that is no longer open. */
  close(file: string) {
    for (const program of this.#programs.values()) {
      program.remove(file);
    }
  }

  /**
   * Why the types of a template are not checked although its project declares
   * them, or `null` when they are.
   */
  typesUnavailable(file: string): string | null {
    const root = this.#files.root(file);

    if (!root?.config.types) {
      return null;
    }

    const types = resolve(root.directory, root.config.types);

    if (this.#files.read(types) === null) {
      return `Cannot read "${root.config.types}" declared in ${PROJECT_CONFIG}`;
    }

    return this.#program(root)
      ? null
      : 'Data types are not checked: install "typescript" (5 or 6) in the project';
  }

  getDiagnostics(
    file: string,
    text = this.#files.read(file),
  ): TemplateDiagnostic[] {
    const root = this.#files.root(file);

    if (!root || text === null) {
      return [];
    }

    const typed = this.#typed(file, text);
    const { includes, localeKeys } = typed ?? generateVirtualCode(text, null);
    const diagnostics: TemplateDiagnostic[] = [];

    for (const { value, start, end } of includes) {
      if (!this.#files.resolveTemplate(root, value)) {
        diagnostics.push({
          message: `Template "${value}" not found`,
          start,
          end,
        });
      }
    }

    const catalogs = this.#catalogs(root);

    if (catalogs.length) {
      for (const { value, start, end } of localeKeys) {
        if (!catalogs.some(({ entries }) => entries.has(value))) {
          diagnostics.push({
            message: `Unknown translation key "${value}"`,
            start,
            end,
          });
        }
      }
    }

    if (typed) {
      // The translation files are the better source for these
      const covered = catalogs.length ? localeKeys : [];

      diagnostics.push(
        ...this.#program(root)!
          .diagnostics(typed)
          .filter(
            ({ start, end }) =>
              !covered.some((key) => key.start === start && key.end === end),
          ),
      );
    }

    const seen = new Set<string>();

    return diagnostics
      .filter(({ message, start }) => {
        const key = `${start}:${message}`;

        return !seen.has(key) && seen.add(key);
      })
      .sort((a, b) => a.start - b.start);
  }

  getHover(file: string, text: string, offset: number): TemplateHover | null {
    const root = this.#files.root(file);

    if (!root) {
      return null;
    }

    const typed = this.#typed(file, text);
    const { localeKeys } = typed ?? generateVirtualCode(text, null);
    const key = spanAt(localeKeys, offset);

    if (key) {
      const contents = this.#translations(root, key.value);

      return contents ? { contents, start: key.start, end: key.end } : null;
    }

    return typed && this.#program(root)!.hover(typed, offset);
  }

  getDefinition(
    file: string,
    text: string,
    offset: number,
  ): TemplateDefinition | null {
    const root = this.#files.root(file);

    if (!root) {
      return null;
    }

    const typed = this.#typed(file, text);
    const { includes, localeKeys } = typed ?? generateVirtualCode(text, null);
    const key = spanAt(localeKeys, offset);

    if (key) {
      for (const catalog of this.#catalogs(root)) {
        const entry = catalog.entries.get(key.value);

        if (entry) {
          return {
            start: key.start,
            end: key.end,
            targets: [
              location(catalog.file, catalog.text, entry.start, entry.end),
            ],
          };
        }
      }

      return null;
    }

    const include = spanAt(includes, offset);

    if (include) {
      const resolved = this.#files.resolveTemplate(root, include.value);

      return resolved
        ? {
            start: include.start,
            end: include.end,
            targets: [location(resolved.file, '', 0, 0)],
          }
        : null;
    }

    return typed && this.#program(root)!.definition(typed, offset);
  }

  getCompletions(
    file: string,
    text: string,
    offset: number,
  ): TemplateCompletion[] {
    const root = this.#files.root(file);
    const open = text.lastIndexOf('{{', offset - 1);
    const inside = text.slice(open + 2, offset);

    if (!root || open === -1 || /^#|\}\}/.test(inside)) {
      return [];
    }

    // Inside a string: whatever that string can be
    const { includes, localeKeys } = generateVirtualCode(text, null);
    const within = ({ start, end }: StringSpan) =>
      start < offset && offset < end;

    const key = localeKeys.find(within);
    const include = includes.find(within);

    if (key) {
      const labels = new Map<string, TemplateCompletion>();

      for (const { entries } of this.#catalogs(root)) {
        for (const [label, { value }] of entries) {
          if (!labels.has(label)) {
            labels.set(label, {
              label,
              kind: 'value',
              detail: value,
              range: [key.start + 1, key.end - 1],
            });
          }
        }
      }

      return [...labels.values()];
    }

    if (include) {
      return this.#files.includeTemplates(root, include.value).map((label) => ({
        label,
        kind: 'file' as const,
        range: [include.start + 1, include.end - 1] as [number, number],
      }));
    }

    if (!/^[^"']*(?:(["'])(?:(?!\1)[^])*\1[^"']*)*$/.test(inside)) {
      const typed = this.#typed(file, text);

      return typed ? this.#program(root)!.literals(typed, offset) : [];
    }

    // A filter or a directive is named here, not data
    if (/\|\s*[\w$]*$/.test(inside) || /^-?\s*[\w$]*$/.test(inside)) {
      return [];
    }

    // Complete the expression with a name of its own, or it would not parse
    const start = offset - /[\w$]*$/.exec(inside)![0].length;
    const end = offset + /^[\w$]*/.exec(text.slice(offset))![0].length;
    const rest = text.slice(end);
    const close = rest.indexOf('}}');
    const next = rest.indexOf('{{');
    const closed = close !== -1 && (next === -1 || close < next);
    const typed = this.#typed(
      file,
      `${text.slice(0, start)}${CURSOR}${closed ? '' : ' }}'}${rest}`,
    );

    return typed ? this.#program(root)!.members(typed, start) : [];
  }

  #translations(root: Root, key: string): string | null {
    const values = new Map<string, string>();

    for (const { file, entries } of this.#catalogs(root)) {
      const languages = [
        basename(file),
        ...listDirectory(dirname(file)).filter(
          (name) =>
            name.endsWith('.json') &&
            !name.endsWith('.schema.json') &&
            name !== basename(file),
        ),
      ];

      for (const name of languages) {
        const [language] = name.split('.');
        const found =
          name === basename(file)
            ? entries
            : this.#catalog(join(dirname(file), name))?.entries;
        const value = found?.get(key)?.value;

        if (value !== undefined && !values.has(language)) {
          values.set(language, value);
        }
      }
    }

    if (!values.size) {
      return null;
    }

    const lines = [...values].map(
      ([language, value]) =>
        `- \`${language}\` ${value.replace(/[\\`*_<>[\]{}]/g, '\\$&').replace(/\s*\n\s*/g, ' ')}`,
    );

    return `**${key}**\n\n${lines.join('\n')}`;
  }

  #catalogs(root: Root) {
    return root.config.locales.flatMap((path) => {
      const catalog = this.#catalog(resolve(root.directory, path));

      return catalog ? [catalog] : [];
    });
  }

  #catalog(file: string) {
    const text = this.#files.read(file);

    if (text === null) {
      return null;
    }

    let cached = this.#locales.get(file);

    if (cached?.text !== text) {
      cached = { text, entries: parseLocaleEntries(text) };
      this.#locales.set(file, cached);
    }

    return { file, ...cached };
  }

  #program(root: Root): TypeProgram | null {
    if (!root.config.types) {
      return null;
    }

    const types = unixPath(resolve(root.directory, root.config.types));

    let program = this.#programs.get(types);

    if (!program) {
      const typescript =
        this.#files.read(types) === null
          ? null
          : loadTypeScript(types, this.#typescriptFallback);

      if (!typescript) {
        return null;
      }

      program = new TypeProgram(typescript, types);
      this.#programs.set(types, program);
    }

    return program;
  }

  #typed(file: string, text: string): TypedTemplate | null {
    const root = this.#files.root(file);
    const program = root && this.#program(root);

    if (!program) {
      return null;
    }

    const path = unixPath(
      resolve(file)
        .slice(root.directory.length)
        .replace(/^[\\/]/, ''),
    );

    return program.update(file, text, root, () =>
      generateVirtualCode(text, {
        typesModule: program.types,
        typeNames: program.typeNames(),
        filterTypes: root.config.filterTypes,
        projectFilters: new Set(
          [...root.filters].filter(
            (name) =>
              root.config.filterTypes || !Object.hasOwn(builtinFilters, name),
          ),
        ),
        context: this.#files.context(root, path, text),
        resolveInclude: (include) => {
          const resolved = this.#files.resolveTemplate(root, include);

          return resolved
            ? this.#files.context(
                { ...root, directory: resolved.root },
                resolved.namespace
                  ? include.slice(include.indexOf(':') + 1)
                  : include,
                this.#files.read(resolved.file) ?? '',
              )
            : null;
        },
        listIncludes: (prefix) => this.#files.includeTemplates(root, prefix),
      }),
    );
  }
}
