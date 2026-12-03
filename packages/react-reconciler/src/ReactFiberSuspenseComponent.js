/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Wakeable, SuspenseListTailMode} from 'shared/ReactTypes';
import type {Fiber} from './ReactInternalTypes';
import type {SuspenseInstance} from './ReactFiberConfig';
import type {Lane} from './ReactFiberLane';
import type {TreeContext} from './ReactFiberTreeContext';
import type {CapturedValue} from './ReactCapturedValue';

import {SuspenseComponent, SuspenseListComponent} from './ReactWorkTags';
import {DidCapture} from './ReactFiberFlags';
import {
  isSuspenseInstancePending,
  isSuspenseInstanceFallback,
} from './ReactFiberConfig';

// null: the boundary shows its content. Otherwise it is blocked: still dehydrated
// when `dehydrated` is set, else showing its fallback.
export type SuspenseState = {
  dehydrated: null | SuspenseInstance,
  treeContext: null | TreeContext,
  // The lane to retry hydration at; NoLane for a boundary that is not dehydrated.
  retryLane: Lane,
  hydrationErrors: Array<CapturedValue<mixed>> | null,
};

export type SuspenseListRenderState = {
  isBackwards: boolean,
  rendering: null | Fiber,
  renderingStartTime: number,
  last: null | Fiber,
  tail: null | Fiber,
  tailMode: SuspenseListTailMode,
  treeForkCount: number,
};

export type RetryQueue = Set<Wakeable>;

function isSuspended(node: Fiber): boolean {
  if (node.tag === SuspenseComponent) {
    const state: SuspenseState | null = node.memoizedState;
    if (state === null) {
      return false;
    }
    const dehydrated = state.dehydrated;
    return (
      dehydrated === null ||
      isSuspenseInstancePending(dehydrated) ||
      isSuspenseInstanceFallback(dehydrated)
    );
  }
  return (node.flags & DidCapture) !== 0;
}

// Depth-first search below `row`. It does not descend into a Suspense boundary, nor
// into a SuspenseList unless that is 'independent', which does not track suspending.
export function findFirstSuspended(row: Fiber): null | Fiber {
  let node = row;
  while (true) {
    const isBoundary =
      node.tag === SuspenseComponent ||
      (node.tag === SuspenseListComponent &&
        node.memoizedProps.revealOrder !== 'independent');
    if (isBoundary) {
      if (isSuspended(node)) {
        return node;
      }
    } else if (node.child !== null) {
      node.child.return = node;
      node = node.child;
      continue;
    }
    if (node === row) {
      return null;
    }
    while (node.sibling === null) {
      const parent = node.return;
      if (parent === null || parent === row) {
        return null;
      }
      node = parent;
    }
    node.sibling.return = node.return;
    node = node.sibling;
  }
}
