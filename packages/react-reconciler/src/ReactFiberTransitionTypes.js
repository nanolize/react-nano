/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {FiberRoot} from './ReactInternalTypes';
import type {TransitionTypes} from 'react/src/ReactTransitionType';

import {enableViewTransition} from 'shared/ReactFeatureFlags';
import {includesTransitionLane} from './ReactFiberLane';

// The types collected while an async Transition is entangled.
export let entangledTransitionTypes: null | TransitionTypes = null;

function addUnique(
  queued: null | TransitionTypes,
  added: TransitionTypes,
): TransitionTypes {
  const result = queued === null ? [] : queued;
  for (let i = 0; i < added.length; i++) {
    if (!result.includes(added[i])) {
      result.push(added[i]);
    }
  }
  return result;
}

// Types are not kept per lane: all pending Transitions of a root share them.
export function queueTransitionTypes(
  root: FiberRoot,
  transitionTypes: TransitionTypes,
): void {
  if (enableViewTransition && includesTransitionLane(root.pendingLanes)) {
    root.transitionTypes = addUnique(root.transitionTypes, transitionTypes);
  }
}

export function entangleAsyncTransitionTypes(
  transitionTypes: TransitionTypes,
): void {
  if (enableViewTransition) {
    entangledTransitionTypes = addUnique(
      entangledTransitionTypes,
      transitionTypes,
    );
  }
}

export function clearEntangledAsyncTransitionTypes() {
  entangledTransitionTypes = null;
}

export function claimQueuedTransitionTypes(
  root: FiberRoot,
): null | TransitionTypes {
  const claimed = root.transitionTypes;
  root.transitionTypes = null;
  return claimed;
}
