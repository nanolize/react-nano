import {canUseDOM} from 'shared/ExecutionEnvironment';
import {SyntheticEvent} from '../../events/SyntheticEvent';
import isTextInputElement from '../isTextInputElement';
import shallowEqual from 'shared/shallowEqual';
import {registerTwoPhaseEvent} from '../EventRegistry';
import getActiveElement from '../../client/getActiveElement';
import {getNodeFromInstance} from '../../client/ReactDOMComponentTree';
import {hasSelectionCapabilities} from '../../client/ReactInputSelection';
import {DOCUMENT_NODE} from '../../client/HTMLNodeType';
import {accumulateTwoPhaseListeners} from '../DOMPluginEventSystem';

// IE fires selectionchange out of order with the key and input events of a deletion.
const skipSelectionChangeEvent = canUseDOM && 'documentMode' in document && document.documentMode <= 11;

export function registerEvents() {
  registerTwoPhaseEvent('onSelect', [
    'focusout', 'contextmenu', 'dragend', 'focusin', 'keydown', 'keyup', 'mousedown', 'mouseup',
    'selectionchange',
  ]);
}

let activeElement = null;
let activeElementInst = null;
let lastSelection = null;
let mouseDown = false;

// Two equal selections of a node give objects that are shallowly equal.
function getSelection(node) {
  if ('selectionStart' in node && hasSelectionCapabilities(node)) {
    return {start: node.selectionStart, end: node.selectionEnd};
  }
  const win = (node.ownerDocument && node.ownerDocument.defaultView) || window;
  const {anchorNode, anchorOffset, focusNode, focusOffset} = win.getSelection();
  return {anchorNode, anchorOffset, focusNode, focusOffset};
}

function constructSelectEvent(dispatchQueue, nativeEvent, nativeEventTarget) {
  const doc =
    nativeEventTarget.window === nativeEventTarget
      ? nativeEventTarget.document
      : nativeEventTarget.nodeType === DOCUMENT_NODE
        ? nativeEventTarget
        : nativeEventTarget.ownerDocument;
  // As with the native event: not while a selection is dragged, and only for the focused field.
  if (mouseDown || activeElement == null || activeElement !== getActiveElement(doc)) {
    return;
  }
  const currentSelection = getSelection(activeElement);
  if (!lastSelection || !shallowEqual(lastSelection, currentSelection)) {
    lastSelection = currentSelection;
    const listeners = accumulateTwoPhaseListeners(activeElementInst, 'onSelect');
    if (listeners.length > 0) {
      const event = new SyntheticEvent('onSelect', 'select', null, nativeEvent, nativeEventTarget);
      dispatchQueue.push({event, listeners});
      event.target = activeElement;
    }
  }
}

export function extractEvents(dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget) {
  const targetNode = targetInst ? getNodeFromInstance(targetInst) : window;

  switch (domEventName) {
    case 'focusin':
      if (isTextInputElement(targetNode) || targetNode.contentEditable === 'true') {
        activeElement = targetNode;
        activeElementInst = targetInst;
        lastSelection = null;
      }
      break;
    case 'focusout':
      activeElement = null;
      activeElementInst = null;
      lastSelection = null;
      break;
    case 'mousedown':
      mouseDown = true;
      break;
    case 'contextmenu':
    case 'mouseup':
    case 'dragend':
      mouseDown = false;
      constructSelectEvent(dispatchQueue, nativeEvent, nativeEventTarget);
      break;
    // Firefox has no selectionchange: the keys stand in for it, keydown too, since a key
    // that is held down repeats that one only.
    case 'selectionchange':
      if (skipSelectionChangeEvent) {
        break;
      }
    // falls through
    case 'keydown':
    case 'keyup':
      constructSelectEvent(dispatchQueue, nativeEvent, nativeEventTarget);
  }
}
