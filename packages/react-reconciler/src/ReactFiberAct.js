/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import ReactSharedInternals from 'shared/ReactSharedInternals';

export function isConcurrentActEnvironment(): void | boolean {
  if (__DEV__) {
    const isActEnvironment =
      typeof IS_REACT_ACT_ENVIRONMENT !== 'undefined'
        ? IS_REACT_ACT_ENVIRONMENT
        : undefined;
    if (!isActEnvironment && ReactSharedInternals.actQueue !== null) {
      console.error(
        'The current testing environment is not configured to support act(...)',
      );
    }
    return isActEnvironment;
  }
  return false;
}
