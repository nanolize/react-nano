/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';
import type {Lanes} from './ReactFiberLane';

import {
  ClassComponent,
  HostRoot,
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostPortal,
  ContextProvider,
  ActivityComponent,
  SuspenseComponent,
  SuspenseListComponent,
  OffscreenComponent,
  LegacyHiddenComponent,
  CacheComponent,
  TracingMarkerComponent,
} from './ReactWorkTags';
import {DidCapture, NoFlags, ShouldCapture, Update} from './ReactFiberFlags';
import {NoMode, ProfileMode} from './ReactTypeOfMode';
import {
  enableProfilerTimer,
  enableTransitionTracing,
} from 'shared/ReactFeatureFlags';

import {popHostContainer, popHostContext} from './ReactFiberHostContext';
import {
  popSuspenseListContext,
  popSuspenseHandler,
} from './ReactFiberSuspenseContext';
import {popHiddenContext} from './ReactFiberHiddenContext';
import {resetHydrationState} from './ReactFiberHydrationContext';
import {
  isContextProvider as isLegacyContextProvider,
  popContext as popLegacyContext,
  popTopLevelContextObject as popTopLevelLegacyContextObject,
} from './ReactFiberLegacyContext';
import {popProvider} from './ReactFiberNewContext';
import {popCacheProvider} from './ReactFiberCacheComponent';
import {transferActualDuration} from './ReactProfilerTimer';
import {popTreeContext} from './ReactFiberTreeContext';
import {popRootTransition, popTransition} from './ReactFiberTransition';
import {
  popMarkerInstance,
  popRootMarkerInstance,
} from './ReactFiberTracingMarkerComponent';

// Pops what the begin phase of a fiber pushed, for a fiber that does not complete.
// The tree context is popped also when not hydrating: it compares the provider.
export function unwindInterruptedWork(
  current: Fiber | null,
  interruptedWork: Fiber,
  renderLanes: Lanes,
) {
  popTreeContext(interruptedWork);
  switch (interruptedWork.tag) {
    case ClassComponent:
      if (isLegacyContextProvider(interruptedWork.type)) {
        popLegacyContext(interruptedWork);
      }
      break;
    case HostRoot:
      popCacheProvider(interruptedWork, interruptedWork.memoizedState.cache);
      if (enableTransitionTracing) {
        popRootMarkerInstance(interruptedWork);
      }
      popRootTransition(
        interruptedWork,
        interruptedWork.stateNode,
        renderLanes,
      );
      popHostContainer(interruptedWork);
      popTopLevelLegacyContextObject(interruptedWork);
      break;
    case HostHoistable:
    case HostSingleton:
    case HostComponent:
      popHostContext(interruptedWork);
      break;
    case HostPortal:
      popHostContainer(interruptedWork);
      break;
    case ActivityComponent:
      if (interruptedWork.memoizedState !== null) {
        popSuspenseHandler(interruptedWork);
      }
      break;
    case SuspenseComponent:
      popSuspenseHandler(interruptedWork);
      break;
    case SuspenseListComponent:
      popSuspenseListContext(interruptedWork);
      break;
    case ContextProvider:
      popProvider(interruptedWork.type, interruptedWork);
      break;
    case OffscreenComponent:
    case LegacyHiddenComponent:
      popSuspenseHandler(interruptedWork);
      popHiddenContext(interruptedWork);
      popTransition(interruptedWork, current);
      break;
    case CacheComponent:
      popCacheProvider(interruptedWork, interruptedWork.memoizedState.cache);
      break;
    case TracingMarkerComponent:
      if (enableTransitionTracing) {
        if (interruptedWork.stateNode !== null) {
          popMarkerInstance(interruptedWork);
        }
      }
      break;
  }
}

// Unwinds a fiber that threw or lies on the path of a throw. Returns the fiber
// when it captures what was thrown, to be rendered again, and null otherwise.
export function unwindWork(
  current: Fiber | null,
  workInProgress: Fiber,
  renderLanes: Lanes,
): Fiber | null {
  unwindInterruptedWork(current, workInProgress, renderLanes);

  const tag = workInProgress.tag;
  if (tag === ActivityComponent || tag === SuspenseComponent) {
    const state = workInProgress.memoizedState;
    const isDehydrated =
      state !== null &&
      (tag === ActivityComponent || state.dehydrated !== null);
    if (isDehydrated) {
      if (workInProgress.alternate === null) {
        throw new Error(
          'Threw in newly mounted dehydrated component. This is likely a bug in ' +
            'React. Please file an issue.',
        );
      }
      resetHydrationState();
    }
  }

  const flags = workInProgress.flags;
  if ((flags & ShouldCapture) === NoFlags) {
    return null;
  }
  let capturedFlags = (flags & ~ShouldCapture) | DidCapture;
  switch (tag) {
    case HostRoot:
      // An error that no boundary took: the second pass unmounts the children.
      if ((flags & DidCapture) !== NoFlags) {
        return null;
      }
      break;
    case ClassComponent:
    case ActivityComponent:
    case SuspenseComponent:
    case OffscreenComponent:
    case LegacyHiddenComponent:
      if (
        enableProfilerTimer &&
        (workInProgress.mode & ProfileMode) !== NoMode
      ) {
        transferActualDuration(workInProgress);
      }
      break;
    case SuspenseListComponent: {
      // The list captures only what it means to ignore: it drops the row that is
      // rendering and the rest of the tail, none of which is mounted, and its
      // complete phase handles the rest. The commit attaches the retry listeners.
      const renderState = workInProgress.memoizedState;
      if (renderState !== null) {
        renderState.rendering = null;
        renderState.tail = null;
      }
      capturedFlags |= Update;
      break;
    }
    default:
      return null;
  }
  workInProgress.flags = capturedFlags;
  return workInProgress;
}
