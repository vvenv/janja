# winc-janja

A [Winc](https://github.com/DEEIX-AI/Winc) plugin for [Janja](https://janja.wenfu.dev)
templates.

## What it does

- **Syntax highlighting** for the Janja tags: output (`{{= value }}`), directives
  (`{{ if x }}…{{ endif }}`) and comments (`{{# note #}}`). Directive names, operators,
  literals, filters, calls and property reads each get their own colour.
- **Snippets** for the common directives: `if`, `ife`, `for`, `set`, `block`, `macro`,
  `include`, `with`, `capture`, `comment` and `output`.
- **A file icon** for `.janja` files.
- **The Janja language server**, when it is installed: diagnostics for syntax errors and
  unknown filters, completions, hover, go to definition and formatting.
- **A "Check the current Janja template" command**, which runs `janja check` from
  [janja-cli](https://www.npmjs.com/package/janja-cli).

## Install

In Winc, open "Settings → Plugins → Add Plugin" and choose one of:

- **Choose ZIP Archive**, with the `winc-janja-<version>.zip` file from the
  [releases](https://github.com/vvenv/janja/releases).
- **Choose Plugin Folder**, with the `packages/winc-janja` folder of a clone of this
  repository.
- **Install from Git URL**, with the address of a repository whose root, or whose
  first-level folder, holds the plugin. Winc looks for `plugin.json` there, so this
  repository has to be published as a plugin of its own.

A new plugin is off. Turn it on in "Settings → Plugins", and confirm the programs it
may start.

## The language server

The plugin does not bundle the language server. Install it once:

```bash
npm install -g janja-language-server
```

A project that depends on `janja-language-server` works as well: Winc looks in
`node_modules/.bin` of the project before the `PATH`. When the server is missing, Winc
offers to install it.

The plugin can also start the command line tool:

```bash
npm install -g janja-cli
```

## Development

```bash
# Check the plugin and report the problems
winc plugin check packages/winc-janja

# Package the plugin as a ZIP archive
winc plugin pack packages/winc-janja

# Open Winc with the plugin loaded
wp dev packages/winc-janja
```

See [DEVELOPMENT.md](./DEVELOPMENT.md) for the details.

## License

MIT, the same as [Janja](https://github.com/vvenv/janja).
