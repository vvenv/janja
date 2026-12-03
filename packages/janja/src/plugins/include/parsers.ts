import type { BinaryExp } from '../../exp/exp-types';
import type { Parser } from '../../parser';
import type { DirectiveToken } from '../../types';
import { IncludeNode } from './syntax';

// Modifier keywords that may appear after the path expression.
// e.g. `{{ include "foo" once }}` or `{{ include "foo" last }}`
const MODIFIER_RE = /\s+(once|last)\s*$/;

function* parseInclude(token: DirectiveToken, parser: Parser) {
  if (!token.expression) {
    parser.emitExpErr(token);

    return;
  }

  yield 'NEXT';

  // Strip a trailing `once` or `last` keyword before parsing the expression,
  // so the expression parser does not trip over an unknown identifier.
  let rawVal = token.expression.val;
  let modifier: 'once' | 'last' | null = null;

  const modifierMatch = MODIFIER_RE.exec(rawVal);

  if (modifierMatch) {
    modifier = modifierMatch[1] as 'once' | 'last';
    rawVal = rawVal.slice(0, modifierMatch.index);
  }

  const exp = parser.parseExp({ val: rawVal, loc: token.expression.loc });

  if (!exp) {
    return;
  }

  if (exp.type === 'WITH') {
    const { left, right } = exp as BinaryExp<'WITH'>;

    yield new IncludeNode(left, token.loc, token.strip, right, modifier);

    return;
  }

  yield new IncludeNode(exp, token.loc, token.strip, null, modifier);
}

export const parsers = {
  include: parseInclude,
};
