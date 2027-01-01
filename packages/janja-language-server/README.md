# janja-language-server

A
[Language Server Protocol](https://microsoft.github.io/language-server-protocol/)
server for [Janja](https://github.com/vvenv/janja) templates, for any editor
that speaks LSP.

- **Diagnostics** as you type: the syntax errors rendering would report, plus
  warnings for unknown filters
- **Completions** for directives (with snippets), built-in filters after `|`,
  and expression keywords
- **Types** of the data templates read, when the project declares them: hover,
  completions, Go to Definition and errors, across includes
- **Translation keys**: Go to Definition opens the entry of the default language
- **Hover** signatures and documentation for directives, built-in filters, and
  project filters declared in `janja.json`
- **Formatting** of whole documents: normalises the spacing inside tags,
  reindents HTML and wraps long opening-tag attributes (default width 80;
  clients can pass `printWidth` in the `textDocument/formatting` options, `0`
  disables wrapping), and never touches the text between tags

```bash
npm install -g janja-language-server
```

The server is started by the editor, with the transport on the command line:
`janja-language-server --stdio` (also `--node-ipc` and `--socket=<port>`).

## Editor setup

**Neovim** (0.11+):

```lua
vim.filetype.add({ extension = { janja = 'janja' } })
vim.lsp.config('janja', {
  cmd = { 'janja-language-server', '--stdio' },
  filetypes = { 'janja' },
})
vim.lsp.enable('janja')
```

**Helix** (`languages.toml`):

```toml
[language-server.janja]
command = "janja-language-server"
args = ["--stdio"]

[[language]]
name = "janja"
scope = "text.html.janja"
file-types = ["janja"]
language-servers = ["janja"]
```

**VS Code**: use the [Janja extension](../vscode-janja), which provides the same
features together with syntax highlighting.

## Data types

Point `janja.json` at a TypeScript module that declares what the application
renders templates with, and data is hovered, completed, followed to its
declaration and checked like in TypeScript:

```json
{
  "types": "../src/context.ts",
  "contexts": {
    "pages/*": "PageContext<'*'>",
    "sections/*": "SectionContext<'*'>",
    "snippets/*": "Globals"
  },
  "filters": ["image_width", "t"],
  "filter_types": "ThemeFilters",
  "locales": ["locales/en.default.json"]
}
```

- `types`: the module, relative to `janja.json`. Its nearest `tsconfig.json`
  applies, and `typescript` (5 or 6) is loaded from the project.
- `contexts`: the type of the data for each template path, written with types the
  module exports. The first matching pattern wins; `*` in the type is replaced
  with what it matched.
- `filter_types`: an exported interface with a method for each project filter; the
  first parameter is the piped value.
- `locales`: translation files of the default language, for keys piped into a
  filter named `t`, such as `{{= "general.menu" | t }}`. Go to Definition opens the
  entry, hover lists the languages next to the file, and unknown keys are errors.
  The first file with a key wins. This works without `types`, too.

An include is checked against what the included template expects. For a dynamic
path such as `{{ include "sections/" + section.type with section }}`, that is
every template the path can lead to. A snippet declares what its includes have to
pass, besides the data of its context, in a comment at its start:

```janja
{{#
@param {Product} product - Shown on the card
@param {boolean} [eager]
#}}
```

## Project filter hover documentation

Without `filter_types`, declare host filters in the theme-root `janja.json` and add
`filter_docs` entries to show their signatures and descriptions on hover:

```json
{
  "filters": ["image_width"],
  "filter_docs": {
    "image_width": {
      "signature": "(source: unknown, width: number): unknown",
      "description": "Generates an image URL at the requested width."
    }
  }
}
```

Built-in filter signatures and descriptions are included by the language server.

## Programmatic use

```js
import { createConnection } from 'vscode-languageserver/node.js';
import { startServer } from 'janja-language-server';

startServer(createConnection(process.stdin, process.stdout));
```

The editor-independent functions behind the server are exported from
`janja-language-server/service`: `getDiagnostics`, `getCompletions`, `getHover`
and `formatDocument` for the text alone, and `TemplateService` for what the
project declares.
