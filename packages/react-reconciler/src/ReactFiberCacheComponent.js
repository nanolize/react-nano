/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {REACT_CONTEXT_TYPE} from 'shared/ReactSymbols';

import {pushProvider, popProvider} from './ReactFiberNewContext';
import * as Scheduler from 'scheduler';

export type Cache = {
  controller: AbortController,
  data: Map<() => mixed, mixed>,
  refCount: number,
};

export type CacheComponentState = {
  +parent: Cache,
  +cache: Cache,
};

export type SpawnedCachePool = {
  +parent: Cache,
  +pool: Cache,
};

// Stands in for AbortController where the environment has none; only `signal.aborted`,
// `signal.addEventListener` and `abort` exist on it.
function MinimalAbortController() {
  const onAbort = [];
  const signal = (this.signal = {
    aborted: false,
    addEventListener(type, listener) {
      onAbort.push(listener);
    },
  });
  this.abort = () => {
    signal.aborted = true;
    onAbort.forEach(listener => listener());
  };
}

// Taken off the namespace once: Rollup's CommonJS interop would look named imports up on every call.
const scheduleCallback = Scheduler.unstable_scheduleCallback;
const NormalPriority = Scheduler.unstable_NormalPriority;

const CacheController =
  typeof AbortController === 'undefined'
    ? MinimalAbortController
    : AbortController;

export const CacheContext = {
  $$typeof: REACT_CONTEXT_TYPE,
  Consumer: null,
  Provider: null,
  _currentValue: null,
  _currentValue2: null,
  _threadCount: 0,
};

if (__DEV__) {
  CacheContext._currentRenderer = CacheContext._currentRenderer2 = null;
}

// The new cache has refCount 0: whoever uses it calls retainCache, and releaseCache when done.
export function createCache() {
  return {controller: new CacheController(), data: new Map(), refCount: 0};
}

export function retainCache(cache) {
  if (__DEV__ && cache.controller.signal.aborted) {
    console.warn(
      'A cache instance was retained after it was already freed. ' +
        'This likely indicates a bug in React.',
    );
  }
  cache.refCount++;
}

export function releaseCache(cache) {
  const remaining = --cache.refCount;
  if (__DEV__ && remaining < 0) {
    console.warn(
      'A cache instance was released after it was already freed. ' +
        'This likely indicates a bug in React.',
    );
  }
  if (remaining === 0) {
    // Block body: the scheduler would take a returned function for a continuation.
    scheduleCallback(NormalPriority, () => {
      cache.controller.abort();
    });
  }
}

export function pushCacheProvider(workInProgress, cache) {
  pushProvider(workInProgress, CacheContext, cache);
}

export function popCacheProvider(workInProgress, cache) {
  popProvider(CacheContext, workInProgress);
}
