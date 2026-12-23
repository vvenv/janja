# Janja for VS Code

Language support for [Janja](https://github.com/vvenv/janja) templates (`.janja`
files).

- **Theme-aware language icon** for `.janja` with a transparent background (used
  when the active file-icon theme has no Janja-specific icon)
- **Syntax highlighting** for output tags, directives, comments and expressions,
  embedded in HTML
- **Diagnostics** as you type: the same syntax errors rendering would report,
  plus warnings for unknown filters
- **Completions** for directives (with snippets for block directives), built-in
  filters after `|`, and expression keywords
- **Hover** documentation for directives and built-in filters
- **Data types**, when the project declares them in `janja.json`: hover,
  completions, Go to Definition and errors for the data templates read, across
  includes
- **Translation keys**: Ctrl/Cmd+click on `"general.menu" | t` opens the entry of
  the default language, hover shows all languages
- **Formatting** (Format Document): normalises spacing inside tags and reindents
  HTML plus block directives (`if` / `for` / …); whitespace-sensitive elements
  (`pre`, `script`, …) and attribute values stay intact
- Bracket matching, auto-closing of `{{ }}`, block comments with `{{# #}}`, and
  indentation of block directives

To use it for `.html` files as well, add to your settings:

```json
{ "files.associations": { "*.html": "janja" } }
```

## Host-provided filters

If your application registers custom filters, declare their names in the nearest
`janja.json` (for example at your theme root):

```json
{ "filters": ["image_srcset", "image_width"] }
```

The editor and `janja check` use these names without loading application code.
You still need to register the implementations with your runtime renderer.
Unknown names and typos outside the list are still reported.

## Data types and translations

See [Data types](../janja-language-server/README.md#data-types) for the `types`,
`contexts`, `filter_types` and `locales` settings of `janja.json`. TypeScript is
loaded from the project, or else the one that comes with the editor is used.

## Development

```bash
pnpm --filter vscode-janja build
```

Then open this directory in VS Code and press F5 to launch an Extension
Development Host. `pnpm --filter vscode-janja package` writes `janja.vsix`,
which _Extensions: Install from VSIX..._ installs (the build bundles everything
the extension needs).

Releases are published by the `VS Code extension` workflow: it keeps the `.vsix`
as a workflow artifact, and publishes to the Visual Studio Marketplace and Open
VSX when the `VSCE_PAT` and `OVSX_PAT` repository secrets are set.

The editor features come from
[`janja-language-server`](../janja-language-server), which other editors can use
over LSP.
