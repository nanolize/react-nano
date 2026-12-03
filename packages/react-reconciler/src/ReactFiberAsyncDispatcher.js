/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {AsyncDispatcher, Fiber} from './ReactInternalTypes';

import {readContext} from './ReactFiberNewContext';
import {CacheContext} from './ReactFiberCacheComponent';

import {current as currentOwner} from './ReactCurrentFiber';

function getCacheForType<T>(resourceType: () => T): T {
  const data = readContext(CacheContext).data;
  let cached = data.get(resourceType);
  if (cached === undefined) {
    cached = resourceType();
    data.set(resourceType, cached);
  }
  return cached;
}

function cacheSignal(): null | AbortSignal {
  return readContext(CacheContext).controller.signal;
}

export const DefaultAsyncDispatcher: AsyncDispatcher = {
  getCacheForType,
  cacheSignal,
  units: null,
} as any;

if (__DEV__) {
  DefaultAsyncDispatcher.getOwner = (): null | Fiber => currentOwner;
}
