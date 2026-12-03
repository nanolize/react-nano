import {
  isDiscreteEventThatRequiresHydration,
  clearIfContinuousEvent,
  queueIfContinuousEvent,
} from './ReactDOMEventReplaying';
import {attemptSynchronousHydration} from 'react-reconciler/src/ReactFiberReconciler';
import {
  getNearestMountedFiber,
  getContainerFromFiber,
  getActivityInstanceFromFiber,
  getSuspenseInstanceFromFiber,
} from 'react-reconciler/src/ReactFiberTreeReflection';
import {
  HostRoot,
  ActivityComponent,
  SuspenseComponent,
} from 'react-reconciler/src/ReactWorkTags';
import {IS_CAPTURE_PHASE} from './EventSystemFlags';
import getEventTarget from './getEventTarget';
import {
  getInstanceFromNode,
  getClosestInstanceFromNode,
} from '../client/ReactDOMComponentTree';
import {dispatchEventForPluginEventSystem} from './DOMPluginEventSystem';
import {
  getCurrentUpdatePriority,
  setCurrentUpdatePriority,
} from '../client/ReactDOMUpdatePriority';
import {
  getCurrentPriorityLevel,
  IdlePriority,
  ImmediatePriority,
  UserBlockingPriority,
} from 'react-reconciler/src/Scheduler';
import {
  DiscreteEventPriority,
  ContinuousEventPriority,
  DefaultEventPriority,
  IdleEventPriority,
} from 'react-reconciler/src/ReactEventPriorities';
import ReactSharedInternals from 'shared/ReactSharedInternals';
import {isRootDehydrated} from 'react-reconciler/src/ReactFiberShellHydration';

let enabled = true;

export function setEnabled(value) {
  enabled = !!value;
}

export function isEnabled() {
  return enabled;
}

export function createEventListenerWrapper(
  targetContainer,
  domEventName,
  eventSystemFlags,
) {
  return dispatchEvent.bind(
    null,
    domEventName,
    eventSystemFlags,
    targetContainer,
  );
}

export function createEventListenerWrapperWithPriority(
  targetContainer,
  domEventName,
  eventSystemFlags,
) {
  const priority = getEventPriority(domEventName);
  return priority === DiscreteEventPriority ||
    priority === ContinuousEventPriority
    ? dispatchWithPriority.bind(
        null,
        priority,
        domEventName,
        eventSystemFlags,
        targetContainer,
      )
    : createEventListenerWrapper(
        targetContainer,
        domEventName,
        eventSystemFlags,
      );
}

function dispatchWithPriority(
  priority,
  domEventName,
  eventSystemFlags,
  container,
  nativeEvent,
) {
  const prevTransition = ReactSharedInternals.T;
  ReactSharedInternals.T = null;
  const prevPriority = getCurrentUpdatePriority();
  try {
    setCurrentUpdatePriority(priority);
    dispatchEvent(domEventName, eventSystemFlags, container, nativeEvent);
  } finally {
    setCurrentUpdatePriority(prevPriority);
    ReactSharedInternals.T = prevTransition;
  }
}

export function dispatchEvent(
  domEventName,
  eventSystemFlags,
  targetContainer,
  nativeEvent,
) {
  if (!enabled) {
    return;
  }
  const dispatchTo = targetInst =>
    dispatchEventForPluginEventSystem(
      domEventName,
      eventSystemFlags,
      nativeEvent,
      targetInst,
      targetContainer,
    );

  let blockedOn = findInstanceBlockingEvent(nativeEvent);
  if (blockedOn === null) {
    dispatchTo(return_targetInst);
    clearIfContinuousEvent(domEventName, nativeEvent);
    return;
  }
  if (
    queueIfContinuousEvent(
      blockedOn,
      domEventName,
      eventSystemFlags,
      targetContainer,
      nativeEvent,
    )
  ) {
    nativeEvent.stopPropagation();
    return;
  }
  // Queueing accumulates, so the queue is only cleared when nothing was queued.
  clearIfContinuousEvent(domEventName, nativeEvent);

  if (
    eventSystemFlags & IS_CAPTURE_PHASE &&
    isDiscreteEventThatRequiresHydration(domEventName)
  ) {
    // Hydrate boundary after boundary until the target is reachable or one stays blocked.
    while (blockedOn !== null) {
      const fiber = getInstanceFromNode(blockedOn);
      if (fiber !== null) {
        attemptSynchronousHydration(fiber);
      }
      const nextBlockedOn = findInstanceBlockingEvent(nativeEvent);
      if (nextBlockedOn === null) {
        dispatchTo(return_targetInst);
      }
      if (nextBlockedOn === blockedOn) {
        break;
      }
      blockedOn = nextBlockedOn;
    }
    if (blockedOn !== null) {
      nativeEvent.stopPropagation();
    }
    return;
  }
  // Not replayable: dispatched without a target, for whatever traces events.
  dispatchTo(null);
}

export function findInstanceBlockingEvent(nativeEvent) {
  return findInstanceBlockingTarget(getEventTarget(nativeEvent));
}

// Second result of findInstanceBlockingTarget: the fiber to dispatch to when nothing blocks.
export let return_targetInst = null;

// Returns the dehydrated Suspense or Activity instance, or the dehydrated root's
// container, that has to hydrate before an event on targetNode can be dispatched.
export function findInstanceBlockingTarget(targetNode) {
  return_targetInst = null;
  const targetInst = getClosestInstanceFromNode(targetNode);
  if (targetInst === null) {
    return null;
  }
  const nearestMounted = getNearestMountedFiber(targetInst);
  if (nearestMounted === null) {
    return null;
  }
  const tag = nearestMounted.tag;
  if (tag === SuspenseComponent) {
    return getSuspenseInstanceFromFiber(nearestMounted);
  }
  if (tag === ActivityComponent) {
    return getActivityInstanceFromFiber(nearestMounted);
  }
  if (tag === HostRoot) {
    return isRootDehydrated(nearestMounted.stateNode)
      ? getContainerFromFiber(nearestMounted)
      : null;
  }
  // An event that arrives before its component's mount is committed (an img
  // load) is treated like one outside React.
  if (nearestMounted === targetInst) {
    return_targetInst = targetInst;
  }
  return null;
}

const words = text => new Set(text.split(' '));

const discreteEvents = words(
  'beforetoggle cancel click close contextmenu copy cut auxclick dblclick ' +
    'dragend dragstart drop focusin focusout input invalid keydown keypress ' +
    'keyup mousedown mouseup paste pause play pointercancel pointerdown ' +
    'pointerup ratechange reset seeked submit toggle touchcancel touchend ' +
    'touchstart volumechange change selectionchange textInput ' +
    'compositionstart compositionend compositionupdate beforeblur afterblur ' +
    'beforeinput blur fullscreenchange fullscreenerror focus hashchange ' +
    'popstate select selectstart',
);
const continuousEvents = words(
  'drag dragenter dragexit dragleave dragover mousemove mouseout mouseover ' +
    'pointermove pointerout pointerover resize scroll touchmove wheel ' +
    'mouseenter mouseleave pointerenter pointerleave',
);

export function getEventPriority(domEventName) {
  if (discreteEvents.has(domEventName)) {
    return DiscreteEventPriority;
  }
  if (continuousEvents.has(domEventName)) {
    return ContinuousEventPriority;
  }
  if (domEventName === 'message') {
    // Possibly inside a Scheduler task, which runs from a message event.
    switch (getCurrentPriorityLevel()) {
      case ImmediatePriority:
        return DiscreteEventPriority;
      case UserBlockingPriority:
        return ContinuousEventPriority;
      case IdlePriority:
        return IdleEventPriority;
    }
  }
  return DefaultEventPriority;
}
