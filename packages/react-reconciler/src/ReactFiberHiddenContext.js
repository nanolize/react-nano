/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';
import type {StackCursor} from './ReactFiberStack';
import type {Lanes} from './ReactFiberLane';

import {createCursor, push, pop} from './ReactFiberStack';
import {
  getEntangledRenderLanes,
  setEntangledRenderLanes,
} from './ReactFiberWorkLoop';
import {NoLanes, mergeLanes} from './ReactFiberLane';

// baseLanes: the lanes that have to render as well to reveal the hidden content.
type HiddenContext = {baseLanes: number, ...};

export const currentTreeHiddenStackCursor: StackCursor<HiddenContext | null> =
  createCursor(null);
export const prevEntangledRenderLanesCursor: StackCursor<Lanes> =
  createCursor(NoLanes);

function pushBoth(fiber: Fiber, context: HiddenContext | null): Lanes {
  const outerLanes = getEntangledRenderLanes();
  push(prevEntangledRenderLanesCursor, outerLanes, fiber);
  push(currentTreeHiddenStackCursor, context, fiber);
  return outerLanes;
}

export function pushHiddenContext(fiber: Fiber, context: HiddenContext): void {
  const outerLanes = pushBoth(fiber, context);
  setEntangledRenderLanes(mergeLanes(outerLanes, context.baseLanes));
}

// For a tree that is not hidden: keeps the stack balanced without adding lanes.
export function reuseHiddenContextOnStack(fiber: Fiber): void {
  pushBoth(fiber, currentTreeHiddenStackCursor.current);
}

export function popHiddenContext(fiber: Fiber): void {
  setEntangledRenderLanes(prevEntangledRenderLanesCursor.current);
  pop(currentTreeHiddenStackCursor, fiber);
  pop(prevEntangledRenderLanesCursor, fiber);
}

export function isCurrentTreeHidden(): boolean {
  return currentTreeHiddenStackCursor.current !== null;
}
