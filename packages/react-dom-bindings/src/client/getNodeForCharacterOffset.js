// @flow
import {TEXT_NODE} from './HTMLNodeType';

function deepestFirst(node: ?Node): ?Node {
  while (node && node.firstChild) {
    node = node.firstChild;
  }
  return node;
}

// The text node under root that holds the character at `offset` of root's text, as
// {node, offset within that node}; undefined when offset is past the end.
export default function getNodeForCharacterOffset(root: Element, offset: number): ?Object {
  let start = 0;
  let node = deepestFirst(root);
  while (node) {
    if (node.nodeType === TEXT_NODE) {
      const end = start + node.textContent.length;
      if (start <= offset && end >= offset) {
        return {node, offset: offset - start};
      }
      start = end;
    }
    let next: ?Node = node;
    while (next && !next.nextSibling) {
      next = next.parentNode;
    }
    node = deepestFirst(next && next.nextSibling);
  }
}
