/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {GestureProvider, GestureOptions} from 'shared/ReactTypes';
import type {Lanes} from './ReactFiberLane';
import type {StackCursor} from './ReactFiberStack';
import type {Cache, SpawnedCachePool} from './ReactFiberCacheComponent';
import type {Transition} from 'react/src/ReactStartTransition';
import type {TransitionTypes} from 'react/src/ReactTransitionType';

import {
  enableTransitionTracing,
  enableViewTransition,
  enableGestureTransition,
} from 'shared/ReactFeatureFlags';
import {NoLane} from './ReactFiberLane';
import {isPrimaryRenderer} from './ReactFiberConfig';
import {createCursor, push, pop} from './ReactFiberStack';
import {
  getWorkInProgressRoot,
  getWorkInProgressTransitions,
  markTransitionStarted,
} from './ReactFiberWorkLoop';
import {
  createCache,
  retainCache,
  CacheContext,
} from './ReactFiberCacheComponent';
import {
  queueTransitionTypes,
  entangleAsyncTransitionTypes,
  entangledTransitionTypes,
} from './ReactFiberTransitionTypes';

import ReactSharedInternals from 'shared/ReactSharedInternals';
import {
  entangleAsyncAction,
  peekEntangledActionLane,
} from './ReactFiberAsyncAction';
import {startAsyncTransitionTimer} from './ReactProfilerTimer';
import {firstScheduledRoot} from './ReactFiberRootScheduler';
import {
  startScheduledGesture,
  cancelScheduledGesture,
} from './ReactFiberGestureScheduler';

export const NoTransition = null;

function queueTypesOnScheduledRoots(types: TransitionTypes): void {
  for (let root = firstScheduledRoot; root !== null; root = root.next) {
    queueTransitionTypes(root, types);
  }
}

// Every reconciler instance wraps the hook that the isomorphic startTransition
// calls when its scope function returned, so that all renderers get to run.
const outerOnStartTransitionFinish = ReactSharedInternals.S;
ReactSharedInternals.S = function onStartTransitionFinishForReconciler(
  transition: Transition,
  returnValue: mixed,
) {
  markTransitionStarted();
  if (
    typeof returnValue === 'object' &&
    returnValue !== null &&
    typeof returnValue.then === 'function'
  ) {
    startAsyncTransitionTimer();
    entangleAsyncAction(transition, returnValue as any);
  }
  if (enableViewTransition) {
    // Roots that were scheduled only now take the types of the entangled actions.
    if (entangledTransitionTypes !== null) {
      queueTypesOnScheduledRoots(entangledTransitionTypes);
    }
    const types = transition.types;
    if (types !== null) {
      // A root without an update in this Transition is not scheduled and gets no type.
      queueTypesOnScheduledRoots(types);
      if (peekEntangledActionLane() !== NoLane) {
        // The update the types belong to may only come when the action resolves.
        entangleAsyncTransitionTypes(types);
      }
    }
  }
  if (outerOnStartTransitionFinish !== null) {
    outerOnStartTransitionFinish(transition, returnValue);
  }
};

if (enableGestureTransition) {
  const outerOnStartGestureTransitionFinish = ReactSharedInternals.G;
  ReactSharedInternals.G = function onStartGestureTransitionFinishForReconciler(
    transition: Transition,
    provider: GestureProvider,
    options: ?GestureOptions,
  ): () => void {
    const cancellations: Array<() => void> = [];
    if (outerOnStartGestureTransitionFinish !== null) {
      cancellations.push(
        outerOnStartGestureTransitionFinish(transition, provider, options),
      );
    }
    // A gesture is started on every scheduled root that has one for this provider,
    // also where this call scheduled no update, and each is retained until cancelled.
    for (let root = firstScheduledRoot; root !== null; root = root.next) {
      const gesture = startScheduledGesture(
        root,
        provider,
        options,
        transition.types,
      );
      if (gesture !== null) {
        // Bound, not closed over: the build rejects closures over loop variables.
        cancellations.push(cancelScheduledGesture.bind(null, root, gesture));
      }
    }
    return function cancelGesture(): void {
      for (let i = cancellations.length - 1; i >= 0; i--) {
        cancellations[i]();
      }
    };
  };
}

export function requestCurrentTransition(): Transition | null {
  return ReactSharedInternals.T;
}

// The cache of the previous attempt, while a Suspense or Offscreen boundary is retried.
const resumedCache: StackCursor<Cache | null> = createCursor(null);

// May hold duplicates: they are only removed in the passive phase.
const transitionStack: StackCursor<Array<Transition> | null> =
  createCursor(null);

function peekCacheFromPool(): Cache | null {
  const resumed = resumedCache.current;
  return resumed !== null
    ? resumed
    : (getWorkInProgressRoot() as any).pooledCache;
}

// The root owns the pooled cache, so a new one is retained for it here; the fibers
// that use it retain and release it in the commit phase.
export function requestCacheFromPool(renderLanes: Lanes): Cache {
  let cache = peekCacheFromPool();
  if (cache === null) {
    const root: any = getWorkInProgressRoot();
    cache = root.pooledCache = createCache();
    retainCache(cache);
    if (cache !== null) {
      root.pooledCacheLanes |= renderLanes;
    }
  }
  return cache;
}

export function pushRootTransition(
  workInProgress: Fiber,
  root: FiberRoot,
  renderLanes: Lanes,
) {
  if (enableTransitionTracing) {
    push(transitionStack, getWorkInProgressTransitions(), workInProgress);
  }
}

export function popRootTransition(
  workInProgress: Fiber,
  root: FiberRoot,
  renderLanes: Lanes,
) {
  if (enableTransitionTracing) {
    pop(transitionStack, workInProgress);
  }
}

export function pushTransition(
  offscreenWorkInProgress: Fiber,
  prevCachePool: SpawnedCachePool | null,
  newTransitions: Array<Transition> | null,
): void {
  push(
    resumedCache,
    prevCachePool === null ? resumedCache.current : prevCachePool.pool,
    offscreenWorkInProgress,
  );
  if (enableTransitionTracing) {
    const outer = transitionStack.current;
    push(
      transitionStack,
      outer === null
        ? newTransitions
        : newTransitions === null
          ? outer
          : outer.concat(newTransitions),
      offscreenWorkInProgress,
    );
  }
}

export function popTransition(workInProgress: Fiber, current: Fiber | null) {
  if (current !== null) {
    if (enableTransitionTracing) {
      pop(transitionStack, workInProgress);
    }
    pop(resumedCache, workInProgress);
  }
}

export function getPendingTransitions(): Array<Transition> | null {
  return enableTransitionTracing ? transitionStack.current : null;
}

// The cache that this render uses for new data, if any, with its parent cache, by
// which a refresh is detected when rendering resumes with it.
export function getSuspendedCache(): SpawnedCachePool | null {
  const pool = peekCacheFromPool();
  return pool === null
    ? null
    : {
        parent: isPrimaryRenderer
          ? CacheContext._currentValue
          : CacheContext._currentValue2,
        pool,
      };
}

export {getSuspendedCache as getOffscreenDeferredCache};
