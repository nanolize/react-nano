/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {ActivityInstance} from './ReactFiberConfig';
import type {CapturedValue} from './ReactCapturedValue';
import type {Lane} from './ReactFiberLane';
import type {TreeContext} from './ReactFiberTreeContext';

// The memoizedState of an Activity fiber whose boundary is still dehydrated.
export type ActivityState = {
  dehydrated: ActivityInstance,
  treeContext: null | TreeContext,
  // The lane to hydrate the boundary at: OffscreenLane by default, NoLane for "normal"
  // priority.
  retryLane: Lane,
  // Errors of earlier attempts to hydrate the boundary.
  hydrationErrors: Array<CapturedValue<mixed>> | null,
};
