/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';
import type {SuspendedReason} from './ReactFiberWorkLoop';
import type {Lane, Lanes} from './ReactFiberLane';
import type {CapturedValue} from './ReactCapturedValue';

import {
  isTransitionLane,
  isBlockingLane,
  isGestureRender,
  includesTransitionLane,
  includesBlockingLane,
  NoLanes,
} from './ReactFiberLane';
import {resolveEventType, resolveEventTimeStamp} from './ReactFiberConfig';
import {
  enableProfilerCommitHooks,
  enableProfilerNestedUpdatePhase,
  enableProfilerTimer,
  enableComponentPerformanceTrack,
} from 'shared/ReactFeatureFlags';
import getComponentNameFromFiber from './getComponentNameFromFiber';
import {isAlreadyRendering} from './ReactFiberWorkLoop';
import {now} from './Scheduler';


const createTask =
  // eslint-disable-next-line react-internal/no-production-logging
  __DEV__ && console.createTask
    ? // eslint-disable-next-line react-internal/no-production-logging
      console.createTask
    : (name: string) => null;

export opaque type UpdateType = 0 | 1 | 2;
export const REGULAR_UPDATE: UpdateType = 0;
export const SPAWNED_UPDATE: UpdateType = 1;
export const PINGED_UPDATE: UpdateType = 2;

// All times are Scheduler times in ms; a negative one is not set.
export let renderStartTime: number = -0;
export let commitStartTime: number = -0;
export let commitEndTime: number = -0;
export let commitErrors: null | Array<CapturedValue<mixed>> = null;
export let profilerStartTime: number = -1.1;
export let profilerEffectDuration: number = -0;
export let componentEffectDuration: number = -0;
export let componentEffectStartTime: number = -1.1;
export let componentEffectEndTime: number = -1.1;
export let componentEffectErrors: null | Array<CapturedValue<mixed>> = null;
export let componentEffectSpawnedUpdate: boolean = false;

// Each track keeps the first update since its last render: when it was scheduled, by which
// method of which component, and the event it came from. The clamp time is the end of the
// track's previous render, before which nothing of the next one is logged.
export let blockingClampTime: number = -0;
export let blockingUpdateTime: number = -1.1;
export let blockingUpdateTask: null | ConsoleTask = null;
export let blockingUpdateType: UpdateType = 0;
export let blockingUpdateMethodName: null | string = null;
export let blockingUpdateComponentName: null | string = null;
export let blockingEventTime: number = -1.1;
export let blockingEventType: null | string = null;
export let blockingEventRepeatTime: number = -1.1;
export let blockingSuspendedTime: number = -1.1;

export let gestureClampTime: number = -0;
export let gestureUpdateTime: number = -1.1;
export let gestureUpdateTask: null | ConsoleTask = null;
export let gestureUpdateType: UpdateType = 0;
export let gestureUpdateMethodName: null | string = null;
export let gestureUpdateComponentName: null | string = null;
export let gestureEventTime: number = -1.1;
export let gestureEventType: null | string = null;
export let gestureEventRepeatTime: number = -1.1;
export let gestureSuspendedTime: number = -1.1;

export let transitionClampTime: number = -0;
// The first startTransition call, which may come before the first setState.
export let transitionStartTime: number = -1.1;
export let transitionUpdateTime: number = -1.1;
export let transitionUpdateType: UpdateType = 0;
export let transitionUpdateTask: null | ConsoleTask = null;
export let transitionUpdateMethodName: null | string = null;
export let transitionUpdateComponentName: null | string = null;
export let transitionEventTime: number = -1.1;
export let transitionEventType: null | string = null;
export let transitionEventRepeatTime: number = -1.1;
export let transitionSuspendedTime: number = -1.1;

export let retryClampTime: number = -0;
export let idleClampTime: number = -0;

export let animatingLanes: Lanes = NoLanes;
// The first ViewTransition that applied an animation.
export let animatingTask: null | ConsoleTask = null;

export let yieldReason: SuspendedReason = 0 as any;
export let yieldStartTime: number = -1.1;

export function startYieldTimer(reason: SuspendedReason) {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    yieldStartTime = now();
    yieldReason = reason;
  }
}

// The three below record the event being handled. An event with the time and type of the
// one before the track's last render is a repeat; a blocking one then is a spawned update.
function recordBlockingEvent() {
  const time = resolveEventTimeStamp();
  const type = resolveEventType();
  if (time !== blockingEventRepeatTime || type !== blockingEventType) {
    blockingEventRepeatTime = -1.1;
  } else if (type !== null) {
    blockingUpdateType = SPAWNED_UPDATE;
  }
  blockingEventTime = time;
  blockingEventType = type;
}

function recordGestureEvent() {
  const time = resolveEventTimeStamp();
  const type = resolveEventType();
  if (time !== gestureEventRepeatTime || type !== gestureEventType) {
    gestureEventRepeatTime = -1.1;
  }
  gestureEventTime = time;
  gestureEventType = type;
}

function recordTransitionEvent() {
  const time = resolveEventTimeStamp();
  const type = resolveEventType();
  if (time !== transitionEventRepeatTime || type !== transitionEventType) {
    transitionEventRepeatTime = -1.1;
  }
  transitionEventTime = time;
  transitionEventType = type;
}

export function startUpdateTimerByLane(
  lane: Lane,
  method: string,
  fiber: Fiber | null,
): void {
  if (!(enableProfilerTimer && enableComponentPerformanceTrack)) {
    return;
  }
  const hasName = __DEV__ && fiber != null;
  if (isGestureRender(lane)) {
    if (gestureUpdateTime < 0) {
      gestureUpdateTime = now();
      gestureUpdateTask = createTask(method);
      gestureUpdateMethodName = method;
      if (hasName) {
        gestureUpdateComponentName = getComponentNameFromFiber(fiber as any);
      }
      recordGestureEvent();
    }
  } else if (isBlockingLane(lane)) {
    if (blockingUpdateTime < 0) {
      blockingUpdateTime = now();
      blockingUpdateTask = createTask(method);
      blockingUpdateMethodName = method;
      if (hasName) {
        blockingUpdateComponentName = getComponentNameFromFiber(fiber as any);
      }
      if (isAlreadyRendering()) {
        componentEffectSpawnedUpdate = true;
        blockingUpdateType = SPAWNED_UPDATE;
      }
      recordBlockingEvent();
    }
  } else if (isTransitionLane(lane) && transitionUpdateTime < 0) {
    transitionUpdateTime = now();
    transitionUpdateTask = createTask(method);
    transitionUpdateMethodName = method;
    if (hasName) {
      transitionUpdateComponentName = getComponentNameFromFiber(fiber as any);
    }
    if (transitionStartTime < 0) {
      recordTransitionEvent();
    }
  }
}

// A host action (a form submission) updates on both the blocking and the transition track.
export function startHostActionTimer(fiber: Fiber): void {
  if (!(enableProfilerTimer && enableComponentPerformanceTrack)) {
    return;
  }
  const task = __DEV__ && fiber._debugTask != null ? fiber._debugTask : null;
  if (blockingUpdateTime < 0) {
    blockingUpdateTime = now();
    blockingUpdateTask = task;
    if (isAlreadyRendering()) {
      blockingUpdateType = SPAWNED_UPDATE;
    }
    recordBlockingEvent();
  }
  if (transitionUpdateTime < 0) {
    transitionUpdateTime = now();
    transitionUpdateTask = task;
    if (transitionStartTime < 0) {
      recordTransitionEvent();
    }
  }
}

export function startPingTimerByLanes(lanes: Lanes): void {
  if (!(enableProfilerTimer && enableComponentPerformanceTrack)) {
    return;
  }
  if (isGestureRender(lanes)) {
    if (gestureUpdateTime < 0) {
      gestureClampTime = gestureUpdateTime = now();
      gestureUpdateTask = createTask('Promise Resolved');
      gestureUpdateType = PINGED_UPDATE;
    }
  } else if (includesBlockingLane(lanes)) {
    if (blockingUpdateTime < 0) {
      blockingClampTime = blockingUpdateTime = now();
      blockingUpdateTask = createTask('Promise Resolved');
      blockingUpdateType = PINGED_UPDATE;
    }
  } else if (includesTransitionLane(lanes) && transitionUpdateTime < 0) {
    transitionClampTime = transitionUpdateTime = now();
    transitionUpdateTask = createTask('Promise Resolved');
    transitionUpdateType = PINGED_UPDATE;
  }
}

export function trackSuspendedTime(lanes: Lanes, renderEndTime: number) {
  if (!(enableProfilerTimer && enableComponentPerformanceTrack)) {
    return;
  }
  if (isGestureRender(lanes)) {
    gestureSuspendedTime = renderEndTime;
  } else if (includesBlockingLane(lanes)) {
    blockingSuspendedTime = renderEndTime;
  } else if (includesTransitionLane(lanes)) {
    transitionSuspendedTime = renderEndTime;
  }
}

export function clearBlockingTimers(): void {
  blockingUpdateTime = -1.1;
  blockingUpdateType = 0;
  blockingUpdateMethodName = null;
  blockingUpdateComponentName = null;
  blockingSuspendedTime = -1.1;
  blockingEventRepeatTime = blockingEventTime;
  blockingEventTime = -1.1;
  blockingClampTime = now();
}

export function startAsyncTransitionTimer(): void {
  if (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    transitionStartTime < 0 &&
    transitionUpdateTime < 0
  ) {
    transitionStartTime = now();
    recordTransitionEvent();
  }
}

export function hasScheduledTransitionWork(): boolean {
  return transitionUpdateTime > -1;
}

export function clearAsyncTransitionTimer(): void {
  transitionStartTime = -1.1;
}

export function clearTransitionTimers(): void {
  transitionStartTime = -1.1;
  transitionUpdateTime = -1.1;
  transitionUpdateType = 0;
  transitionSuspendedTime = -1.1;
  transitionEventRepeatTime = transitionEventTime;
  transitionEventTime = -1.1;
  transitionClampTime = now();
}

export function hasScheduledGestureTransitionWork(): boolean {
  return gestureUpdateTime > -1;
}

// Unlike clearGestureTimers, leaves the clamp time as it is.
export function clearGestureUpdates(): void {
  gestureUpdateTime = -1.1;
  gestureUpdateType = 0;
  gestureSuspendedTime = -1.1;
  gestureEventRepeatTime = gestureEventTime;
  gestureEventTime = -1.1;
}

export function clearGestureTimers(): void {
  clearGestureUpdates();
  gestureClampTime = now();
}

export function clampBlockingTimers(finalTime: number): void {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    blockingClampTime = finalTime;
  }
}

export function clampGestureTimers(finalTime: number): void {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    gestureClampTime = finalTime;
  }
}

export function clampTransitionTimers(finalTime: number): void {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    transitionClampTime = finalTime;
  }
}

export function clampRetryTimers(finalTime: number): void {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    retryClampTime = finalTime;
  }
}

export function clampIdleTimers(finalTime: number): void {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    idleClampTime = finalTime;
  }
}

// The push functions below start a fresh measurement for a nested scope and return the
// outer scope's value for the matching pop (or bubble) to restore.

export function pushNestedEffectDurations(): number {
  if (!(enableProfilerTimer && enableProfilerCommitHooks)) {
    return 0;
  }
  const outer = profilerEffectDuration;
  profilerEffectDuration = 0;
  return outer;
}

export function popNestedEffectDurations(prevEffectDuration: number): number {
  if (!(enableProfilerTimer && enableProfilerCommitHooks)) {
    return 0;
  }
  const elapsed = profilerEffectDuration;
  profilerEffectDuration = prevEffectDuration;
  return elapsed;
}

// Like popNestedEffectDurations, but the outer scope also counts the nested duration.
export function bubbleNestedEffectDurations(
  prevEffectDuration: number,
): number {
  if (!(enableProfilerTimer && enableProfilerCommitHooks)) {
    return 0;
  }
  const elapsed = profilerEffectDuration;
  profilerEffectDuration += prevEffectDuration;
  return elapsed;
}

export function resetComponentEffectTimers(): void {
  if (enableProfilerTimer && enableProfilerCommitHooks) {
    componentEffectStartTime = -1.1;
    componentEffectEndTime = -1.1;
  }
}

export function pushComponentEffectStart(): number {
  if (!(enableProfilerTimer && enableProfilerCommitHooks)) {
    return 0;
  }
  const outer = componentEffectStartTime;
  componentEffectStartTime = -1.1;
  return outer;
}

// An outer scope that had already started keeps its own, earlier start.
export function popComponentEffectStart(prevEffectStart: number): void {
  if (enableProfilerTimer && enableProfilerCommitHooks && prevEffectStart >= 0) {
    componentEffectStartTime = prevEffectStart;
  }
}

export function pushComponentEffectDuration(): number {
  if (!(enableProfilerTimer && enableProfilerCommitHooks)) {
    return 0;
  }
  const outer = componentEffectDuration;
  componentEffectDuration = -0;
  return outer;
}

export function popComponentEffectDuration(prevEffectDuration: number): void {
  if (enableProfilerTimer && enableProfilerCommitHooks && prevEffectDuration >= 0) {
    componentEffectDuration = prevEffectDuration;
  }
}

export function pushComponentEffectErrors(): null | Array<
  CapturedValue<mixed>,
> {
  if (!(enableProfilerTimer && enableProfilerCommitHooks)) {
    return null;
  }
  const outer = componentEffectErrors;
  componentEffectErrors = null;
  return outer;
}

export function popComponentEffectErrors(
  prevErrors: null | Array<CapturedValue<mixed>>,
): void {
  if (enableProfilerTimer && enableProfilerCommitHooks) {
    componentEffectErrors = prevErrors;
  }
}

export function pushComponentEffectDidSpawnUpdate(): boolean {
  if (!(enableProfilerTimer && enableProfilerCommitHooks)) {
    return false;
  }
  const outer = componentEffectSpawnedUpdate;
  componentEffectSpawnedUpdate = false;
  return outer;
}

export function popComponentEffectDidSpawnUpdate(previousValue: boolean): void {
  if (enableProfilerTimer && enableProfilerCommitHooks) {
    componentEffectSpawnedUpdate = previousValue;
  }
}

// A nested (cascading) update is one scheduled from a layout effect. It is noticed after the
// commit, yet the passive effects of that commit still belong to the update before it, so
// there are two flags: `nestedUpdateScheduled` for the upcoming update, which becomes
// `currentUpdateIsNested` when its render phase starts.
let currentUpdateIsNested: boolean = false;
let nestedUpdateScheduled: boolean = false;

export function isCurrentUpdateNested(): boolean {
  return currentUpdateIsNested;
}

export function markNestedUpdateScheduled(): void {
  if (enableProfilerNestedUpdatePhase) {
    nestedUpdateScheduled = true;
  }
}

export function resetNestedUpdateFlag(): void {
  if (enableProfilerNestedUpdatePhase) {
    currentUpdateIsNested = false;
    nestedUpdateScheduled = false;
  }
}

export function syncNestedUpdateFlag(): void {
  if (enableProfilerNestedUpdatePhase) {
    currentUpdateIsNested = nestedUpdateScheduled;
    nestedUpdateScheduled = false;
  }
}

export function recordRenderTime(): void {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    renderStartTime = now();
  }
}

export function recordCommitTime(): void {
  if (enableProfilerTimer) {
    commitStartTime = now();
  }
}

export function recordCommitEndTime(): void {
  if (enableProfilerTimer) {
    commitEndTime = now();
  }
}

export function startProfilerTimer(fiber: Fiber): void {
  if (!enableProfilerTimer) {
    return;
  }
  profilerStartTime = now();
  if ((fiber.actualStartTime as any) < 0) {
    fiber.actualStartTime = profilerStartTime;
  }
}

export function stopProfilerTimerIfRunning(fiber: Fiber): void {
  if (enableProfilerTimer) {
    profilerStartTime = -1;
  }
}

function stopAndRecordDuration(fiber: Fiber, isComplete: boolean): void {
  if (enableProfilerTimer && profilerStartTime >= 0) {
    const elapsed = now() - profilerStartTime;
    (fiber as any).actualDuration += elapsed;
    if (isComplete) {
      fiber.selfBaseDuration = elapsed;
    }
    profilerStartTime = -1;
  }
}

export function stopProfilerTimerIfRunningAndRecordDuration(
  fiber: Fiber,
): void {
  stopAndRecordDuration(fiber, true);
}

// For a fiber that did not complete: its base duration stays what it was.
export function stopProfilerTimerIfRunningAndRecordIncompleteDuration(
  fiber: Fiber,
): void {
  stopAndRecordDuration(fiber, false);
}

export function recordEffectDuration(fiber: Fiber): void {
  if (enableProfilerTimer && enableProfilerCommitHooks && profilerStartTime >= 0) {
    const endTime = now();
    const elapsed = endTime - profilerStartTime;
    profilerStartTime = -1;
    profilerEffectDuration += elapsed;
    componentEffectDuration += elapsed;
    componentEffectEndTime = endTime;
  }
}

export function recordEffectError(errorInfo: CapturedValue<mixed>): void {
  if (!(enableProfilerTimer && enableProfilerCommitHooks)) {
    return;
  }
  if (componentEffectErrors === null) {
    componentEffectErrors = [];
  }
  componentEffectErrors.push(errorInfo);
  if (commitErrors === null) {
    commitErrors = [];
  }
  commitErrors.push(errorInfo);
}

export function resetCommitErrors(): void {
  commitErrors = null;
}

export function startEffectTimer(): void {
  if (!(enableProfilerTimer && enableProfilerCommitHooks)) {
    return;
  }
  profilerStartTime = now();
  if (componentEffectStartTime < 0) {
    componentEffectStartTime = profilerStartTime;
  }
}

export function transferActualDuration(fiber: Fiber): void {
  for (let child = fiber.child; child; child = child.sibling) {
    (fiber as any).actualDuration += (child.actualDuration as any);
  }
}

export function startAnimating(lanes: Lanes): void {
  animatingLanes |= lanes;
  animatingTask = null;
}

export function stopAnimating(lanes: Lanes): void {
  animatingLanes &= ~lanes;
  animatingTask = null;
}

export function trackAnimatingTask(task: ConsoleTask): void {
  if (animatingTask === null) {
    animatingTask = task;
  }
}
