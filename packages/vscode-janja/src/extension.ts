import { join } from 'node:path';
import {
  formatDocument,
  getCompletions,
  getDefinition,
  getDiagnostics,
  getHover,
  parseProjectFilterDocs,
  parseProjectFilters,
  PROJECT_CONFIG,
  TemplateService,
} from 'janja-language-server/service';
import * as vscode from 'vscode';

const kinds = {
  directive: vscode.CompletionItemKind.Keyword,
  keyword: vscode.CompletionItemKind.Operator,
  filter: vscode.CompletionItemKind.Function,
  variable: vscode.CompletionItemKind.Variable,
  property: vscode.CompletionItemKind.Field,
  value: vscode.CompletionItemKind.Value,
  file: vscode.CompletionItemKind.File,
};

/** The marker file that designates the root of a Janja theme. */
const ROOT_MARKER = PROJECT_CONFIG;

/**
 * Walk up from `start` (a file URI) until a directory containing
 * `janja.json` is found, so include paths resolve against the theme root
 * instead of the current file's directory. Returns `null` when no marker
 * exists before the filesystem root.
 */
async function findThemeRoot(start: vscode.Uri): Promise<vscode.Uri | null> {
  let dir = vscode.Uri.joinPath(start, '..');

  while (true) {
    try {
      await vscode.workspace.fs.stat(vscode.Uri.joinPath(dir, ROOT_MARKER));

      return dir;
    } catch {
      // No marker here, keep walking up.
    }

    const parent = vscode.Uri.joinPath(dir, '..');

    if (parent.path === dir.path) {
      return null;
    }

    dir = parent;
  }
}

async function getProjectConfig(uri: vscode.Uri): Promise<string> {
  const root = await findThemeRoot(uri);

  if (!root) {
    return '';
  }

  try {
    const json = await vscode.workspace.fs.readFile(
      vscode.Uri.joinPath(root, ROOT_MARKER),
    );

    return new TextDecoder().decode(json);
  } catch {
    return '';
  }
}

async function getProjectFilters(uri: vscode.Uri): Promise<string[]> {
  return parseProjectFilters(await getProjectConfig(uri));
}

async function getProjectFilterDocs(uri: vscode.Uri) {
  return parseProjectFilterDocs(await getProjectConfig(uri));
}

export function activate(context: vscode.ExtensionContext) {
  const diagnostics = vscode.languages.createDiagnosticCollection('janja');
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  // What the project knows about the data of its templates
  const templates = new TemplateService({
    readOpenFile: (file) =>
      vscode.workspace.textDocuments
        .find(({ uri }) => uri.scheme === 'file' && uri.fsPath === file)
        ?.getText(),
    typescriptFallback: join(
      vscode.env.appRoot,
      'extensions/node_modules/typescript',
    ),
  });
  const rangeOf = (
    document: vscode.TextDocument,
    { start, end }: { start: number; end: number },
  ) => new vscode.Range(document.positionAt(start), document.positionAt(end));

  const check = async (document: vscode.TextDocument) => {
    if (document.languageId !== 'janja') {
      return;
    }

    const { version } = document;
    const found = await getDiagnostics(
      document.getText(),
      await getProjectFilters(document.uri),
    );

    // The document may have changed while it was being checked
    if (document.version !== version) {
      return;
    }

    const problems = found.map(
      ({ severity, message, line, column, length }) => {
        const diagnostic = new vscode.Diagnostic(
          new vscode.Range(line, column, line, column + length),
          message,
          severity === 'error'
            ? vscode.DiagnosticSeverity.Error
            : vscode.DiagnosticSeverity.Warning,
        );

        diagnostic.source = 'janja';

        return diagnostic;
      },
    );

    // Around a syntax error the template may be read differently than meant
    if (
      document.uri.scheme === 'file' &&
      !found.some(({ severity }) => severity === 'error')
    ) {
      for (const { message, ...span } of templates.getDiagnostics(
        document.uri.fsPath,
        document.getText(),
      )) {
        const diagnostic = new vscode.Diagnostic(
          rangeOf(document, span),
          message,
          vscode.DiagnosticSeverity.Error,
        );

        diagnostic.source = 'janja';
        problems.push(diagnostic);
      }
    }

    diagnostics.set(document.uri, problems);
  };

  // Checked shortly after the last keystroke rather than on each one
  const schedule = (document: vscode.TextDocument) => {
    const key = document.uri.toString();

    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => void check(document), 200),
    );
  };

  const recheck = () => {
    templates.refresh();
    vscode.workspace.textDocuments.forEach((document) => void check(document));
  };
  const configWatcher =
    vscode.workspace.createFileSystemWatcher('**/janja.json');

  recheck();

  context.subscriptions.push(
    diagnostics,
    configWatcher,
    configWatcher.onDidCreate(recheck),
    configWatcher.onDidChange(recheck),
    configWatcher.onDidDelete(recheck),
    vscode.workspace.onDidOpenTextDocument((document) => void check(document)),
    vscode.workspace.onDidChangeTextDocument(({ document }) =>
      schedule(document),
    ),
    // Templates depend on each other, on the types and on the translations
    vscode.workspace.onDidSaveTextDocument(({ fileName }) => {
      if (/\.(?:janja|html|json|[cm]?tsx?)$/.test(fileName)) {
        recheck();
      }
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      templates.close(document.uri.fsPath);
      clearTimeout(timers.get(document.uri.toString()));
      diagnostics.delete(document.uri);
    }),
    vscode.languages.registerCompletionItemProvider(
      'janja',
      {
        async provideCompletionItems(document, position) {
          const data =
            document.uri.scheme === 'file'
              ? templates.getCompletions(
                  document.uri.fsPath,
                  document.getText(),
                  document.offsetAt(position),
                )
              : [];
          const items = data.map(
            ({ label, kind, detail, documentation, range }) => {
              const item = new vscode.CompletionItem(label, kinds[kind]);

              item.detail = detail;
              item.sortText = `0${label}`;

              if (documentation) {
                item.documentation = new vscode.MarkdownString(documentation);
              }

              if (range) {
                item.range = rangeOf(document, {
                  start: range[0],
                  end: range[1],
                });
              }

              return item;
            },
          );

          // Inside a string there is nothing of the language to complete
          if (data[0]?.range) {
            return items;
          }

          const language = getCompletions(
            document.getText(),
            document.offsetAt(position),
            await getProjectFilters(document.uri),
          ).map(({ label, kind, detail, snippet }) => {
            const item = new vscode.CompletionItem(label, kinds[kind]);

            item.detail = detail;

            if (snippet) {
              item.insertText = new vscode.SnippetString(snippet);
            }

            return item;
          });

          return [...items, ...language];
        },
      },
      '|',
      ' ',
      '{',
      '.',
      '"',
      "'",
    ),
    vscode.languages.registerHoverProvider('janja', {
      async provideHover(document, position) {
        const text = document.getText();
        const offset = document.offsetAt(position);
        const hover =
          (document.uri.scheme === 'file'
            ? templates.getHover(document.uri.fsPath, text, offset)
            : null) ??
          getHover(text, offset, await getProjectFilterDocs(document.uri));

        return (
          hover &&
          new vscode.Hover(
            new vscode.MarkdownString(hover.contents),
            rangeOf(document, hover),
          )
        );
      },
    }),
    vscode.languages.registerDocumentFormattingEditProvider('janja', {
      provideDocumentFormattingEdits(document) {
        const printWidth = vscode.workspace
          .getConfiguration('janja', document.uri)
          .get<number>('format.printWidth', 80);
        const formatted = formatDocument(document.getText(), { printWidth });

        return formatted === null
          ? []
          : [
              vscode.TextEdit.replace(
                new vscode.Range(
                  document.positionAt(0),
                  document.positionAt(document.getText().length),
                ),
                formatted,
              ),
            ];
      },
    }),
    vscode.languages.registerDefinitionProvider('janja', {
      async provideDefinition(
        document,
        position,
      ): Promise<vscode.Definition | vscode.LocationLink[] | null> {
        const found =
          document.uri.scheme === 'file'
            ? templates.getDefinition(
                document.uri.fsPath,
                document.getText(),
                document.offsetAt(position),
              )
            : null;

        if (found) {
          return found.targets.map(({ file, start, end }) => ({
            originSelectionRange: rangeOf(document, found),
            targetUri: vscode.Uri.file(file),
            targetRange: new vscode.Range(
              start.line,
              start.character,
              end.line,
              end.character,
            ),
          }));
        }

        const def = getDefinition(
          document.getText(),
          document.offsetAt(position),
        );

        if (!def) {
          return null;
        }

        // Include paths are theme-root-relative: walk up from the document
        // to the nearest janja.json. Without a marker, fall back to the
        // document's own directory.
        const root =
          (await findThemeRoot(document.uri)) ??
          vscode.Uri.joinPath(document.uri, '..');

        let target = vscode.Uri.joinPath(root, def.path);

        if (!/\.[^/]+$/.test(target.path)) {
          const withExtension = target.with({ path: `${target.path}.janja` });

          try {
            await vscode.workspace.fs.stat(withExtension);
            target = withExtension;
          } catch {
            // Keep the extensionless target when it does not exist with .janja.
          }
        }

        return new vscode.Location(target, new vscode.Position(0, 0));
      },
    }),
  );
}

export function deactivate() {}
