/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

// A renderer without this feature re-exports this module from its host config.
function shim(...args: any): empty {
  throw new Error(
    'The current renderer does not support hydration. ' +
      'This error is likely caused by a bug in React. ' +
      'Please file an issue.',
  );
}

export type ActivityInstance = mixed;
export type SuspenseInstance = mixed;

export const supportsHydration: boolean = false;
export const isSuspenseInstancePending = shim,
  isSuspenseInstanceFallback = shim,
  getSuspenseInstanceFallbackErrorDetails = shim,
  registerSuspenseInstanceRetry = shim,
  canHydrateFormStateMarker = shim,
  isFormStateMarkerMatching = shim,
  getNextHydratableSibling = shim,
  getNextHydratableSiblingAfterSingleton = shim,
  getFirstHydratableChild = shim,
  getFirstHydratableChildWithinContainer = shim,
  getFirstHydratableChildWithinActivityInstance = shim,
  getFirstHydratableChildWithinSuspenseInstance = shim,
  getFirstHydratableChildWithinSingleton = shim,
  canHydrateInstance = shim,
  canHydrateTextInstance = shim,
  canHydrateActivityInstance = shim,
  canHydrateSuspenseInstance = shim,
  hydrateInstance = shim,
  hydrateTextInstance = shim,
  hydrateActivityInstance = shim,
  hydrateSuspenseInstance = shim,
  getNextHydratableInstanceAfterActivityInstance = shim,
  getNextHydratableInstanceAfterSuspenseInstance = shim,
  finalizeHydratedChildren = shim,
  commitHydratedInstance = shim,
  commitHydratedContainer = shim,
  commitHydratedActivityInstance = shim,
  commitHydratedSuspenseInstance = shim,
  flushHydrationEvents = shim,
  clearActivityBoundary = shim,
  clearSuspenseBoundary = shim,
  clearActivityBoundaryFromContainer = shim,
  clearSuspenseBoundaryFromContainer = shim,
  hideDehydratedBoundary = shim,
  unhideDehydratedBoundary = shim,
  shouldDeleteUnhydratedTailInstances = shim,
  diffHydratedPropsForDevWarnings = shim,
  diffHydratedTextForDevWarnings = shim,
  describeHydratableInstanceForDevWarnings = shim,
  validateHydratableInstance = shim,
  validateHydratableTextInstance = shim;
