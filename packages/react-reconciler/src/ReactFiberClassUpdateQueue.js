/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Lanes, Lane} from './ReactFiberLane';

import {
  NoLane,
  NoLanes,
  OffscreenLane,
  isSubsetOfLanes,
  mergeLanes,
  removeLanes,
  isTransitionLane,
  intersectLanes,
  markRootEntangled,
} from './ReactFiberLane';
import {
  enterDisallowedContextReadInDEV,
  exitDisallowedContextReadInDEV,
} from './ReactFiberNewContext';
import {
  Callback,
  Visibility,
  ShouldCapture,
  DidCapture,
} from './ReactFiberFlags';
import getComponentNameFromFiber from './getComponentNameFromFiber';
import {StrictLegacyMode} from './ReactTypeOfMode';
import {
  markSkippedUpdateLanes,
  isUnsafeClassRenderPhaseUpdate,
  getWorkInProgressRootRenderLanes,
} from './ReactFiberWorkLoop';
import {
  enqueueConcurrentClassUpdate,
  unsafe_markUpdateLaneFromFiberToRoot,
} from './ReactFiberConcurrentUpdates';
import {setIsStrictModeForDevtools} from './ReactFiberDevToolsHook';
import assign from 'shared/assign';
import {
  peekEntangledActionLane,
  peekEntangledActionThenable,
} from './ReactFiberAsyncAction';

export type Update<State> = {
  lane: Lane,
  tag: 0 | 1 | 2 | 3,
  payload: any,
  callback: (() => mixed) | null,
  next: Update<State> | null,
};

// `pending` is a circular list whose value is the last update (pending.next is the first).
export type SharedQueue<State> = {
  pending: Update<State> | null,
  lanes: Lanes,
  hiddenCallbacks: Array<() => mixed> | null,
};

// The base list is a null-terminated list of updates that were skipped or follow a skipped one;
// current and work-in-progress queues share `shared`.
export type UpdateQueue<State> = {
  baseState: State,
  firstBaseUpdate: Update<State> | null,
  lastBaseUpdate: Update<State> | null,
  shared: SharedQueue<State>,
  callbacks: Array<() => mixed> | null,
};

export const UpdateState = 0;
export const ReplaceState = 1;
export const ForceUpdate = 2;
export const CaptureUpdate = 3;

let hasForceUpdate = false;
let didReadFromEntangledAsyncAction = false;

let warnedAboutNestedUpdate = false;
let queueInProgress = null;
export let resetCurrentlyProcessingQueue;
if (__DEV__) {
  resetCurrentlyProcessingQueue = () => {
    queueInProgress = null;
  };
}

const makeUpdate = (lane, tag, payload, callback) => ({
  lane,
  tag,
  payload,
  callback,
  next: null,
});

export function initializeUpdateQueue(fiber) {
  fiber.updateQueue = {
    baseState: fiber.memoizedState,
    firstBaseUpdate: null,
    lastBaseUpdate: null,
    shared: {pending: null, lanes: NoLanes, hiddenCallbacks: null},
    callbacks: null,
  };
}

function copyQueue(source, firstBaseUpdate, lastBaseUpdate, callbacks) {
  return {
    baseState: source.baseState,
    firstBaseUpdate,
    lastBaseUpdate,
    shared: source.shared,
    callbacks,
  };
}

export function cloneUpdateQueue(current, workInProgress) {
  const source = current.updateQueue;
  if (workInProgress.updateQueue === source) {
    workInProgress.updateQueue = copyQueue(
      source,
      source.firstBaseUpdate,
      source.lastBaseUpdate,
      null,
    );
  }
}

export function createUpdate(lane) {
  return makeUpdate(lane, UpdateState, null, null);
}

export function enqueueUpdate(fiber, update, lane) {
  const updateQueue = fiber.updateQueue;
  if (updateQueue === null) {
    // The fiber has already unmounted.
    return null;
  }
  const shared = updateQueue.shared;

  if (__DEV__ && queueInProgress === shared && !warnedAboutNestedUpdate) {
    warnedAboutNestedUpdate = true;
    console.error(
      'An update (setState, replaceState, or forceUpdate) was scheduled ' +
        'from inside an update function. Update functions should be pure, ' +
        'with zero side-effects. Consider using componentDidUpdate or a ' +
        'callback.\n\nPlease update the following component: %s',
      getComponentNameFromFiber(fiber),
    );
  }

  if (!isUnsafeClassRenderPhaseUpdate(fiber)) {
    return enqueueConcurrentClassUpdate(fiber, shared, update, lane);
  }
  // Legacy render-phase update: goes straight onto the queue so the current render pass sees it.
  const last = shared.pending;
  if (last === null) {
    update.next = update;
  } else {
    update.next = last.next;
    last.next = update;
  }
  shared.pending = update;
  return unsafe_markUpdateLaneFromFiberToRoot(fiber, lane);
}

export function entangleTransitions(root, fiber, lane) {
  const updateQueue = fiber.updateQueue;
  if (updateQueue === null || !isTransitionLane(lane)) {
    return;
  }
  const shared = updateQueue.shared;
  // Lanes that already finished on the root no longer need entangling.
  const entangled = mergeLanes(
    intersectLanes(shared.lanes, root.pendingLanes),
    lane,
  );
  shared.lanes = entangled;
  markRootEntangled(root, entangled);
}

export function enqueueCapturedUpdate(workInProgress, capturedUpdate) {
  const queue = workInProgress.updateQueue;
  const current = workInProgress.alternate;
  if (current !== null && current.updateQueue === queue) {
    // A captured update must stay out of the current queue: append to a copy of the base list
    // (the copies carry no callbacks).
    let first = null;
    let last = null;
    for (let u = queue.firstBaseUpdate; u !== null; u = u.next) {
      const copy = makeUpdate(u.lane, u.tag, u.payload, null);
      if (last === null) {
        first = copy;
      } else {
        last.next = copy;
      }
      last = copy;
    }
    if (last === null) {
      first = capturedUpdate;
    } else {
      last.next = capturedUpdate;
    }
    workInProgress.updateQueue = copyQueue(
      queue,
      first,
      capturedUpdate,
      queue.callbacks,
    );
    return;
  }

  const last = queue.lastBaseUpdate;
  if (last === null) {
    queue.firstBaseUpdate = capturedUpdate;
  } else {
    last.next = capturedUpdate;
  }
  queue.lastBaseUpdate = capturedUpdate;
}

function resolvePayload(workInProgress, payload, instance, prevState, props) {
  if (typeof payload !== 'function') {
    return payload;
  }
  if (__DEV__) {
    enterDisallowedContextReadInDEV();
  }
  const result = payload.call(instance, prevState, props);
  if (__DEV__) {
    if (workInProgress.mode & StrictLegacyMode) {
      setIsStrictModeForDevtools(true);
      try {
        payload.call(instance, prevState, props);
      } finally {
        setIsStrictModeForDevtools(false);
      }
    }
    exitDisallowedContextReadInDEV();
  }
  return result;
}

function applyUpdate(workInProgress, update, prevState, props, instance) {
  const tag = update.tag;
  if (tag === ForceUpdate) {
    hasForceUpdate = true;
    return prevState;
  }
  if (tag !== UpdateState && tag !== ReplaceState && tag !== CaptureUpdate) {
    return prevState;
  }
  if (tag === CaptureUpdate) {
    workInProgress.flags = (workInProgress.flags & ~ShouldCapture) | DidCapture;
  }
  const next = resolvePayload(
    workInProgress,
    update.payload,
    instance,
    prevState,
    props,
  );
  if (tag === ReplaceState) {
    return next;
  }
  return next === null || next === undefined
    ? prevState
    : assign({}, prevState, next);
}

export function suspendIfUpdateReadFromEntangledAsyncAction() {
  if (didReadFromEntangledAsyncAction) {
    const thenable = peekEntangledActionThenable();
    if (thenable !== null) {
      throw thenable;
    }
  }
}

// Detaches the circular pending list and returns its first update; `last` becomes the tail.
function detachPending(shared) {
  const last = shared.pending;
  shared.pending = null;
  const first = last.next;
  last.next = null;
  return first;
}

export function processUpdateQueue(workInProgress, props, instance, renderLanes) {
  didReadFromEntangledAsyncAction = false;
  hasForceUpdate = false;

  const queue = workInProgress.updateQueue;
  const shared = queue.shared;
  if (__DEV__) {
    queueInProgress = shared;
  }

  let first = queue.firstBaseUpdate;
  let last = queue.lastBaseUpdate;

  const pendingLast = shared.pending;
  if (pendingLast !== null) {
    const pendingFirst = detachPending(shared);
    if (last === null) {
      first = pendingFirst;
    } else {
      last.next = pendingFirst;
    }
    last = pendingLast;

    // The current queue takes the same updates (structurally shared), so that they survive
    // if this render is thrown away.
    const current = workInProgress.alternate;
    if (current !== null) {
      const currentQueue = current.updateQueue;
      const currentLast = currentQueue.lastBaseUpdate;
      if (currentLast !== last) {
        if (currentLast === null) {
          currentQueue.firstBaseUpdate = pendingFirst;
        } else {
          currentLast.next = pendingFirst;
        }
        currentQueue.lastBaseUpdate = pendingLast;
      }
    }
  }

  if (first !== null) {
    let state = queue.baseState;
    let remainingLanes = NoLanes;
    let rebaseState = null;
    let rebaseFirst = null;
    let rebaseLast = null;

    for (let update = first; ; ) {
      // An update made while its tree was hidden carries OffscreenLane beside its own lane.
      const lane = removeLanes(update.lane, OffscreenLane);
      const wasHidden = lane !== update.lane;
      const inThisRender = isSubsetOfLanes(
        wasHidden ? getWorkInProgressRootRenderLanes() : renderLanes,
        lane,
      );

      if (!inThisRender) {
        const skipped = makeUpdate(
          lane,
          update.tag,
          update.payload,
          update.callback,
        );
        if (rebaseLast === null) {
          rebaseFirst = skipped;
          rebaseState = state;
        } else {
          rebaseLast.next = skipped;
        }
        rebaseLast = skipped;
        remainingLanes = mergeLanes(remainingLanes, lane);
      } else {
        if (lane !== NoLane && lane === peekEntangledActionLane()) {
          didReadFromEntangledAsyncAction = true;
        }
        if (rebaseLast !== null) {
          // Follows a skipped update: keep it for the rebase, with a lane that is never skipped.
          rebaseLast = rebaseLast.next = makeUpdate(
            NoLane,
            update.tag,
            update.payload,
            null,
          );
        }
        state = applyUpdate(workInProgress, update, state, props, instance);
        const callback = update.callback;
        if (callback !== null) {
          workInProgress.flags |= wasHidden ? Callback | Visibility : Callback;
          if (queue.callbacks === null) {
            queue.callbacks = [callback];
          } else {
            queue.callbacks.push(callback);
          }
        }
      }

      update = update.next;
      if (update === null) {
        // An updater function may have scheduled more updates on this queue.
        const laterLast = shared.pending;
        if (laterLast === null) {
          break;
        }
        update = detachPending(shared);
        queue.lastBaseUpdate = laterLast;
      }
    }

    queue.baseState = rebaseLast === null ? state : rebaseState;
    queue.firstBaseUpdate = rebaseFirst;
    queue.lastBaseUpdate = rebaseLast;

    markSkippedUpdateLanes(remainingLanes);
    workInProgress.lanes = remainingLanes;
    workInProgress.memoizedState = state;
  }

  if (__DEV__) {
    queueInProgress = null;
  }
}

export function resetHasForceUpdateBeforeProcessing() {
  hasForceUpdate = false;
}

export function checkHasForceUpdateAfterProcessing() {
  return hasForceUpdate;
}

export function deferHiddenCallbacks(updateQueue) {
  const added = updateQueue.callbacks;
  if (added !== null) {
    const shared = updateQueue.shared;
    const deferred = shared.hiddenCallbacks;
    shared.hiddenCallbacks = deferred === null ? added : deferred.concat(added);
  }
}

function invokeAll(callbacks, context) {
  for (let i = 0; i < callbacks.length; i++) {
    const callback = callbacks[i];
    if (typeof callback !== 'function') {
      throw new Error(
        'Invalid argument passed as callback. Expected a function. Instead ' +
          `received: ${callback}`,
      );
    }
    callback.call(context);
  }
}

export function commitHiddenCallbacks(updateQueue, context) {
  const shared = updateQueue.shared;
  const callbacks = shared.hiddenCallbacks;
  if (callbacks !== null) {
    shared.hiddenCallbacks = null;
    invokeAll(callbacks, context);
  }
}

export function commitCallbacks(updateQueue, context) {
  const callbacks = updateQueue.callbacks;
  if (callbacks !== null) {
    updateQueue.callbacks = null;
    invokeAll(callbacks, context);
  }
}
