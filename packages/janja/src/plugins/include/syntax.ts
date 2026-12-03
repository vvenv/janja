import type { Exp, LitExp } from '../../exp/exp-types';
import { Traversal } from '../../syntax-nodes';
import type { Loc, Strip } from '../../types';

export type IncludeModifier = 'once' | 'last' | null;

export function isStringLit(exp: {
  type: string;
  value?: unknown;
}): exp is LitExp<string> {
  return exp.type === 'LIT' && typeof exp.value === 'string';
}

export class IncludeNode extends Traversal {
  readonly type = 'INCLUDE';

  constructor(
    public readonly val: Exp,
    public readonly loc: Loc,
    public readonly strip: Strip,
    public readonly withExp: Exp | null = null,
    public readonly modifier: IncludeModifier = null,
  ) {
    super();
  }
}
