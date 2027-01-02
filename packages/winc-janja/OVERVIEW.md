# Janja for Winc

Janja templates in Winc: syntax highlighting for the tags, snippets for the common
directives, and the Janja language server for diagnostics, completions, hover and
formatting.

The plugin needs Winc 0.4.408 or later. The language server is optional: without it
Winc still highlights the templates, and the plugin asks for the server to be installed
when a template is opened.

Supported platforms: macOS, Linux and Windows.

The plugin starts two programs: `janja-language-server`, for the language features, and
`janja` from [janja-cli](https://www.npmjs.com/package/janja-cli), for the "Check the
current Janja template" command. Both are optional and can be left out; install them
with `npm install -g janja-language-server janja-cli`.
