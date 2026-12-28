/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

/**
 * Janja template grammar.
 *
 * Tolerant, token-oriented grammar. It exposes fine-grained terminal nodes so
 * highlight queries can distinguish strings, numbers, keywords, operators,
 * filters, calls and member access.
 *
 * Delimiters (packages/janja/src/options.ts):
 *   comment   {{# ... #}}
 *   output    {{= ... }}
 *   directive {{ name ... }}
 *
 * All template text and the `<style>`/`<script>` raw-text state machine are
 * owned by the external scanner (src/scanner.c). This avoids a lexical
 * competition between a greedy internal `text` regex and the raw-text element
 * terminals, and lets Zed inject CSS/JS directly into the raw fragments
 * without a nested Janja -> combined-HTML -> CSS injection chain.
 */
module.exports = grammar({
  name: 'janja_template',

  extras: () => [/\s+/],

  externals: $ => [
    $._text,
    $._style_open_tag,
    $._style_raw_text,
    $._style_close_tag,
    $._script_open_tag,
    $._script_raw_text,
    $._script_close_tag,
  ],

  rules: {
    document: ($) => repeat($._node),

    _node: ($) =>
      choice(
        $.comment,
        $.output_tag,
        $.directive_tag,
        $.style_element,
        $.script_element,
        $.text,
      ),

    // Ordinary text/markup run (the external scanner stops before any Janja
    // marker and before a `<style>`/`<script>` start tag).
    text: ($) => $._text,

    // --- Raw-text HTML elements ------------------------------------------
    style_element: ($) =>
      seq(
        alias($._style_open_tag, $.style_start_tag),
        repeat(choice($.style_text, $.comment, $.output_tag, $.directive_tag)),
        alias($._style_close_tag, $.style_end_tag),
      ),

    style_text: ($) => alias($._style_raw_text, $.raw_text),

    script_element: ($) =>
      seq(
        alias($._script_open_tag, $.script_start_tag),
        repeat(choice($.script_text, $.comment, $.output_tag, $.directive_tag)),
        alias($._script_close_tag, $.script_end_tag),
      ),

    script_text: ($) => alias($._script_raw_text, $.raw_text),

    // --- Comments ---------------------------------------------------------
    comment: ($) =>
      seq($.comment_open, optional($.comment_body), $.comment_close),

    comment_open: () => /\{\{#-?/,
    comment_close: () => /-?#\}\}/,
    comment_body: () => /([^#]|#[^}])+/,

    // --- Output tags: {{= ... }} -----------------------------------------
    output_tag: ($) => seq($.output_open, repeat($._expression), $.close),

    output_open: () => /\{\{=-?/,

    // --- Directive tags: {{ name ... }} ----------------------------------
    directive_tag: ($) =>
      seq($.directive_open, optional($.directive_content), $.close),

    directive_open: () => /\{\{-?/,

    directive_content: ($) => seq($.directive_name, repeat($._expression)),

    directive_name: () => /[A-Za-z_$][\w$]*/,

    close: () => /-?\}\}/,

    // --- Expression tokens ----------------------------------------------
    _expression: ($) =>
      choice(
        $.string,
        $.number,
        $.identifier,
        $.operator,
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

    operator: () => /[+\-*\/%=<>!&^~]+/,
  },
});
