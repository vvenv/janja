import type { BinaryExp } from '../../exp/exp-types';
import type { Parser } from '../../parser';
import type { DirectiveToken } from '../../types';
import { IncludeNode } from './syntax';

function* parseInclude(token: DirectiveToken, parser: Parser) {
  if (!token.expression) {
    parser.emitExpErr(token);

    return;
  }

  yield 'NEXT';

  const exp = parser.parseExp(token.expression);

  if (!exp) {
    return;
  }

  if (exp.type === 'WITH') {
    const { left, right } = exp as BinaryExp<'WITH'>;

    yield new IncludeNode(left, token.loc, token.strip, right);

    return;
  }

  yield new IncludeNode(exp, token.loc, token.strip);
}

export const parsers = {
  include: parseInclude,
};
