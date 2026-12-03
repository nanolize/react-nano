/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

export type HookFlags = number;

export const NoFlags = 0,
  // The effect has to fire.
  HasEffect = 1,
  // The phase in which the effect (not its cleanup) fires.
  Insertion = 2,
  Layout = 4,
  Passive = 8;
