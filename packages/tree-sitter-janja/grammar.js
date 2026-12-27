/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

/**
 * Janja template grammar.
 *
 * This is an intentionally tolerant, token-oriented grammar. It does not try to
 * recover the full precedence/associativity of Janja expressions; instead it
 * exposes fine-grained terminal nodes so highlight queries can distinguish
 * strings, numbers, keywords, operators, filters, calls and member access.
 *
 * Tag delimiters (from packages/janja/src/options.ts):
 *   comment   {{# ... #}}
 *   output    {{= ... }}
 *   directive {{ name ... }}
 * A leading/trailing "-" is whitespace control and is absorbed into the
 * open/close terminal tokens to avoid an ambiguity with subtraction.
 */
module.exports = grammar({
  name: 'janja_template',

  extras: () => [/\s+/],

  rules: {
    document: ($) => repeat($._node),

    _node: ($) => choice($.comment, $.output_tag, $.directive_tag, $.text),

    // Ordinary template/HTML text. A lone "{" that does not begin a special
    // marker is consumed here; a real "{{" marker wins by longest match.
    text: () => /[^{]+|\{/,

    // --- Comments ---------------------------------------------------------
    comment: ($) =>
      seq($.comment_open, optional($.comment_body), $.comment_close),

    comment_open: () => /\{\{#-?/,
    comment_close: () => /-?#\}\}/,
    // Stop before "#}}" (and the optional "-" is matched by comment_close).
    comment_body: () => /([^#]|#[^}])+/,

    // --- Output tags: {{= ... }} -----------------------------------------
    output_tag: ($) => seq($.output_open, repeat($._expression), $.close),

    output_open: () => /\{\{=-?/,

    // --- Directive tags: {{ name ... }} ----------------------------------
    directive_tag: ($) =>
      seq($.directive_open, optional($.directive_content), $.close),

    directive_open: () => /\{\{-?/,

    directive_content: ($) => seq($.directive_name, repeat($._expression)),

    // The first word of a directive is always its control name, even when it
    // is a word that also appears as an operator inside an expression.
    directive_name: () => /[A-Za-z_$][\w$]*/,

    close: () => /-?\}\}/,

    // --- Expression tokens ----------------------------------------------
    // A flat, permissive stream: any sequence of valid tokens parses, which
    // keeps legal-but-unusual templates free of large ERROR regions. All
    // words are the same `identifier` node; reserved words and literals are
    // classified in highlights.scm with `#any-of?` so the lexer never has to
    // decide between a keyword literal and an identifier.
    _expression: ($) =>
      choice(
        $.string,
        $.number,
        $.identifier,
        $.operator,

        // Structural punctuation is kept as explicit anonymous tokens so
        // queries can anchor calls, member access and filters.
        '(',
        ')',
        '[',
        ']',
        '.',
        ',',
        '?',
        ':',
        ';',
        '|',
      ),

    string: () => /"(\\.|[^"\\])*"|'(\\.|[^'\\])*'|`(\\.|[^`\\])*`/,

    number: () => /\d+(\.\d+)?/,

    identifier: () => /[A-Za-z_$][\w$]*/,

    // Symbols not listed individually above. "|" and "." are intentionally
    // excluded so their adjacency to identifiers can be queried.
    operator: () => /[+\-*\/%=<>!&^~]+/,
  },
});
