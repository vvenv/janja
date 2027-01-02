# Development

The folder of this package is a Winc plugin: `plugin.json` sits at its top level and
every file the manifest names lives inside it.

## Files

| File                 | Purpose                                                     |
| --------------------- | ----------------------------------------------------------- |
| `plugin.json`         | The manifest: language, icon, snippets, language server, command |
| `syntax/janja.syntax` | The highlighting rules for the template tags                |
| `snippets/janja.json` | The snippets for the common directives                      |
| `icons/janja.svg`     | The file icon for `.janja` files                            |
| `locales/*.json`      | The texts of the plugin in English and Simplified Chinese  |
| `OVERVIEW.md`         | The short description shown in the plugin details          |
| `README.md`           | The full description                                        |
| `CHANGELOG.md`        | The release notes                                           |

## The tools

[wp](https://www.npmjs.com/package/winc-wp) is the command line tool for Winc plugins:

```bash
npm install -g winc-wp

wp check packages/winc-janja   # report the problems
wp test packages/winc-janja    # test the plugin against a pretend Winc
wp dev packages/winc-janja     # open Winc with the plugin loaded
wp link packages/winc-janja    # load the plugin in your own Winc
```

`winc plugin check` and `winc plugin pack` come with Winc itself:

```bash
winc plugin check packages/winc-janja
winc plugin pack packages/winc-janja
```

The tests of this package check the manifest, the locales and the highlighting rules
without Winc:

```bash
pnpm --filter winc-janja test
```

## The highlighting rules

`syntax/janja.syntax` describes the tags of a template:

- `mode code` is the body of the template. It finds the three kinds of tags and pushes
  the mode for their content.
- `mode expr` is the content of an output or a directive tag. It knows the strings, the
  numbers, the names, the operators and the end of the tag.
- `mode comment` is the content of a comment tag.

The names of the directives are in the `keyword` group, the operators that are written
as words in the `operator` group and the literals in the `builtin` group. The roles
give a name that is called the colour of a function, a name behind a dot the colour of
a property and a name behind a pipe the colour of a filter.

The rules follow the [Janja specification](https://github.com/vvenv/janja/blob/main/SPEC.md):
the default delimiters, the whitespace control with `-`, the comments with `{{#` and
`#}}`, and the escaped braces with `\{` and `\}`.

## The version

`plugin.json` holds the version of the plugin, and release-please keeps it in step with
the version of this package.
