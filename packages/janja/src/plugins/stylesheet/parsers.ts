import { CompileError } from '../../compile-error';
import type { Parser } from '../../parser';
import type { DirectiveToken } from '../../types';
import { StylesheetNode, StylesheetsNode } from './syntax';

function* parseStylesheet(token: DirectiveToken, parser: Parser) {
  if (token.expression) {
    parser.emitExpErr(token, false);

    return;
  }

  yield 'NEXT';

  const body = parser.parseUntil(['endstylesheet']);

  if (parser.match(['endstylesheet'])) {
    yield 'NEXT';
  } else {
    parser.options.debug?.(
      new CompileError(`Unclosed "${token.name}"`, parser.template, token.loc),
    );
  }

  yield new StylesheetNode(body, token.loc, token.strip);
}

function* parseStylesheets(token: DirectiveToken, parser: Parser) {
  if (token.expression) {
    parser.emitExpErr(token, false);

    return;
  }

  yield 'NEXT';
  yield new StylesheetsNode(token.loc, token.strip);
}

export const parsers = {
  stylesheet: parseStylesheet,
  endstylesheet: 'unexpected',
  stylesheets: parseStylesheets,
};
