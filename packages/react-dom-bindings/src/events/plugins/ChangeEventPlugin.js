import {registerTwoPhaseEvent} from '../EventRegistry';
import {SyntheticEvent} from '../SyntheticEvent';
import isTextInputElement from '../isTextInputElement';
import {canUseDOM} from 'shared/ExecutionEnvironment';
import getEventTarget from '../getEventTarget';
import isEventSupported from '../isEventSupported';
import {getNodeFromInstance} from '../../client/ReactDOMComponentTree';
import {updateValueIfChanged} from '../../client/inputValueTracking';
import {enqueueStateRestore} from '../ReactDOMControlledComponent';
import {batchedUpdates} from '../ReactDOMUpdateBatching';
import {processDispatchQueue, accumulateTwoPhaseListeners} from '../DOMPluginEventSystem';
import isCustomElement from '../../shared/isCustomElement';

export function registerEvents() {
  registerTwoPhaseEvent('onChange', [
    'change', 'click', 'focusin', 'focusout', 'input', 'keydown', 'keyup', 'selectionchange',
  ]);
}

function createAndAccumulateChangeEvent(dispatchQueue, inst, nativeEvent, target) {
  enqueueStateRestore(target);
  const listeners = accumulateTwoPhaseListeners(inst, 'onChange');
  if (listeners.length > 0) {
    const event = new SyntheticEvent('onChange', 'change', null, nativeEvent, target);
    dispatchQueue.push({event, listeners});
  }
}

function getInstIfValueChanged(targetInst) {
  if (updateValueIfChanged(getNodeFromInstance(targetInst))) {
    return targetInst;
  }
}

// IE9 has an input event that it does not fire when text is deleted.
const isInputEventSupported =
  canUseDOM && isEventSupported('input') && (!document.documentMode || document.documentMode > 9);

// IE <= 9 only, from here to extractEvents: the focused text field is watched for
// propertychange, which does not bubble, so its change events are dispatched by hand.
let activeElement = null;
let activeElementInst = null;

function runEventInBatch(dispatchQueue) {
  processDispatchQueue(dispatchQueue, 0);
}

function handlePropertyChange(nativeEvent) {
  if (nativeEvent.propertyName === 'value' && getInstIfValueChanged(activeElementInst)) {
    const dispatchQueue = [];
    createAndAccumulateChangeEvent(dispatchQueue, activeElementInst, nativeEvent, getEventTarget(nativeEvent));
    // In a batch, so that every handler runs before the rerender that restores the value.
    batchedUpdates(runEventInBatch, dispatchQueue);
  }
}

function stopWatchingForValueChange() {
  if (activeElement) {
    activeElement.detachEvent('onpropertychange', handlePropertyChange);
    activeElement = null;
    activeElementInst = null;
  }
}

function handleEventsForInputEventPolyfill(domEventName, target, targetInst) {
  if (domEventName === 'focusin') {
    // In case a focusout was missed.
    stopWatchingForValueChange();
    activeElement = target;
    activeElementInst = targetInst;
    activeElement.attachEvent('onpropertychange', handlePropertyChange);
  } else if (domEventName === 'focusout') {
    stopWatchingForValueChange();
  }
}

export function extractEvents(dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget) {
  const targetNode = targetInst ? getNodeFromInstance(targetInst) : window;
  const nodeName = targetNode.nodeName && targetNode.nodeName.toLowerCase();

  let inst;
  let usesInputEventPolyfill = false;
  if (nodeName === 'select' || (nodeName === 'input' && targetNode.type === 'file')) {
    if (domEventName === 'change') {
      inst = targetInst;
    }
  } else if (isTextInputElement(targetNode)) {
    if (isInputEventSupported) {
      if (domEventName === 'input' || domEventName === 'change') {
        inst = getInstIfValueChanged(targetInst);
      }
    } else {
      usesInputEventPolyfill = true;
      // propertychange misses deletions and the first input after a value set from script;
      // these catch them. selectionchange fires at the document: the watched field counts.
      if (domEventName === 'selectionchange' || domEventName === 'keyup' || domEventName === 'keydown') {
        inst = getInstIfValueChanged(activeElementInst);
      }
    }
  } else if (nodeName === 'input' && (targetNode.type === 'checkbox' || targetNode.type === 'radio')) {
    if (domEventName === 'click') {
      inst = getInstIfValueChanged(targetInst);
    }
  } else if (targetInst && isCustomElement(targetInst.elementType, targetInst.memoizedProps)) {
    if (domEventName === 'change') {
      inst = targetInst;
    }
  }

  if (inst) {
    createAndAccumulateChangeEvent(dispatchQueue, inst, nativeEvent, nativeEventTarget);
  } else if (usesInputEventPolyfill) {
    handleEventsForInputEventPolyfill(domEventName, targetNode, targetInst);
  }
}
