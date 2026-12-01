import { type SyntaxNode, Traversal } from '../../syntax-nodes';
import type { Loc, Strip } from '../../types';

/** CSS co-located with a section/snippet (Shopify `{% stylesheet %}` analogue). */
export class StylesheetNode extends Traversal {
  readonly type = 'STYLESHEET';

  constructor(
    public readonly body: SyntaxNode[],
    public readonly loc: Loc,
    public readonly strip: Strip,
  ) {
    super();
  }
}

/** Emits every collected stylesheet into the document (typically in `<head>`). */
export class StylesheetsNode extends Traversal {
  readonly type = 'STYLESHEETS';

  constructor(
    public readonly loc: Loc,
    public readonly strip: Strip,
  ) {
    super();
  }
}
