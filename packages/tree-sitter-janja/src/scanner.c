#include "tree_sitter/parser.h"

#include <string.h>

/**
 * External lexer for the Janja template grammar.
 *
 * Owns all free text and the `<style>`/`<script>` raw-text state machine,
 * mirroring tree-sitter-html's raw-text handling so there is no lexical
 * competition with an internal text regex.
 *
 * Token order MUST match `externals` in grammar.js:
 *   TEXT, STYLE_OPEN, STYLE_RAW, STYLE_CLOSE,
 *   SCRIPT_OPEN, SCRIPT_RAW, SCRIPT_CLOSE.
 *
 * The lexer cannot rewind, so an opening/closing tag is read in one pass:
 * consume '<', read the whole tag name, then dispatch on the name. A mismatch
 * (ordinary HTML tag) folds the consumed chars back into the current text
 * token instead of trying a second matcher over a mutated position.
 */

enum TokenType {
  TEXT = 0,
  STYLE_OPEN,
  STYLE_RAW,
  STYLE_CLOSE,
  SCRIPT_OPEN,
  SCRIPT_RAW,
  SCRIPT_CLOSE,
};

typedef enum { CTX_NONE = 0, CTX_STYLE, CTX_SCRIPT } Context;

typedef struct {
  Context context;
} Scanner;

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static bool ci_eq(int32_t a, char b) {
  if (a >= 'A' && a <= 'Z') a = a + ('a' - 'A');
  if (b >= 'A' && b <= 'Z') b = (char)(b + ('a' - 'A'));
  return (char)a == b;
}

static bool is_name_char(int32_t c) {
  return ('a' <= c && c <= 'z') || ('A' <= c && c <= 'Z') ||
         ('0' <= c && c <= '9') || c == '-' || c == ':';
}

/* Read a tag name after '<'. Returns the name lowercased into `out` (max
 * out_size). Consumes the name characters. */
static void read_tag_name(TSLexer *lexer, char *out, size_t out_size) {
  size_t n = 0;
  while (!lexer->eof(lexer) && is_name_char(lexer->lookahead)) {
    if (n + 1 < out_size) {
      int32_t c = lexer->lookahead;
      if (c >= 'A' && c <= 'Z') c = c + ('a' - 'A');
      out[n++] = (char)c;
    }
    advance(lexer);
  }
  out[n < out_size ? n : out_size - 1] = '\0';
}

/* Consume attributes up to and including the opening tag's '>'. */
static bool consume_open_tail(TSLexer *lexer) {
  while (lexer->lookahead != '>' && !lexer->eof(lexer)) {
    int32_t c = lexer->lookahead;
    if (c == '"' || c == '\'') {
      int32_t q = c;
      advance(lexer);
      while (!lexer->eof(lexer) && lexer->lookahead != q) advance(lexer);
      if (lexer->lookahead == q) advance(lexer);
    } else {
      advance(lexer);
    }
  }
  if (lexer->lookahead != '>') return false;
  advance(lexer);
  return true;
}

/* At '<', read either an opening or closing tag and emit the matching token.
 * `active` is the current raw context (for close validation). On an ordinary
 * tag (e.g. <div>) returns false having consumed the whole '<name'; the caller
 * folds it into text. On a malformed tag also returns false. */
static bool read_markup(Scanner *scanner, TSLexer *lexer,
                        const bool *valid) {
  if (lexer->lookahead != '<') return false;
  advance(lexer);

  bool closing = false;
  if (lexer->lookahead == '/') {
    closing = true;
    advance(lexer);
  }

  char name[16];
  read_tag_name(lexer, name, sizeof(name));

  bool is_style = strcmp(name, "style") == 0;
  bool is_script = strcmp(name, "script") == 0;

  if (closing) {
    if (is_style && scanner->context == CTX_STYLE &&
        valid[STYLE_CLOSE]) {
      while (lexer->lookahead == ' ' || lexer->lookahead == '\t' ||
             lexer->lookahead == '\n' || lexer->lookahead == '\r')
        advance(lexer);
      if (lexer->lookahead != '>') return false;
      advance(lexer);
      scanner->context = CTX_NONE;
      lexer->result_symbol = STYLE_CLOSE;
      lexer->mark_end(lexer);
      return true;
    }
    if (is_script && scanner->context == CTX_SCRIPT &&
        valid[SCRIPT_CLOSE]) {
      while (lexer->lookahead == ' ' || lexer->lookahead == '\t' ||
             lexer->lookahead == '\n' || lexer->lookahead == '\r')
        advance(lexer);
      if (lexer->lookahead != '>') return false;
      advance(lexer);
      scanner->context = CTX_NONE;
      lexer->result_symbol = SCRIPT_CLOSE;
      lexer->mark_end(lexer);
      return true;
    }
    return false;
  }

  if (is_style && valid[STYLE_OPEN]) {
    if (!consume_open_tail(lexer)) return false;
    scanner->context = CTX_STYLE;
    lexer->result_symbol = STYLE_OPEN;
    lexer->mark_end(lexer);
    return true;
  }
  if (is_script && valid[SCRIPT_OPEN]) {
    if (!consume_open_tail(lexer)) return false;
    scanner->context = CTX_SCRIPT;
    lexer->result_symbol = SCRIPT_OPEN;
    lexer->mark_end(lexer);
    return true;
  }

  /* Ordinary tag: not emitted; caller folds consumed chars into text. */
  return false;
}

/* Consume a text/raw run.
 *
 * `emit` is the token to produce (TEXT or *_RAW).
 * `raw_ctx` is CTX_STYLE/CTX_SCRIPT when scanning raw content, CTX_NONE for
 * ordinary text. At every '<' we try to read markup via read_markup:
 *   - in raw context only the matching close can be emitted, otherwise the
 *     chars are folded into raw content (e.g. `a < b`);
 *   - in text context a style/script open is emitted, otherwise the ordinary
 *     tag chars are folded into text.
 * Stops before a Janja '{{' marker, returning whatever run accumulated.
 */
static bool scan_run(Scanner *scanner, TSLexer *lexer, enum TokenType emit,
                     int raw_ctx, const bool *valid) {
  /* Do NOT set result_symbol up front: if the run is empty because we are
   * positioned at a Janja '{{' marker, we must decline without claiming a
   * (zero-width) token, otherwise the parser state gets confused. */
  bool started = false;
  lexer->mark_end(lexer);

  while (!lexer->eof(lexer)) {
    int32_t c = lexer->lookahead;

    if (c == '{') {
      lexer->mark_end(lexer);
      advance(lexer);
      if (lexer->lookahead == '{') {
        if (!started) return false;
        lexer->result_symbol = emit;
        return true; /* end before first '{' */
      }
      lexer->mark_end(lexer); /* lone '{': keep */
      started = true;
      continue;
    }

    if (c == '<') {
      if (!started) {
        /* Run starts at a '<' that the dispatcher already tried as a tag and
         * rejected (e.g. a CSS `a < b`). Consume it and keep scanning. */
        advance(lexer);
        lexer->mark_end(lexer);
        started = true;
        continue;
      }
      /* End this raw fragment BEFORE '<'; the next scanner call starts at
       * '<' and emits the close terminal (or a fresh fragment). */
      lexer->result_symbol = emit;
      return true;
    }

    advance(lexer);
    lexer->mark_end(lexer);
    started = true;
  }

  if (!started) return false;
  lexer->result_symbol = emit;
  return true;
}

void *tree_sitter_janja_template_external_scanner_create(void) {
  return calloc(1, sizeof(Scanner));
}

bool tree_sitter_janja_template_external_scanner_scan(
    void *payload, TSLexer *lexer, const bool *valid) {
  Scanner *scanner = (Scanner *)payload;

  switch (scanner->context) {
    case CTX_STYLE:
      if (valid[STYLE_RAW]) {
        /* At '<', try the close tag first; if it is not the close tag, emit a
         * raw fragment beginning at '<' so lone '<' comparisons survive. */
        if (lexer->lookahead == '<' && valid[STYLE_CLOSE]) {
          if (read_markup(scanner, lexer, valid)) return true;
        }
        return scan_run(scanner, lexer, STYLE_RAW, CTX_STYLE, valid);
      }
      return false;

    case CTX_SCRIPT:
      if (valid[SCRIPT_RAW]) {
        if (lexer->lookahead == '<' && valid[SCRIPT_CLOSE]) {
          if (read_markup(scanner, lexer, valid)) return true;
        }
        return scan_run(scanner, lexer, SCRIPT_RAW, CTX_SCRIPT, valid);
      }
      return false;

    case CTX_NONE:
    default:
      /* If the parser is directly asking for an open/close token at '<',
       * honour it; otherwise scan a TEXT run that may discover an open tag. */
      if (lexer->lookahead == '<' &&
          (valid[STYLE_OPEN] || valid[SCRIPT_OPEN] || valid[STYLE_CLOSE] ||
           valid[SCRIPT_CLOSE])) {
        if (read_markup(scanner, lexer, valid)) return true;
      }
      if (valid[TEXT])
        return scan_run(scanner, lexer, TEXT, CTX_NONE, valid);
      return false;
  }
}

unsigned tree_sitter_janja_template_external_scanner_serialize(
    void *payload, char *buffer) {
  Scanner *scanner = (Scanner *)payload;
  buffer[0] = (char)scanner->context;
  return 1;
}

void tree_sitter_janja_template_external_scanner_deserialize(
    void *payload, const char *buffer, unsigned length) {
  Scanner *scanner = (Scanner *)payload;
  scanner->context = length > 0 ? (Context)buffer[0] : CTX_NONE;
}

void tree_sitter_janja_template_external_scanner_destroy(void *payload) {
  free(payload);
}
