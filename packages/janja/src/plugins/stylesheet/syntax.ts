import { type SyntaxNode, Traversal } from '../../syntax-nodes';
import type { Loc, Strip } from '../../types';

/**
 * Co-located styles with a section/snippet (Shopify `{% stylesheet %}` analogue).
 * Body is usually a `<style>…</style>` block for native IDE CSS highlighting.
 */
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

/** Concatenates collected stylesheet bodies into the document (typically in `<head>`). */
export class StylesheetsNode extends Traversal {
  readonly type = 'STYLESHEETS';

  constructor(
    public readonly loc: Loc,
    public readonly strip: Strip,
  ) {
    super();
  }
}
