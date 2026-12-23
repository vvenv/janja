import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import type ts from 'typescript';
import { unixPath } from './project-files.js';
import { locate, location, nameAt } from './spans.js';
import type {
  Root,
  TemplateCompletion,
  TemplateDefinition,
  TemplateDiagnostic,
  TemplateHover,
  TemplateLocation,
  TypedTemplate,
} from './template-service-types.js';
import { describeProblem, readable } from './type-messages.js';
import { TYPE_PRELUDE } from './type-prelude.js';
import { TypePrinter } from './type-printer.js';
import type { VirtualCode } from './virtual-code-types.js';

/** Templates of the projects that share a types module, and that module. */
export class TypeProgram {
  #ts: typeof ts;

  #service: ts.LanguageService;

  #templates = new Map<string, TypedTemplate>();

  #stamps = new Map<string, string>();

  #stampedAt = 0;

  #names: { stamp: string; names: Set<string> } | null = null;

  #prelude: string;

  #version = 0;

  constructor(
    typescript: typeof ts,
    readonly types: string,
  ) {
    this.#ts = typescript;
    this.#prelude = `${dirname(types)}/__janja-prelude.d.ts`;

    const configFile = typescript.findConfigFile(
      dirname(types),
      typescript.sys.fileExists,
    );
    const { options } = configFile
      ? typescript.parseJsonConfigFileContent(
          typescript.readConfigFile(configFile, typescript.sys.readFile).config,
          // Only the options matter, not the files it includes
          { ...typescript.sys, readDirectory: () => [] },
          dirname(configFile),
        )
      : { options: {} as ts.CompilerOptions };
    const compilerOptions: ts.CompilerOptions = {
      ...options,
      noEmit: true,
      strict: true,
      skipLibCheck: true,
      allowImportingTsExtensions: true,
      noUnusedLocals: false,
      noUnusedParameters: false,
      composite: false,
      incremental: false,
      declaration: false,
    };
    const read = (file: string) =>
      file === this.#prelude
        ? TYPE_PRELUDE
        : (this.#templates.get(file)?.code ?? typescript.sys.readFile(file));

    this.#service = typescript.createLanguageService({
      getCompilationSettings: () => compilerOptions,
      getScriptFileNames: () => [
        this.#prelude,
        types,
        ...this.#templates.keys(),
      ],
      getScriptVersion: (file) =>
        this.#templates.get(file)?.version.toString() ?? this.#stamp(file),
      getScriptSnapshot: (file) => {
        const source = read(file);

        return source === undefined
          ? undefined
          : typescript.ScriptSnapshot.fromString(source);
      },
      getCurrentDirectory: () => dirname(configFile ?? types),
      getDefaultLibFileName: (settings) =>
        typescript.getDefaultLibFilePath(settings),
      fileExists: (file) =>
        this.#templates.has(file) || typescript.sys.fileExists(file),
      readFile: read,
      readDirectory: typescript.sys.readDirectory,
      directoryExists: typescript.sys.directoryExists,
      getDirectories: typescript.sys.getDirectories,
      realpath: typescript.sys.realpath,
    });
  }

  // Asked for every file on every request
  #stamp(file: string) {
    if (Date.now() - this.#stampedAt > 1000) {
      this.#stamps.clear();
      this.#stampedAt = Date.now();
    }

    let stamp = this.#stamps.get(file);

    if (stamp === undefined) {
      stamp = this.#ts.sys.getModifiedTime?.(file)?.getTime().toString() ?? '0';
      this.#stamps.set(file, stamp);
    }

    return stamp;
  }

  refresh() {
    this.#stampedAt = 0;
  }

  typeNames(): Set<string> {
    const stamp = this.#stamp(this.types);

    if (this.#names?.stamp !== stamp) {
      const program = this.#service.getProgram()!;
      const source = program.getSourceFile(this.types);
      const checker = program.getTypeChecker();
      const symbol = source && checker.getSymbolAtLocation(source);

      this.#names = {
        stamp,
        names: new Set(
          symbol
            ? checker.getExportsOfModule(symbol).map(({ name }) => name)
            : [],
        ),
      };
    }

    return this.#names.names;
  }

  update(
    file: string,
    text: string,
    root: Root,
    generate: () => VirtualCode,
  ): TypedTemplate {
    const name = `${unixPath(resolve(file))}.ts`;
    const current = this.#templates.get(name);
    const virtual = generate();
    const typed = {
      ...virtual,
      root,
      text,
      file: name,
      version:
        current?.code === virtual.code ? current.version : ++this.#version,
    };

    this.#templates.set(name, typed);

    return typed;
  }

  remove(file: string) {
    this.#templates.delete(`${unixPath(resolve(file))}.ts`);
  }

  diagnostics(typed: TypedTemplate): TemplateDiagnostic[] {
    const found = [
      ...this.#service.getSyntacticDiagnostics(typed.file),
      ...this.#service.getSemanticDiagnostics(typed.file),
    ];

    return found.flatMap((diagnostic) => {
      const { code, start = 0, length = 0 } = diagnostic;

      // Implicit any, and data that shares no property with optional ones
      if ((code >= 7000 && code < 8000) || code === 2559) {
        return [];
      }

      const mapping = locate(typed.mappings, start, start + length);

      return mapping
        ? [
            {
              message: describeProblem(this.#ts, diagnostic, mapping, typed),
              start: mapping.start,
              end: mapping.end,
            },
          ]
        : [];
    });
  }

  hover(typed: TypedTemplate, offset: number): TemplateHover | null {
    const mapping = nameAt(typed.mappings, offset);
    const node = mapping && this.#nodeAt(typed.file, mapping.genStart);

    if (!node || !this.#ts.isIdentifier(node)) {
      return null;
    }

    const program = this.#service.getProgram()!;
    const checker = program.getTypeChecker();
    const printer = new TypePrinter(this.#ts, program);
    const info = this.#service.getQuickInfoAtPosition(
      typed.file,
      mapping.genStart,
    );
    const { parent } = node;
    // An assigned variable has the type of what is assigned to it
    const assigned =
      this.#ts.isBinaryExpression(parent) && parent.left === node
        ? parent.right
        : node;
    const type = checker.getTypeAtLocation(assigned);
    const name = typed.text.slice(mapping.start, mapping.end);
    const isCall =
      this.#ts.isPropertyAccessExpression(parent) &&
      this.#ts.isCallExpression(parent.parent) &&
      parent.parent.expression === parent;
    const code = isCall
      ? readable(this.#ts.displayPartsToString(info?.displayParts)).replace(
          /^\(\w+\) (?:[\w$]+(?:<.*?>)?\.)?/,
          '',
        )
      : printer.describe(name, type, node);
    const documentation = printer.documentation(
      info?.documentation,
      info?.tags,
    );

    return {
      contents: `\`\`\`ts\n${code}\n\`\`\`${documentation && `\n\n${documentation}`}`,
      start: mapping.start,
      end: mapping.end,
    };
  }

  definition(typed: TypedTemplate, offset: number): TemplateDefinition | null {
    const mapping = nameAt(typed.mappings, offset);

    if (!mapping) {
      return null;
    }

    const targets = (
      this.#service.getDefinitionAtPosition(typed.file, mapping.genStart) ?? []
    ).flatMap(({ fileName, textSpan }): TemplateLocation[] => {
      const { length, start } = textSpan;
      const template = this.#templates.get(fileName);

      if (fileName === this.#prelude) {
        return [];
      }

      if (template) {
        const target = template.mappings.find(
          ({ genStart, kind }) =>
            genStart === start && (kind === 'declaration' || kind === 'name'),
        );

        return target
          ? [
              location(
                fileName.slice(0, -'.ts'.length),
                template.text,
                target.start,
                target.end,
              ),
            ]
          : [];
      }

      const source = this.#service.getProgram()!.getSourceFile(fileName);

      return source
        ? [location(fileName, source.text, start, start + length)]
        : [];
    });

    return targets.length
      ? { start: mapping.start, end: mapping.end, targets }
      : null;
  }

  /** Values a string literal can have where it is. */
  literals(typed: TypedTemplate, offset: number): TemplateCompletion[] {
    const mapping = nameAt(typed.mappings, offset);

    if (!mapping) {
      return [];
    }

    return (
      this.#service
        .getCompletionsAtPosition(typed.file, mapping.genStart + 1, {})
        ?.entries.filter(
          ({ kind }) => kind === this.#ts.ScriptElementKind.string,
        )
        .map(({ name }) => ({
          label: name,
          kind: 'value',
          range: [mapping.start + 1, mapping.end - 1],
        })) ?? []
    );
  }

  /** What can be written instead of the name at `offset`. */
  members(typed: TypedTemplate, offset: number): TemplateCompletion[] {
    const mapping = nameAt(typed.mappings, offset);
    const node = mapping && this.#nodeAt(typed.file, mapping.genStart);

    if (!node || !this.#ts.isPropertyAccessExpression(node.parent)) {
      return [];
    }

    const program = this.#service.getProgram()!;
    const checker = program.getTypeChecker();
    const printer = new TypePrinter(this.#ts, program);
    const type = checker.getNonNullableType(
      checker.getTypeAtLocation(node.parent.expression),
    );
    const kind = typed.locals.has(offset) ? 'variable' : 'property';
    const properties = checker
      .getPropertiesOfType(type)
      .filter(
        ({ name }) =>
          !name.startsWith('__') &&
          // Methods of strings and arrays are what filters are for
          (name === 'length' || !printer.isBuiltin(type)),
      )
      .map((symbol): TemplateCompletion => ({
        label: symbol.name,
        kind,
        detail: readable(
          checker.typeToString(checker.getTypeOfSymbolAtLocation(symbol, node)),
        ),
        documentation: printer.documentation(
          symbol.getDocumentationComment(checker),
          symbol.getJsDocTags(checker),
        ),
      }));
    const locals = [...(typed.locals.get(offset)?.keys() ?? [])].map(
      (label): TemplateCompletion => ({ label, kind: 'variable' }),
    );
    const names = new Set(locals.map(({ label }) => label));

    return [...locals, ...properties.filter(({ label }) => !names.has(label))];
  }

  #nodeAt(file: string, position: number): ts.Node | null {
    const visit = (node: ts.Node): ts.Node | null => {
      if (position < node.getStart() || position >= node.getEnd()) {
        return null;
      }

      return this.#ts.forEachChild(node, visit) ?? node;
    };
    const source = this.#service.getProgram()?.getSourceFile(file);

    return (source && this.#ts.forEachChild(source, visit)) ?? null;
  }
}

export function loadTypeScript(
  from: string,
  fallback?: string,
): typeof ts | null {
  for (const load of [
    () => createRequire(from)('typescript') as typeof ts,
    () => fallback && (createRequire(from)(fallback) as typeof ts),
  ]) {
    try {
      const typescript = load();

      if (
        typescript &&
        typeof typescript.createLanguageService === 'function'
      ) {
        return typescript;
      }
    } catch {
      // Not installed there
    }
  }

  return null;
}
