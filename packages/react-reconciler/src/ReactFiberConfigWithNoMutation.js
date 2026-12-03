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
    'The current renderer does not support mutation. ' +
      'This error is likely caused by a bug in React. ' +
      'Please file an issue.',
  );
}

export type GestureTimeline = any;

export const supportsMutation: boolean = false;
export const cloneMutableInstance = shim,
  cloneMutableTextInstance = shim,
  appendChild = shim,
  appendChildToContainer = shim,
  commitTextUpdate = shim,
  commitMount = shim,
  commitUpdate = shim,
  insertBefore = shim,
  insertInContainerBefore = shim,
  removeChild = shim,
  removeChildFromContainer = shim,
  resetTextContent = shim,
  hideInstance = shim,
  hideTextInstance = shim,
  unhideInstance = shim,
  unhideTextInstance = shim,
  clearContainer = shim,
  getCurrentGestureOffset = shim;
