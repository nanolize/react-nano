import getNodeForCharacterOffset from './getNodeForCharacterOffset';
import {TEXT_NODE} from './HTMLNodeType';

// The selection inside outerNode as {start, end} character offsets into its text, start being
// the anchor and end the focus; null without a selection.
export function getOffsets(outerNode) {
  const doc = outerNode.ownerDocument;
  const win = (doc && doc.defaultView) || window;
  const selection = win.getSelection && win.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return null;
  }
  const {anchorNode, anchorOffset, focusNode, focusOffset} = selection;
  // Firefox can select anonymous nodes (the spin buttons of a number input) whose
  // properties throw "Permission denied" on access.
  try {
    /* eslint-disable ft-flow/no-unused-expressions */
    anchorNode.nodeType;
    focusNode.nodeType;
    /* eslint-enable ft-flow/no-unused-expressions */
  } catch (e) {
    return null;
  }
  return getModernOffsetsFromPoints(outerNode, anchorNode, anchorOffset, focusNode, focusOffset);
}

// Converts two DOM boundary points (node, offset) into character offsets into outerNode's
// text. null when a point isn't inside outerNode.
export function getModernOffsetsFromPoints(
  outerNode,
  anchorNode,
  anchorOffset,
  focusNode,
  focusOffset,
) {
  // Characters of the text nodes passed so far, in document order.
  let length = 0;
  let start = -1;
  let end = -1;
  let anchorChildren = 0;
  let focusChildren = 0;
  let node = outerNode;
  for (;;) {
    const isText = node.nodeType === TEXT_NODE;
    if (node === anchorNode && (anchorOffset === 0 || isText)) {
      start = length + anchorOffset;
    }
    if (node === focusNode && (focusOffset === 0 || isText)) {
      end = length + focusOffset;
    }
    if (isText) {
      length += node.nodeValue.length;
    }
    let next = node.firstChild;
    // Without a child, climb to the closest node that has a next sibling. An offset into an
    // element counts its children, so a point is reached once that many of them were left.
    while (next === null && node !== outerNode) {
      const parent = node.parentNode;
      if (parent === anchorNode && ++anchorChildren === anchorOffset) {
        start = length;
      }
      if (parent === focusNode && ++focusChildren === focusOffset) {
        end = length;
      }
      next = node.nextSibling;
      node = parent;
    }
    if (next === null) {
      break;
    }
    node = next;
  }
  return start === -1 || end === -1 ? null : {start, end};
}

// Selects the given character range of the node's text; end < start makes a backward selection
// where the browser can extend one.
export function setOffsets(node, offsets) {
  const doc = node.ownerDocument || document;
  const win = (doc && doc.defaultView) || window;
  // Edge fails with "Object expected" in some scenarios.
  if (!win.getSelection) {
    return;
  }
  const selection = win.getSelection();
  const length = node.textContent.length;
  let start = Math.min(offsets.start, length);
  let end = offsets.end === undefined ? start : Math.min(offsets.end, length);
  // IE11 can't extend a selection, so a backward one is flipped to be set as a single range.
  if (!selection.extend && start > end) {
    [start, end] = [end, start];
  }
  const from = getNodeForCharacterOffset(node, start);
  const to = getNodeForCharacterOffset(node, end);
  if (!from || !to) {
    return;
  }
  if (
    selection.rangeCount === 1 &&
    selection.anchorNode === from.node &&
    selection.anchorOffset === from.offset &&
    selection.focusNode === to.node &&
    selection.focusOffset === to.offset
  ) {
    return;
  }
  const range = doc.createRange();
  range.setStart(from.node, from.offset);
  selection.removeAllRanges();
  if (start > end) {
    selection.addRange(range);
    selection.extend(to.node, to.offset);
  } else {
    range.setEnd(to.node, to.offset);
    selection.addRange(range);
  }
}
