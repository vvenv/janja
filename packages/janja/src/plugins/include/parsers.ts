import { CompileError } from '../../compile-error';
import type { BinaryExp, LitExp } from '../../exp/exp-types';
import type { Parser } from '../../parser';
import type { DirectiveToken } from '../../types';
import { IncludeNode } from './syntax';

function isStringLit(exp: {
  type: string;
  value?: unknown;
}): exp is LitExp<string> {
  return exp.type === 'LIT' && typeof exp.value === 'string';
}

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

  if (isStringLit(exp)) {
    yield new IncludeNode(exp, token.loc, token.strip);

    return;
  }

  if (exp.type === 'WITH') {
    const { left, right } = exp as BinaryExp<'WITH'>;

    if (isStringLit(left)) {
      yield new IncludeNode(left, token.loc, token.strip, right);

      return;
    }
  }

  parser.options.debug?.(
    new CompileError(
      '"include" expects "path" or "path" with expr',
      parser.template,
      token.loc,
    ),
  );
}

export const parsers = {
  include: parseInclude,
};
