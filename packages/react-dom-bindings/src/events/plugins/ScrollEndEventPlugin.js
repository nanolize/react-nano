import {registerTwoPhaseEvent} from '../EventRegistry';
import {SyntheticUIEvent} from '../SyntheticEvent';
import {canUseDOM} from 'shared/ExecutionEnvironment';
import isEventSupported from '../isEventSupported';
import {IS_CAPTURE_PHASE} from '../EventSystemFlags';
import {batchedUpdates} from '../ReactDOMUpdateBatching';
import {processDispatchQueue, accumulateSinglePhaseListeners, accumulateTwoPhaseListeners} from '../DOMPluginEventSystem';
import {getScrollEndTimer, setScrollEndTimer, clearScrollEndTimer} from '../../client/ReactDOMComponentTree';
import {enableScrollEndPolyfill} from 'shared/ReactFeatureFlags';

const isScrollEndEventSupported = enableScrollEndPolyfill && canUseDOM && isEventSupported('scrollend');

// Long enough for the sparse scroll events of a scroll that slows down.
const DEBOUNCE_TIMEOUT = 200; // ms

let isTouchStarted = false;
let isMouseDown = false;

export function registerEvents() {
  registerTwoPhaseEvent('onScrollEnd', [
    'scroll', 'scrollend', 'touchstart', 'touchcancel', 'touchend', 'mousedown', 'mouseup',
  ]);
}

function runEventInBatch(dispatchQueue) {
  processDispatchQueue(dispatchQueue, 0);
}

// `nativeEvent` is the last scroll event.
function fireScrollEnd(targetInst, nativeEvent, nativeEventTarget) {
  clearScrollEndTimer(nativeEventTarget);
  if (isMouseDown || isTouchStarted) {
    // The scroll may only be resting.
    debounceScrollEnd(targetInst, nativeEvent, nativeEventTarget);
    return;
  }
  const dispatchQueue = [];
  const listeners = accumulateTwoPhaseListeners(targetInst, 'onScrollEnd');
  if (listeners.length > 0) {
    const event = new SyntheticUIEvent('onScrollEnd', 'scrollend', null, nativeEvent, nativeEventTarget);
    dispatchQueue.push({event, listeners});
  }
  batchedUpdates(runEventInBatch, dispatchQueue);
}

function debounceScrollEnd(targetInst, nativeEvent, nativeEventTarget) {
  const existingTimer = getScrollEndTimer(nativeEventTarget);
  if (existingTimer != null) {
    clearTimeout(existingTimer);
  }
  if (targetInst !== null) {
    setScrollEndTimer(
      nativeEventTarget,
      setTimeout(() => fireScrollEnd(targetInst, nativeEvent, nativeEventTarget), DEBOUNCE_TIMEOUT),
    );
  }
}

export function extractEvents(dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget, eventSystemFlags) {
  if (!enableScrollEndPolyfill) {
    return;
  }
  const inCapturePhase = (eventSystemFlags & IS_CAPTURE_PHASE) !== 0;

  if (domEventName !== 'scrollend') {
    if (!isScrollEndEventSupported && inCapturePhase) {
      switch (domEventName) {
        case 'scroll':
          if (nativeEventTarget !== null) {
            debounceScrollEnd(targetInst, nativeEvent, nativeEventTarget);
          }
          break;
        // Pointer events would not do: they are cancelled when native scrolling takes over.
        case 'touchstart':
        case 'touchcancel':
        case 'touchend':
          isTouchStarted = domEventName === 'touchstart';
          break;
        case 'mousedown':
        case 'mouseup':
          isMouseDown = domEventName === 'mousedown';
          break;
      }
    }
    return;
  }

  if (!isScrollEndEventSupported && nativeEventTarget !== null) {
    const existingTimer = getScrollEndTimer(nativeEventTarget);
    if (existingTimer == null) {
      // No scroll came before it: ours has fired already, and this one would be a second.
      return;
    }
    // A scrollend from the browser after all, or from another polyfill, replaces ours.
    clearTimeout(existingTimer);
    clearScrollEndTimer(nativeEventTarget);
  }

  // onScrollEnd does not bubble: outside the capture phase, only the target's listeners.
  const listeners = accumulateSinglePhaseListeners(
    targetInst, 'onScrollEnd', 'scrollend', inCapturePhase, !inCapturePhase, nativeEvent,
  );
  if (listeners.length > 0) {
    const event = new SyntheticUIEvent('onScrollEnd', 'scrollend', null, nativeEvent, nativeEventTarget);
    dispatchQueue.push({event, listeners});
  }
}
