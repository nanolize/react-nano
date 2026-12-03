// @flow
import {TEXT_NODE} from './HTMLNodeType';

// Reuses a lone text child, which is cheaper than replacing it through textContent.
export default function setTextContent(node: Element, text: string): void {
  const child = node.firstChild;
  if (text && child && child === node.lastChild && child.nodeType === TEXT_NODE) {
    child.nodeValue = text;
  } else {
    node.textContent = text;
  }
}
