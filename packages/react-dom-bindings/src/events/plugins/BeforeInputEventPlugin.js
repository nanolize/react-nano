import {canUseDOM} from 'shared/ExecutionEnvironment';
import {registerTwoPhaseEvent} from '../EventRegistry';
import {
  getData as getFallbackCompositionData,
  initialize as initializeFallbackComposition,
  reset as resetFallbackComposition,
} from '../FallbackCompositionState';
import {SyntheticCompositionEvent, SyntheticInputEvent} from '../SyntheticEvent';
import {accumulateTwoPhaseListeners} from '../DOMPluginEventSystem';

const END_KEYCODES = [9, 13, 27, 32]; // Tab, Return, Esc, Space
const START_KEYCODE = 229;
const SPACEBAR_CODE = 32;
const SPACEBAR_CHAR = ' ';

const canUseCompositionEvent = canUseDOM && 'CompositionEvent' in window;

const documentMode = canUseDOM && 'documentMode' in document ? document.documentMode : null;

// IE has a textinput event too, which is of no use here.
const canUseTextInputEvent = canUseDOM && 'TextEvent' in window && !documentMode;

// IE9+ has composition events, but the data of its compositionend may be wrong.
const useFallbackCompositionData =
  canUseDOM && (!canUseCompositionEvent || (documentMode && documentMode > 8 && documentMode <= 11));

export function registerEvents() {
  registerTwoPhaseEvent('onBeforeInput', ['compositionend', 'keypress', 'textInput', 'paste']);
  for (const phase of ['End', 'Start', 'Update']) {
    registerTwoPhaseEvent('onComposition' + phase, [
      'composition' + phase.toLowerCase(), 'focusout', 'keydown', 'keypress', 'keyup', 'mousedown',
    ]);
  }
}

let hasSpaceKeypress = false;

// Whether a fallback (or IE) composition is going on.
let isComposing = false;

// Without composition events: the first event that cannot occur while the IME composes.
function isFallbackCompositionEnd(domEventName, nativeEvent) {
  switch (domEventName) {
    case 'keyup':
      return END_KEYCODES.includes(nativeEvent.keyCode);
    case 'keydown':
      return nativeEvent.keyCode !== START_KEYCODE;
    default:
      return domEventName === 'keypress' || domEventName === 'mousedown' || domEventName === 'focusout';
  }
}

// Google Input Tools sends its composition data as the detail of a CustomEvent.
function getDataFromCustomEvent(nativeEvent) {
  const detail = nativeEvent.detail;
  return typeof detail === 'object' && 'data' in detail ? detail.data : null;
}

// The fallback copes badly with IE's Korean IME, which is left to the native events.
const needsFallbackData = nativeEvent => useFallbackCompositionData && nativeEvent.locale !== 'ko';

function extractCompositionEvent(dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget) {
  let eventType;
  if (canUseCompositionEvent) {
    if (domEventName === 'compositionstart') {
      eventType = 'onCompositionStart';
    } else if (domEventName === 'compositionend') {
      eventType = 'onCompositionEnd';
    } else if (domEventName === 'compositionupdate') {
      eventType = 'onCompositionUpdate';
    }
  } else if (!isComposing) {
    if (domEventName === 'keydown' && nativeEvent.keyCode === START_KEYCODE) {
      eventType = 'onCompositionStart';
    }
  } else if (isFallbackCompositionEnd(domEventName, nativeEvent)) {
    eventType = 'onCompositionEnd';
  }
  if (!eventType) {
    return;
  }

  let fallbackData;
  if (needsFallbackData(nativeEvent)) {
    if (!isComposing && eventType === 'onCompositionStart') {
      isComposing = initializeFallbackComposition(nativeEventTarget);
    } else if (eventType === 'onCompositionEnd' && isComposing) {
      fallbackData = getFallbackCompositionData();
    }
  }

  const listeners = accumulateTwoPhaseListeners(targetInst, eventType);
  if (listeners.length > 0) {
    const event = new SyntheticCompositionEvent(eventType, domEventName, null, nativeEvent, nativeEventTarget);
    dispatchQueue.push({event, listeners});
    if (fallbackData) {
      event.data = fallbackData;
    } else {
      const customData = getDataFromCustomEvent(nativeEvent);
      if (customData !== null) {
        event.data = customData;
      }
    }
  }
}

function getNativeBeforeInputChars(domEventName, nativeEvent) {
  switch (domEventName) {
    case 'compositionend':
      return getDataFromCustomEvent(nativeEvent);
    case 'keypress':
      // Preventing a spacebar textInput in WebKit also brings back the page scroll
      // (https://code.google.com/p/chromium/issues/detail?id=355103), so the space comes
      // from keypress.
      if (nativeEvent.which !== SPACEBAR_CODE) {
        return null;
      }
      hasSpaceKeypress = true;
      return SPACEBAR_CHAR;
    case 'textInput': {
      // A space that keypress has handled is skipped; Android Chrome sends no keycodes.
      const chars = nativeEvent.data;
      return chars === SPACEBAR_CHAR && hasSpaceKeypress ? null : chars;
    }
    default:
      return null;
  }
}

function getFallbackBeforeInputChars(domEventName, nativeEvent) {
  if (isComposing) {
    if (
      domEventName === 'compositionend' ||
      (!canUseCompositionEvent && isFallbackCompositionEnd(domEventName, nativeEvent))
    ) {
      const chars = getFallbackCompositionData();
      resetFallbackComposition();
      isComposing = false;
      return chars;
    }
    return null;
  }

  switch (domEventName) {
    case 'keypress': {
      // Firefox also fires keypress where no character is inserted: for keys without one
      // (`which` is 0) and for commands. ctrl+alt is AltGr, which is no command.
      const isCommand =
        (nativeEvent.ctrlKey || nativeEvent.altKey || nativeEvent.metaKey) &&
        !(nativeEvent.ctrlKey && nativeEvent.altKey);
      if (!isCommand) {
        // IE's `char` holds an emoji of the Windows touch keyboard, which `which` cannot.
        if (nativeEvent.char && nativeEvent.char.length > 1) {
          return nativeEvent.char;
        }
        if (nativeEvent.which) {
          return String.fromCharCode(nativeEvent.which);
        }
      }
      return null;
    }
    case 'compositionend':
      return needsFallbackData(nativeEvent) ? null : nativeEvent.data;
    default:
      return null;
  }
}

function extractBeforeInputEvent(dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget) {
  const chars = canUseTextInputEvent
    ? getNativeBeforeInputChars(domEventName, nativeEvent)
    : getFallbackBeforeInputChars(domEventName, nativeEvent);
  if (!chars) {
    return;
  }
  const listeners = accumulateTwoPhaseListeners(targetInst, 'onBeforeInput');
  if (listeners.length > 0) {
    const event = new SyntheticInputEvent('onBeforeInput', 'beforeinput', null, nativeEvent, nativeEventTarget);
    dispatchQueue.push({event, listeners});
    event.data = chars;
  }
}

export function extractEvents(dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget) {
  extractCompositionEvent(dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget);
  extractBeforeInputEvent(dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget);
}
