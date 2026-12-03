import getActiveElement from './getActiveElement';
import {getOffsets, setOffsets} from './ReactDOMSelection';
import {ELEMENT_NODE, TEXT_NODE} from './HTMLNodeType';

function containsNode(outer, inner) {
  // A text node is contained when its parent is.
  while (inner && inner !== outer && inner.nodeType === TEXT_NODE) {
    inner = inner.parentNode;
  }
  if (!outer || !inner) {
    return false;
  }
  if (outer === inner) {
    return true;
  }
  if (outer.nodeType === TEXT_NODE) {
    return false;
  }
  if ('contains' in outer) {
    return outer.contains(inner);
  }
  return !!outer.compareDocumentPosition && !!(outer.compareDocumentPosition(inner) & 16);
}

function isSameOriginFrame(iframe) {
  try {
    // Reading a cross origin frame's location throws a SecurityError, without the console
    // noise Safari makes about contentDocument.
    return typeof iframe.contentWindow.location.href === 'string';
  } catch (err) {
    return false;
  }
}

// The focused element, looking into same origin iframes.
function getActiveElementDeep(containerInfo) {
  const doc = containerInfo != null ? containerInfo.ownerDocument : null;
  let win = doc != null && doc.defaultView != null ? doc.defaultView : window;
  let element = getActiveElement(win.document);
  while (element instanceof win.HTMLIFrameElement && isSameOriginFrame(element)) {
    win = element.contentWindow;
    element = getActiveElement(win.document);
  }
  return element;
}

const selectableInputTypes = new Set(['text', 'search', 'tel', 'url', 'password']);

export function hasSelectionCapabilities(elem) {
  const nodeName = elem && elem.nodeName && elem.nodeName.toLowerCase();
  return (
    nodeName &&
    ((nodeName === 'input' && selectableInputTypes.has(elem.type)) ||
      nodeName === 'textarea' ||
      elem.contentEditable === 'true')
  );
}

export function getSelectionInformation(containerInfo) {
  const focusedElem = getActiveElementDeep(containerInfo);
  return {
    focusedElem,
    selectionRange: hasSelectionCapabilities(focusedElem) ? getSelection(focusedElem) : null,
  };
}

// Gives focus and selection back to the element that had them before DOM nodes were moved.
export function restoreSelection(priorSelectionInformation, containerInfo) {
  const {focusedElem, selectionRange} = priorSelectionInformation;
  if (
    getActiveElementDeep(containerInfo) === focusedElem ||
    !focusedElem ||
    !focusedElem.ownerDocument ||
    !containsNode(focusedElem.ownerDocument.documentElement, focusedElem)
  ) {
    return;
  }
  if (selectionRange !== null && hasSelectionCapabilities(focusedElem)) {
    setSelection(focusedElem, selectionRange);
  }
  // Focusing scrolls the element into view; put every ancestor's scroll position back.
  const scrolled = [];
  for (let ancestor = focusedElem.parentNode; ancestor; ancestor = ancestor.parentNode) {
    if (ancestor.nodeType === ELEMENT_NODE) {
      scrolled.push([ancestor, ancestor.scrollLeft, ancestor.scrollTop]);
    }
  }
  if (typeof focusedElem.focus === 'function') {
    focusedElem.focus();
  }
  scrolled.forEach(([element, left, top]) => {
    element.scrollLeft = left;
    element.scrollTop = top;
  });
}

export function getSelection(input) {
  const selection =
    'selectionStart' in input
      ? {start: input.selectionStart, end: input.selectionEnd}
      : getOffsets(input);
  return selection || {start: 0, end: 0};
}

export function setSelection(input, offsets) {
  if ('selectionStart' in input) {
    const {start, end = start} = offsets;
    input.selectionStart = start;
    input.selectionEnd = Math.min(end, input.value.length);
  } else {
    setOffsets(input, offsets);
  }
}
