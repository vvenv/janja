import type { IdExp } from 'janja';

/**
 * Names assigned in the scope `nodes` run in. Loops, `with` and macros have
 * a scope of their own, but a block inside them runs in the root scope.
 */
export function collectNames(
  nodes: readonly any[] = [],
  root = false,
): IdExp[] {
  const ids: IdExp[] = [];

  const visit = (list: readonly any[] | undefined, inScope: boolean) => {
    for (const node of list ?? []) {
      switch (node.type) {
        case 'SET':
          if (inScope && node.val?.type === 'ASSIGN') {
            ids.push(
              ...(node.val.left.type === 'SEQ'
                ? node.val.left.elements
                : [node.val.left]),
            );
          }

          break;
        case 'IF':
          visit(node.body, inScope);
          node.alternatives?.forEach((branch: any) =>
            visit(branch.body, inScope),
          );

          break;
        case 'FOR':
          visit(node.body, false);
          visit(node.alternative?.body, inScope);

          break;
        case 'CAPTURE':
          visit(node.body, inScope);

          if (inScope && node.val) {
            ids.push(node.val);
          }

          break;
        case 'MACRO':
          if (inScope && node.val) {
            ids.push(node.val);
          }

          visit(node.body, false);

          break;
        case 'WITH':
          visit(node.body, false);

          break;
        case 'BLOCK':
          visit(node.body, root);

          break;
        default:
          visit(node.body, inScope);
      }
    }
  };

  visit(nodes, true);

  return ids;
}
