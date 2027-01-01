import { access, readFile } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  parseProjectFilterDocs,
  parseProjectFilters,
  PROJECT_CONFIG,
} from 'janja';
import {
  type CompletionItem,
  CompletionItemKind,
  type Connection,
  type Diagnostic,
  DiagnosticSeverity,
  InsertTextFormat,
  MarkupKind,
  TextDocuments,
  TextDocumentSyncKind,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import {
  formatDocument,
  getCompletions,
  getDefinition,
  getDiagnostics,
  getHover,
  TemplateService,
} from './service.js';

export * from './service.js';

/** The marker file that designates the root of a Janja theme. */
export const ROOT_MARKER = PROJECT_CONFIG;

/**
 * Walk up from `fileUri` (a `file://` URI) until a directory containing
 * `janja.json` is found. Returns that directory as a URI with a trailing
 * slash, or `null` if none is found before the filesystem root.
 */
export async function findThemeRoot(fileUri: string): Promise<string | null> {
  let dir: string;

  try {
    dir = dirname(fileURLToPath(fileUri));
  } catch {
    return null;
  }

  while (true) {
    try {
      await access(`${dir}/${ROOT_MARKER}`);

      return `${pathToFileURL(dir).toString()}/`;
    } catch {
      // not here, go up
    }

    const parent = dirname(dir);

    if (parent === dir) {
      // reached the filesystem root without finding the marker
      return null;
    }

    dir = parent;
  }
}

async function getProjectConfig(uri: string): Promise<string> {
  const root = await findThemeRoot(uri);

  if (!root) {
    return '';
  }

  try {
    return await readFile(new URL(ROOT_MARKER, root), 'utf8');
  } catch {
    return '';
  }
}

async function getProjectFilters(uri: string): Promise<string[]> {
  return parseProjectFilters(await getProjectConfig(uri));
}

async function getProjectFilterDocs(uri: string) {
  return parseProjectFilterDocs(await getProjectConfig(uri));
}

const completionKinds = {
  directive: CompletionItemKind.Keyword,
  keyword: CompletionItemKind.Operator,
  filter: CompletionItemKind.Function,
  variable: CompletionItemKind.Variable,
  property: CompletionItemKind.Field,
  value: CompletionItemKind.Value,
  file: CompletionItemKind.File,
};

function filePath(uri: string): string | null {
  try {
    return fileURLToPath(uri);
  } catch {
    // Not on disk
    return null;
  }
}

/**
 * Serve the Language Server Protocol on a connection: diagnostics as
 * documents change, completions, hover and whole-document formatting.
 */
export function startServer(connection: Connection) {
  const documents = new TextDocuments(TextDocument);
  const templates = new TemplateService({
    readOpenFile: (file) =>
      documents.get(pathToFileURL(file).toString())?.getText(),
  });

  connection.onInitialize(() => ({
    capabilities: {
      textDocumentSync: {
        openClose: true,
        change: TextDocumentSyncKind.Incremental,
        save: true,
      },
      completionProvider: { triggerCharacters: ['|', ' ', '{', '.', '"', "'"] },
      hoverProvider: true,
      documentFormattingProvider: true,
      definitionProvider: true,
    },
    serverInfo: { name: 'janja-language-server' },
  }));

  const validate = async (document: TextDocument) => {
    const { version } = document;
    const found = await getDiagnostics(
      document.getText(),
      await getProjectFilters(document.uri),
    );

    // The document may have changed, or been closed, while it was checked
    if (documents.get(document.uri)?.version !== version) {
      return;
    }

    const diagnostics: Diagnostic[] = found.map(
      ({ severity, message, line, column, length }) => ({
        severity:
          severity === 'error'
            ? DiagnosticSeverity.Error
            : DiagnosticSeverity.Warning,
        range: {
          start: { line, character: column },
          end: { line, character: column + length },
        },
        message,
        source: 'janja',
      }),
    );

    const file = filePath(document.uri);

    // Around a syntax error the template may be read differently than meant
    if (file && !found.some(({ severity }) => severity === 'error')) {
      diagnostics.push(
        ...templates
          .getDiagnostics(file, document.getText())
          .map(({ message, start, end }) => ({
            severity: DiagnosticSeverity.Error,
            range: {
              start: document.positionAt(start),
              end: document.positionAt(end),
            },
            message,
            source: 'janja',
          })),
      );
    }

    await connection.sendDiagnostics({
      uri: document.uri,
      version,
      diagnostics,
    });
  };

  documents.onDidChangeContent(({ document }) => void validate(document));

  // Other templates may include, or be included by, the saved one
  documents.onDidSave(() => {
    templates.refresh();
    documents.all().forEach((document) => void validate(document));
  });

  documents.onDidClose(({ document }) => {
    const file = filePath(document.uri);

    if (file) {
      templates.close(file);
    }

    void connection.sendDiagnostics({ uri: document.uri, diagnostics: [] });
  });

  connection.onCompletion(
    async ({ textDocument, position }): Promise<CompletionItem[]> => {
      const document = documents.get(textDocument.uri);

      if (!document) {
        return [];
      }

      const file = filePath(document.uri);
      const data = file
        ? templates.getCompletions(
            file,
            document.getText(),
            document.offsetAt(position),
          )
        : [];

      if (data[0]?.range) {
        return data.map(({ label, kind, detail, range }) => ({
          label,
          kind: completionKinds[kind],
          detail,
          textEdit: {
            newText: label,
            range: {
              start: document.positionAt(range![0]),
              end: document.positionAt(range![1]),
            },
          },
        }));
      }

      const items = data.map(
        ({ label, kind, detail, documentation }): CompletionItem => ({
          label,
          kind: completionKinds[kind],
          detail,
          ...(documentation
            ? {
                documentation: {
                  kind: MarkupKind.Markdown,
                  value: documentation,
                },
              }
            : {}),
        }),
      );
      const language = getCompletions(
        document.getText(),
        document.offsetAt(position),
        await getProjectFilters(document.uri),
      ).map(({ label, kind, detail, snippet }): CompletionItem => ({
        label,
        kind: completionKinds[kind],
        detail,
        ...(snippet
          ? { insertText: snippet, insertTextFormat: InsertTextFormat.Snippet }
          : {}),
      }));

      return [...items, ...language];
    },
  );

  connection.onHover(async ({ textDocument, position }) => {
    const document = documents.get(textDocument.uri);
    const file = document && filePath(document.uri);
    const hover =
      document &&
      ((file &&
        templates.getHover(
          file,
          document.getText(),
          document.offsetAt(position),
        )) ||
        getHover(
          document.getText(),
          document.offsetAt(position),
          await getProjectFilterDocs(document.uri),
        ));

    if (!hover) {
      return null;
    }

    return {
      contents: { kind: MarkupKind.Markdown, value: hover.contents },
      range: {
        start: document.positionAt(hover.start),
        end: document.positionAt(hover.end),
      },
    };
  });

  connection.onDocumentFormatting(({ textDocument, options }) => {
    const document = documents.get(textDocument.uri);
    const printWidth =
      typeof options.printWidth === 'number' ? options.printWidth : undefined;
    const formatted =
      document && formatDocument(document.getText(), { printWidth });

    if (!formatted) {
      return [];
    }

    return [
      {
        range: {
          start: { line: 0, character: 0 },
          end: document.positionAt(document.getText().length),
        },
        newText: formatted,
      },
    ];
  });

  connection.onDefinition(async ({ textDocument, position }) => {
    const document = documents.get(textDocument.uri);

    if (!document) {
      return null;
    }

    const file = filePath(document.uri);
    const found =
      file &&
      templates.getDefinition(
        file,
        document.getText(),
        document.offsetAt(position),
      );

    if (found) {
      const locations = found.targets.map((target) => ({
        uri: pathToFileURL(target.file).toString(),
        range: { start: target.start, end: target.end },
      }));

      return locations.length === 1 ? locations[0] : locations;
    }

    const def = getDefinition(document.getText(), document.offsetAt(position));

    if (!def) {
      return null;
    }

    // Walk up from the document to the nearest janja.json; fall back to the
    // document's own directory when no marker is found.
    const themeRoot =
      (await findThemeRoot(textDocument.uri)) ??
      new URL('.', textDocument.uri).toString();

    let targetUri: string;

    try {
      targetUri = new URL(def.path, themeRoot).toString();
    } catch {
      return null;
    }

    if (!extname(new URL(targetUri).pathname)) {
      const janjaUri = `${targetUri}.janja`;

      try {
        await access(fileURLToPath(janjaUri));
        targetUri = janjaUri;
      } catch {
        // Keep the extensionless target when it does not exist with .janja.
      }
    }

    return {
      uri: targetUri,
      range: {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 0 },
      },
    };
  });

  documents.listen(connection);
  connection.listen();
}
