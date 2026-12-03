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

import {enableSuspenseAvoidThisFallback} from 'shared/ReactFeatureFlags';
import {createCursor, push, pop} from './ReactFiberStack';
import {isCurrentTreeHidden} from './ReactFiberHiddenContext';
import {OffscreenComponent} from './ReactWorkTags';

export opaque type SuspenseContext = number;
export opaque type SubtreeSuspenseContext: SuspenseContext = number;
export opaque type ShallowSuspenseContext: SuspenseContext = number;

// The SuspenseList context is a bit field: the low bit is inherited by the whole
// subtree, the others only reach the nearest Suspense boundary.
const SubtreeSuspenseContextMask: SuspenseContext = 1;

// Set by a SuspenseList to make newly added rows render their fallback.
export const ForceSuspenseFallback: ShallowSuspenseContext = 2;

export const suspenseStackCursor: StackCursor<SuspenseContext> =
  createCursor(0);

// The boundary that captures when something suspends.
const handlerCursor: StackCursor<Fiber | null> = createCursor(null);

// The outermost boundary on the stack whose content is not visible in the current
// tree; null while rendering the shell. A fallback inside it hides nothing that is
// on screen, a fallback in the shell would replace visible content.
let shellBoundary: Fiber | null = null;

export function getShellBoundary(): Fiber | null {
  return shellBoundary;
}

export function getSuspenseHandler(): Fiber | null {
  return handlerCursor.current;
}

// popSuspenseHandler undoes this, in the reverse order.
function pushHandler(
  fiber: Fiber,
  handler: Fiber | null,
  listContext: SuspenseContext,
): void {
  push(suspenseStackCursor, listContext, fiber);
  push(handlerCursor, handler, fiber);
}

function becomeShellBoundary(fiber: Fiber): void {
  if (shellBoundary === null) {
    shellBoundary = fiber;
  }
}

export function pushPrimaryTreeSuspenseHandler(handler: Fiber): void {
  const current = handler.alternate;
  const isNewTree = current === null || isCurrentTreeHidden();
  // A boundary whose fallback is to be avoided captures only when no boundary
  // outside the shell could; once it is visible it is an ordinary boundary.
  const isAvoided =
    enableSuspenseAvoidThisFallback &&
    handler.pendingProps.unstable_avoidThisFallback === true &&
    isNewTree;
  pushHandler(
    handler,
    isAvoided && shellBoundary !== null ? handlerCursor.current : handler,
    setDefaultShallowSuspenseListContext(suspenseStackCursor.current),
  );
  if (!isAvoided && (isNewTree || (current as any).memoizedState !== null)) {
    becomeShellBoundary(handler);
  }
}

// A fallback that suspends is not captured by its own boundary.
export function pushFallbackTreeSuspenseHandler(fiber: Fiber): void {
  reuseSuspenseHandlerOnStack(fiber);
}

function pushContainingHandler(fiber: Fiber): void {
  pushHandler(fiber, fiber, suspenseStackCursor.current);
  becomeShellBoundary(fiber);
}

export function pushDehydratedActivitySuspenseHandler(fiber: Fiber): void {
  pushContainingHandler(fiber);
}

export function pushOffscreenSuspenseHandler(fiber: Fiber): void {
  if (fiber.tag === OffscreenComponent) {
    pushContainingHandler(fiber);
  } else {
    reuseSuspenseHandlerOnStack(fiber);
  }
}

export function reuseSuspenseHandlerOnStack(fiber: Fiber) {
  pushHandler(fiber, handlerCursor.current, suspenseStackCursor.current);
}

function leaveShellBoundary(fiber: Fiber): void {
  if (shellBoundary === fiber) {
    shellBoundary = null;
  }
}

export function popSuspenseHandler(fiber: Fiber): void {
  pop(handlerCursor, fiber);
  leaveShellBoundary(fiber);
  pop(suspenseStackCursor, fiber);
}

export function hasSuspenseListContext(
  parentContext: SuspenseContext,
  flag: SuspenseContext,
): boolean {
  return (parentContext & flag) !== 0;
}

export function setDefaultShallowSuspenseListContext(
  parentContext: SuspenseContext,
): SuspenseContext {
  return parentContext & SubtreeSuspenseContextMask;
}

export function setShallowSuspenseListContext(
  parentContext: SuspenseContext,
  shallowContext: ShallowSuspenseContext,
): SuspenseContext {
  return setDefaultShallowSuspenseListContext(parentContext) | shallowContext;
}

// For ordinary rows the list does not capture: the handler on the stack stays.
export function pushSuspenseListContext(
  fiber: Fiber,
  newContext: SuspenseContext,
): void {
  push(handlerCursor, handlerCursor.current, fiber);
  push(suspenseStackCursor, newContext, fiber);
}

// For rows that may be hidden: the list itself captures.
export function pushSuspenseListCatch(
  fiber: Fiber,
  newContext: SuspenseContext,
): void {
  push(handlerCursor, fiber, fiber);
  push(suspenseStackCursor, newContext, fiber);
  becomeShellBoundary(fiber);
}

export function popSuspenseListContext(fiber: Fiber): void {
  pop(suspenseStackCursor, fiber);
  pop(handlerCursor, fiber);
  leaveShellBoundary(fiber);
}
