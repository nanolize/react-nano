/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {Transition} from 'react/src/ReactStartTransition';
import type {ConcurrentUpdate} from './ReactFiberConcurrentUpdates';

export type Lanes = number;
export type Lane = number;
export type LaneMap<T> = Array<T>;

import {enableRetryLaneExpiration, enableSchedulingProfiler, enableTransitionTracing, enableUpdaterTracking, syncLaneExpirationMs, transitionLaneExpirationMs, retryLaneExpirationMs, enableDefaultTransitionIndicator, enableGestureTransition} from 'shared/ReactFeatureFlags';
// ReactEventPriorities computes its constants from this module's while it loads, so nothing
// that this module imports may lead to it: ReactFiberDevToolsHook does not import it either.
import {isDevToolsPresent} from './ReactFiberDevToolsHook';
import {clz32} from './clz32';

// A lane is one bit, and a lower bit is a higher priority. react-devtools-timeline has
// its own copy of the layout (see getLabelForLane).

export const TotalLanes = 31;

export const NoLanes: Lanes = 0;
export const NoLane: Lane = 0;

export const SyncHydrationLane: Lane = 1;
export const SyncLane: Lane = 1 << 1;
export const SyncLaneIndex: number = 1;
export const InputContinuousHydrationLane: Lane = 1 << 2;
export const InputContinuousLane: Lane = 1 << 3;
export const DefaultHydrationLane: Lane = 1 << 4;
export const DefaultLane: Lane = 1 << 5;
export const GestureLane: Lane = 1 << 6;
const TransitionHydrationLane: Lane = 1 << 7;
// Bits 8 to 21: ten lanes for updates, then four for deferred work.
const TransitionLane1: Lane = 1 << 8;
const TransitionLane11: Lane = 1 << 18;
const TransitionUpdateLanes: Lanes = TransitionLane11 - TransitionLane1;
const TransitionDeferredLanes: Lanes = 0b1111 << 18;
const TransitionLanes: Lanes = TransitionUpdateLanes | TransitionDeferredLanes;
const RetryLane1: Lane = 1 << 22;
const RetryLanes: Lanes = 0b1111 << 22;
export const SelectiveHydrationLane: Lane = 1 << 26;
const NonIdleLanes: Lanes = (1 << 27) - 1;
export const IdleHydrationLane: Lane = 1 << 27;
export const IdleLane: Lane = 1 << 28;
export const OffscreenLane: Lane = 1 << 29;
export const DeferredLane: Lane = 1 << 30;

export const SomeTransitionLane: Lane = TransitionLane1;
export const SomeRetryLane: Lane = RetryLane1;

export const SyncUpdateLanes: Lane =
  SyncLane | InputContinuousLane | DefaultLane;

// The lanes an update can be scheduled in; the infinite-loop detection looks at these.
export const UpdateLanes: Lanes = SyncUpdateLanes | TransitionUpdateLanes;

export const HydrationLanes =
  SyncHydrationLane |
  InputContinuousHydrationLane |
  DefaultHydrationLane |
  TransitionHydrationLane |
  SelectiveHydrationLane |
  IdleHydrationLane;

const BlockingLanes: Lanes =
  SyncHydrationLane |
  SyncUpdateLanes |
  InputContinuousHydrationLane |
  DefaultHydrationLane;
const IdleGroupLanes: Lanes =
  SelectiveHydrationLane |
  IdleHydrationLane |
  IdleLane |
  OffscreenLane |
  DeferredLane;

const laneLabels: Array<[Lanes, string]> = [
  [SyncHydrationLane, 'SyncHydrationLane'],
  [SyncLane, 'Sync'],
  [InputContinuousHydrationLane, 'InputContinuousHydration'],
  [InputContinuousLane, 'InputContinuous'],
  [DefaultHydrationLane, 'DefaultHydration'],
  [DefaultLane, 'Default'],
  [TransitionHydrationLane, 'TransitionHydration'],
  [TransitionLanes, 'Transition'],
  [RetryLanes, 'Retry'],
  [SelectiveHydrationLane, 'SelectiveHydration'],
  [IdleHydrationLane, 'IdleHydration'],
  [IdleLane, 'Idle'],
  [OffscreenLane, 'Offscreen'],
  [DeferredLane, 'Deferred'],
];

export function getLabelForLane(lane: Lane): string | void {
  if (enableSchedulingProfiler) {
    for (let i = 0; i < laneLabels.length; i++) {
      if (lane & laneLabels[i][0]) {
        return laneLabels[i][1];
      }
    }
  }
}

export const NoTimestamp = -1;

let nextTransitionUpdateLane: Lane = TransitionLane1;
let nextTransitionDeferredLane: Lane = TransitionLane11;
let nextRetryLane: Lane = RetryLane1;

// The batch that the highest priority lane of `lanes` renders in.
function getHighestPriorityLanes(lanes: Lanes | Lane): Lanes {
  const syncLanes = lanes & SyncUpdateLanes;
  if (syncLanes !== 0) {
    return syncLanes;
  }
  const lane = getHighestPriorityLane(lanes);
  if (lane & TransitionDeferredLanes) {
    return lanes & TransitionDeferredLanes;
  }
  if (lane & RetryLanes) {
    return lanes & RetryLanes;
  }
  if (lane === DeferredLane) {
    // Deferred work is always entangled with something else.
    return NoLanes;
  }
  if (lane > 0) {
    return lane;
  }
  if (__DEV__) {
    console.error('Should have found matching lanes. This is a bug in React.');
  }
  return lanes;
}

export function getNextLanes(
  root: FiberRoot,
  wipLanes: Lanes,
  rootHasPendingCommit: boolean,
): Lanes {
  const pendingLanes = root.pendingLanes;
  if (pendingLanes === NoLanes) {
    return NoLanes;
  }
  const {suspendedLanes, pingedLanes, warmLanes} = root;

  // Idle work waits until no other work is pending, suspended or not.
  const nonIdleLanes = pendingLanes & NonIdleLanes;
  const hasNonIdle = nonIdleLanes !== NoLanes;
  const candidates = hasNonIdle ? nonIdleLanes : pendingLanes;
  const pinged = hasNonIdle ? nonIdleLanes & pingedLanes : pingedLanes;

  // In order: fresh updates, pinged work, then, unless a commit is pending, work to prewarm.
  let nextLanes = candidates & ~suspendedLanes;
  if (nextLanes === NoLanes) {
    nextLanes = pinged;
    if (nextLanes === NoLanes && !rootHasPendingCommit) {
      nextLanes = candidates & ~warmLanes;
    }
  }
  if (nextLanes === NoLanes) {
    return NoLanes;
  }
  nextLanes = getHighestPriorityLanes(nextLanes);
  if (nextLanes === NoLanes) {
    return NoLanes;
  }

  // Only higher priority work interrupts a render, unless that suspended with a delay.
  if (
    wipLanes !== NoLanes &&
    wipLanes !== nextLanes &&
    (wipLanes & suspendedLanes) === NoLanes
  ) {
    const nextLane = getHighestPriorityLane(nextLanes);
    const wipLane = getHighestPriorityLane(wipLanes);
    if (
      nextLane >= wipLane ||
      // Default updates do not interrupt transitions.
      (nextLane === DefaultLane && (wipLane & TransitionLanes) !== NoLanes)
    ) {
      return wipLanes;
    }
  }
  return nextLanes;
}

// The unblocked lanes of the given or a higher priority, for one synchronous batch.
export function getNextLanesToFlushSync(
  root: FiberRoot,
  extraLanesToForceSync: Lane | Lanes,
): Lanes {
  const lanes =
    getUnblockedLanes(root) &
    getLanesOfEqualOrHigherPriority(SyncUpdateLanes | extraLanesToForceSync);
  // Hydration lanes never render together with updates.
  if (lanes & HydrationLanes) {
    return (lanes & HydrationLanes) | SyncHydrationLane;
  }
  // SyncLane marks the whole batch as sync, also without pending sync work.
  return lanes ? lanes | SyncLane : NoLanes;
}

// Pending lanes that are not suspended, or suspended and pinged.
function getUnblockedLanes(root: FiberRoot): Lanes {
  return root.pendingLanes & ~(root.suspendedLanes & ~root.pingedLanes);
}

export function checkIfRootIsPrerendering(root: FiberRoot, renderLanes: Lanes): boolean {
  return (getUnblockedLanes(root) & renderLanes) === 0;
}

// Applied after the lanes are chosen: a new entanglement does not interrupt a render.
export function getEntangledLanes(root: FiberRoot, renderLanes: Lanes): Lanes {
  let entangledLanes = renderLanes;
  let lanes = entangledLanes & root.entangledLanes;
  while (lanes > 0) {
    const index = laneToIndex(lanes);
    entangledLanes |= root.entanglements[index];
    lanes &= ~(1 << index);
  }
  return entangledLanes;
}

function computeExpirationTime(lane: Lane, currentTime: number) {
  if (
    lane &
    (SyncHydrationLane |
      SyncLane |
      InputContinuousHydrationLane |
      InputContinuousLane |
      GestureLane)
  ) {
    return currentTime + syncLaneExpirationMs;
  }
  if (
    lane &
    (DefaultHydrationLane |
      DefaultLane |
      TransitionHydrationLane |
      TransitionLanes)
  ) {
    return currentTime + transitionLaneExpirationMs;
  }
  // Idle work and below never expires.
  return enableRetryLaneExpiration && lane & RetryLanes
    ? currentTime + retryLaneExpirationMs
    : NoTimestamp;
}

export function markStarvedLanesAsExpired(root: FiberRoot, currentTime: number): void {
  const {pendingLanes, suspendedLanes, pingedLanes, expirationTimes} = root;
  // Retries have to stay time sliced, to unwrap uncached promises.
  let lanes = enableRetryLaneExpiration
    ? pendingLanes
    : pendingLanes & ~RetryLanes;
  while (lanes > 0) {
    const index = laneToIndex(lanes);
    const lane = 1 << index;
    const expirationTime = expirationTimes[index];
    if (expirationTime === NoTimestamp) {
      // Work that is not waiting for data is CPU-bound: start its clock.
      if (
        (lane & suspendedLanes) === NoLanes ||
        (lane & pingedLanes) !== NoLanes
      ) {
        expirationTimes[index] = computeExpirationTime(lane, currentTime);
      }
    } else if (expirationTime <= currentTime) {
      root.expiredLanes |= lane;
    }
    lanes &= ~lane;
  }
}

export function getHighestPriorityPendingLanes(root: FiberRoot): Lanes {
  return getHighestPriorityLanes(root.pendingLanes);
}

export function getLanesToRetrySynchronouslyOnError(
  root: FiberRoot,
  originallyAttemptedLanes: Lanes,
): Lanes {
  return root.errorRecoveryDisabledLanes & originallyAttemptedLanes
    ? NoLanes
    : root.pendingLanes & ~OffscreenLane;
}

export function includesSyncLane(lanes: Lanes): boolean {
  return (lanes & (SyncLane | SyncHydrationLane)) !== NoLanes;
}

export function includesNonIdleWork(lanes: Lanes): boolean {
  return (lanes & NonIdleLanes) !== NoLanes;
}

export function includesOnlyRetries(lanes: Lanes): boolean {
  return (lanes & RetryLanes) === lanes;
}

export function includesOnlyNonUrgentLanes(lanes: Lanes): boolean {
  return (lanes & (SyncUpdateLanes | GestureLane)) === NoLanes;
}

export function includesOnlyTransitions(lanes: Lanes): boolean {
  return (lanes & TransitionLanes) === lanes;
}

export function includesTransitionLane(lanes: Lanes): boolean {
  return (lanes & TransitionLanes) !== NoLanes;
}

export function includesRetryLane(lanes: Lanes): boolean {
  return (lanes & RetryLanes) !== NoLanes;
}

export function includesIdleGroupLanes(lanes: Lanes): boolean {
  return (lanes & IdleGroupLanes) !== NoLanes;
}

export function includesOnlyHydrationLanes(lanes: Lanes): boolean {
  return (lanes & HydrationLanes) === lanes;
}

export function includesOnlyOffscreenLanes(lanes: Lanes): boolean {
  return (lanes & OffscreenLane) === lanes;
}

export function includesOnlyHydrationOrOffscreenLanes(lanes: Lanes): boolean {
  return (lanes & (HydrationLanes | OffscreenLane)) === lanes;
}

export function includesOnlyViewTransitionEligibleLanes(lanes: Lanes): boolean {
  return (lanes & (TransitionLanes | RetryLanes | IdleLane)) === lanes;
}

export function includesOnlySuspenseyCommitEligibleLanes(lanes: Lanes): boolean {
  return (
    (lanes & (TransitionLanes | RetryLanes | IdleLane | GestureLane)) === lanes
  );
}

export function includesLoadingIndicatorLanes(lanes: Lanes): boolean {
  return (lanes & (SyncLane | DefaultLane)) !== NoLanes;
}

export function includesBlockingLane(lanes: Lanes): boolean {
  return (lanes & (BlockingLanes | GestureLane)) !== NoLanes;
}

// A lane can expire after its render started, so this is asked apart from includesBlockingLane.
export function includesExpiredLane(root: FiberRoot, lanes: Lanes): boolean {
  return (lanes & root.expiredLanes) !== NoLanes;
}

export {includesBlockingLane as isBlockingLane};

export function isTransitionLane(lane: Lane): boolean {
  return (lane & TransitionLanes) !== NoLanes;
}

export function isGestureRender(lanes: Lanes): boolean {
  return enableGestureTransition && lanes === GestureLane;
}

// The claim functions hand out the lanes of their group in turn, starting over after the last.

export function claimNextTransitionUpdateLane(): Lane {
  const lane = nextTransitionUpdateLane;
  nextTransitionUpdateLane <<= 1;
  if ((nextTransitionUpdateLane & TransitionUpdateLanes) === NoLanes) {
    nextTransitionUpdateLane = TransitionLane1;
  }
  return lane;
}

export function claimNextTransitionDeferredLane(): Lane {
  const lane = nextTransitionDeferredLane;
  nextTransitionDeferredLane <<= 1;
  if ((nextTransitionDeferredLane & TransitionDeferredLanes) === NoLanes) {
    nextTransitionDeferredLane = TransitionLane11;
  }
  return lane;
}

export function claimNextRetryLane(): Lane {
  const lane = nextRetryLane;
  nextRetryLane <<= 1;
  if ((nextRetryLane & RetryLanes) === NoLanes) {
    nextRetryLane = RetryLane1;
  }
  return lane;
}

export function getHighestPriorityLane(lanes: Lanes): Lane {
  return lanes & -lanes;
}

// A mask of every bit up to the lowest priority lane of `lanes`.
function getLanesOfEqualOrHigherPriority(lanes: Lane | Lanes): Lanes {
  return (1 << (32 - clz32(lanes))) - 1;
}

// For callers to whom any one lane of the set will do.
export {getHighestPriorityLane as pickArbitraryLane};

// The index of the lowest priority lane of `lanes`.
function laneToIndex(lanes: Lanes | Lane): number {
  return 31 - clz32(lanes);
}

export function includesSomeLane(a: Lanes | Lane, b: Lanes | Lane): boolean {
  return (a & b) !== NoLanes;
}

export function isSubsetOfLanes(set: Lanes, subset: Lanes | Lane): boolean {
  return (set & subset) === subset;
}

export function mergeLanes(a: Lanes | Lane, b: Lanes | Lane): Lanes {
  return a | b;
}

export function removeLanes(set: Lanes, subset: Lanes | Lane): Lanes {
  return set & ~subset;
}

export function intersectLanes(a: Lanes | Lane, b: Lanes | Lane): Lanes {
  return a & b;
}

export function laneToLanes(lane: Lane): Lanes {
  return lane;
}

export function higherPriorityLane(a: Lane, b: Lane): Lane {
  return a !== NoLane && a < b ? a : b;
}

export function createLaneMap<T>(initial: T): LaneMap<T> {
  // Pushed one by one so that the array never has holes.
  const laneMap = [];
  for (let i = 0; i < TotalLanes; i++) {
    laneMap.push(initial);
  }
  return laneMap;
}

export function markRootUpdated(root: FiberRoot, updateLane: Lane) {
  root.pendingLanes |= updateLane;
  if (enableDefaultTransitionIndicator) {
    root.indicatorLanes |= updateLane & TransitionLanes;
  }
  // The update may unblock suspended work; an idle one cannot, it is processed last.
  if (updateLane !== IdleLane) {
    root.suspendedLanes = NoLanes;
    root.pingedLanes = NoLanes;
    root.warmLanes = NoLanes;
  }
}

export function markRootSuspended(
  root: FiberRoot,
  suspendedLanes: Lanes,
  prewarmedLanes: Lanes,
  spawnedLane: Lane,
  didAttemptEntireTree: boolean,
) {
  root.suspendedLanes |= suspendedLanes;
  root.pingedLanes &= ~suspendedLanes;
  // Lanes whose render unwound early stay cold, which schedules a prewarm render.
  if (didAttemptEntireTree) {
    root.warmLanes |= suspendedLanes | prewarmedLanes;
  }

  // Suspended lanes are not CPU-bound: they stop expiring.
  let lanes = suspendedLanes;
  while (lanes > 0) {
    const index = laneToIndex(lanes);
    root.expirationTimes[index] = NoTimestamp;
    lanes &= ~(1 << index);
  }

  // Without updates in the suspended attempt (hydration, a retry) the spawned task
  // would commit nothing, clear the suspended lanes and so retry them in a loop.
  if (spawnedLane !== NoLane && suspendedLanes & UpdateLanes) {
    markSpawnedDeferredLane(root, spawnedLane, suspendedLanes);
  }
}

export function markRootPinged(root: FiberRoot, pingedLanes: Lanes) {
  root.pingedLanes |= root.suspendedLanes & pingedLanes;
  // The new data may reveal children that need prewarming if they suspend again.
  root.warmLanes &= ~pingedLanes;
}

export function markRootFinished(
  root: FiberRoot,
  finishedLanes: Lanes,
  remainingLanes: Lanes,
  spawnedLane: Lane,
  updatedLanes: Lanes,
  suspendedRetryLanes: Lanes,
) {
  const previouslyPendingLanes = root.pendingLanes;

  root.pendingLanes = remainingLanes;
  root.suspendedLanes = NoLanes;
  root.pingedLanes = NoLanes;
  root.warmLanes = NoLanes;
  if (enableDefaultTransitionIndicator) {
    root.indicatorLanes &= remainingLanes;
  }
  root.expiredLanes &= remainingLanes;
  root.entangledLanes &= remainingLanes;
  root.errorRecoveryDisabledLanes &= remainingLanes;
  root.shellSuspendCounter = 0;

  const {entanglements, expirationTimes, hiddenUpdates} = root;
  let lanes = previouslyPendingLanes & ~remainingLanes;
  while (lanes > 0) {
    const index = laneToIndex(lanes);
    entanglements[index] = NoLanes;
    expirationTimes[index] = NoTimestamp;
    const updates = hiddenUpdates[index];
    if (updates !== null) {
      hiddenUpdates[index] = null;
      // Updates made in a hidden tree are ordinary updates once the outer tree commits.
      for (let i = 0; i < updates.length; i++) {
        const update = updates[i];
        // $FlowFixMe[invalid-compare]
        if (update !== null) {
          update.lane &= ~OffscreenLane;
        }
      }
    }
    lanes &= ~(1 << index);
  }

  if (spawnedLane !== NoLane) {
    // The render did not suspend: the spawned task needs none of its lanes.
    markSpawnedDeferredLane(root, spawnedLane, NoLanes);
  }

  // Retry lanes spawned in this render and not pinged are still suspended: they prerender
  // at once, unless an update came in or the lane was pending before without being rendered.
  if (suspendedRetryLanes !== NoLanes && updatedLanes === NoLanes) {
    root.suspendedLanes |=
      suspendedRetryLanes & ~(previouslyPendingLanes & ~finishedLanes);
  }
}

function markSpawnedDeferredLane(root: FiberRoot, spawnedLane: Lane, entangledLanes: Lanes) {
  root.pendingLanes |= spawnedLane;
  root.suspendedLanes &= ~spawnedLane;
  // DeferredLane marks a render that another one deferred: it does not defer again.
  // The spawned task also includes the updates of a parent render that suspended.
  root.entangledLanes |= spawnedLane;
  root.entanglements[laneToIndex(spawnedLane)] |=
    DeferredLane | (entangledLanes & UpdateLanes);
}

// Entangles the lanes with each other and, transitively, with every lane that is
// already entangled with one of them.
export function markRootEntangled(root: FiberRoot, entangledLanes: Lanes) {
  const entanglements = root.entanglements;
  let lanes = (root.entangledLanes |= entangledLanes);
  while (lanes) {
    const index = laneToIndex(lanes);
    const lane = 1 << index;
    if ((lane | entanglements[index]) & entangledLanes) {
      entanglements[index] |= entangledLanes;
    }
    lanes &= ~lane;
  }
}

export function upgradePendingLanesToSync(root: FiberRoot, lanesToUpgrade: Lanes) {
  root.pendingLanes |= SyncLane;
  root.entangledLanes |= SyncLane;
  let lanes = lanesToUpgrade;
  while (lanes) {
    const lane = 1 << laneToIndex(lanes);
    root.entanglements[SyncLaneIndex] |= lane;
    lanes &= ~lane;
  }
}

export function markHiddenUpdate(root: FiberRoot, update: ConcurrentUpdate, lane: Lane) {
  const index = laneToIndex(lane);
  const updates = root.hiddenUpdates[index];
  if (updates === null) {
    root.hiddenUpdates[index] = [update];
  } else {
    updates.push(update);
  }
  update.lane = lane | OffscreenLane;
}

// NoLane means: give up hydrating and render on the client.
export function getBumpedLaneForHydration(root: FiberRoot, renderLanes: Lanes): Lane {
  const renderLane = getHighestPriorityLane(renderLanes);
  const bumpedLane =
    (renderLane & SyncUpdateLanes) !== NoLane
      ? SyncHydrationLane
      : getBumpedLaneForHydrationByLane(renderLane);
  // A suspended lane was tried already, and failed.
  return bumpedLane & (root.suspendedLanes | renderLanes) ? NoLane : bumpedLane;
}

export function getBumpedLaneForHydrationByLane(lane: Lane): Lane {
  switch (lane) {
    case SyncLane:
      return SyncHydrationLane;
    case InputContinuousLane:
      return InputContinuousHydrationLane;
    case DefaultLane:
      return DefaultHydrationLane;
    case IdleLane:
      return IdleHydrationLane;
  }
  // Any other lane is a hydration lane already or is not retried at one.
  return lane & (TransitionLanes | RetryLanes) &&
    lane === getHighestPriorityLane(lane)
    ? TransitionHydrationLane
    : NoLane;
}

export function addFiberToLanesMap(root: FiberRoot, fiber: Fiber, lanes: Lanes | Lane) {
  if (!enableUpdaterTracking || !isDevToolsPresent) {
    return;
  }
  while (lanes > 0) {
    const index = laneToIndex(lanes);
    root.pendingUpdatersLaneMap[index].add(fiber);
    lanes &= ~(1 << index);
  }
}

export function movePendingFibersToMemoized(root: FiberRoot, lanes: Lanes) {
  if (!enableUpdaterTracking || !isDevToolsPresent) {
    return;
  }
  const memoizedUpdaters = root.memoizedUpdaters;
  while (lanes > 0) {
    const index = laneToIndex(lanes);
    const updaters = root.pendingUpdatersLaneMap[index];
    updaters.forEach(fiber => {
      const alternate = fiber.alternate;
      if (alternate === null || !memoizedUpdaters.has(alternate)) {
        memoizedUpdaters.add(fiber);
      }
    });
    updaters.clear();
    lanes &= ~(1 << index);
  }
}

export function addTransitionToLanesMap(root: FiberRoot, transition: Transition, lane: Lane) {
  if (enableTransitionTracing) {
    const index = laneToIndex(lane);
    const transitions = root.transitionLanes[index] || new Set();
    transitions.add(transition);
    root.transitionLanes[index] = transitions;
  }
}

export function getTransitionsForLanes(
  root: FiberRoot,
  lanes: Lane | Lanes,
): Array<Transition> | null {
  if (!enableTransitionTracing) {
    return null;
  }
  const result = [];
  while (lanes > 0) {
    const index = laneToIndex(lanes);
    const transitions = root.transitionLanes[index];
    if (transitions !== null) {
      transitions.forEach(transition => {
        result.push(transition);
      });
    }
    lanes &= ~(1 << index);
  }
  return result.length === 0 ? null : result;
}

export function clearTransitionsForLanes(root: FiberRoot, lanes: Lane | Lanes) {
  if (!enableTransitionTracing) {
    return;
  }
  while (lanes > 0) {
    const index = laneToIndex(lanes);
    root.transitionLanes[index] = null;
    lanes &= ~(1 << index);
  }
}

// Names the Performance Track of a render.
export function getGroupNameOfHighestPriorityLane(lanes: Lanes): string {
  if (lanes & BlockingLanes) {
    return 'Blocking';
  }
  if (lanes & GestureLane) {
    return 'Gesture';
  }
  if (lanes & (TransitionHydrationLane | TransitionLanes)) {
    return 'Transition';
  }
  if (lanes & RetryLanes) {
    return 'Suspense';
  }
  if (lanes & IdleGroupLanes) {
    return 'Idle';
  }
  return 'Other';
}
