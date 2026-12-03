import assign from 'shared/assign';
import getEventCharCode from './getEventCharCode';

const yes = () => true;
const no = () => false;

// An interface maps each property a synthetic event copies from the native event to null (copy
// as is) or to a function of the native event that computes it. Properties are set in order.
function copied(names) {
  const fields = {};
  names.split(' ').forEach(name => {
    fields[name] = null;
  });
  return fields;
}

function createSyntheticEvent(Interface) {
  function SyntheticBaseEvent(reactName, reactEventType, targetInst, nativeEvent, nativeEventTarget) {
    this._reactName = reactName;
    this._targetInst = targetInst;
    this.type = reactEventType;
    this.nativeEvent = nativeEvent;
    this.target = nativeEventTarget;
    this.currentTarget = null;
    for (const name in Interface) {
      const compute = Interface[name];
      this[name] = compute ? compute(nativeEvent) : nativeEvent[name];
    }
    const prevented =
      nativeEvent.defaultPrevented != null
        ? nativeEvent.defaultPrevented
        : nativeEvent.returnValue === false;
    this.isDefaultPrevented = prevented ? yes : no;
    this.isPropagationStopped = no;
    return this;
  }

  // The `typeof x !== 'unknown'` tests guard old IE host objects that throw on access.
  assign(SyntheticBaseEvent.prototype, {
    preventDefault() {
      this.defaultPrevented = true;
      const event = this.nativeEvent;
      if (!event) {
        return;
      }
      if (event.preventDefault) {
        event.preventDefault();
        // eslint-disable-next-line valid-typeof
      } else if (typeof event.returnValue !== 'unknown') {
        event.returnValue = false;
      }
      this.isDefaultPrevented = yes;
    },
    stopPropagation() {
      const event = this.nativeEvent;
      if (!event) {
        return;
      }
      if (event.stopPropagation) {
        event.stopPropagation();
        // eslint-disable-next-line valid-typeof
      } else if (typeof event.cancelBubble !== 'unknown') {
        event.cancelBubble = true;
      }
      this.isPropagationStopped = yes;
    },
    // Events are no longer pooled; these stay for code written against the pooled API.
    persist() {},
    isPersistent: yes,
  });
  return SyntheticBaseEvent;
}

const EventInterface = {
  ...copied('eventPhase bubbles cancelable'),
  timeStamp: event => event.timeStamp || Date.now(),
  ...copied('defaultPrevented isTrusted'),
};
export const SyntheticEvent = createSyntheticEvent(EventInterface);

const UIEventInterface = {...EventInterface, ...copied('view detail')};
export const SyntheticUIEvent = createSyntheticEvent(UIEventInterface);

const modifierProps = {Alt: 'altKey', Control: 'ctrlKey', Meta: 'metaKey', Shift: 'shiftKey'};

function getModifierState(key) {
  const nativeEvent = this.nativeEvent;
  if (nativeEvent.getModifierState) {
    return nativeEvent.getModifierState(key);
  }
  const prop = modifierProps[key];
  return prop ? !!nativeEvent[prop] : false;
}
const modifierState = () => getModifierState;

// movementX/Y polyfill: the distance from the previous mouse event when this one is a mousemove.
let lastMovementX;
let lastMovementY;
let lastMouseEvent;

const MouseEventInterface = {
  ...UIEventInterface,
  ...copied('screenX screenY clientX clientY pageX pageY ctrlKey shiftKey altKey metaKey'),
  getModifierState: modifierState,
  ...copied('button buttons'),
  relatedTarget(event) {
    if (event.relatedTarget !== undefined) {
      return event.relatedTarget;
    }
    return event.fromElement === event.srcElement ? event.toElement : event.fromElement;
  },
  movementX(event) {
    if ('movementX' in event) {
      return event.movementX;
    }
    if (event !== lastMouseEvent) {
      const moved = lastMouseEvent && event.type === 'mousemove';
      lastMovementX = moved ? event.screenX - lastMouseEvent.screenX : 0;
      lastMovementY = moved ? event.screenY - lastMouseEvent.screenY : 0;
      lastMouseEvent = event;
    }
    return lastMovementX;
  },
  // Relies on movementX having been computed first.
  movementY: event => ('movementY' in event ? event.movementY : lastMovementY),
};
export const SyntheticMouseEvent = createSyntheticEvent(MouseEventInterface);

export const SyntheticDragEvent = createSyntheticEvent({
  ...MouseEventInterface,
  dataTransfer: null,
});

export const SyntheticFocusEvent = createSyntheticEvent({
  ...UIEventInterface,
  relatedTarget: null,
});

export const SyntheticAnimationEvent = createSyntheticEvent({
  ...EventInterface,
  ...copied('animationName elapsedTime pseudoElement'),
});

export const SyntheticClipboardEvent = createSyntheticEvent({
  ...EventInterface,
  clipboardData: event =>
    'clipboardData' in event ? event.clipboardData : window.clipboardData,
});

export const SyntheticCompositionEvent = createSyntheticEvent({...EventInterface, data: null});

export const SyntheticInputEvent = SyntheticCompositionEvent;

// Names older browsers gave to keys.
const legacyKeys = {
  Esc: 'Escape',
  Spacebar: ' ',
  Left: 'ArrowLeft',
  Up: 'ArrowUp',
  Right: 'ArrowRight',
  Down: 'ArrowDown',
  Del: 'Delete',
  Win: 'OS',
  Menu: 'ContextMenu',
  Apps: 'ContextMenu',
  Scroll: 'ScrollLock',
  MozPrintableKey: 'Unidentified',
};

// keyCode -> key for the keys that don't depend on the keyboard layout.
const keysByCode = {
  8: 'Backspace',
  9: 'Tab',
  12: 'Clear',
  13: 'Enter',
  16: 'Shift',
  17: 'Control',
  18: 'Alt',
  19: 'Pause',
  20: 'CapsLock',
  27: 'Escape',
  32: ' ',
  33: 'PageUp',
  34: 'PageDown',
  35: 'End',
  36: 'Home',
  37: 'ArrowLeft',
  38: 'ArrowUp',
  39: 'ArrowRight',
  40: 'ArrowDown',
  45: 'Insert',
  46: 'Delete',
  144: 'NumLock',
  145: 'ScrollLock',
  224: 'Meta',
};
for (let n = 1; n <= 12; n++) {
  keysByCode[111 + n] = 'F' + n;
}

const isKeyPress = event => event.type === 'keypress';
const isKeyUpOrDown = event => event.type === 'keydown' || event.type === 'keyup';

function getEventKey(event) {
  if (event.key) {
    const key = legacyKeys[event.key] || event.key;
    if (key !== 'Unidentified') {
      return key;
    }
  }
  if (isKeyPress(event)) {
    const charCode = getEventCharCode(event);
    return charCode === 13 ? 'Enter' : String.fromCharCode(charCode);
  }
  return isKeyUpOrDown(event) ? keysByCode[event.keyCode] || 'Unidentified' : '';
}

const charCodeOnKeyPress = event => (isKeyPress(event) ? getEventCharCode(event) : 0);
const keyCodeOnKeyUpOrDown = event => (isKeyUpOrDown(event) ? event.keyCode : 0);

export const SyntheticKeyboardEvent = createSyntheticEvent({
  ...UIEventInterface,
  key: getEventKey,
  ...copied('code location ctrlKey shiftKey altKey metaKey repeat locale'),
  getModifierState: modifierState,
  charCode: charCodeOnKeyPress,
  keyCode: keyCodeOnKeyUpOrDown,
  which: event => charCodeOnKeyPress(event) || keyCodeOnKeyUpOrDown(event),
});

export const SyntheticPointerEvent = createSyntheticEvent({
  ...MouseEventInterface,
  ...copied(
    'pointerId width height pressure tangentialPressure tiltX tiltY twist pointerType isPrimary',
  ),
});

export const SyntheticSubmitEvent = createSyntheticEvent({...EventInterface, submitter: null});

export const SyntheticTouchEvent = createSyntheticEvent({
  ...UIEventInterface,
  ...copied('touches targetTouches changedTouches altKey metaKey ctrlKey shiftKey'),
  getModifierState: modifierState,
});

export const SyntheticTransitionEvent = createSyntheticEvent({
  ...EventInterface,
  ...copied('propertyName elapsedTime pseudoElement'),
});

// The first of these properties the event has, negated unless it is the standard one (the
// legacy wheelDelta* grow in the opposite direction).
const wheelDelta = (standard, ...legacy) => event => {
  if (standard in event) {
    return event[standard];
  }
  for (let i = 0; i < legacy.length; i++) {
    if (legacy[i] in event) {
      return -event[legacy[i]];
    }
  }
  return 0;
};

export const SyntheticWheelEvent = createSyntheticEvent({
  ...MouseEventInterface,
  deltaX: wheelDelta('deltaX', 'wheelDeltaX'),
  deltaY: wheelDelta('deltaY', 'wheelDeltaY', 'wheelDelta'),
  ...copied('deltaZ deltaMode'),
});

export const SyntheticToggleEvent = createSyntheticEvent({
  ...EventInterface,
  ...copied('newState oldState source'),
});
