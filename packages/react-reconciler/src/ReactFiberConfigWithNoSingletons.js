/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

// A renderer without this feature re-exports this module from its host config.
function shim(...args: any): any {
  throw new Error(
    'The current renderer does not support Singletons. ' +
      'This error is likely caused by a bug in React. ' +
      'Please file an issue.',
  );
}

export const supportsSingletons: boolean = false;
export const resolveSingletonInstance = shim,
  acquireSingletonInstance = shim,
  releaseSingletonInstance = shim,
  isHostSingletonType = shim,
  isSingletonScope = shim;
