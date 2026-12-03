// @flow
import type {DOMEventName} from './DOMEventNames';

import {registerTwoPhaseEvent} from './EventRegistry';
import {
  ANIMATION_CANCEL,
  ANIMATION_END,
  ANIMATION_ITERATION,
  ANIMATION_START,
  TRANSITION_RUN,
  TRANSITION_START,
  TRANSITION_CANCEL,
  TRANSITION_END,
} from './DOMEventNames';
import {enableCreateEventHandleAPI, enableScrollEndPolyfill} from 'shared/ReactFeatureFlags';

export const topLevelEventsToReactNames: Map<DOMEventName, string | null> = new Map();

if (enableCreateEventHandleAPI) {
  topLevelEventsToReactNames.set('beforeblur', null);
  topLevelEventsToReactNames.set('afterblur', null);
}

// Camel cased as in the prop name after `on`; the DOM event name is the lower case form.
const sameNameEvents = (
  'abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut ' +
  'drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied ' +
  'encrypted ended error fullscreenChange fullscreenError gotPointerCapture input invalid ' +
  'keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture ' +
  'mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel ' +
  'pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize ' +
  'seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart ' +
  'volumeChange scroll toggle touchMove waiting wheel' +
  (enableScrollEndPolyfill ? '' : ' scrollEnd')
).split(' ');

export function registerSimpleEvents() {
  const register = (domEventName: any, reactName: string) => {
    topLevelEventsToReactNames.set(domEventName, reactName);
    registerTwoPhaseEvent(reactName, [domEventName]);
  };
  sameNameEvents.forEach(name =>
    register(name.toLowerCase(), 'on' + name[0].toUpperCase() + name.slice(1)),
  );
  register(ANIMATION_CANCEL, 'onAnimationCancel');
  register(ANIMATION_END, 'onAnimationEnd');
  register(ANIMATION_ITERATION, 'onAnimationIteration');
  register(ANIMATION_START, 'onAnimationStart');
  register('dblclick', 'onDoubleClick');
  register('focusin', 'onFocus');
  register('focusout', 'onBlur');
  register(TRANSITION_RUN, 'onTransitionRun');
  register(TRANSITION_START, 'onTransitionStart');
  register(TRANSITION_CANCEL, 'onTransitionCancel');
  register(TRANSITION_END, 'onTransitionEnd');
}
