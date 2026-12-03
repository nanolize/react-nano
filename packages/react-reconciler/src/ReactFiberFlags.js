/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {enableCreateEventHandleAPI} from 'shared/ReactFeatureFlags';

export type Flags = number;

// React DevTools reads NoFlags, PerformedWork, Placement, DidCapture and Hydrating: keep
// their values.
export const NoFlags = 0,
  PerformedWork = 1,
  Placement = 1 << 1,
  Update = 1 << 2,
  Cloned = 1 << 3,
  ChildDeletion = 1 << 4,
  ContentReset = 1 << 5,
  Callback = 1 << 6,
  DidCapture = 1 << 7,
  ForceClientRender = 1 << 8,
  Ref = 1 << 9,
  Snapshot = 1 << 10,
  Passive = 1 << 11,
  Hydrating = 1 << 12,
  Visibility = 1 << 13,
  StoreConsistency = 1 << 14,
  // Flags sharing a bit never meet on the same kind of fiber.
  Hydrate = Callback,
  ScheduleRetry = StoreConsistency,
  ShouldSuspendCommit = Visibility,
  ViewTransitionNamedMount = ShouldSuspendCommit,
  DidDefer = ContentReset,
  FormReset = Snapshot,
  AffectedParentLayout = ContentReset,
  // All flags above: the ones that live for a single commit.
  HostEffectMask = (1 << 15) - 1,
  Incomplete = 1 << 15,
  ShouldCapture = 1 << 16,
  ForceUpdateForLegacySuspense = 1 << 17,
  DidPropagateContext = 1 << 18,
  NeedsPropagation = 1 << 19,
  // Static flags describe the fiber rather than one render (see StaticMask).
  Forked = 1 << 20,
  SnapshotStatic = 1 << 21,
  LayoutStatic = 1 << 22,
  RefStatic = LayoutStatic,
  PassiveStatic = 1 << 23,
  MaySuspendCommit = 1 << 24,
  // A named ViewTransition somewhere below, to be visited on clean-up.
  ViewTransitionNamedStatic = SnapshotStatic | MaySuspendCommit,
  // A ViewTransition below, up to the nearest HostComponent, where it resets.
  ViewTransitionStatic = 1 << 25,
  PortalStatic = 1 << 26,
  // Like Placement, but not cleared by the commit.
  PlacementDEV = 1 << 27,
  MountLayoutDev = 1 << 28,
  MountPassiveDev = 1 << 29,
  // A ViewTransition with parentEnter/parentExit below; HostComponents do not reset it.
  ViewTransitionStaticParent = 1 << 30;

// subtreeFlags are tested against these masks to skip trees without work for a commit phase.

// createEventHandle fires beforeblur in deleted and hidden trees.
export const BeforeMutationMask: number =
  Snapshot |
  (enableCreateEventHandleAPI ? Update | ChildDeletion | Visibility : 0);

export const BeforeAndAfterMutationTransitionMask: number =
  Snapshot | Update | Placement | ChildDeletion | Visibility | ContentReset;

export const MutationMask =
  Placement |
  Update |
  ChildDeletion |
  ContentReset |
  Ref |
  Hydrating |
  Visibility |
  FormReset;

export const LayoutMask = Update | Callback | Ref | Visibility;

export const PassiveMask = Passive | Visibility | ChildDeletion;

export const PassiveTransitionMask: number = PassiveMask | Update | Placement;

// Kept when a fiber is cloned.
export const StaticMask =
  Forked |
  LayoutStatic |
  PassiveStatic |
  ViewTransitionNamedStatic |
  ViewTransitionStatic |
  ViewTransitionStaticParent |
  PortalStatic;
