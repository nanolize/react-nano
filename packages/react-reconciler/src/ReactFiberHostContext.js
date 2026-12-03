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
import type {Container, HostContext} from './ReactFiberConfig';

import {getChildHostContext, getRootHostContext, HostTransitionContext, NotPendingTransition, isPrimaryRenderer} from './ReactFiberConfig';
import {createCursor, push, pop} from './ReactFiberStack';

const hostContextCursor: StackCursor<HostContext | null> = createCursor(null);
// The fiber that pushed the current host context: only it pops it.
const hostContextFiberCursor: StackCursor<Fiber | null> = createCursor(null);
const rootContainerCursor: StackCursor<Container | null> = createCursor(null);
// The nearest host fiber that carries a transition status (a form, in React DOM).
const transitionProviderCursor: StackCursor<Fiber | null> = createCursor(null);

function required<T>(value: T | null): T {
  if (__DEV__ && value === null) {
    console.error(
      'Expected host context to exist. This error is likely caused by a bug ' +
        'in React. Please file an issue.',
    );
  }
  return value as any;
}

function setTransitionStatus(status: mixed) {
  // $FlowFixMe[constant-condition]
  if (isPrimaryRenderer) {
    HostTransitionContext._currentValue = status;
  } else {
    HostTransitionContext._currentValue2 = status;
  }
}

export function getCurrentRootHostContainer(): null | Container {
  return rootContainerCursor.current;
}

export function getRootHostContainer(): Container {
  return required(rootContainerCursor.current);
}

export function getHostTransitionProvider(): Fiber | null {
  return transitionProviderCursor.current;
}

export function getHostContext(): HostContext {
  return required(hostContextCursor.current);
}

export function pushHostContainer(fiber: Fiber, container: Container): void {
  push(rootContainerCursor, container, fiber);
  push(hostContextFiberCursor, fiber, fiber);
  // The stack must have its entry before the renderer runs, in case that throws.
  push(hostContextCursor, null, fiber);
  const rootContext = getRootHostContext(container);
  pop(hostContextCursor, fiber);
  push(hostContextCursor, rootContext, fiber);
}

export function popHostContainer(fiber: Fiber) {
  pop(hostContextCursor, fiber);
  pop(hostContextFiberCursor, fiber);
  pop(rootContainerCursor, fiber);
}

export function pushHostContext(fiber: Fiber): void {
  const stateHook = fiber.memoizedState;
  if (stateHook !== null) {
    setTransitionStatus(stateHook.memoizedState);
    push(transitionProviderCursor, fiber, fiber);
  }
  const context = required(hostContextCursor.current);
  const childContext = getChildHostContext(context, fiber.type);
  if (context !== childContext) {
    push(hostContextFiberCursor, fiber, fiber);
    push(hostContextCursor, childContext, fiber);
  }
}

export function popHostContext(fiber: Fiber): void {
  if (hostContextFiberCursor.current === fiber) {
    pop(hostContextCursor, fiber);
    pop(hostContextFiberCursor, fiber);
  }
  if (transitionProviderCursor.current === fiber) {
    pop(transitionProviderCursor, fiber);
    // Providers do not nest, so there is no outer status to restore.
    setTransitionStatus(NotPendingTransition);
  }
}
