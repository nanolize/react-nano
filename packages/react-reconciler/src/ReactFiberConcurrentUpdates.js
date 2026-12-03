/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {
  UpdateQueue as HookQueue,
  Update as HookUpdate,
} from './ReactFiberHooks';
import type {
  SharedQueue as ClassQueue,
  Update as ClassUpdate,
} from './ReactFiberClassUpdateQueue';
import type {Lane, Lanes} from './ReactFiberLane';
import type {OffscreenInstance} from './ReactFiberOffscreenComponent';

import {
  warnAboutUpdateOnNotYetMountedFiberInDEV,
  throwIfInfiniteUpdateLoopDetected,
  getWorkInProgressRoot,
} from './ReactFiberWorkLoop';
import {NoLane, NoLanes, mergeLanes, markHiddenUpdate} from './ReactFiberLane';
import {NoFlags, Placement, Hydrating} from './ReactFiberFlags';
import {HostRoot, OffscreenComponent} from './ReactWorkTags';
import {OffscreenVisible} from './ReactFiberOffscreenComponent';

export type ConcurrentUpdate = {
  next: ConcurrentUpdate,
  lane: Lane,
};

type ConcurrentQueue = {
  pending: ConcurrentUpdate | null,
};

// Updates that arrive while a render is in progress wait here until that render has finished or
// was interrupted. Flat: fiber, queue, update, lane for each of them, up to `stagedLength`.
const staged: Array<any> = [];
let stagedLength = 0;

let concurrentlyUpdatedLanes: Lanes = NoLanes;

function addLane(fiber: Fiber, lane: Lane): void {
  fiber.lanes = mergeLanes(fiber.lanes, lane);
  const twin = fiber.alternate;
  if (twin !== null) {
    twin.lanes = mergeLanes(twin.lanes, lane);
  }
}

export function finishQueueingConcurrentUpdates(): void {
  const end = stagedLength;
  stagedLength = 0;
  concurrentlyUpdatedLanes = NoLanes;

  for (let i = 0; i < end; i += 4) {
    const fiber: Fiber = staged[i];
    const queue: ConcurrentQueue | null = staged[i + 1];
    const update: ConcurrentUpdate | null = staged[i + 2];
    const lane: Lane = staged[i + 3];
    staged[i] = staged[i + 1] = staged[i + 2] = staged[i + 3] = null;

    if (queue !== null && update !== null) {
      // queue.pending is the last update of a circular list.
      const last = queue.pending;
      if (last === null) {
        update.next = update;
      } else {
        update.next = last.next;
        last.next = update;
      }
      queue.pending = update;
    }
    if (lane !== NoLane) {
      markUpdateLaneFromFiberToRoot(fiber, update, lane);
    }
  }
}

export function getConcurrentlyUpdatedLanes(): Lanes {
  return concurrentlyUpdatedLanes;
}

function stage(
  fiber: Fiber,
  queue: ConcurrentQueue | null,
  update: ConcurrentUpdate | null,
  lane: Lane,
): void {
  staged[stagedLength++] = fiber;
  staged[stagedLength++] = queue;
  staged[stagedLength++] = update;
  staged[stagedLength++] = lane;
  concurrentlyUpdatedLanes = mergeLanes(concurrentlyUpdatedLanes, lane);
  // Eager bailouts read fiber.lanes, so that is set now; childLanes of the path wait.
  addLane(fiber, lane);
}

export function enqueueConcurrentHookUpdate<S, A>(
  fiber: Fiber,
  queue: HookQueue<S, A>,
  update: HookUpdate<S, A>,
  lane: Lane,
): FiberRoot | null {
  stage(fiber, queue as any, update as any, lane);
  return getRootForUpdatedFiber(fiber);
}

// For an update that needs no render; it is queued only so a later update can rebase on it.
export function enqueueConcurrentHookUpdateAndEagerlyBailout<S, A>(
  fiber: Fiber,
  queue: HookQueue<S, A>,
  update: HookUpdate<S, A>,
): void {
  stage(fiber, queue as any, update as any, NoLane);
  // No render is scheduled that would drain the staged updates, so drain them unless one runs.
  if (getWorkInProgressRoot() === null) {
    finishQueueingConcurrentUpdates();
  }
}

export function enqueueConcurrentClassUpdate<State>(
  fiber: Fiber,
  queue: ClassQueue<State>,
  update: ClassUpdate<State>,
  lane: Lane,
): FiberRoot | null {
  stage(fiber, queue as any, update as any, lane);
  return getRootForUpdatedFiber(fiber);
}

export function enqueueConcurrentRenderForLane(
  fiber: Fiber,
  lane: Lane,
): FiberRoot | null {
  stage(fiber, null, null, lane);
  return getRootForUpdatedFiber(fiber);
}

// Legacy callers only. The infinite-loop check throws before any lane is marked.
export function unsafe_markUpdateLaneFromFiberToRoot(
  sourceFiber: Fiber,
  lane: Lane,
): FiberRoot | null {
  const root = getRootForUpdatedFiber(sourceFiber);
  markUpdateLaneFromFiberToRoot(sourceFiber, null, lane);
  return root;
}

function markUpdateLaneFromFiberToRoot(
  sourceFiber: Fiber,
  update: ConcurrentUpdate | null,
  lane: Lane,
): void {
  addLane(sourceFiber, lane);
  let insideHiddenTree = false;
  let top = sourceFiber;
  for (let parent = top.return; parent !== null; parent = top.return) {
    parent.childLanes = mergeLanes(parent.childLanes, lane);
    const twin = parent.alternate;
    if (twin !== null) {
      twin.childLanes = mergeLanes(twin.childLanes, lane);
    }
    if (parent.tag === OffscreenComponent) {
      // The instance is null for an Offscreen that was deleted while a fiber below it, which
      // never mounted, still points at it.
      const instance: OffscreenInstance | null = parent.stateNode;
      if (instance !== null && !(instance._visibility & OffscreenVisible)) {
        insideHiddenTree = true;
      }
    }
    top = parent;
  }
  if (insideHiddenTree && update !== null && top.tag === HostRoot) {
    markHiddenUpdate(top.stateNode, update, lane);
  }
}

function getRootForUpdatedFiber(sourceFiber: Fiber): FiberRoot | null {
  throwIfInfiniteUpdateLoopDetected(false);
  // Queues have no pointer to their root: it is found by walking the return path.
  warnIfNotYetMounted(sourceFiber, sourceFiber);
  let top = sourceFiber;
  while (top.return !== null) {
    warnIfNotYetMounted(sourceFiber, top);
    top = top.return;
  }
  return top.tag === HostRoot ? (top.stateNode as FiberRoot) : null;
}

function warnIfNotYetMounted(sourceFiber: Fiber, ancestor: Fiber): void {
  if (__DEV__) {
    if (
      ancestor.alternate === null &&
      (ancestor.flags & (Placement | Hydrating)) !== NoFlags
    ) {
      warnAboutUpdateOnNotYetMountedFiberInDEV(sourceFiber);
    }
  }
}
