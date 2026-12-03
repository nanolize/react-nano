/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

export type TypeOfMode = number;

// Bit 2 is free (it was DebugTracingMode).
export const NoMode = 0,
  ConcurrentMode = 1,
  ProfileMode = 2,
  StrictLegacyMode = 8,
  StrictEffectsMode = 16,
  // Marks a subtree whose images may suspend a commit.
  SuspenseyImagesMode = 32;
