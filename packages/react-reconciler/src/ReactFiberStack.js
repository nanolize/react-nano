/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';

export type StackCursor<T> = {current: T};

// One stack for all cursors: push saves the cursor's previous value, pop restores it.
const savedValues: Array<any> = [];
const pushers: Array<Fiber | null> = [];
let top = -1;

export function createCursor<T>(defaultValue: T): StackCursor<T> {
  return {current: defaultValue};
}

export function pop<T>(cursor: StackCursor<T>, fiber: Fiber): void {
  if (top < 0) {
    if (__DEV__) {
      console.error('Unexpected pop.');
    }
    return;
  }
  if (__DEV__) {
    if (pushers[top] !== fiber) {
      console.error('Unexpected Fiber popped.');
    }
    pushers[top] = null;
  }
  cursor.current = savedValues[top];
  savedValues[top--] = null;
}

export function push<T>(cursor: StackCursor<T>, value: T, fiber: Fiber): void {
  savedValues[++top] = cursor.current;
  if (__DEV__) {
    pushers[top] = fiber;
  }
  cursor.current = value;
}
