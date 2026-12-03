import {
  SyntheticEvent, SyntheticKeyboardEvent, SyntheticFocusEvent, SyntheticMouseEvent,
  SyntheticDragEvent, SyntheticTouchEvent, SyntheticAnimationEvent, SyntheticTransitionEvent,
  SyntheticUIEvent, SyntheticWheelEvent, SyntheticClipboardEvent, SyntheticPointerEvent,
  SyntheticSubmitEvent, SyntheticToggleEvent,
} from '../../events/SyntheticEvent';
import {
  ANIMATION_CANCEL, ANIMATION_END, ANIMATION_ITERATION, ANIMATION_START, TRANSITION_CANCEL,
  TRANSITION_END, TRANSITION_RUN, TRANSITION_START,
} from '../DOMEventNames';
import {topLevelEventsToReactNames, registerSimpleEvents} from '../DOMEventProperties';
import {accumulateSinglePhaseListeners, accumulateEventHandleNonManagedNodeListeners} from '../DOMPluginEventSystem';
import {IS_EVENT_HANDLE_NON_MANAGED_NODE, IS_CAPTURE_PHASE} from '../EventSystemFlags';
import getEventCharCode from '../getEventCharCode';
import {enableCreateEventHandleAPI} from 'shared/ReactFeatureFlags';

// undefined for the two native events that Firefox fires and React does not pass on.
function getEventConstructor(domEventName, nativeEvent) {
  switch (domEventName) {
    case 'keypress':
      // A keypress of a function key.
      if (getEventCharCode(nativeEvent) === 0) {
        return;
      }
    // falls through
    case 'keydown':
    case 'keyup':
      return SyntheticKeyboardEvent;
    case 'focusin':
    case 'focusout':
    case 'beforeblur':
    case 'afterblur':
      return SyntheticFocusEvent;
    case 'click':
      // A click of the right mouse button.
      if (nativeEvent.button === 2) {
        return;
      }
    // falls through
    case 'auxclick':
    case 'dblclick':
    case 'mousedown':
    case 'mousemove':
    case 'mouseup':
    case 'mouseout':
    case 'mouseover':
    case 'contextmenu':
      return SyntheticMouseEvent;
    case 'drag':
    case 'dragend':
    case 'dragenter':
    case 'dragexit':
    case 'dragleave':
    case 'dragover':
    case 'dragstart':
    case 'drop':
      return SyntheticDragEvent;
    case 'touchcancel':
    case 'touchend':
    case 'touchmove':
    case 'touchstart':
      return SyntheticTouchEvent;
    case ANIMATION_CANCEL:
    case ANIMATION_END:
    case ANIMATION_ITERATION:
    case ANIMATION_START:
      return SyntheticAnimationEvent;
    case TRANSITION_CANCEL:
    case TRANSITION_END:
    case TRANSITION_RUN:
    case TRANSITION_START:
      return SyntheticTransitionEvent;
    case 'scroll':
    case 'scrollend':
      return SyntheticUIEvent;
    case 'wheel':
      return SyntheticWheelEvent;
    case 'copy':
    case 'cut':
    case 'paste':
      return SyntheticClipboardEvent;
    case 'gotpointercapture':
    case 'lostpointercapture':
    case 'pointercancel':
    case 'pointerdown':
    case 'pointermove':
    case 'pointerout':
    case 'pointerover':
    case 'pointerup':
      return SyntheticPointerEvent;
    case 'submit':
      return SyntheticSubmitEvent;
    case 'toggle':
    case 'beforetoggle':
      return SyntheticToggleEvent;
    default:
      // Among them the event types that only createEventHandle knows.
      return SyntheticEvent;
  }
}

export {registerSimpleEvents as registerEvents};

export function extractEvents(
  dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget, eventSystemFlags,
  targetContainer,
) {
  const reactName = topLevelEventsToReactNames.get(domEventName);
  if (reactName === undefined) {
    return;
  }
  const SyntheticEventCtor = getEventConstructor(domEventName, nativeEvent);
  if (SyntheticEventCtor === undefined) {
    return;
  }
  const reactEventType =
    domEventName === 'focusin' ? 'focus' : domEventName === 'focusout' ? 'blur' : domEventName;

  const inCapturePhase = (eventSystemFlags & IS_CAPTURE_PHASE) !== 0;
  let listeners;
  if (enableCreateEventHandleAPI && eventSystemFlags & IS_EVENT_HANDLE_NON_MANAGED_NODE) {
    listeners = accumulateEventHandleNonManagedNodeListeners(reactEventType, targetContainer, inCapturePhase);
  } else {
    // These do not bubble in the browser, and so not in React either.
    const accumulateTargetOnly =
      !inCapturePhase &&
      (domEventName === 'scroll' ||
        domEventName === 'scrollend' ||
        domEventName === 'toggle' ||
        domEventName === 'beforetoggle');
    listeners = accumulateSinglePhaseListeners(
      targetInst, reactName, nativeEvent.type, inCapturePhase, accumulateTargetOnly, nativeEvent,
    );
  }
  if (listeners.length > 0) {
    const event = new SyntheticEventCtor(reactName, reactEventType, null, nativeEvent, nativeEventTarget);
    dispatchQueue.push({event, listeners});
  }
}
