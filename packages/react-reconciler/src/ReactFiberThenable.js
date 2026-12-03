/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Thenable, ReactIOInfo} from 'shared/ReactTypes';

import type {LazyComponent as LazyComponentType} from 'react/src/ReactLazy';
import type {Fiber} from './ReactInternalTypes';

import {callLazyInitInDEV} from './ReactFiberCallUserSpace';

import {getWorkInProgressRoot} from './ReactFiberWorkLoop';

import ReactSharedInternals from 'shared/ReactSharedInternals';

import {enableConditionalUseWarning} from 'shared/ReactFeatureFlags';

import noop from 'shared/noop';

import {HostRoot} from './ReactWorkTags';

opaque type ThenableStateDev = {
  didWarnAboutUncachedPromise: boolean,
  thenables: Array<Thenable<any>>,
};

opaque type ThenableStateProd = Array<Thenable<any>>;

// The thenables a component has used, by the order of its use() calls. Created
// when the component first suspends and reused by its later attempts.
export opaque type ThenableState = ThenableStateDev | ThenableStateProd;

// Thrown in place of the thenable that suspended, so that userspace cannot get
// hold of the thenable; the work loop takes it with getSuspendedThenable().
export const SuspenseException: mixed = new Error(
  "Suspense Exception: This is not a real error! It's an implementation " +
    'detail of `use` to interrupt the current render. You must either ' +
    'rethrow it immediately, or move the `use` call outside of the ' +
    '`try/catch` block. Capturing without rethrowing will lead to ' +
    'unexpected behavior.\n\n' +
    'To handle async errors, wrap your component in an error boundary, or ' +
    "call the promise's `.catch` method and pass the result to `use`.",
);

export const SuspenseActionException: mixed = new Error(
  "Suspense Exception: This is not a real error! It's an implementation " +
    'detail of `useActionState` to interrupt the current render. You must either ' +
    'rethrow it immediately, or move the `useActionState` call outside of the ' +
    '`try/catch` block. Capturing without rethrowing will lead to ' +
    'unexpected behavior.\n\n' +
    'To handle async errors, wrap your component in an error boundary.',
);

export const SuspenseyCommitException: mixed = new Error(
  'Suspense Exception: This is not a real error, and should not leak into ' +
    "userspace. If you're seeing this, it's likely a bug in React.",
);

// Makes throwException show a fallback although nothing will ever ping.
export const noopSuspenseyCommitThenable = {
  then() {
    if (__DEV__) {
      console.error(
        'Internal React error: A listener was unexpectedly attached to a ' +
          '"noop" thenable. This is a bug in React. Please file an issue.',
      );
    }
  },
};

let suspendedThenable: Thenable<any> | null = null;
// DEV: true from the throw of a Suspense exception until the work loop takes the
// thenable. Still true afterwards means that userspace caught the exception.
let needsToResetSuspendedThenableDEV = false;

// DEV: the last fiber that suspended on its initial mount, with an error created
// there, which is logged if the same position later finishes without use().
let lastSuspendedFiber: null | Fiber = null;
let lastSuspendedStack: null | Error = null;
let didIssueUseWarning = false;

export function createThenableState(): ThenableState {
  if (__DEV__) {
    return {didWarnAboutUncachedPromise: false, thenables: []};
  }
  return [];
}

export function isThenableResolved(thenable: Thenable<mixed>): boolean {
  return thenable.status === 'fulfilled' || thenable.status === 'rejected';
}

export function hasPotentialUseWarnings(): boolean {
  return enableConditionalUseWarning && lastSuspendedFiber !== null;
}

export function clearUseWarnings() {
  lastSuspendedFiber = null;
}

function suspendOn(thenable: Thenable<any>): empty {
  suspendedThenable = thenable;
  if (__DEV__) {
    needsToResetSuspendedThenableDEV = true;
  }
  throw SuspenseException;
}

// Gives a thenable without debug info an inferred one, so that its I/O can be told
// apart. The start time is a guess: the I/O may be much older, or cached.
function inferDebugInfoInDEV(thenable: Thenable<any>): void {
  const now = performance.now();
  const displayName = thenable.displayName;
  const ioInfo: ReactIOInfo = {
    name: typeof displayName === 'string' ? displayName : 'Promise',
    start: now,
    end: now,
    value: thenable as any,
  };
  thenable._debugInfo = [{awaited: ioInfo}];
  if (!isThenableResolved(thenable)) {
    const recordEnd = () => {
      // $FlowFixMe[cannot-write]
      ioInfo.end = performance.now();
    };
    thenable.then(recordEnd, recordEnd);
  }
}

// Returns the value of a fulfilled thenable, throws the reason of a rejected one
// and otherwise suspends. React keeps the outcome on the thenable itself, in
// `status` with `value` or `reason`, so that a later attempt reads it synchronously.
// `fiber` is only used in DEV.
export function trackUsedThenable<T>(
  thenableState: ThenableState,
  thenable: Thenable<T>,
  index: number,
  fiber: null | Fiber,
): T {
  if (__DEV__ && ReactSharedInternals.actQueue !== null) {
    ReactSharedInternals.didUsePromise = true;
  }
  const state: any = thenableState;
  const tracked: Array<Thenable<any>> = __DEV__ ? state.thenables : state;
  const previous = tracked[index];
  if (previous === undefined) {
    tracked.push(thenable);
  } else if (previous !== thenable) {
    // Components are idempotent, so the new thenable stands for the same value as
    // the one of the earlier attempt: that one is kept.
    if (__DEV__) {
      if (!state.didWarnAboutUncachedPromise) {
        state.didWarnAboutUncachedPromise = true;
        console.error(
          'A component was suspended by an uncached promise. Creating ' +
            'promises inside a Client Component or hook is not yet ' +
            'supported, except via a Suspense-compatible library or framework.',
        );
      }
    }
    // The dropped one must not report an unhandled rejection.
    thenable.then(noop, noop);
    thenable = previous;
  }

  if (
    __DEV__ &&
    thenable._debugInfo === undefined &&
    Object.isExtensible(thenable)
  ) {
    inferDebugInfoInDEV(thenable);
  }

  const wasResolved = isThenableResolved(thenable);
  if (!wasResolved) {
    if (typeof thenable.status === 'string') {
      // Instrumented by someone else, and treated as pending. A listener is still
      // attached, because some thenables (Flight's) only start work when awaited.
      thenable.then(noop, noop);
    } else {
      const root = getWorkInProgressRoot();
      if (root !== null && root.shellSuspendCounter > 100) {
        // The shell suspended over and over without ever committing, which an
        // uncached promise causes by pinging forever. A sync render can neither
        // wait nor show a fallback here.
        throw new Error(
          'An unknown Component is an async Client Component. ' +
            'Only Server Components can be async at the moment. ' +
            'This error is often caused by accidentally ' +
            "adding `'use client'` to a module that was originally written " +
            'for the server.',
        );
      }
      const pending: any = thenable;
      pending.status = 'pending';
      pending.then(
        (value: T) => {
          if (pending.status === 'pending') {
            pending.status = 'fulfilled';
            pending.value = value;
          }
        },
        (error: mixed) => {
          if (pending.status === 'pending') {
            pending.status = 'rejected';
            pending.reason = error;
          }
        },
      );
    }
  }

  // Read again: the listeners may have run synchronously.
  const settled: any = thenable;
  if (settled.status === 'fulfilled') {
    return settled.value;
  }
  if (settled.status === 'rejected') {
    const reason = settled.reason;
    checkIfUseWrappedInAsyncCatch(reason);
    if (wasResolved && reason === undefined && !('reason' in settled)) {
      throw new Error(
        'A rejected Promise was passed to React without a `reason` property. ' +
          'React threw a generic error from where the Promise was used to assist in identifying the problematic Promise. ' +
          "Make sure that instrumented Promises correctly set the `reason` property when setting `status` to `'rejected'`.",
      );
    }
    throw reason;
  }

  if (__DEV__) {
    if (
      enableConditionalUseWarning &&
      !didIssueUseWarning &&
      fiber !== null &&
      fiber.alternate === null
    ) {
      lastSuspendedFiber = fiber;
      lastSuspendedStack = new Error(
        'This library called use() to suspend in a previous render but ' +
          'did not call use() when it finished. This indicates an incorrect use of use(). ' +
          'Learn more: https://react.dev/warnings/conditional-use-of-use',
      );
    }
  }
  return suspendOn(thenable);
}

export function suspendCommit(): void {
  // $FlowFixMe[incompatible-type]
  suspendedThenable = noopSuspenseyCommitThenable;
  throw SuspenseyCommitException;
}

// A lazy that throws a thenable suspends like a use() of that thenable.
export function resolveLazy<T>(lazyType: LazyComponentType<T, any>): T {
  try {
    return __DEV__
      ? callLazyInitInDEV(lazyType)
      : lazyType._init(lazyType._payload);
  } catch (x) {
    if (x !== null && typeof x === 'object' && typeof x.then === 'function') {
      return suspendOn(x);
    }
    throw x;
  }
}

// To be called right after a Suspense exception was caught: hands out the thenable
// that suspended, once.
export function getSuspendedThenable(): Thenable<mixed> {
  const thenable = suspendedThenable;
  if (thenable === null) {
    throw new Error(
      'Expected a suspended thenable. This is a bug in React. Please file ' +
        'an issue.',
    );
  }
  suspendedThenable = null;
  if (__DEV__) {
    needsToResetSuspendedThenableDEV = false;
  }
  return thenable;
}

export function checkIfUseWrappedInTryCatch(): boolean {
  if (__DEV__ && needsToResetSuspendedThenableDEV) {
    needsToResetSuspendedThenableDEV = false;
    return true;
  }
  return false;
}

// Also in production: a promise that caught a Suspense exception would otherwise
// rethrow it asynchronously, as a far more confusing error.
export function checkIfUseWrappedInAsyncCatch(rejectedReason: any) {
  if (
    rejectedReason === SuspenseException ||
    rejectedReason === SuspenseActionException
  ) {
    throw new Error(
      'Hooks are not supported inside an async component. This ' +
        "error is often caused by accidentally adding `'use client'` " +
        'to a module that was originally written for the server.',
    );
  }
}

// Whether two fibers are at the same position of the same root: equal tag, type,
// key and index on every level up to it.
function areSameKeyPath(a: Fiber, b: Fiber): boolean {
  while (a !== b) {
    if (
      a.tag !== b.tag ||
      a.type !== b.type ||
      a.key !== b.key ||
      a.index !== b.index ||
      (a.tag === HostRoot && a.stateNode !== b.stateNode) ||
      a.return === null ||
      b.return === null
    ) {
      return false;
    }
    a = a.return;
    b = b.return;
  }
  return true;
}

// thenableState is null when the fiber finished without calling use().
export function checkIfUseWasUsedBefore(
  unsuspendedFiber: Fiber,
  thenableState: null | ThenableState,
): void {
  if (__DEV__ && enableConditionalUseWarning) {
    if (
      lastSuspendedFiber !== null &&
      areSameKeyPath(lastSuspendedFiber, unsuspendedFiber)
    ) {
      if (
        thenableState === null &&
        lastSuspendedStack !== null &&
        !didIssueUseWarning
      ) {
        didIssueUseWarning = true;
        // The error object itself, so that the console shows its stack natively.
        console['error'](lastSuspendedStack);
      }
      lastSuspendedFiber = null;
      lastSuspendedStack = null;
    }
  }
}
