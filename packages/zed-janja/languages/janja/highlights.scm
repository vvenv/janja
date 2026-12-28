; Janja template highlighting queries.
;
; The grammar is intentionally flat: every word is an `identifier` node and
; reserved words are classified here with `#any-of?`. Generic captures come
; first so the more specific patterns below override them.

; ---------------------------------------------------------------------------
; Raw-text HTML elements: <style>/<script> start/end tags
; ---------------------------------------------------------------------------

(style_start_tag) @tag
(style_end_tag) @tag
(script_start_tag) @tag
(script_end_tag) @tag

; ---------------------------------------------------------------------------
; Comments: {{# ... #}}
; ---------------------------------------------------------------------------

(comment) @comment

; ---------------------------------------------------------------------------
; Tag delimiters: {{, {{=, {{-, }}, -}}
; ---------------------------------------------------------------------------

[
  (output_open)
  (directive_open)
  (close)
] @punctuation.special

; ---------------------------------------------------------------------------
; Generic identifiers (overridden by the more specific patterns below)
; ---------------------------------------------------------------------------

(identifier) @variable

; ---------------------------------------------------------------------------
; Literals
; ---------------------------------------------------------------------------

(string) @string

(number) @number

((identifier) @boolean
 (#any-of? @boolean "true" "false"))

((identifier) @constant.builtin
 (#any-of? @constant.builtin "null" "undefined"))

; ---------------------------------------------------------------------------
; Word operators and inline conditional words
; ---------------------------------------------------------------------------

((identifier) @keyword.operator
 (#any-of? @keyword.operator
  "and" "or" "not" "in" "ni" "is" "eq" "ne" "gt" "ge" "lt" "le"
  "of" "if" "else"))

; ---------------------------------------------------------------------------
; Directive name (the first word inside {{ ... }})
; ---------------------------------------------------------------------------

(directive_name) @function

((directive_name) @keyword.control
 (#any-of? @keyword.control
  "if" "elif" "elseif" "elsif" "else" "endif"
  "for" "endfor"
  "block" "endblock"
  "macro" "endmacro"
  "call" "endcall"
  "capture" "endcapture"
  "with" "endwith"
  "set" "include" "raw" "endraw"
  "stylesheet" "endstylesheet"))

; ---------------------------------------------------------------------------
; Calls, filters and member access
; ---------------------------------------------------------------------------

; fn(...)
((identifier) @function
 .
 "(")

; value | filter
("|" . (identifier) @function)

; object.property
("." . (identifier) @property)

; ---------------------------------------------------------------------------
; Operators and punctuation
; ---------------------------------------------------------------------------

(operator) @operator

[
  "|"
  "."
  ","
  ":"
  "?"
  ";"
] @punctuation.delimiter

[
  "("
  ")"
  "["
  "]"
] @punctuation.bracket
