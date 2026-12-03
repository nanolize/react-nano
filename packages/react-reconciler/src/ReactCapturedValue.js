/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';

import {getStackByFiberInDevAndProd} from './ReactFiberComponentStack';

export type CapturedValue<+T> = {
  +value: T,
  source: Fiber | null,
  stack: string | null,
};

// An object that was thrown keeps the first capture made of it.
const capturedObjects: WeakMap<any, CapturedValue<any>> = new WeakMap();

// For an error, call this right after it was thrown, so that the stack is the one of the throw.
export function createCapturedValueAtFiber<T>(
  value: T,
  source: Fiber,
): CapturedValue<T> {
  const isObject = typeof value === 'object' && value !== null;
  let captured = isObject ? capturedObjects.get(value) : undefined;
  if (captured === undefined) {
    captured = {value, source, stack: getStackByFiberInDevAndProd(source)};
    if (isObject) {
      capturedObjects.set(value, captured);
    }
  }
  return captured;
}

export function createCapturedValueFromError(
  value: Error,
  stack: null | string,
): CapturedValue<Error> {
  const captured = {value, source: null, stack};
  if (typeof stack === 'string') {
    capturedObjects.set(value, captured);
  }
  return captured;
}
