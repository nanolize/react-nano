/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Thenable} from 'shared/ReactTypes';
import type {Lane} from './ReactFiberLane';
import type {Transition} from 'react/src/ReactStartTransition';

import {
  requestTransitionLane,
  ensureScheduleIsScheduled,
} from './ReactFiberRootScheduler';
import {NoLane} from './ReactFiberLane';
import {
  hasScheduledTransitionWork,
  clearAsyncTransitionTimer,
} from './ReactProfilerTimer';
import {
  enableComponentPerformanceTrack,
  enableProfilerTimer,
  enableDefaultTransitionIndicator,
} from 'shared/ReactFeatureFlags';
import {clearEntangledAsyncTransitionTypes} from './ReactFiberTransitionTypes';

import noop from 'shared/noop';
import reportGlobalError from 'shared/reportGlobalError';

// Async actions that overlap form one entangled scope, and every transition update made
// while it is open belongs to it: nothing tells which action an update comes from.

// Non-null while a scope is open; called when it completes.
let entangledListeners: Array<() => mixed> | null = null;
let entangledPendingCount: number = 0;
// The transition lane of every update in the scope.
let entangledLane: Lane = NoLane;
// Resolves, without a value, when the scope completes: the UI suspends on it.
let entangledThenable: Thenable<void> | null = null;

// The default indicator when all roots share one: undefined before the first root
// registers, null once two roots registered different ones.
let isomorphicIndicator: void | null | (() => void | (() => void)) = undefined;
let pendingIndicatorCleanup: null | (() => void) = null;
// Roots with pending transitions that rely on the indicator that is running.
let pendingEntangledRoots: number = 0;
let needsIsomorphicIndicator: boolean = false;

function callListeners<T>(listeners: Array<(T) => mixed>, value: T) {
  for (let i = 0; i < listeners.length; i++) {
    const listener = listeners[i];
    listener(value);
  }
}

export function entangleAsyncAction<S>(
  transition: Transition,
  thenable: Thenable<S>,
): Thenable<S> {
  if (entangledListeners === null) {
    const listeners = (entangledListeners = []);
    entangledPendingCount = 0;
    entangledLane = requestTransitionLane(transition);
    entangledThenable = {
      status: 'pending',
      value: undefined,
      then(resolve: () => mixed) {
        listeners.push(resolve);
      },
    };
    if (enableDefaultTransitionIndicator) {
      needsIsomorphicIndicator = true;
      // The indicator is decided in a microtask, which has to exist also when no root is scheduled.
      ensureScheduleIsScheduled();
    }
  }
  entangledPendingCount++;
  thenable.then(onActionSettled, onActionSettled);
  return thenable;
}

function onActionSettled() {
  if (--entangledPendingCount !== 0) {
    return;
  }
  if (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    !hasScheduledTransitionWork()
  ) {
    // No transition was rendered: the next scope starts its own timer.
    clearAsyncTransitionTimer();
  }
  clearEntangledAsyncTransitionTypes();
  if (pendingEntangledRoots === 0) {
    stopIsomorphicDefaultIndicator();
  }
  const listeners = entangledListeners;
  if (listeners !== null) {
    if (entangledThenable !== null) {
      (entangledThenable as any).status = 'fulfilled';
    }
    entangledListeners = null;
    entangledLane = NoLane;
    entangledThenable = null;
    needsIsomorphicIndicator = false;
    callListeners(listeners, undefined);
  }
}

// Promise.resolve(thenable).then(() => result) without Promise. Only React consumes the
// result: it gives one listener for both outcomes and reads a rejection off `reason`.
export function chainThenableValue<T>(
  thenable: Thenable<T>,
  result: T,
): Thenable<T> {
  const listeners = [];
  const chained: any = {
    status: 'pending',
    value: null,
    reason: null,
    then(resolve: (T) => mixed) {
      listeners.push(resolve);
    },
  };
  thenable.then(
    () => {
      chained.status = 'fulfilled';
      chained.value = result;
      callListeners(listeners, result);
    },
    error => {
      chained.status = 'rejected';
      chained.reason = error;
      callListeners(listeners, undefined);
    },
  );
  return chained;
}

export function peekEntangledActionLane(): Lane {
  return entangledLane;
}

export function peekEntangledActionThenable(): Thenable<void> | null {
  return entangledThenable;
}

export function registerDefaultIndicator(
  onDefaultTransitionIndicator: () => void | (() => void),
): void {
  if (!enableDefaultTransitionIndicator) {
    return;
  }
  if (isomorphicIndicator === undefined) {
    isomorphicIndicator = onDefaultTransitionIndicator;
  } else if (isomorphicIndicator !== onDefaultTransitionIndicator) {
    isomorphicIndicator = null;
    stopIsomorphicDefaultIndicator();
  }
}

export function startIsomorphicDefaultIndicatorIfNeeded() {
  if (
    enableDefaultTransitionIndicator &&
    needsIsomorphicIndicator &&
    isomorphicIndicator != null &&
    pendingIndicatorCleanup === null
  ) {
    try {
      pendingIndicatorCleanup = isomorphicIndicator() || noop;
    } catch (x) {
      pendingIndicatorCleanup = noop;
      reportGlobalError(x);
    }
  }
}

function stopIsomorphicDefaultIndicator() {
  const cleanup = pendingIndicatorCleanup;
  if (enableDefaultTransitionIndicator && cleanup !== null) {
    pendingIndicatorCleanup = null;
    cleanup();
  }
}

function releaseIsomorphicIndicator() {
  if (--pendingEntangledRoots === 0) {
    stopIsomorphicDefaultIndicator();
  }
}

export function hasOngoingIsomorphicIndicator(): boolean {
  return pendingIndicatorCleanup !== null;
}

export function retainIsomorphicIndicator(): () => void {
  pendingEntangledRoots++;
  return releaseIsomorphicIndicator;
}

export function markIsomorphicIndicatorHandled(): void {
  needsIsomorphicIndicator = false;
}
