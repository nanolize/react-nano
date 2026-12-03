import {unstable_scheduleCallback as scheduleCallback, unstable_NormalPriority as NormalPriority} from 'scheduler';
import {
  getNearestMountedFiber, getContainerFromFiber, getActivityInstanceFromFiber,
  getSuspenseInstanceFromFiber,
} from 'react-reconciler/src/ReactFiberTreeReflection';
import {findInstanceBlockingEvent, findInstanceBlockingTarget} from './ReactDOMEventListener';
import {setReplayingEvent, resetReplayingEvent} from './CurrentReplayingEvent';
import {getInstanceFromNode, getClosestInstanceFromNode, getFiberCurrentPropsFromNode} from '../client/ReactDOMComponentTree';
import {HostRoot, ActivityComponent, SuspenseComponent} from 'react-reconciler/src/ReactWorkTags';
import {isHigherEventPriority} from 'react-reconciler/src/ReactEventPriorities';
import {isRootDehydrated} from 'react-reconciler/src/ReactFiberShellHydration';
import {dispatchReplayedFormAction} from './plugins/FormActionEventPlugin';
import {resolveUpdatePriority, runWithPriority} from '../client/ReactDOMUpdatePriority';
import {attemptContinuousHydration, attemptHydrationAtCurrentPriority} from 'react-reconciler/src/ReactFiberReconciler';
import {enableHydrationChangeEvent} from 'shared/ReactFeatureFlags';

let hasScheduledReplayAttempt = false;

// Continuous events come in five families, replayed in this order. Only the last event of a
// family is kept: {blockedOn, domEventName, eventSystemFlags, nativeEvent, targetContainers},
// where blockedOn is the dehydrated boundary or container that its target waits for, or null.
// The two pointer families keep one for each pointerId, the others use the key 0.
const continuousEventQueues = [new Map(), new Map(), new Map(), new Map(), new Map()];
const queuedOnEvents = ['focusin', 'dragenter', 'mouseover', 'pointerover', 'gotpointercapture'];
const clearedOnEvents = ['focusout', 'dragleave', 'mouseout', 'pointerout', 'lostpointercapture'];
const FIRST_POINTER_FAMILY = 3;

const queuedChangeEventTargets = [];

// {blockedOn, target, priority}. Only the first one is attempted, until nothing blocks it.
const queuedExplicitHydrationTargets = [];

// Not submit: stopPropagation would block its replay.
const discreteReplayableEvents = new Set([
  'mousedown', 'mouseup', 'touchcancel', 'touchend', 'touchstart', 'auxclick', 'dblclick',
  'pointercancel', 'pointerdown', 'pointerup', 'dragend', 'dragstart', 'drop', 'compositionend',
  'compositionstart', 'keydown', 'keypress', 'keyup', 'input', 'textInput', 'copy', 'cut', 'paste',
  'click', 'change', 'contextmenu', 'reset',
]);

export function isDiscreteEventThatRequiresHydration(eventType) {
  return discreteReplayableEvents.has(eventType);
}

const continuousEventKey = (family, nativeEvent) =>
  family < FIRST_POINTER_FAMILY ? 0 : nativeEvent.pointerId;

export function clearIfContinuousEvent(domEventName, nativeEvent) {
  let family = queuedOnEvents.indexOf(domEventName);
  if (family < 0) {
    family = clearedOnEvents.indexOf(domEventName);
  }
  if (family >= 0) {
    continuousEventQueues[family].delete(continuousEventKey(family, nativeEvent));
  }
}

function hydrateSooner(blockedOn) {
  const fiber = getInstanceFromNode(blockedOn);
  if (fiber !== null) {
    attemptContinuousHydration(fiber);
  }
}

export function queueIfContinuousEvent(blockedOn, domEventName, eventSystemFlags, targetContainer, nativeEvent) {
  const family = queuedOnEvents.indexOf(domEventName);
  if (family < 0) {
    return false;
  }
  const queue = continuousEventQueues[family];
  const key = continuousEventKey(family, nativeEvent);
  const queuedEvent = queue.get(key);
  if (queuedEvent !== undefined && queuedEvent.nativeEvent === nativeEvent) {
    // Another root's listener got the same event: one replay covers all of them.
    queuedEvent.eventSystemFlags |= eventSystemFlags;
    if (targetContainer !== null && !queuedEvent.targetContainers.includes(targetContainer)) {
      queuedEvent.targetContainers.push(targetContainer);
    }
  } else {
    if (blockedOn !== null) {
      hydrateSooner(blockedOn);
    }
    queue.set(key, {
      blockedOn,
      domEventName,
      eventSystemFlags,
      nativeEvent,
      targetContainers: [targetContainer],
    });
  }
  return true;
}

// Sets queuedTarget.blockedOn, and schedules the hydration of a boundary that blocks it.
function attemptExplicitHydrationTarget(queuedTarget) {
  let blockedOn = null;
  const targetInst = getClosestInstanceFromNode(queuedTarget.target);
  const nearestMounted = targetInst === null ? null : getNearestMountedFiber(targetInst);
  if (nearestMounted !== null) {
    const tag = nearestMounted.tag;
    if (tag === SuspenseComponent || tag === ActivityComponent) {
      blockedOn =
        tag === SuspenseComponent
          ? getSuspenseInstanceFromFiber(nearestMounted)
          : getActivityInstanceFromFiber(nearestMounted);
      if (blockedOn !== null) {
        queuedTarget.blockedOn = blockedOn;
        runWithPriority(queuedTarget.priority, () => {
          attemptHydrationAtCurrentPriority(nearestMounted);
        });
        return;
      }
    } else if (tag === HostRoot && isRootDehydrated(nearestMounted.stateNode)) {
      // A root can only be hydrated sooner by a sync update.
      blockedOn = getContainerFromFiber(nearestMounted);
    }
  }
  queuedTarget.blockedOn = blockedOn;
}

export function queueExplicitHydrationTarget(target) {
  const priority = resolveUpdatePriority();
  const queuedTarget = {blockedOn: null, target, priority};
  let i = 0;
  while (
    i < queuedExplicitHydrationTargets.length &&
    isHigherEventPriority(priority, queuedExplicitHydrationTargets[i].priority)
  ) {
    i++;
  }
  queuedExplicitHydrationTargets.splice(i, 0, queuedTarget);
  if (i === 0) {
    attemptExplicitHydrationTarget(queuedTarget);
  }
}

// Dispatches a copy of the event at its target for every container that saw it. Returns
// false while something still blocks the target.
function attemptReplayContinuousQueuedEvent(queuedEvent) {
  if (queuedEvent.blockedOn !== null) {
    return false;
  }
  const {nativeEvent, targetContainers} = queuedEvent;
  while (targetContainers.length > 0) {
    const nextBlockedOn = findInstanceBlockingEvent(nativeEvent);
    if (nextBlockedOn !== null) {
      hydrateSooner(nextBlockedOn);
      queuedEvent.blockedOn = nextBlockedOn;
      return false;
    }
    const nativeEventClone = new nativeEvent.constructor(nativeEvent.type, nativeEvent);
    setReplayingEvent(nativeEventClone);
    nativeEvent.target.dispatchEvent(nativeEventClone);
    resetReplayingEvent();
    targetContainers.shift();
  }
  return true;
}

// Fires the events that a user's change of a form control fires, in the browser's order.
function replayChangeEvent(target) {
  const dispatch = (EventConstructor, type) =>
    target.dispatchEvent(new EventConstructor(type, {bubbles: true}));
  const nodeName = target.nodeName;
  if (nodeName === 'INPUT' && (target.type === 'checkbox' || target.type === 'radio')) {
    dispatch(typeof PointerEvent === 'function' ? PointerEvent : Event, 'click');
    dispatch(Event, 'input');
  } else if ((nodeName === 'INPUT' || nodeName === 'TEXTAREA') && typeof InputEvent === 'function') {
    dispatch(InputEvent, 'input');
  }
  dispatch(Event, 'change');
}

// A function of its own: the build refuses a closure that captures a loop's binding.
function replayQueuedEvents(queue) {
  queue.forEach((queuedEvent, key) => {
    if (attemptReplayContinuousQueuedEvent(queuedEvent)) {
      queue.delete(key);
    }
  });
}

function replayUnblockedEvents() {
  hasScheduledReplayAttempt = false;
  continuousEventQueues.forEach(replayQueuedEvents);
  if (enableHydrationChangeEvent) {
    for (const target of queuedChangeEventTargets) {
      replayChangeEvent(target);
    }
    queuedChangeEventTargets.length = 0;
  }
}

// Replays synchronously, so that the events are observed before any new update is applied.
export function flushEventReplaying() {
  if (hasScheduledReplayAttempt) {
    replayUnblockedEvents();
  }
}

export function queueChangeEvent(target) {
  if (enableHydrationChangeEvent) {
    queuedChangeEventTargets.push(target);
    hasScheduledReplayAttempt = true;
  }
}

// A document's $$reactFormReplay holds form, submitter or action, formData for each submit
// that waits: the submitter (or null) becomes the action function once that has hydrated.
let lastScheduledReplayQueue = null;

function replayUnblockedFormActions(formReplayingQueue) {
  if (lastScheduledReplayQueue === formReplayingQueue) {
    lastScheduledReplayQueue = null;
  }
  for (let i = 0; i < formReplayingQueue.length; i += 3) {
    const form = formReplayingQueue[i];
    const submitterOrAction = formReplayingQueue[i + 1];
    if (typeof submitterOrAction !== 'function') {
      if (findInstanceBlockingTarget(submitterOrAction || form) === null) {
        // Not blocked and still without an action: it belongs to another React instance.
        continue;
      }
      break;
    }
    const formInst = getInstanceFromNode(form);
    if (formInst !== null) {
      const formData = formReplayingQueue[i + 2];
      formReplayingQueue.splice(i, 3);
      i -= 3;
      dispatchReplayedFormAction(formInst, form, submitterOrAction, formData);
    }
  }
}

// Remembers the last queue only: React instances that commit in turn schedule more than needed.
function scheduleReplayQueueIfNeeded(formReplayingQueue) {
  if (lastScheduledReplayQueue !== formReplayingQueue) {
    lastScheduledReplayQueue = formReplayingQueue;
    scheduleCallback(NormalPriority, () => replayUnblockedFormActions(formReplayingQueue));
  }
}

export function retryIfBlockedOn(unblocked) {
  for (const queue of continuousEventQueues) {
    queue.forEach(queuedEvent => {
      if (queuedEvent.blockedOn === unblocked) {
        queuedEvent.blockedOn = null;
        if (!hasScheduledReplayAttempt) {
          hasScheduledReplayAttempt = true;
          if (!enableHydrationChangeEvent) {
            // With the flag on, the host config's flushHydrationEvents replays them instead.
            scheduleCallback(NormalPriority, replayUnblockedEvents);
          }
        }
      }
    });
  }

  for (const queuedTarget of queuedExplicitHydrationTargets) {
    if (queuedTarget.blockedOn === unblocked) {
      queuedTarget.blockedOn = null;
    }
  }
  while (queuedExplicitHydrationTargets.length > 0) {
    const nextExplicitTarget = queuedExplicitHydrationTargets[0];
    if (nextExplicitTarget.blockedOn !== null) {
      break;
    }
    attemptExplicitHydrationTarget(nextExplicitTarget);
    if (nextExplicitTarget.blockedOn === null) {
      queuedExplicitHydrationTargets.shift();
    }
  }

  // Without an ownerDocument, `unblocked` is the document itself.
  const formReplayingQueue = (unblocked.ownerDocument || unblocked).$$reactFormReplay;
  if (formReplayingQueue != null) {
    for (let i = 0; i < formReplayingQueue.length; i += 3) {
      const form = formReplayingQueue[i];
      const submitter = formReplayingQueue[i + 1];
      const formProps = getFiberCurrentPropsFromNode(form);
      if (typeof submitter === 'function') {
        if (!formProps) {
          // Another instance's action, which may have been all that kept ours waiting.
          scheduleReplayQueueIfNeeded(formReplayingQueue);
        }
      } else if (formProps) {
        let action = null;
        if (submitter && submitter.hasAttribute('formAction')) {
          const submitterProps = getFiberCurrentPropsFromNode(submitter);
          if (submitterProps) {
            action = submitterProps.formAction;
          } else if (findInstanceBlockingTarget(submitter) !== null) {
            continue;
          }
          // An unblocked submitter without props is another instance's: no action is dispatched.
        } else {
          action = formProps.action;
        }
        if (typeof action === 'function') {
          formReplayingQueue[i + 1] = action;
        } else {
          formReplayingQueue.splice(i, 3);
          i -= 3;
        }
        scheduleReplayQueueIfNeeded(formReplayingQueue);
      }
    }
  }
}
