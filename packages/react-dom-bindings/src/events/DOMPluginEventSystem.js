// @flow
import type {Fiber} from 'react-reconciler/src/ReactInternalTypes';
import type {ReactSyntheticEvent} from './ReactSyntheticEventType';

import {allNativeEvents} from './EventRegistry';
import {
  SHOULD_NOT_DEFER_CLICK_FOR_FB_SUPPORT_MODE,
  IS_LEGACY_FB_SUPPORT_MODE,
  SHOULD_NOT_PROCESS_POLYFILL_EVENT_PLUGINS,
  IS_CAPTURE_PHASE,
  IS_EVENT_HANDLE_NON_MANAGED_NODE,
  IS_NON_DELEGATED,
} from './EventSystemFlags';
import {isReplayingEvent} from './CurrentReplayingEvent';
import {
  HostRoot,
  HostPortal,
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
  ScopeComponent,
} from 'react-reconciler/src/ReactWorkTags';
import {getLowestCommonAncestor} from 'react-reconciler/src/ReactFiberTreeReflection';
import getEventTarget from './getEventTarget';
import {
  getClosestInstanceFromNode,
  getEventListenerSet,
  getEventHandlerListeners,
} from '../client/ReactDOMComponentTree';
import {COMMENT_NODE, DOCUMENT_NODE} from '../client/HTMLNodeType';
import {batchedUpdates} from './ReactDOMUpdateBatching';
import getListener from './getListener';
import {passiveBrowserEventsSupported} from './checkPassiveEvents';
import {
  enableLegacyFBSupport,
  enableCreateEventHandleAPI,
  enableScopeAPI,
  disableCommentsAsDOMContainers,
  enableScrollEndPolyfill,
} from 'shared/ReactFeatureFlags';
import {createEventListenerWrapperWithPriority} from './ReactDOMEventListener';
import {
  removeEventListener,
  addEventCaptureListener,
  addEventBubbleListener,
  addEventBubbleListenerWithPassiveFlag,
  addEventCaptureListenerWithPassiveFlag,
} from './EventListener';
import * as BeforeInputEventPlugin from './plugins/BeforeInputEventPlugin';
import * as ChangeEventPlugin from './plugins/ChangeEventPlugin';
import * as EnterLeaveEventPlugin from './plugins/EnterLeaveEventPlugin';
import * as SelectEventPlugin from './plugins/SelectEventPlugin';
import * as SimpleEventPlugin from './plugins/SimpleEventPlugin';
import * as FormActionEventPlugin from './plugins/FormActionEventPlugin';
import * as ScrollEndEventPlugin from './plugins/ScrollEndEventPlugin';

import reportGlobalError from 'shared/reportGlobalError';
import {runWithFiberInDEV} from 'react-reconciler/src/ReactCurrentFiber';

type DispatchListener = {
  instance: null | Fiber,
  listener: Function,
  currentTarget: EventTarget,
};
export type DispatchQueue = Array<{
  event: ReactSyntheticEvent,
  listeners: Array<DispatchListener>,
}>;

// These keep state between events or emulate both phases themselves, so they
// only run for the native bubble phase of delegated events.
const polyfillPlugins = [
  EnterLeaveEventPlugin,
  ChangeEventPlugin,
  SelectEventPlugin,
  BeforeInputEventPlugin,
];

SimpleEventPlugin.registerEvents();
polyfillPlugins.forEach(plugin => plugin.registerEvents());
if (enableScrollEndPolyfill) {
  ScrollEndEventPlugin.registerEvents();
}

// Media events do not bubble and are attached to the media element itself.
export const mediaEventTypes = [
  'abort',
  'canplay',
  'canplaythrough',
  'durationchange',
  'emptied',
  'encrypted',
  'ended',
  'error',
  'loadeddata',
  'loadedmetadata',
  'loadstart',
  'pause',
  'play',
  'playing',
  'progress',
  'ratechange',
  'resize',
  'seeked',
  'seeking',
  'stalled',
  'suspend',
  'timeupdate',
  'volumechange',
  'waiting',
];

// Events that bubble inconsistently: listened to on the target element, never on the root.
export const nonDelegatedEvents = new Set([
  'beforetoggle',
  'cancel',
  'close',
  'invalid',
  'load',
  'scroll',
  'scrollend',
  'toggle',
  ...mediaEventTypes,
]);

function executeDispatch(event, listener, currentTarget) {
  event.currentTarget = currentTarget;
  try {
    listener(event);
  } catch (error) {
    reportGlobalError(error);
  }
  event.currentTarget = null;
}

// Listeners are stored target first: capture runs them from the end. Propagation
// stops between instances, not between the listeners of one instance.
export function processDispatchQueue(dispatchQueue, eventSystemFlags) {
  const inCapturePhase = (eventSystemFlags & IS_CAPTURE_PHASE) !== 0;
  for (let i = 0; i < dispatchQueue.length; i++) {
    const {event, listeners} = dispatchQueue[i];
    const count = listeners.length;
    let previousInstance;
    for (let j = 0; j < count; j++) {
      const {instance, currentTarget, listener} =
        listeners[inCapturePhase ? count - 1 - j : j];
      if (instance !== previousInstance && event.isPropagationStopped()) {
        break;
      }
      if (__DEV__ && instance !== null) {
        runWithFiberInDEV(
          instance,
          executeDispatch,
          event,
          listener,
          currentTarget,
        );
      } else {
        executeDispatch(event, listener, currentTarget);
      }
      previousInstance = instance;
    }
  }
}

function dispatchEventsForPlugins(
  domEventName,
  eventSystemFlags,
  nativeEvent,
  targetInst,
  targetContainer,
) {
  const dispatchQueue = [];
  const args = [
    dispatchQueue,
    domEventName,
    targetInst,
    nativeEvent,
    getEventTarget(nativeEvent),
    eventSystemFlags,
    targetContainer,
  ];
  SimpleEventPlugin.extractEvents(...args);
  if ((eventSystemFlags & SHOULD_NOT_PROCESS_POLYFILL_EVENT_PLUGINS) === 0) {
    polyfillPlugins.forEach(plugin => plugin.extractEvents(...args));
    FormActionEventPlugin.extractEvents(...args);
  }
  if (enableScrollEndPolyfill) {
    ScrollEndEventPlugin.extractEvents(...args);
  }
  processDispatchQueue(dispatchQueue, eventSystemFlags);
}

export function getListenerSetKey(domEventName, capture) {
  return `${domEventName}__${capture ? 'capture' : 'bubble'}`;
}

function listenOnce(target, domEventName, eventSystemFlags, capture) {
  const listenerSet = getEventListenerSet(target);
  const key = getListenerSetKey(domEventName, capture);
  if (!listenerSet.has(key)) {
    addTrappedEventListener(target, domEventName, eventSystemFlags, capture);
    listenerSet.add(key);
  }
}

export function listenToNonDelegatedEvent(domEventName, targetElement) {
  if (__DEV__) {
    if (!nonDelegatedEvents.has(domEventName)) {
      console.error(
        'Did not expect a listenToNonDelegatedEvent() call for "%s". ' +
          'This is a bug in React. Please file an issue.',
        domEventName,
      );
    }
  }
  listenOnce(targetElement, domEventName, IS_NON_DELEGATED, false);
}

export function listenToNativeEvent(
  domEventName,
  isCapturePhaseListener,
  target,
) {
  if (__DEV__) {
    if (nonDelegatedEvents.has(domEventName) && !isCapturePhaseListener) {
      console.error(
        'Did not expect a listenToNativeEvent() call for "%s" in the bubble phase. ' +
          'This is a bug in React. Please file an issue.',
        domEventName,
      );
    }
  }
  addTrappedEventListener(
    target,
    domEventName,
    isCapturePhaseListener ? IS_CAPTURE_PHASE : 0,
    isCapturePhaseListener,
  );
}

// For createEventHandle on a target that is no DOM element, such as window.
export function listenToNativeEventForNonManagedEventTarget(
  domEventName,
  isCapturePhaseListener,
  target,
) {
  listenOnce(
    target,
    domEventName,
    isCapturePhaseListener
      ? IS_EVENT_HANDLE_NON_MANAGED_NODE | IS_CAPTURE_PHASE
      : IS_EVENT_HANDLE_NON_MANAGED_NODE,
    isCapturePhaseListener,
  );
}

const listeningMarker = '_reactListening' + Math.random().toString(36).slice(2);

export function listenToAllSupportedEvents(rootContainerElement) {
  if (rootContainerElement[listeningMarker]) {
    return;
  }
  rootContainerElement[listeningMarker] = true;
  allNativeEvents.forEach(domEventName => {
    if (domEventName === 'selectionchange') {
      return;
    }
    if (!nonDelegatedEvents.has(domEventName)) {
      listenToNativeEvent(domEventName, false, rootContainerElement);
    }
    listenToNativeEvent(domEventName, true, rootContainerElement);
  });
  // selectionchange does not bubble: it is listened to once on the document.
  const ownerDocument =
    rootContainerElement.nodeType === DOCUMENT_NODE
      ? rootContainerElement
      : rootContainerElement.ownerDocument;
  if (ownerDocument !== null && !ownerDocument[listeningMarker]) {
    ownerDocument[listeningMarker] = true;
    listenToNativeEvent('selectionchange', false, ownerDocument);
  }
}

function addTrappedEventListener(
  targetContainer,
  domEventName,
  eventSystemFlags,
  isCapturePhaseListener,
  isDeferredListenerForLegacyFBSupport,
) {
  let listener = createEventListenerWrapperWithPriority(
    targetContainer,
    domEventName,
    eventSystemFlags,
  );
  // Browsers make these passive on the document only. React listened there
  // once, and keeps that behavior on the roots.
  const isPassive =
    passiveBrowserEventsSupported &&
    (domEventName === 'touchstart' ||
      domEventName === 'touchmove' ||
      domEventName === 'wheel');

  let unsubscribeListener;
  if (enableLegacyFBSupport && isDeferredListenerForLegacyFBSupport) {
    // A listener for one event on the document (a document container is its own target).
    targetContainer =
      targetContainer.nodeType === DOCUMENT_NODE
        ? targetContainer
        : targetContainer.ownerDocument;
    const dispatch = listener;
    listener = function (...args) {
      removeEventListener(
        targetContainer,
        domEventName,
        unsubscribeListener,
        isCapturePhaseListener,
      );
      return dispatch.apply(this, args);
    };
  }
  if (isPassive) {
    unsubscribeListener = (
      isCapturePhaseListener
        ? addEventCaptureListenerWithPassiveFlag
        : addEventBubbleListenerWithPassiveFlag
    )(targetContainer, domEventName, listener, true);
  } else {
    unsubscribeListener = (
      isCapturePhaseListener ? addEventCaptureListener : addEventBubbleListener
    )(targetContainer, domEventName, listener);
  }
}

function isMatchingRootContainer(container, targetContainer) {
  return (
    container === targetContainer ||
    (!disableCommentsAsDOMContainers &&
      container.nodeType === COMMENT_NODE &&
      container.parentNode === targetContainer)
  );
}

const isRootOrPortal = fiber =>
  fiber.tag === HostRoot || fiber.tag === HostPortal;

// The fiber to dispatch from for an event that the listener of targetContainer
// received: targetInst, or, when targetInst belongs to another root or portal
// that lies in this container's DOM, the host fiber around that one's
// container. Null when this listener is not the one to handle the event.
function findDispatchAncestor(targetInst, targetContainer) {
  let ancestor = targetInst;
  let node = targetInst;
  while (node !== null) {
    if (isRootOrPortal(node)) {
      const container = node.stateNode.containerInfo;
      if (isMatchingRootContainer(container, targetContainer)) {
        return ancestor;
      }
      if (node.tag === HostPortal) {
        // A portal of this root: its own listener dispatches, and the event
        // reaches this root's fibers from there.
        for (let above = node.return; above !== null; above = above.return) {
          if (
            isRootOrPortal(above) &&
            isMatchingRootContainer(
              above.stateNode.containerInfo,
              targetContainer,
            )
          ) {
            return null;
          }
        }
      }
      let hostFiber = null;
      for (
        let domNode = container;
        domNode !== null && hostFiber === null;
        domNode = domNode.parentNode
      ) {
        const closest = getClosestInstanceFromNode(domNode);
        if (closest === null) {
          return null;
        }
        const tag = closest.tag;
        if (
          tag === HostComponent ||
          tag === HostText ||
          tag === HostHoistable ||
          tag === HostSingleton
        ) {
          hostFiber = closest;
        }
      }
      if (hostFiber !== null) {
        node = ancestor = hostFiber;
        continue;
      }
    }
    node = node.return;
  }
  return null;
}

export function dispatchEventForPluginEventSystem(
  domEventName,
  eventSystemFlags,
  nativeEvent,
  targetInst,
  targetContainer,
) {
  let ancestorInst = targetInst;
  if (
    (eventSystemFlags &
      (IS_EVENT_HANDLE_NON_MANAGED_NODE | IS_NON_DELEGATED)) ===
    0
  ) {
    if (
      enableLegacyFBSupport &&
      domEventName === 'click' &&
      (eventSystemFlags & SHOULD_NOT_DEFER_CLICK_FOR_FB_SUPPORT_MODE) === 0 &&
      !isReplayingEvent(nativeEvent)
    ) {
      // The click is handled again from the document, after FB's own delegated listeners.
      addTrappedEventListener(
        targetContainer,
        domEventName,
        IS_LEGACY_FB_SUPPORT_MODE,
        false,
        true,
      );
      return;
    }
    if (targetInst !== null) {
      ancestorInst = findDispatchAncestor(targetInst, targetContainer);
      if (ancestorInst === null) {
        return;
      }
    }
  }
  batchedUpdates(() =>
    dispatchEventsForPlugins(
      domEventName,
      eventSystemFlags,
      nativeEvent,
      ancestorInst,
      targetContainer,
    ),
  );
}

function isHostElementFiber(fiber) {
  const tag = fiber.tag;
  return (
    (tag === HostComponent || tag === HostHoistable || tag === HostSingleton) &&
    fiber.stateNode !== null
  );
}

function pushEventHandleListeners(
  listeners,
  instance,
  handleTarget,
  currentTarget,
  type,
  capture,
) {
  const handleListeners = getEventHandlerListeners(handleTarget);
  if (handleListeners !== null) {
    handleListeners.forEach(entry => {
      if (entry.type === type && entry.capture === capture) {
        listeners.push({instance, listener: entry.callback, currentTarget});
      }
    });
  }
}

function pushPropListener(listeners, instance, registrationName, toFront) {
  const listener = getListener(instance, registrationName);
  if (listener != null) {
    const entry = {instance, listener, currentTarget: instance.stateNode};
    if (toFront) {
      listeners.unshift(entry);
    } else {
      listeners.push(entry);
    }
  }
}

export function accumulateSinglePhaseListeners(
  targetFiber,
  reactName,
  nativeEventType,
  inCapturePhase,
  accumulateTargetOnly,
  nativeEvent,
) {
  const propName =
    reactName !== null && inCapturePhase ? reactName + 'Capture' : reactName;
  let listeners = [];
  let lastHostComponent = null;
  for (let instance = targetFiber; instance !== null; instance = instance.return) {
    if (isHostElementFiber(instance)) {
      lastHostComponent = instance.stateNode;
      if (enableCreateEventHandleAPI) {
        pushEventHandleListeners(
          listeners,
          instance,
          lastHostComponent,
          lastHostComponent,
          nativeEventType,
          inCapturePhase,
        );
      }
      if (propName !== null) {
        pushPropListener(listeners, instance, propName, false);
      }
    } else if (
      enableCreateEventHandleAPI &&
      enableScopeAPI &&
      instance.tag === ScopeComponent &&
      lastHostComponent !== null &&
      instance.stateNode !== null
    ) {
      pushEventHandleListeners(
        listeners,
        instance,
        instance.stateNode,
        lastHostComponent,
        nativeEventType,
        inCapturePhase,
      );
    }
    if (accumulateTargetOnly) {
      break;
    }
    // beforeblur fires during commit, for a subtree that is being hidden or
    // deleted: listeners at and below the fiber that goes away are dropped.
    if (enableCreateEventHandleAPI && nativeEvent.type === 'beforeblur') {
      const detached = nativeEvent._detachedInterceptFiber;
      if (
        detached !== null &&
        (detached === instance || detached === instance.alternate)
      ) {
        listeners = [];
      }
    }
  }
  return listeners;
}

// Emulates both phases for the plugins that only run in the bubble phase
// (BeforeInput, Change, Select, ScrollEnd): capture listeners root first, then
// bubble listeners target first.
export function accumulateTwoPhaseListeners(targetFiber, reactName) {
  const listeners = [];
  for (let instance = targetFiber; instance !== null; instance = instance.return) {
    if (isHostElementFiber(instance)) {
      pushPropListener(listeners, instance, reactName + 'Capture', true);
      pushPropListener(listeners, instance, reactName, false);
    }
    if (instance.tag === HostRoot) {
      return listeners;
    }
  }
  // No root above: the target is unmounted and gets no event.
  return [];
}

function getParent(inst) {
  if (inst === null) {
    return null;
  }
  do {
    inst = inst.return;
  } while (inst && inst.tag !== HostComponent && inst.tag !== HostSingleton);
  return inst || null;
}

function accumulateEnterLeaveListenersForEvent(
  dispatchQueue,
  event,
  target,
  common,
  inCapturePhase,
) {
  const listeners = [];
  for (
    let instance = target;
    instance !== null &&
    instance !== common &&
    (instance.alternate === null || instance.alternate !== common);
    instance = instance.return
  ) {
    if (isHostElementFiber(instance)) {
      pushPropListener(listeners, instance, event._reactName, inCapturePhase);
    }
  }
  if (listeners.length !== 0) {
    dispatchQueue.push({event, listeners});
  }
}

// For EnterLeaveEventPlugin: leave runs from `from` up to the common ancestor,
// enter from that ancestor down to `to`.
export function accumulateEnterLeaveTwoPhaseListeners(
  dispatchQueue,
  leaveEvent,
  enterEvent,
  from,
  to,
) {
  const common =
    from && to ? getLowestCommonAncestor(from, to, getParent) : null;
  if (from !== null) {
    accumulateEnterLeaveListenersForEvent(
      dispatchQueue,
      leaveEvent,
      from,
      common,
      false,
    );
  }
  if (to !== null && enterEvent !== null) {
    accumulateEnterLeaveListenersForEvent(
      dispatchQueue,
      enterEvent,
      to,
      common,
      true,
    );
  }
}

export function accumulateEventHandleNonManagedNodeListeners(
  reactEventType,
  currentTarget,
  inCapturePhase,
) {
  const listeners = [];
  pushEventHandleListeners(
    listeners,
    null,
    currentTarget,
    currentTarget,
    reactEventType,
    inCapturePhase,
  );
  return listeners;
}
