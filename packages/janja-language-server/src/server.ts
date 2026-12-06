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
};

/**
 * Serve the Language Server Protocol on a connection: diagnostics as
 * documents change, completions, hover and whole-document formatting.
 */
export function startServer(connection: Connection) {
  const documents = new TextDocuments(TextDocument);

  connection.onInitialize(() => ({
    capabilities: {
      textDocumentSync: TextDocumentSyncKind.Incremental,
      completionProvider: { triggerCharacters: ['|', ' ', '{'] },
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

    await connection.sendDiagnostics({
      uri: document.uri,
      version,
      diagnostics,
    });
  };

  documents.onDidChangeContent(({ document }) => void validate(document));

  documents.onDidClose(({ document }) => {
    void connection.sendDiagnostics({ uri: document.uri, diagnostics: [] });
  });

  connection.onCompletion(
    async ({ textDocument, position }): Promise<CompletionItem[]> => {
      const document = documents.get(textDocument.uri);

      if (!document) {
        return [];
      }

      return getCompletions(
        document.getText(),
        document.offsetAt(position),
        await getProjectFilters(document.uri),
      ).map(({ label, kind, detail, snippet }) => ({
        label,
        kind: completionKinds[kind],
        detail,
        ...(snippet
          ? { insertText: snippet, insertTextFormat: InsertTextFormat.Snippet }
          : {}),
      }));
    },
  );

  connection.onHover(async ({ textDocument, position }) => {
    const document = documents.get(textDocument.uri);
    const hover =
      document &&
      getHover(
        document.getText(),
        document.offsetAt(position),
        await getProjectFilterDocs(document.uri),
      );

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

  connection.onDocumentFormatting(({ textDocument }) => {
    const document = documents.get(textDocument.uri);
    const formatted = document && formatDocument(document.getText());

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
