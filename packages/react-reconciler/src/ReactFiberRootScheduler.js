/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {FiberRoot} from './ReactInternalTypes';
import type {Lane, Lanes} from './ReactFiberLane';
import type {PriorityLevel} from 'scheduler/src/SchedulerPriorities';
import type {Transition} from 'react/src/ReactStartTransition';

import {
  disableSchedulerTimeoutInWorkLoop,
  enableProfilerTimer,
  enableProfilerNestedUpdatePhase,
  enableComponentPerformanceTrack,
  enableYieldingBeforePassive,
  enableGestureTransition,
  enableDefaultTransitionIndicator,
} from 'shared/ReactFeatureFlags';
import {
  NoLane,
  NoLanes,
  SyncLane,
  DefaultLane,
  getHighestPriorityLane,
  getNextLanes,
  includesSyncLane,
  markStarvedLanesAsExpired,
  claimNextTransitionUpdateLane,
  getNextLanesToFlushSync,
  checkIfRootIsPrerendering,
  isGestureRender,
} from './ReactFiberLane';
import {
  CommitContext,
  NoContext,
  RenderContext,
  flushPendingEffects,
  flushPendingEffectsDelayed,
  getExecutionContext,
  getWorkInProgressRoot,
  getWorkInProgressRootRenderLanes,
  getRootWithPendingPassiveEffects,
  getPendingPassiveEffectsLanes,
  hasPendingCommitEffects,
  isWorkLoopSuspendedOnData,
  performWorkOnRoot,
} from './ReactFiberWorkLoop';
import {
  ImmediatePriority as ImmediateSchedulerPriority,
  UserBlockingPriority as UserBlockingSchedulerPriority,
  NormalPriority as NormalSchedulerPriority,
  IdlePriority as IdleSchedulerPriority,
  cancelCallback as Scheduler_cancelCallback,
  scheduleCallback as Scheduler_scheduleCallback,
  now,
} from './Scheduler';
import {
  DiscreteEventPriority,
  ContinuousEventPriority,
  IdleEventPriority,
  lanesToEventPriority,
} from './ReactEventPriorities';
import {
  supportsMicrotasks,
  scheduleMicrotask,
  shouldAttemptEagerTransition,
  trackSchedulerEvent,
  noTimeout,
} from './ReactFiberConfig';

import ReactSharedInternals from 'shared/ReactSharedInternals';
import {
  resetNestedUpdateFlag,
  syncNestedUpdateFlag,
} from './ReactProfilerTimer';
import {
  peekEntangledActionLane,
  startIsomorphicDefaultIndicatorIfNeeded,
  hasOngoingIsomorphicIndicator,
  retainIsomorphicIndicator,
  markIsomorphicIndicatorHandled,
} from './ReactFiberAsyncAction';

import noop from 'shared/noop';
import reportGlobalError from 'shared/reportGlobalError';

type RenderTaskFn = (didTimeout: boolean) => RenderTaskFn | null;

// The roots with pending work, linked by root.next. A root is added whenever it
// gets an update and removed only by the microtask that processes the schedule.
export let firstScheduledRoot: FiberRoot | null = null;
let lastScheduledRoot: FiberRoot | null = null;

let didScheduleMicrotask: boolean = false;
// Inside an act scope the "microtask" goes to the act queue, tracked separately.
let didScheduleMicrotask_act: boolean = false;

// False when it is certain that no root has sync work, so that flushSync can
// return without reading the schedule.
let mightHavePendingSyncWork: boolean = false;

let isFlushingWork: boolean = false;

// The lane shared by all transitions of the current event; NoLane until the
// first of them asks.
let currentEventTransitionLane: Lane = NoLane;

// The callback node of a task that was pushed to the act queue.
const fakeActCallbackNode = {};

export function ensureRootIsScheduled(root: FiberRoot): void {
  if (root !== lastScheduledRoot && root.next === null) {
    if (lastScheduledRoot === null) {
      firstScheduledRoot = root;
    } else {
      lastScheduledRoot.next = root;
    }
    lastScheduledRoot = root;
  }
  mightHavePendingSyncWork = true;
  ensureScheduleIsScheduled();
}

export function ensureScheduleIsScheduled(): void {
  if (__DEV__ && ReactSharedInternals.actQueue !== null) {
    if (!didScheduleMicrotask_act) {
      didScheduleMicrotask_act = true;
      scheduleImmediateRootScheduleTask();
    }
  } else if (!didScheduleMicrotask) {
    didScheduleMicrotask = true;
    scheduleImmediateRootScheduleTask();
  }
}

// The caller has to check the execution context first.
export function flushSyncWorkOnAllRoots() {
  flushSyncWorkAcrossRoots(NoLanes);
}

function getNextLanesOfRoot(root: FiberRoot): Lanes {
  return getNextLanes(
    root,
    root === getWorkInProgressRoot()
      ? getWorkInProgressRootRenderLanes()
      : NoLanes,
    root.cancelPendingCommit !== null || root.timeoutHandle !== noTimeout,
  );
}

function rendersSynchronously(lanes: Lanes | Lane): boolean {
  return (
    includesSyncLane(lanes) ||
    (enableGestureTransition && isGestureRender(lanes))
  );
}

// syncTransitionLanes are flushed as if they were sync lanes.
function flushSyncWorkAcrossRoots(syncTransitionLanes: Lanes | Lane) {
  if (isFlushingWork || !mightHavePendingSyncWork) {
    return;
  }
  isFlushingWork = true;
  let didPerformSomeWork;
  do {
    didPerformSomeWork = false;
    for (let root = firstScheduledRoot; root !== null; root = root.next) {
      let lanes;
      if (syncTransitionLanes !== NoLanes) {
        lanes = getNextLanesToFlushSync(root, syncTransitionLanes);
      } else {
        lanes = getNextLanesOfRoot(root);
        if (
          !rendersSynchronously(lanes) ||
          checkIfRootIsPrerendering(root, lanes)
        ) {
          lanes = NoLanes;
        }
      }
      if (lanes !== NoLanes) {
        didPerformSomeWork = true;
        performSyncWorkOnRoot(root, lanes);
      }
    }
  } while (didPerformSomeWork);
  isFlushingWork = false;
}

function processRootScheduleInImmediateTask() {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    trackSchedulerEvent();
  }
  processRootScheduleInMicrotask();
}

// Never called synchronously: always in a microtask, or a task that stands for one.
function processRootScheduleInMicrotask() {
  didScheduleMicrotask = false;
  if (__DEV__) {
    didScheduleMicrotask_act = false;
  }
  mightHavePendingSyncWork = false;

  let syncTransitionLanes = NoLanes;
  if (currentEventTransitionLane !== NoLane) {
    if (shouldAttemptEagerTransition()) {
      // E.g. during popstate, where a sync render keeps the scroll position.
      syncTransitionLanes = currentEventTransitionLane;
    } else if (enableDefaultTransitionIndicator) {
      // A loading indicator that this event's Transition scheduled at Default
      // priority is flushed now, so that it is told apart from the Default
      // updates of later events, which start no indicator.
      syncTransitionLanes = DefaultLane;
    }
  }

  const currentTime = now();
  let prev = null;
  let root = firstScheduledRoot;
  while (root !== null) {
    const next = root.next;
    const nextLanes = scheduleTaskForRootDuringMicrotask(root, currentTime);
    if (nextLanes === NoLane) {
      // Nothing left to do on this root: unlink it. A null `next` marks a root
      // as not scheduled.
      root.next = null;
      if (prev === null) {
        firstScheduledRoot = next;
      } else {
        prev.next = next;
      }
      if (next === null) {
        lastScheduledRoot = prev;
      }
    } else {
      prev = root;
      if (syncTransitionLanes !== NoLanes || rendersSynchronously(nextLanes)) {
        mightHavePendingSyncWork = true;
      }
    }
    root = next;
  }

  // Last, because it renders and may throw. An async commit sequence (a View
  // Transition) is not interrupted: it flushes the remaining work when it ends.
  if (!hasPendingCommitEffects()) {
    flushSyncWorkAcrossRoots(syncTransitionLanes);
  }

  if (currentEventTransitionLane !== NoLane) {
    currentEventTransitionLane = NoLane;
    startDefaultTransitionIndicatorIfNeeded();
  }
}

function startDefaultTransitionIndicatorIfNeeded() {
  if (!enableDefaultTransitionIndicator) {
    return;
  }
  startIsomorphicDefaultIndicatorIfNeeded();
  for (let root = firstScheduledRoot; root !== null; root = root.next) {
    if (root.indicatorLanes === NoLanes || root.pendingIndicator !== null) {
      continue;
    }
    if (hasOngoingIsomorphicIndicator()) {
      root.pendingIndicator = retainIsomorphicIndicator();
    } else {
      try {
        const onDefaultTransitionIndicator = root.onDefaultTransitionIndicator;
        root.pendingIndicator = onDefaultTransitionIndicator() || noop;
      } catch (x) {
        root.pendingIndicator = noop;
        reportGlobalError(x);
      }
    }
  }
}

// Makes the root's Scheduler task fit its pending work, without doing any of
// that work, and returns the task's priority lane (NoLane: no task is needed).
// Only for a microtask, or the very end of a task before it yields.
function scheduleTaskForRootDuringMicrotask(
  root: FiberRoot,
  currentTime: number,
): Lane {
  markStarvedLanesAsExpired(root, currentTime);

  const nextLanes =
    enableYieldingBeforePassive && root === getRootWithPendingPassiveEffects()
      ? getPendingPassiveEffectsLanes()
      : getNextLanesOfRoot(root);

  const existingCallbackNode = root.callbackNode;
  if (
    nextLanes === NoLanes ||
    // A render suspended on data, or a suspended commit, waits for a ping or an
    // update, not for a task.
    (root === getWorkInProgressRoot() && isWorkLoopSuspendedOnData()) ||
    root.cancelPendingCommit !== null
  ) {
    cancelCallback(existingCallbackNode);
    root.callbackNode = null;
    root.callbackPriority = NoLane;
    return NoLane;
  }

  // Sync work is flushed at the end of the microtask and needs no task, except
  // when prerendering, which must not block the main thread.
  if (
    includesSyncLane(nextLanes) &&
    !checkIfRootIsPrerendering(root, nextLanes)
  ) {
    cancelCallback(existingCallbackNode);
    root.callbackPriority = SyncLane;
    root.callbackNode = null;
    return SyncLane;
  }

  const newCallbackPriority = getHighestPriorityLane(nextLanes);
  // Inside an act scope, a task that the Scheduler holds is moved to the act queue.
  const mustMoveToActQueue =
    __DEV__ &&
    ReactSharedInternals.actQueue !== null &&
    existingCallbackNode !== fakeActCallbackNode;
  if (newCallbackPriority === root.callbackPriority && !mustMoveToActQueue) {
    return newCallbackPriority;
  }
  cancelCallback(existingCallbackNode);

  // Never ImmediatePriority: sync work that gets here is meant to be time sliced.
  const eventPriority = lanesToEventPriority(nextLanes);
  const schedulerPriorityLevel =
    eventPriority === DiscreteEventPriority ||
    eventPriority === ContinuousEventPriority
      ? UserBlockingSchedulerPriority
      : eventPriority === IdleEventPriority
        ? IdleSchedulerPriority
        : NormalSchedulerPriority;

  root.callbackNode = scheduleCallback(
    schedulerPriorityLevel,
    performWorkOnRootViaSchedulerTask.bind(null, root),
  );
  root.callbackPriority = newCallbackPriority;
  return newCallbackPriority;
}

function performWorkOnRootViaSchedulerTask(
  root: FiberRoot,
  didTimeout: boolean,
): RenderTaskFn | null {
  if (enableProfilerTimer && enableProfilerNestedUpdatePhase) {
    resetNestedUpdateFlag();
  }
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    trackSchedulerEvent();
  }

  if (hasPendingCommitEffects()) {
    // An async commit (a View Transition) is running, maybe of another root. All
    // work waits for it: when it ends it schedules the roots again.
    root.callbackNode = null;
    root.callbackPriority = NoLane;
    return null;
  }

  // Passive effects may schedule work, so they are flushed before the lanes are
  // chosen. If that replaced or cancelled this task, there is nothing left to do.
  const originalCallbackNode = root.callbackNode;
  if (
    flushPendingEffectsDelayed() &&
    root.callbackNode !== originalCallbackNode
  ) {
    return null;
  }

  // Computed again, not taken from the scheduling: updates of the same browser
  // task may have arrived since, before any microtask could run.
  const lanes = getNextLanesOfRoot(root);
  if (lanes === NoLanes) {
    return null;
  }

  const forceSync = !disableSchedulerTimeoutInWorkLoop && didTimeout;
  performWorkOnRoot(root, lanes, forceSync);

  // This is the end of the browser task, which is as good as a microtask: if the
  // root keeps this very task, the work goes on in a continuation.
  scheduleTaskForRootDuringMicrotask(root, now());
  return root.callbackNode != null && root.callbackNode === originalCallbackNode
    ? performWorkOnRootViaSchedulerTask.bind(null, root)
    : null;
}

function performSyncWorkOnRoot(root: FiberRoot, lanes: Lanes) {
  if (flushPendingEffects()) {
    // The effects may have changed the priorities: the caller's loop looks again.
    return;
  }
  if (enableProfilerTimer && enableProfilerNestedUpdatePhase) {
    syncNestedUpdateFlag();
  }
  performWorkOnRoot(root, lanes, true);
}

function scheduleCallback(
  priorityLevel: PriorityLevel,
  callback: RenderTaskFn,
) {
  if (__DEV__ && ReactSharedInternals.actQueue !== null) {
    ReactSharedInternals.actQueue.push(callback);
    return fakeActCallbackNode;
  }
  return Scheduler_scheduleCallback(priorityLevel, callback);
}

function cancelCallback(callbackNode: mixed) {
  const isActNode = __DEV__ && callbackNode === fakeActCallbackNode;
  if (!isActNode && callbackNode !== null) {
    Scheduler_cancelCallback(callbackNode);
  }
}

function scheduleImmediateRootScheduleTask() {
  if (__DEV__ && ReactSharedInternals.actQueue !== null) {
    // act may be called without awaiting its result, when real microtasks get no
    // chance to run: so the schedule is also processed from the act queue.
    ReactSharedInternals.actQueue.push(() => {
      processRootScheduleInMicrotask();
      return null;
    });
  }

  if (supportsMicrotasks) {
    scheduleMicrotask(() => {
      // Safari runs microtasks when an iframe is appended, which can happen in
      // the middle of a render or commit, where callbacks cannot run. A macrotask
      // is not what was asked for, but it avoids an infinite loop.
      const executionContext = getExecutionContext();
      if ((executionContext & (RenderContext | CommitContext)) !== NoContext) {
        Scheduler_scheduleCallback(
          ImmediateSchedulerPriority,
          processRootScheduleInImmediateTask,
        );
        return;
      }
      processRootScheduleInMicrotask();
    });
  } else {
    Scheduler_scheduleCallback(
      ImmediateSchedulerPriority,
      processRootScheduleInImmediateTask,
    );
  }
}

// The argument is unused: it reminds the caller to check that it is inside a
// transition.
export function requestTransitionLane(transition: Transition | null): Lane {
  // All transitions of one event get one lane, and inside an async action scope
  // it is the scope's lane. The lane is reset when the schedule is processed.
  if (currentEventTransitionLane === NoLane) {
    const actionScopeLane = peekEntangledActionLane();
    currentEventTransitionLane =
      actionScopeLane !== NoLane
        ? actionScopeLane
        : claimNextTransitionUpdateLane();
  }
  return currentEventTransitionLane;
}

export function didCurrentEventScheduleTransition(): boolean {
  return currentEventTransitionLane !== NoLane;
}

// The current event's transition rendered a loading state of its own, synchronously.
export function markIndicatorHandled(root: FiberRoot): void {
  if (enableDefaultTransitionIndicator) {
    root.indicatorLanes &= ~currentEventTransitionLane;
    markIsomorphicIndicatorHandled();
  }
}
