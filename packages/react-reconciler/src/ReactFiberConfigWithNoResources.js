/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

// A renderer without this feature re-exports this module from its host config.
function shim(...args: any): empty {
  throw new Error(
    'The current renderer does not support Resources. ' +
      'This error is likely caused by a bug in React. ' +
      'Please file an issue.',
  );
}

export type HoistableRoot = mixed;
export type Resource = mixed;

export const supportsResources: boolean = false;
export const isHostHoistableType = shim,
  getHoistableRoot = shim,
  getResource = shim,
  acquireResource = shim,
  releaseResource = shim,
  hydrateHoistable = shim,
  mountHoistable = shim,
  unmountHoistable = shim,
  createHoistableInstance = shim,
  prepareToCommitHoistables = shim,
  mayResourceSuspendCommit = shim,
  preloadResource = shim,
  suspendResource = shim;
