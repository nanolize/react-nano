/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {FiberRoot} from './ReactInternalTypes';
import type {GestureOptions} from 'shared/ReactTypes';
import type {GestureTimeline, RunningViewTransition} from './ReactFiberConfig';
import type {TransitionTypes} from 'react/src/ReactTransitionType';
import type {Lane} from './ReactFiberLane';

import {
  GestureLane,
  markRootEntangled,
  markRootFinished,
  NoLane,
  NoLanes,
} from './ReactFiberLane';
import {
  ensureRootIsScheduled,
  requestTransitionLane,
} from './ReactFiberRootScheduler';
import {getCurrentGestureOffset, stopViewTransition} from './ReactFiberConfig';
import {pingGestureRoot, restartGestureRoot} from './ReactFiberWorkLoop';

// A root's gestures form a doubly linked queue from root.pendingGestures; its head is the one
// that renders.
export type ScheduledGesture = {
  provider: GestureTimeline,
  count: number, // starts of this provider that are not cancelled yet
  rangeStart: number, // percent of the timeline where the current state is shown
  rangeEnd: number, // percent of the timeline where the destination is reached
  types: null | TransitionTypes,
  running: null | RunningViewTransition,
  commit: null | (() => void), // commits a prepared tree without another render
  committing: boolean, // released on the destination side: commit, not revert
  revertLane: Lane,
  prev: null | ScheduledGesture,
  next: null | ScheduledGesture,
};

// The gesture of `provider`, or else the queue's tail (null for an empty queue).
function findGestureOrTail(
  root: FiberRoot,
  provider: GestureTimeline,
): null | ScheduledGesture {
  let gesture = root.pendingGestures;
  if (gesture !== null) {
    while (gesture.provider !== provider && gesture.next !== null) {
      gesture = gesture.next;
    }
  }
  return gesture;
}

export function scheduleGesture(
  root: FiberRoot,
  provider: GestureTimeline,
): ScheduledGesture {
  const tail = findGestureOrTail(root, provider);
  if (tail !== null && tail.provider === provider) {
    return tail;
  }
  const gesture: ScheduledGesture = {
    provider,
    count: 0,
    rangeStart: 0,
    rangeEnd: 100,
    types: null,
    running: null,
    commit: null,
    committing: false,
    revertLane: NoLane,
    prev: tail,
    next: null,
  };
  if (tail === null) {
    root.pendingGestures = gesture;
  } else {
    tail.next = gesture;
  }
  ensureRootIsScheduled(root);
  return gesture;
}

// Null when this renderer scheduled no gesture for the timeline (another renderer may have).
export function startScheduledGesture(
  root: FiberRoot,
  gestureTimeline: GestureTimeline,
  gestureOptions: ?GestureOptions,
  transitionTypes: null | TransitionTypes,
): null | ScheduledGesture {
  const rangeStart =
    gestureOptions && gestureOptions.rangeStart != null
      ? gestureOptions.rangeStart
      : getCurrentGestureOffset(gestureTimeline);
  let rangeEnd = rangeStart < 50 ? 100 : 0;
  if (gestureOptions && gestureOptions.rangeEnd != null) {
    rangeEnd = gestureOptions.rangeEnd;
  }
  const gesture = findGestureOrTail(root, gestureTimeline);
  if (gesture === null || gesture.provider !== gestureTimeline) {
    return null;
  }
  gesture.count++;
  gesture.rangeStart = rangeStart;
  gesture.rangeEnd = rangeEnd;
  if (transitionTypes !== null) {
    const known = gesture.types || (gesture.types = []);
    for (let i = 0; i < transitionTypes.length; i++) {
      if (known.indexOf(transitionTypes[i]) === -1) {
        known.push(transitionTypes[i]);
      }
    }
  }
  return gesture;
}

export function cancelScheduledGesture(
  root: FiberRoot,
  gesture: ScheduledGesture,
): void {
  if (gesture.revertLane !== NoLane) {
    // Transitions of this event commit together with the revert.
    markRootEntangled(root, gesture.revertLane | requestTransitionLane(null));
  }
  if (--gesture.count !== 0) {
    return;
  }
  // Released past the middle of its range, the gesture commits its destination state.
  const offset = getCurrentGestureOffset(gesture.provider);
  const {rangeStart, rangeEnd} = gesture;
  const pastMiddle =
    rangeStart < rangeEnd
      ? offset > rangeStart + (rangeEnd - rangeStart) / 2
      : offset < rangeEnd + (rangeStart - rangeEnd) / 2;
  const transition = gesture.running;
  if (transition !== null && pastMiddle) {
    // The transition is stopped once the gesture lane has committed.
    gesture.committing = true;
    if (root.pendingGestures === gesture) {
      const commitPrepared = gesture.commit;
      if (commitPrepared === null) {
        pingGestureRoot(root);
      } else {
        gesture.commit = null;
        commitPrepared();
      }
    }
  } else if (gesture.prev !== null) {
    gesture.prev.next = gesture.next;
    if (gesture.next !== null) {
      gesture.next.prev = gesture.prev;
    }
    gesture.prev = gesture.next = null;
  } else {
    if (root.pendingGestures === gesture) {
      root.pendingGestures = gesture.next;
      // The gesture lane stays pending only while a gesture is left to render.
      const remainingLanes =
        root.pendingGestures === null
          ? root.pendingLanes & ~GestureLane
          : root.pendingLanes;
      markRootFinished(
        root,
        GestureLane,
        remainingLanes,
        NoLane,
        NoLane,
        NoLanes,
      );
      restartGestureRoot(root);
    }
    gesture.running = null;
    if (transition !== null) {
      stopViewTransition(transition);
    }
  }
}

export function stopCommittedGesture(root: FiberRoot) {
  const committed = root.pendingGestures;
  if (committed === null) {
    return;
  }
  committed.committing = false;
  const following = committed.next;
  if (following === null) {
    root.pendingLanes &= ~GestureLane;
  } else {
    following.prev = null;
  }
  root.pendingGestures = following;
  const transition = committed.running;
  if (transition !== null) {
    committed.running = null;
    stopViewTransition(transition);
  }
}

export function scheduleGestureCommit(
  gesture: ScheduledGesture,
  callback: () => void,
): () => void {
  gesture.commit = callback;
  return () => {
    gesture.commit = null;
  };
}
