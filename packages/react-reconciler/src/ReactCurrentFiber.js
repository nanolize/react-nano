/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';

import ReactSharedInternals from 'shared/ReactSharedInternals';
import {getOwnerStackByFiberInDev} from './ReactFiberComponentStack';
import {getComponentNameFromOwner} from 'react-reconciler/src/getComponentNameFromFiber';

export let current: Fiber | null = null;
export let isRendering: boolean = false;

export function getCurrentFiberOwnerNameInDevOrNull(): string | null {
  if (__DEV__ && current !== null) {
    const owner = current._debugOwner;
    if (owner != null) {
      return getComponentNameFromOwner(owner);
    }
  }
  return null;
}

function getCurrentFiberStackInDev(): string {
  return __DEV__ && current !== null ? getOwnerStackByFiberInDev(current) : '';
}

// Calls callback(arg0, ..., arg4) with `fiber` as the current fiber, inside the fiber's
// console task if it has one.
export function runWithFiberInDEV<A0, A1, A2, A3, A4, T>(
  fiber: null | Fiber,
  callback: (A0, A1, A2, A3, A4) => T,
  arg0: A0,
  arg1: A1,
  arg2: A2,
  arg3: A3,
  arg4: A4,
): T {
  if (!__DEV__) {
    throw new Error(
      'runWithFiberInDEV should never be called in production. This is a bug in React.',
    );
  }
  const outerFiber = current;
  setCurrentFiber(fiber);
  try {
    const task = fiber !== null && fiber._debugTask;
    return task
      ? task.run(callback.bind(null, arg0, arg1, arg2, arg3, arg4))
      : callback(arg0, arg1, arg2, arg3, arg4);
  } finally {
    setCurrentFiber(outerFiber);
  }
}

export function resetCurrentFiber() {
  setCurrentFiber(null);
}

export function setCurrentFiber(fiber: Fiber | null) {
  if (__DEV__) {
    ReactSharedInternals.getCurrentStack =
      fiber === null ? null : getCurrentFiberStackInDev;
    isRendering = false;
  }
  current = fiber;
}

export function setIsRendering(rendering: boolean) {
  if (__DEV__) {
    isRendering = rendering;
  }
}

export function getIsRendering(): void | boolean {
  if (__DEV__) {
    return isRendering;
  }
}
