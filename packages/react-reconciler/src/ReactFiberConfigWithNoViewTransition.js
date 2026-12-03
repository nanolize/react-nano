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
    'The current renderer does not support view transitions. ' +
      'This error is likely caused by a bug in React. ' +
      'Please file an issue.',
  );
}

export type InstanceMeasurement = any;
export type RunningViewTransition = any;
export type ViewTransitionInstance = any;

export const applyViewTransitionName = shim,
  restoreViewTransitionName = shim,
  cancelViewTransitionName = shim,
  cancelRootViewTransitionName = shim,
  restoreRootViewTransitionName = shim,
  cloneRootViewTransitionContainer = shim,
  removeRootViewTransitionClone = shim,
  measureInstance = shim,
  measureClonedInstance = shim,
  wasInstanceInViewport = shim,
  hasInstanceChanged = shim,
  hasInstanceAffectedParent = shim,
  startViewTransition = shim,
  startGestureTransition = shim,
  stopViewTransition = shim,
  addViewTransitionFinishedListener = shim,
  createViewTransitionInstance = shim;
