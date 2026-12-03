/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {FiberRoot} from './ReactInternalTypes';

// Kept in a file of its own: the DOM event replaying code imports it, and
// importing the reconciler from there would be circular.
export function isRootDehydrated(root: FiberRoot): boolean {
  return root.current.memoizedState.isDehydrated;
}
