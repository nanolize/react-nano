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
    'The current renderer does not support persistence. ' +
      'This error is likely caused by a bug in React. ' +
      'Please file an issue.',
  );
}

export const supportsPersistence: boolean = false;
export const cloneInstance = shim,
  createContainerChildSet = shim,
  appendChildToContainerChildSet = shim,
  finalizeContainerChildren = shim,
  replaceContainerChildren = shim,
  cloneHiddenInstance = shim,
  cloneHiddenTextInstance = shim;
