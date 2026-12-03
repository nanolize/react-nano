/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

export const clz32: (x: number) => number = Math.clz32 || clz32Fallback;

function clz32Fallback(x: number): number {
  const asUint = x >>> 0;
  return asUint === 0 ? 32 : (31 - ((Math.log(asUint) / Math.LN2) | 0)) | 0;
}
