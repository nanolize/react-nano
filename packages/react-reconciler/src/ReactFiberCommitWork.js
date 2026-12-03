/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {
  Instance,
  TextInstance,
  ActivityInstance,
  SuspenseInstance,
  Container,
  HoistableRoot,
  FormInstance,
  Props,
  SuspendedState,
} from './ReactFiberConfig';
import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {Lanes} from './ReactFiberLane';
import type {ActivityState} from './ReactFiberActivityComponent';
import type {SuspenseState, RetryQueue} from './ReactFiberSuspenseComponent';
import type {UpdateQueue} from './ReactFiberClassUpdateQueue';
import type {FunctionComponentUpdateQueue} from './ReactFiberHooks';
import type {Wakeable, ViewTransitionProps} from 'shared/ReactTypes';
import type {
  OffscreenInstance,
  OffscreenQueue,
} from './ReactFiberOffscreenComponent';
import type {Cache} from './ReactFiberCacheComponent';
import type {RootState} from './ReactFiberRoot';
import type {Transition} from 'react/src/ReactStartTransition';
import type {
  TracingMarkerInstance,
  TransitionAbort,
} from './ReactFiberTracingMarkerComponent';
import type {ViewTransitionState} from './ReactFiberViewTransitionComponent';
import type {Flags} from './ReactFiberFlags';

import {
  includesLoadingIndicatorLanes,
  includesOnlySuspenseyCommitEligibleLanes,
  includesOnlyViewTransitionEligibleLanes,
  clearTransitionsForLanes,
} from './ReactFiberLane';
import {
  alwaysThrottleRetries,
  enableCreateEventHandleAPI,
  enableProfilerTimer,
  enableProfilerCommitHooks,
  enableSuspenseCallback,
  enableScopeAPI,
  enableUpdaterTracking,
  enableTransitionTracing,
  enableLegacyHidden,
  enableComponentPerformanceTrack,
  enableViewTransition,
  enableDefaultTransitionIndicator,
} from 'shared/ReactFeatureFlags';
import {
  FunctionComponent,
  ForwardRef,
  ClassComponent,
  HostRoot,
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
  HostPortal,
  Profiler,
  ActivityComponent,
  SuspenseComponent,
  DehydratedFragment,
  IncompleteClassComponent,
  MemoComponent,
  SimpleMemoComponent,
  SuspenseListComponent,
  ScopeComponent,
  OffscreenComponent,
  LegacyHiddenComponent,
  CacheComponent,
  TracingMarkerComponent,
  ViewTransitionComponent,
  Fragment,
} from './ReactWorkTags';
import {
  NoFlags,
  ContentReset,
  Placement,
  ChildDeletion,
  Snapshot,
  Update,
  Hydrate,
  Callback,
  Ref,
  Hydrating,
  Passive,
  BeforeMutationMask,
  BeforeAndAfterMutationTransitionMask,
  MutationMask,
  LayoutMask,
  PassiveMask,
  PassiveTransitionMask,
  Visibility,
  ShouldSuspendCommit,
  MaySuspendCommit,
  FormReset,
  Cloned,
  PerformedWork,
  ForceClientRender,
  DidCapture,
  AffectedParentLayout,
  ViewTransitionNamedStatic,
  PortalStatic,
} from './ReactFiberFlags';
import {
  commitStartTime,
  pushNestedEffectDurations,
  popNestedEffectDurations,
  bubbleNestedEffectDurations,
  resetComponentEffectTimers,
  pushComponentEffectStart,
  popComponentEffectStart,
  pushComponentEffectDuration,
  popComponentEffectDuration,
  pushComponentEffectErrors,
  popComponentEffectErrors,
  pushComponentEffectDidSpawnUpdate,
  popComponentEffectDidSpawnUpdate,
  componentEffectStartTime,
  componentEffectEndTime,
  componentEffectDuration,
  componentEffectErrors,
  componentEffectSpawnedUpdate,
} from './ReactProfilerTimer';
import {
  logComponentRender,
  logComponentErrored,
  logComponentEffect,
  logComponentMount,
  logComponentUnmount,
  logComponentReappeared,
  logComponentDisappeared,
  pushDeepEquality,
  popDeepEquality,
} from './ReactFiberPerformanceTrack';
import {NoMode, ProfileMode} from './ReactTypeOfMode';
import {deferHiddenCallbacks} from './ReactFiberClassUpdateQueue';
import {
  supportsMutation,
  supportsPersistence,
  supportsHydration,
  supportsResources,
  supportsSingletons,
  clearSuspenseBoundary,
  clearSuspenseBoundaryFromContainer,
  createContainerChildSet,
  clearContainer,
  prepareScopeUpdate,
  prepareForCommit,
  beforeActiveInstanceBlur,
  detachDeletedInstance,
  getHoistableRoot,
  acquireResource,
  releaseResource,
  hydrateHoistable,
  createHoistableInstance,
  mountHoistable,
  unmountHoistable,
  prepareToCommitHoistables,
  maySuspendCommitInSyncRender,
  suspendInstance,
  suspendResource,
  resetFormInstance,
  registerSuspenseInstanceRetry,
  cancelViewTransitionName,
  cancelRootViewTransitionName,
  restoreRootViewTransitionName,
  isSingletonScope,
  updateFragmentInstanceFiber,
} from './ReactFiberConfig';
import {
  captureCommitPhaseError,
  resolveRetryWakeable,
  attachContextPreservingListener,
  markCommitTimeOfFallback,
  restorePendingUpdaters,
  addTransitionStartCallbackToPendingTransition,
  addTransitionProgressCallbackToPendingTransition,
  addTransitionCompleteCallbackToPendingTransition,
  addMarkerProgressCallbackToPendingTransition,
  addMarkerIncompleteCallbackToPendingTransition,
  addMarkerCompleteCallbackToPendingTransition,
  retryDehydratedSuspenseBoundary,
  scheduleViewTransitionEvent,
} from './ReactFiberWorkLoop';
import {
  HasEffect as HookHasEffect,
  Layout as HookLayout,
  Insertion as HookInsertion,
  Passive as HookPassive,
} from './ReactHookEffectTags';
import {doesFiberContain} from './ReactFiberTreeReflection';
import {isDevToolsPresent, onCommitUnmount} from './ReactFiberDevToolsHook';
import {releaseCache, retainCache} from './ReactFiberCacheComponent';
import {
  OffscreenVisible,
  OffscreenPassiveEffectsConnected,
} from './ReactFiberOffscreenComponent';
import {
  TransitionRoot,
  TransitionTracingMarker,
} from './ReactFiberTracingMarkerComponent';
import {getViewTransitionClassName} from './ReactFiberViewTransitionComponent';
import {
  commitHookLayoutEffects,
  commitHookLayoutUnmountEffects,
  commitHookEffectListMount,
  commitHookEffectListUnmount,
  commitHookPassiveMountEffects,
  commitHookPassiveUnmountEffects,
  commitClassLayoutLifecycles,
  commitClassDidMount,
  commitClassCallbacks,
  commitClassHiddenCallbacks,
  commitClassSnapshot,
  safelyCallComponentWillUnmount,
  safelyAttachRef,
  safelyDetachRef,
  commitProfilerUpdate,
  commitProfilerPostCommit,
  commitRootCallbacks,
} from './ReactFiberCommitEffects';
import {
  commitHostMount,
  commitHostHydratedInstance,
  commitHostUpdate,
  commitHostTextUpdate,
  commitHostResetTextContent,
  commitShowHideSuspenseBoundary,
  commitShowHideHostInstance,
  commitShowHideHostTextInstance,
  commitHostPlacement,
  commitHostRootContainerChildren,
  commitHostPortalContainerChildren,
  commitHostHydratedContainer,
  commitHostHydratedActivity,
  commitHostHydratedSuspense,
  commitHostRemoveChildFromContainer,
  commitHostRemoveChild,
  commitHostSingletonAcquisition,
  commitHostSingletonRelease,
} from './ReactFiberCommitHostEffects';
import {
  commitFragmentInstanceDeletionEffects,
  commitFragmentInstanceInsertionEffects,
} from './ReactFiberFragmentInstance';
import {
  trackEnterViewTransitions,
  commitEnterViewTransitions,
  commitExitViewTransitions,
  commitBeforeUpdateViewTransition,
  commitNestedViewTransitions,
  restoreEnterOrExitViewTransitions,
  restoreUpdateViewTransition,
  restoreNestedViewTransitions,
  measureUpdateViewTransition,
  measureNestedViewTransitions,
  resetAppearingViewTransitions,
  trackAppearingViewTransition,
  viewTransitionCancelableChildren,
  pushViewTransitionCancelableScope,
  popViewTransitionCancelableScope,
} from './ReactFiberCommitViewTransitions';
import {
  viewTransitionMutationContext,
  pushRootMutationContext,
  pushMutationContext,
  popMutationContext,
  rootMutationContext,
} from './ReactFiberMutationTracking';
import {
  trackNamedViewTransition,
  untrackNamedViewTransition,
} from './ReactFiberDuplicateViewTransitions';
import {markIndicatorHandled} from './ReactFiberRootScheduler';

// What reappearLayoutEffects does beside remounting, as bits.
type LayoutEffectTraversalFlags = number;
const NoLayoutEffectTraversalFlags = 0b00;
// The reappearing tree was also rendered by this commit: fire its Update effects too.
const IncludeWorkInProgressEffects = 0b01;
const IncludeHostSingletons = 0b10;

// Whether the fiber being visited is inside an Offscreen that is hidden, or that was hidden
// before this commit. Maintained while walking so that no return path has to be searched.
let offscreenSubtreeIsHidden: boolean = false;
let offscreenSubtreeWasHidden: boolean = false;
// A hidden Offscreen is above with no host component in between: the host components found
// first stay hidden whatever a visible Offscreen in between says.
let offscreenDirectParentIsHidden: boolean = false;

// Set by a form's FormReset effect; the forms are reset when the mutation phase ends.
let needsFormReset = false;

const PossiblyWeakSet = typeof WeakSet === 'function' ? WeakSet : Set;

// For updater tracking in profiling builds.
let inProgressLanes: Lanes | null = null;
let inProgressRoot: FiberRoot | null = null;

let focusedInstanceHandle: null | Fiber = null;
export let shouldFireAfterActiveInstanceBlur: boolean = false;

// Whether a mutation or relayout below may have affected the ViewTransition boundary above.
let viewTransitionContextChanged: boolean = false;
let inUpdateViewTransition: boolean = false;
let rootViewTransitionAffected: boolean = false;
let rootViewTransitionNameCanceled: boolean = false;

// The component effect timers of the fibers being visited, four entries a fiber.
const savedEffectTimers: Array<any> = [];
let savedEffectTimersLength = 0;

function pushEffectTimers(): void {
  if (enableProfilerTimer && enableProfilerCommitHooks) {
    const base = savedEffectTimersLength;
    savedEffectTimersLength += 4;
    savedEffectTimers[base] = pushComponentEffectStart();
    savedEffectTimers[base + 1] = pushComponentEffectDuration();
    savedEffectTimers[base + 2] = pushComponentEffectErrors();
    savedEffectTimers[base + 3] = pushComponentEffectDidSpawnUpdate();
  }
}

function popEffectTimers(): void {
  if (enableProfilerTimer && enableProfilerCommitHooks) {
    const base = (savedEffectTimersLength -= 4);
    popComponentEffectStart(savedEffectTimers[base]);
    popComponentEffectDuration(savedEffectTimers[base + 1]);
    popComponentEffectErrors(savedEffectTimers[base + 2]);
    popComponentEffectDidSpawnUpdate(savedEffectTimers[base + 3]);
    savedEffectTimers[base + 2] = null;
  }
}

function isProfiling(fiber: Fiber): boolean {
  return (
    enableProfilerTimer &&
    enableProfilerCommitHooks &&
    enableComponentPerformanceTrack &&
    (fiber.mode & ProfileMode) !== NoMode
  );
}

// Whether effects of `fiber` or below were timed since the timers were pushed for it.
function hasTimedEffects(fiber: Fiber): boolean {
  return (
    isProfiling(fiber) &&
    componentEffectStartTime >= 0 &&
    componentEffectEndTime >= 0
  );
}

function effectsTookLong(): boolean {
  return componentEffectEndTime - componentEffectStartTime > 0.05;
}

// Whether `fiber` finished hydrating a boundary or root that `prev` had dehydrated.
function isHydratingParent(prev: Fiber, fiber: Fiber): boolean {
  const prevState = prev.memoizedState;
  const nextState = fiber.memoizedState;
  switch (fiber.tag) {
    case ActivityComponent:
      return prevState !== null && nextState === null;
    case SuspenseComponent:
      return (
        prevState !== null &&
        prevState.dehydrated !== null &&
        (nextState === null || nextState.dehydrated === null)
      );
    case HostRoot:
      return (
        (prevState as RootState).isDehydrated &&
        (fiber.flags & ForceClientRender) === NoFlags
      );
    default:
      return false;
  }
}

// Performance track: the effects timed for `fiber` and, with `orMount`, the mount of a fiber
// that was inserted into an existing parent which did not hydrate it.
function logTimedEffects(fiber: Fiber, orMount: boolean): void {
  if (!hasTimedEffects(fiber)) {
    return;
  }
  if (componentEffectSpawnedUpdate || componentEffectDuration > 0.05) {
    logComponentEffect(
      fiber,
      componentEffectStartTime,
      componentEffectEndTime,
      componentEffectDuration,
      componentEffectErrors,
    );
  }
  const parent = fiber.return;
  if (
    orMount &&
    fiber.alternate === null &&
    parent !== null &&
    parent.alternate !== null &&
    effectsTookLong() &&
    !isHydratingParent(parent.alternate, parent)
  ) {
    logComponentMount(fiber, componentEffectStartTime, componentEffectEndTime);
  }
}

export function commitBeforeMutationEffects(
  root: FiberRoot,
  firstChild: Fiber,
  committedLanes: Lanes,
): void {
  focusedInstanceHandle = prepareForCommit(root.containerInfo);
  shouldFireAfterActiveInstanceBlur = false;

  beforeMutationEffects(
    firstChild,
    enableViewTransition &&
      includesOnlyViewTransitionEligibleLanes(committedLanes),
  );

  focusedInstanceHandle = null;
  // Pairs were matched during the walk.
  resetAppearingViewTransitions();
}

// Depth first; a fiber's own effect comes after those of its subtree. `eligible`: the commit
// may run a View Transition, so all mutated subtrees are looked into, not only snapshots.
function beforeMutationEffects(fiber: Fiber, eligible: boolean): void {
  if (enableCreateEventHandleAPI || eligible) {
    const deletions = fiber.deletions;
    if (deletions !== null) {
      for (let i = 0; i < deletions.length; i++) {
        const deleted = deletions[i];
        if (
          enableCreateEventHandleAPI &&
          doesFiberContain(deleted, focusedInstanceHandle as any as Fiber)
        ) {
          shouldFireAfterActiveInstanceBlur = true;
          beforeActiveInstanceBlur(deleted);
        }
        if (eligible) {
          commitExitViewTransitions(deleted);
        }
      }
    }
  }

  const prev = fiber.alternate;
  // Snapshot effects exist for updates only, and nested transitions must not update inside a
  // tree that enters, so trees that mount, reappear or are hidden are not walked.
  let appears = false;
  let skipsChildren = false;
  if (enableViewTransition) {
    if (prev === null && (fiber.flags & Placement) !== NoFlags) {
      appears = true;
    } else if (fiber.tag === OffscreenComponent) {
      if (fiber.memoizedState !== null) {
        skipsChildren = true;
        if (prev !== null && prev.memoizedState === null && eligible) {
          commitExitViewTransitions(prev);
        }
      } else if (prev !== null && prev.memoizedState !== null) {
        appears = true;
      }
    }
  }
  if (appears) {
    if (eligible) {
      trackEnterViewTransitions(fiber);
    }
  } else if (!skipsChildren) {
    const mask = eligible
      ? BeforeAndAfterMutationTransitionMask
      : BeforeMutationMask;
    if ((fiber.subtreeFlags & mask) !== NoFlags && fiber.child !== null) {
      for (let child = fiber.child; child !== null; child = child.sibling) {
        child.return = fiber;
        beforeMutationEffects(child, eligible);
      }
    } else if (eligible) {
      // Inside an updated subtree, a reorder or relayout of the host parent may have moved the
      // ViewTransitions below even though nothing below has an effect.
      commitNestedViewTransitions(fiber);
    }
  }
  commitBeforeMutationEffectsOnFiber(fiber, eligible);
}

function commitBeforeMutationEffectsOnFiber(
  fiber: Fiber,
  eligible: boolean,
): void {
  const prev = fiber.alternate;
  const hasSnapshot = (fiber.flags & Snapshot) !== NoFlags;

  if (
    enableCreateEventHandleAPI &&
    !shouldFireAfterActiveInstanceBlur &&
    focusedInstanceHandle !== null &&
    fiber.tag === SuspenseComponent &&
    isSuspenseBoundaryBeingHidden(prev, fiber) &&
    doesFiberContain(fiber, focusedInstanceHandle)
  ) {
    // The focused element is in a tree that this commit hides.
    shouldFireAfterActiveInstanceBlur = true;
    beforeActiveInstanceBlur(fiber);
  }

  switch (fiber.tag) {
    case ClassComponent:
      if (hasSnapshot && prev !== null) {
        commitClassSnapshot(fiber, prev);
      }
      return;
    case HostRoot:
      if (hasSnapshot && supportsMutation) {
        clearContainer(fiber.stateNode.containerInfo);
      }
      return;
    case FunctionComponent:
    case ForwardRef:
    case SimpleMemoComponent:
    case HostComponent:
    case HostHoistable:
    case HostSingleton:
    case HostText:
    case HostPortal:
    case IncompleteClassComponent:
      return;
    case ViewTransitionComponent:
      if (enableViewTransition) {
        if (eligible && prev !== null) {
          // Names the old tree before it is mutated, in case this boundary has to cross-fade.
          commitBeforeUpdateViewTransition(prev, fiber);
        }
        return;
      }
  }
  if (hasSnapshot) {
    throw new Error(
      'This unit of work tag should not have side-effects. This error is ' +
        'likely caused by a bug in React. Please file an issue.',
    );
  }
}

function commitLayoutEffectOnFiber(
  root: FiberRoot,
  prev: Fiber | null,
  fiber: Fiber,
  lanes: Lanes,
): void {
  pushEffectTimers();
  // reappearLayoutEffects does most of the same for a tree that becomes visible again.
  const flags = fiber.flags;
  switch (fiber.tag) {
    case FunctionComponent:
    case ForwardRef:
    case SimpleMemoComponent:
      recursivelyTraverseLayoutEffects(root, fiber, lanes);
      if (flags & Update) {
        commitHookLayoutEffects(fiber, HookLayout | HookHasEffect);
      }
      break;
    case ClassComponent:
      recursivelyTraverseLayoutEffects(root, fiber, lanes);
      if (flags & Update) {
        commitClassLayoutLifecycles(fiber, prev);
      }
      if (flags & Callback) {
        commitClassCallbacks(fiber);
      }
      if (flags & Ref) {
        safelyAttachRef(fiber, fiber.return);
      }
      break;
    case HostRoot: {
      const outerDuration = pushNestedEffectDurations();
      recursivelyTraverseLayoutEffects(root, fiber, lanes);
      if (flags & Callback) {
        commitRootCallbacks(fiber);
      }
      if (enableProfilerTimer && enableProfilerCommitHooks) {
        root.effectDuration += popNestedEffectDurations(outerDuration);
      }
      break;
    }
    case HostSingleton:
      // Acquired before the layout effects below run, so they see it with its styles. Only on
      // mount: a reappearing singleton is acquired by reappearLayoutEffects.
      if (supportsSingletons && prev === null && flags & Update) {
        commitHostSingletonAcquisition(fiber);
      }
    // Fallthrough
    case HostHoistable:
    case HostComponent:
      recursivelyTraverseLayoutEffects(root, fiber, lanes);
      if (prev === null) {
        // Work the renderer scheduled for the mount, such as auto-focus.
        if (flags & Update) {
          commitHostMount(fiber);
        } else if (flags & Hydrate) {
          commitHostHydratedInstance(fiber);
        }
      }
      if (flags & Ref) {
        safelyAttachRef(fiber, fiber.return);
      }
      break;
    case Profiler:
      if (flags & Update) {
        const outerDuration = pushNestedEffectDurations();
        recursivelyTraverseLayoutEffects(root, fiber, lanes);
        finishProfilerLayoutEffects(prev, fiber, outerDuration);
      } else {
        recursivelyTraverseLayoutEffects(root, fiber, lanes);
      }
      break;
    case ActivityComponent:
      recursivelyTraverseLayoutEffects(root, fiber, lanes);
      if (flags & Update) {
        commitActivityHydrationCallbacks(root, fiber);
      }
      break;
    case SuspenseComponent:
      recursivelyTraverseLayoutEffects(root, fiber, lanes);
      if (flags & Update) {
        commitSuspenseHydrationCallbacks(root, fiber);
      }
      if (flags & Callback) {
        // In fallback with a dehydrated instance: retry once the server has sent the content.
        const state: SuspenseState | null = fiber.memoizedState;
        if (state !== null && state.dehydrated !== null) {
          registerSuspenseInstanceRetry(
            state.dehydrated,
            retryDehydratedSuspenseBoundary.bind(null, fiber),
          );
        }
      }
      break;
    case OffscreenComponent: {
      if (fiber.memoizedState !== null || offscreenSubtreeIsHidden) {
        // Hidden trees have no layout effects.
        break;
      }
      const outerWasHidden = offscreenSubtreeWasHidden;
      offscreenSubtreeWasHidden =
        outerWasHidden || (prev !== null && prev.memoizedState !== null);
      if (offscreenSubtreeWasHidden && !outerWasHidden) {
        // The root of a tree that reappears: the layout effects that were unmounted when it
        // was hidden mount again, beside the ones of this commit.
        let traversalFlags: LayoutEffectTraversalFlags = supportsSingletons
          ? IncludeHostSingletons
          : NoLayoutEffectTraversalFlags;
        if ((fiber.subtreeFlags & LayoutMask) !== NoFlags) {
          traversalFlags |= IncludeWorkInProgressEffects;
        }
        recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
        if (hasTimedEffects(fiber) && effectsTookLong()) {
          logComponentReappeared(
            fiber,
            componentEffectStartTime,
            componentEffectEndTime,
          );
        }
      } else {
        recursivelyTraverseLayoutEffects(root, fiber, lanes);
      }
      offscreenSubtreeWasHidden = outerWasHidden;
      break;
    }
    case ViewTransitionComponent:
      if (enableViewTransition) {
        if (__DEV__ && flags & ViewTransitionNamedStatic) {
          trackNamedViewTransition(fiber);
        }
        recursivelyTraverseLayoutEffects(root, fiber, lanes);
        if (flags & Ref) {
          safelyAttachRef(fiber, fiber.return);
        }
      }
      break;
    case Fragment:
      if (flags & Ref) {
        safelyAttachRef(fiber, fiber.return);
      }
    // Fallthrough
    default:
      recursivelyTraverseLayoutEffects(root, fiber, lanes);
  }

  logTimedEffects(fiber, true);
  popEffectTimers();
}

// Transition tracing: `abort` is recorded on every root transition among `deletedTransitions`.
function abortRootTransitions(
  root: FiberRoot,
  abort: TransitionAbort,
  deletedTransitions: Set<Transition>,
  deletedOffscreenInstance: OffscreenInstance | null,
): void {
  const rootTransitions = root.incompleteTransitions;
  deletedTransitions.forEach(transition => {
    const instance: void | TracingMarkerInstance =
      rootTransitions.get(transition);
    if (instance === undefined) {
      return;
    }
    if (instance.aborts === null) {
      instance.aborts = [];
    }
    instance.aborts.push(abort);
    if (
      deletedOffscreenInstance !== null &&
      instance.pendingBoundaries !== null
    ) {
      instance.pendingBoundaries.delete(deletedOffscreenInstance);
    }
  });
}

function abortTracingMarkerTransitions(
  markerFiber: Fiber,
  abort: TransitionAbort,
  deletedTransitions: Set<Transition>,
  deletedOffscreenInstance: OffscreenInstance | null,
  isInDeletedTree: boolean,
): void {
  const marker: TracingMarkerInstance = markerFiber.stateNode;
  const markerTransitions = marker.transitions;
  const pendingBoundaries = marker.pendingBoundaries;
  if (markerTransitions === null) {
    return;
  }
  const name = markerFiber.memoizedProps.name;
  deletedTransitions.forEach(transition => {
    // A marker aborts once for each abort that hits one of its transitions.
    if (
      !markerTransitions.has(transition) ||
      (marker.aborts !== null && marker.aborts.includes(abort)) ||
      marker.transitions === null
    ) {
      return;
    }
    if (marker.aborts === null) {
      marker.aborts = [abort];
      addMarkerIncompleteCallbackToPendingTransition(
        name,
        marker.transitions,
        marker.aborts,
      );
    } else {
      marker.aborts.push(abort);
    }
    // A marker that is deleted itself reports no progress.
    if (
      deletedOffscreenInstance !== null &&
      !isInDeletedTree &&
      pendingBoundaries !== null &&
      pendingBoundaries.has(deletedOffscreenInstance)
    ) {
      pendingBoundaries.delete(deletedOffscreenInstance);
      addMarkerProgressCallbackToPendingTransition(
        name,
        deletedTransitions,
        pendingBoundaries,
      );
    }
  });
}

// Aborts the markers and root transitions above `abortedFiber` that wait on what was deleted.
function abortParentMarkerTransitionsForDeletedFiber(
  abortedFiber: Fiber,
  abort: TransitionAbort,
  deletedTransitions: Set<Transition>,
  deletedOffscreenInstance: OffscreenInstance | null,
  isInDeletedTree: boolean,
): void {
  if (!enableTransitionTracing) {
    return;
  }
  for (let fiber: null | Fiber = abortedFiber; fiber; fiber = fiber.return) {
    if (fiber.tag === TracingMarkerComponent) {
      abortTracingMarkerTransitions(
        fiber,
        abort,
        deletedTransitions,
        deletedOffscreenInstance,
        isInDeletedTree,
      );
    } else if (fiber.tag === HostRoot) {
      abortRootTransitions(
        fiber.stateNode,
        abort,
        deletedTransitions,
        deletedOffscreenInstance,
      );
    }
  }
}

// Transition tracing: a Suspense boundary that starts to show its fallback is added to the
// pending boundaries of the markers and root transitions that wait on it, and removed when
// it shows its content again. The Offscreen instance identifies the boundary across renders.
function commitTransitionProgress(offscreenFiber: Fiber): void {
  if (!enableTransitionTracing) {
    return;
  }
  const instance: OffscreenInstance = offscreenFiber.stateNode;
  const prev = offscreenFiber.alternate;
  const wasHidden = prev !== null && prev.memoizedState !== null;
  const isHidden = offscreenFiber.memoizedState !== null;
  const markers = instance._pendingMarkers;
  if (wasHidden === isHidden || markers === null) {
    return;
  }
  const parent = offscreenFiber.return;
  const name =
    parent !== null &&
    parent.tag === SuspenseComponent &&
    parent.memoizedProps.name
      ? parent.memoizedProps.name
      : null;

  markers.forEach(marker => {
    const pendingBoundaries = marker.pendingBoundaries;
    const transitions = marker.transitions;
    const markerName = marker.name;
    if (
      pendingBoundaries === null ||
      pendingBoundaries.has(instance) === isHidden
    ) {
      return;
    }
    if (isHidden) {
      pendingBoundaries.set(instance, {name});
    } else {
      pendingBoundaries.delete(instance);
    }
    if (transitions === null) {
      return;
    }
    if (marker.tag === TransitionTracingMarker && markerName !== null) {
      addMarkerProgressCallbackToPendingTransition(
        markerName,
        transitions,
        pendingBoundaries,
      );
      if (!isHidden && pendingBoundaries.size === 0) {
        // Nothing is pending any more: the marker is complete, unless it was aborted.
        if (marker.aborts === null) {
          addMarkerCompleteCallbackToPendingTransition(markerName, transitions);
        }
        marker.transitions = null;
        marker.pendingBoundaries = null;
        marker.aborts = null;
      }
    } else if (marker.tag === TransitionRoot) {
      transitions.forEach(transition => {
        addTransitionProgressCallbackToPendingTransition(
          transition,
          pendingBoundaries,
        );
      });
    }
  });
}

// Shows or hides the nearest host nodes below `parent`. Trees of nested Offscreens that are
// hidden themselves stay as they are.
function hideOrUnhideAllChildren(parent: Fiber, isHidden: boolean): void {
  if (supportsMutation) {
    for (let child = parent.child; child !== null; child = child.sibling) {
      hideOrUnhideAllChildrenOnFiber(child, isHidden);
    }
  }
}

function hideOrUnhideAllChildrenOnFiber(fiber: Fiber, isHidden: boolean): void {
  if (!supportsMutation) {
    return;
  }
  switch (fiber.tag) {
    case HostComponent:
    case HostHoistable:
      commitShowHideHostInstance(fiber, isHidden);
      // Hiding a host node hides what is inside it, except the portals below, whose host
      // nodes are elsewhere.
      hideOrUnhideNearestPortals(fiber, isHidden);
      return;
    case HostText:
      commitShowHideHostTextInstance(fiber, isHidden);
      return;
    case DehydratedFragment:
      commitShowHideSuspenseBoundary(fiber, isHidden);
      return;
    case OffscreenComponent:
    case LegacyHiddenComponent:
      if (fiber.memoizedState !== null) {
        return;
      }
  }
  hideOrUnhideAllChildren(fiber, isHidden);
}

function hideOrUnhideNearestPortals(parent: Fiber, isHidden: boolean): void {
  if (!(parent.subtreeFlags & PortalStatic)) {
    return;
  }
  for (let child = parent.child; child !== null; child = child.sibling) {
    if (child.tag === HostPortal) {
      hideOrUnhideAllChildrenOnFiber(child, isHidden);
    } else if (
      child.tag !== OffscreenComponent ||
      child.memoizedState === null
    ) {
      hideOrUnhideNearestPortals(child, isHidden);
    }
  }
}

// Cuts a deleted fiber off its parent, which is what makes updates on it detectable and stops
// events from bubbling out of it. child, sibling and alternate are still needed by the passive
// phase and findDOMNode: detachFiberAfterEffects clears those.
function detachFiberMutation(fiber: Fiber): void {
  const twin = fiber.alternate;
  if (twin !== null) {
    twin.return = null;
  }
  fiber.return = null;
}

function releaseFiberFields(fiber: Fiber): void {
  fiber.child = null;
  fiber.deletions = null;
  fiber.sibling = null;
  // Host nodes point back at their fibers.
  if (fiber.tag === HostComponent && fiber.stateNode !== null) {
    detachDeletedInstance(fiber.stateNode);
  }
  fiber.stateNode = null;
  if (__DEV__) {
    fiber._debugOwner = null;
  }
  fiber.return = null;
  fiber.dependencies = null;
  fiber.memoizedProps = null;
  fiber.memoizedState = null;
  fiber.pendingProps = null;
  fiber.updateQueue = null;
}

// Clears the cyclic fields of a deleted fiber and of its alternate, so that a leaked fiber
// retains nothing else.
function detachFiberAfterEffects(fiber: Fiber): void {
  const twin = fiber.alternate;
  fiber.alternate = null;
  releaseFiberFields(fiber);
  if (twin !== null) {
    twin.alternate = null;
    releaseFiberFields(twin);
  }
}

// While a deleted tree is walked: the host node its topmost host children are removed from,
// or null below such a child, where nothing is left to remove.
let hostParent: Instance | Container | null = null;
let hostParentIsContainer: boolean = false;

// Removes the host nodes of a deleted tree, detaches its refs and unmounts its insertion and
// layout effects; passive effects are unmounted later.
function commitDeletionEffects(
  root: FiberRoot,
  returnFiber: Fiber,
  deletedFiber: Fiber,
): void {
  const outerEffectStart = pushComponentEffectStart();

  if (supportsMutation) {
    for (
      let parent: null | Fiber = returnFiber;
      parent !== null;
      parent = parent.return
    ) {
      const tag = parent.tag;
      if (tag === HostRoot || tag === HostPortal) {
        hostParent = parent.stateNode.containerInfo;
        hostParentIsContainer = true;
        break;
      }
      // A singleton that is no scope does not contain its React children in the host tree.
      if (
        tag === HostComponent ||
        (tag === HostSingleton &&
          (!supportsSingletons || isSingletonScope(parent.type)))
      ) {
        hostParent = parent.stateNode;
        hostParentIsContainer = false;
        break;
      }
    }
    if (hostParent === null) {
      throw new Error(
        'Expected to find a host parent. This error is likely caused by ' +
          'a bug in React. Please file an issue.',
      );
    }
    commitDeletionEffectsOnFiber(root, returnFiber, deletedFiber);
    hostParent = null;
    hostParentIsContainer = false;
  } else {
    commitDeletionEffectsOnFiber(root, returnFiber, deletedFiber);
  }

  if (hasTimedEffects(deletedFiber) && effectsTookLong()) {
    logComponentUnmount(
      deletedFiber,
      componentEffectStartTime,
      componentEffectEndTime,
    );
  }
  popComponentEffectStart(outerEffectStart);

  detachFiberMutation(deletedFiber);
}

function recursivelyTraverseDeletionEffects(
  root: FiberRoot,
  nearestMountedAncestor: Fiber,
  parent: Fiber,
): void {
  for (let child = parent.child; child !== null; child = child.sibling) {
    commitDeletionEffectsOnFiber(root, nearestMountedAncestor, child);
  }
}

function traverseDeletionEffectsWithHostParent(
  root: FiberRoot,
  nearestMountedAncestor: Fiber,
  fiber: Fiber,
  parent: Instance | Container | null,
  parentIsContainer: boolean,
): void {
  const outerParent = hostParent;
  const outerIsContainer = hostParentIsContainer;
  hostParent = parent;
  hostParentIsContainer = parentIsContainer;
  recursivelyTraverseDeletionEffects(root, nearestMountedAncestor, fiber);
  hostParent = outerParent;
  hostParentIsContainer = outerIsContainer;
}

function commitDeletionEffectsOnFiber(
  root: FiberRoot,
  nearestMountedAncestor: Fiber,
  deletedFiber: Fiber,
): void {
  onCommitUnmount(deletedFiber);
  pushEffectTimers();
  unmountDeletedFiber(root, nearestMountedAncestor, deletedFiber);
  logTimedEffects(deletedFiber, false);
  popEffectTimers();
}

// Errors are reported against `ancestor`, the nearest fiber above that stays mounted. In a
// tree that was hidden, refs and layout effects are unmounted already.
function unmountDeletedFiber(
  root: FiberRoot,
  ancestor: Fiber,
  fiber: Fiber,
): void {
  const isVisible = !offscreenSubtreeWasHidden;
  switch (fiber.tag) {
    case HostHoistable:
      if (supportsResources) {
        if (isVisible) {
          safelyDetachRef(fiber, ancestor);
        }
        recursivelyTraverseDeletionEffects(root, ancestor, fiber);
        if (fiber.memoizedState) {
          releaseResource(fiber.memoizedState);
        } else if (fiber.stateNode && isVisible) {
          // The instance of a hidden hoistable is not in the document.
          unmountHoistable(fiber.stateNode);
        }
        return;
      }
    // Fallthrough
    case HostSingleton:
      if (supportsSingletons) {
        if (isVisible) {
          safelyDetachRef(fiber, ancestor);
        }
        commitFragmentInstanceDeletionEffects(fiber);
        if (isSingletonScope(fiber.type)) {
          traverseDeletionEffectsWithHostParent(
            root,
            ancestor,
            fiber,
            fiber.stateNode,
            false,
          );
        } else {
          recursivelyTraverseDeletionEffects(root, ancestor, fiber);
        }
        // Released now, not in the passive phase: a keyed singleton is deleted and placed
        // again in one commit, and acquiring one that another fiber still holds warns.
        commitHostSingletonRelease(fiber);
        return;
      }
    // Fallthrough
    case HostComponent:
    case HostText:
      if (fiber.tag !== HostText && isVisible) {
        safelyDetachRef(fiber, ancestor);
      }
      commitFragmentInstanceDeletionEffects(fiber);
      if (!supportsMutation) {
        break;
      }
      // Removing this node removes the host nodes below it.
      traverseDeletionEffectsWithHostParent(
        root,
        ancestor,
        fiber,
        null,
        hostParentIsContainer,
      );
      if (hostParent !== null) {
        if (hostParentIsContainer) {
          commitHostRemoveChildFromContainer(
            fiber,
            ancestor,
            hostParent as any as Container,
            fiber.stateNode as Instance | TextInstance,
          );
        } else {
          commitHostRemoveChild(
            fiber,
            ancestor,
            hostParent as any as Instance,
            fiber.stateNode as Instance | TextInstance,
          );
        }
      }
      return;
    case DehydratedFragment:
      callHydrationCallback(
        root,
        'onDeleted',
        fiber.stateNode as SuspenseInstance | ActivityInstance,
        fiber,
        ancestor,
      );
      // No children: the boundary is removed from the host with all of its content.
      if (supportsMutation && hostParent !== null) {
        if (hostParentIsContainer) {
          clearSuspenseBoundaryFromContainer(
            hostParent as any as Container,
            fiber.stateNode as SuspenseInstance,
          );
        } else {
          clearSuspenseBoundary(
            hostParent as any as Instance,
            fiber.stateNode as SuspenseInstance,
          );
        }
      }
      return;
    case HostPortal:
      if (supportsMutation) {
        traverseDeletionEffectsWithHostParent(
          root,
          ancestor,
          fiber,
          fiber.stateNode.containerInfo,
          true,
        );
        return;
      }
      if (supportsPersistence) {
        commitHostPortalContainerChildren(
          fiber.stateNode,
          fiber,
          createContainerChildSet(),
        );
      }
      break;
    case FunctionComponent:
    case ForwardRef:
    case MemoComponent:
    case SimpleMemoComponent:
      commitHookEffectListUnmount(HookInsertion, fiber, ancestor);
      if (isVisible) {
        commitHookLayoutUnmountEffects(fiber, ancestor, HookLayout);
      }
      break;
    case ClassComponent:
      if (isVisible) {
        safelyDetachRef(fiber, ancestor);
        const instance = fiber.stateNode;
        if (typeof instance.componentWillUnmount === 'function') {
          safelyCallComponentWillUnmount(fiber, ancestor, instance);
        }
      }
      break;
    case ScopeComponent:
      if (enableScopeAPI && isVisible) {
        safelyDetachRef(fiber, ancestor);
      }
      break;
    case OffscreenComponent:
      // The tree is still walked when hidden: for the topmost host nodes and for portals.
      offscreenSubtreeWasHidden = !isVisible || fiber.memoizedState !== null;
      recursivelyTraverseDeletionEffects(root, ancestor, fiber);
      offscreenSubtreeWasHidden = !isVisible;
      return;
    case ViewTransitionComponent:
      if (enableViewTransition) {
        if (__DEV__ && fiber.flags & ViewTransitionNamedStatic) {
          untrackNamedViewTransition(fiber);
        }
        safelyDetachRef(fiber, ancestor);
        break;
      }
    // Fallthrough
    case Fragment:
      if (isVisible) {
        safelyDetachRef(fiber, ancestor);
      }
      break;
  }
  recursivelyTraverseDeletionEffects(root, ancestor, fiber);
}

// enableSuspenseCallback: tells the root's hydrationCallbacks about a boundary's instance.
function callHydrationCallback(
  root: FiberRoot,
  name: 'onHydrated' | 'onDeleted',
  instance: SuspenseInstance | ActivityInstance,
  fiber: Fiber,
  nearestMountedAncestor: Fiber | null,
): void {
  if (enableSuspenseCallback) {
    try {
      const hydrationCallbacks = root.hydrationCallbacks;
      if (hydrationCallbacks !== null) {
        const callback = hydrationCallbacks[name];
        if (callback) {
          callback(instance);
        }
      }
    } catch (error) {
      captureCommitPhaseError(fiber, nearestMountedAncestor, error);
    }
  }
}

function commitSuspenseCallback(fiber: Fiber): void {
  if (enableSuspenseCallback && fiber.memoizedState !== null) {
    const suspenseCallback = fiber.memoizedProps.suspenseCallback;
    if (typeof suspenseCallback === 'function') {
      const retryQueue: RetryQueue | null = fiber.updateQueue as any;
      if (retryQueue !== null) {
        suspenseCallback(new Set(retryQueue));
      }
    } else if (__DEV__) {
      if (suspenseCallback !== undefined) {
        console.error('Unexpected type for suspenseCallback.');
      }
    }
  }
}

// Tells the host that a dehydrated boundary finished hydrating in this commit.
function commitActivityHydrationCallbacks(root: FiberRoot, fiber: Fiber): void {
  const prev = fiber.alternate;
  if (
    supportsHydration &&
    fiber.memoizedState === null &&
    prev !== null &&
    prev.memoizedState !== null
  ) {
    const instance = (prev.memoizedState as ActivityState).dehydrated;
    commitHostHydratedActivity(instance, fiber);
    callHydrationCallback(root, 'onHydrated', instance, fiber, fiber.return);
  }
}

function commitSuspenseHydrationCallbacks(root: FiberRoot, fiber: Fiber): void {
  const prev = fiber.alternate;
  if (
    supportsHydration &&
    fiber.memoizedState === null &&
    prev !== null &&
    prev.memoizedState !== null
  ) {
    const instance = (prev.memoizedState as SuspenseState).dehydrated;
    if (instance !== null) {
      commitHostHydratedSuspense(instance, fiber);
      callHydrationCallback(root, 'onHydrated', instance, fiber, fiber.return);
    }
  }
}

// The wakeables a boundary already listens to.
function getRetryCache(fiber: Fiber): Set<Wakeable> | WeakSet<Wakeable> {
  switch (fiber.tag) {
    case ActivityComponent:
    case SuspenseComponent:
    case SuspenseListComponent:
      return fiber.stateNode || (fiber.stateNode = new PossiblyWeakSet());
    case OffscreenComponent: {
      const instance: OffscreenInstance = fiber.stateNode;
      return (
        instance._retryCache || (instance._retryCache = new PossiblyWeakSet())
      );
    }
    default:
      throw new Error(
        `Unexpected Suspense handler tag (${fiber.tag}). This is a ` +
          'bug in React.',
      );
  }
}

// Retries the boundary when one of the wakeables it suspended on resolves.
function attachSuspenseRetryListeners(
  fiber: Fiber,
  wakeables: RetryQueue,
): void {
  const retryCache = getRetryCache(fiber);
  wakeables.forEach(wakeable => {
    if (retryCache.has(wakeable)) {
      return;
    }
    retryCache.add(wakeable);
    if (enableUpdaterTracking && isDevToolsPresent) {
      if (inProgressLanes === null || inProgressRoot === null) {
        throw Error(
          'Expected finished root and lanes to be set. This is a bug in React.',
        );
      }
      // The retry is attributed to the updaters of the work that suspended.
      restorePendingUpdaters(inProgressRoot, inProgressLanes);
    }
    attachContextPreservingListener(
      wakeable,
      resolveRetryWakeable.bind(null, fiber, wakeable),
    );
  });
}

// True only for a boundary that showed its content (or was dehydrated) and now shows a
// fallback; false when it was hidden already.
function isSuspenseBoundaryBeingHidden(
  prev: Fiber | null,
  fiber: Fiber,
): boolean {
  if (prev === null) {
    return false;
  }
  const oldState: SuspenseState | null = prev.memoizedState;
  const newState: SuspenseState | null = fiber.memoizedState;
  return (
    (oldState === null || oldState.dehydrated !== null) &&
    newState !== null &&
    newState.dehydrated === null
  );
}

export function commitMutationEffects(
  root: FiberRoot,
  finishedWork: Fiber,
  committedLanes: Lanes,
) {
  inProgressLanes = committedLanes;
  inProgressRoot = root;

  rootViewTransitionAffected = false;
  inUpdateViewTransition = false;

  resetComponentEffectTimers();

  commitMutationEffectsOnFiber(finishedWork, root, committedLanes);

  inProgressLanes = null;
  inProgressRoot = null;
}

// Deletions come first, whatever the parent is; then the children that have mutations.
function recursivelyTraverseMutationEffects(
  root: FiberRoot,
  parent: Fiber,
  lanes: Lanes,
): void {
  const deletions = parent.deletions;
  if (deletions !== null) {
    for (let i = 0; i < deletions.length; i++) {
      commitDeletionEffects(root, parent, deletions[i]);
    }
  }
  if (parent.subtreeFlags & (MutationMask | Cloned)) {
    for (let child = parent.child; child !== null; child = child.sibling) {
      commitMutationEffectsOnFiber(child, root, lanes);
    }
  }
}

// A fiber is placed after its children's mutations and before its own.
function mutateChildrenAndPlace(
  root: FiberRoot,
  fiber: Fiber,
  lanes: Lanes,
): void {
  recursivelyTraverseMutationEffects(root, fiber, lanes);
  commitReconciliationEffects(fiber);
}

// The resources and hoistables below a root or portal belong to the document or shadow root
// of its container.
let currentHoistableRoot: HoistableRoot | null = null;

function mutateChildrenAndPlaceInContainer(
  root: FiberRoot,
  fiber: Fiber,
  lanes: Lanes,
  container: Container,
): void {
  if (supportsResources) {
    const outerHoistableRoot = currentHoistableRoot;
    currentHoistableRoot = getHoistableRoot(container);
    recursivelyTraverseMutationEffects(root, fiber, lanes);
    currentHoistableRoot = outerHoistableRoot;
  } else {
    recursivelyTraverseMutationEffects(root, fiber, lanes);
  }
  commitReconciliationEffects(fiber);
}

// The ref of the previous fiber; in a tree that was hidden it is detached already.
function detachPreviousRef(prev: Fiber | null, flags: Flags): void {
  if (flags & Ref && !offscreenSubtreeWasHidden && prev !== null) {
    safelyDetachRef(prev, prev.return);
  }
}

function attachRetryListenersOfQueue(fiber: Fiber, flags: Flags): void {
  if (flags & Update) {
    const retryQueue: RetryQueue | null = fiber.updateQueue as any;
    if (retryQueue !== null) {
      fiber.updateQueue = null;
      attachSuspenseRetryListeners(fiber, retryQueue);
    }
  }
}

function commitHoistableUpdate(
  root: FiberRoot,
  prev: Fiber | null,
  fiber: Fiber,
  hoistableRoot: HoistableRoot,
): void {
  // A hoistable is either a resource (memoizedState) or an instance of its own (stateNode).
  // Instances are in the document only while no Activity above hides them.
  const resource = fiber.memoizedState;
  const type = fiber.type;
  const props = fiber.memoizedProps;
  if (prev === null) {
    if (resource !== null) {
      fiber.stateNode = acquireResource(hoistableRoot, resource, props);
    } else if (fiber.stateNode !== null) {
      if (!offscreenSubtreeIsHidden) {
        mountHoistable(hoistableRoot, type, fiber.stateNode);
      }
    } else if (offscreenSubtreeIsHidden) {
      // Hydration creates no instance during render. Hidden, it is created outside the
      // document and mounted when the tree reappears.
      fiber.stateNode = createHoistableInstance(
        type,
        props,
        root.containerInfo,
        fiber,
      );
    } else {
      fiber.stateNode = hydrateHoistable(hoistableRoot, type, props, fiber);
    }
    return;
  }
  const prevResource = prev.memoizedState;
  if (prevResource !== resource) {
    if (prevResource !== null) {
      releaseResource(prevResource);
    } else if (prev.stateNode !== null && !offscreenSubtreeWasHidden) {
      unmountHoistable(prev.stateNode);
    }
    if (resource !== null) {
      acquireResource(hoistableRoot, resource, props);
    } else if (!offscreenSubtreeIsHidden) {
      mountHoistable(hoistableRoot, type, fiber.stateNode);
    }
  } else if (resource === null && fiber.stateNode !== null) {
    commitHostUpdate(fiber, props, prev.memoizedProps);
  }
}

function commitMutationEffectsOnFiber(
  fiber: Fiber,
  root: FiberRoot,
  lanes: Lanes,
): void {
  pushEffectTimers();
  const prev = fiber.alternate;
  const flags = fiber.flags;

  switch (fiber.tag) {
    case FunctionComponent:
    case ForwardRef:
    case MemoComponent:
    case SimpleMemoComponent:
      if (flags & Update) {
        // Effect events get their new implementation on the way down, parents first.
        const queue: FunctionComponentUpdateQueue | null =
          fiber.updateQueue as any;
        const events = queue !== null ? queue.events : null;
        if (events !== null) {
          for (let i = 0; i < events.length; i++) {
            events[i].ref.impl = events[i].nextImpl;
          }
        }
      }
      mutateChildrenAndPlace(root, fiber, lanes);
      if (flags & Update) {
        commitHookEffectListUnmount(
          HookInsertion | HookHasEffect,
          fiber,
          fiber.return,
        );
        commitHookEffectListMount(HookInsertion | HookHasEffect, fiber);
        commitHookLayoutUnmountEffects(
          fiber,
          fiber.return,
          HookLayout | HookHasEffect,
        );
      }
      break;
    case ClassComponent:
      mutateChildrenAndPlace(root, fiber, lanes);
      detachPreviousRef(prev, flags);
      if (flags & Callback && offscreenSubtreeIsHidden) {
        const queue: UpdateQueue<mixed> | null = fiber.updateQueue as any;
        if (queue !== null) {
          deferHiddenCallbacks(queue);
        }
      }
      break;
    case HostHoistable:
      if (supportsResources) {
        // Never null below a root.
        const hoistableRoot: HoistableRoot = currentHoistableRoot as any;
        mutateChildrenAndPlace(root, fiber, lanes);
        detachPreviousRef(prev, flags);
        if (flags & Update) {
          commitHoistableUpdate(root, prev, fiber, hoistableRoot);
        }
        break;
      }
    // Fallthrough
    case HostSingleton:
      if (supportsSingletons) {
        mutateChildrenAndPlace(root, fiber, lanes);
        detachPreviousRef(prev, flags);
        if (prev !== null && flags & Update) {
          commitHostUpdate(fiber, fiber.memoizedProps, prev.memoizedProps);
        }
        break;
      }
    // Fallthrough
    case HostComponent: {
      const outerDirectParentIsHidden = offscreenDirectParentIsHidden;
      offscreenDirectParentIsHidden = false;
      recursivelyTraverseMutationEffects(root, fiber, lanes);
      offscreenDirectParentIsHidden = outerDirectParentIsHidden;
      commitReconciliationEffects(fiber);
      detachPreviousRef(prev, flags);
      if (supportsMutation) {
        // Read again: the children clear ContentReset while they commit.
        if (fiber.flags & ContentReset) {
          commitHostResetTextContent(fiber);
        }
        if (flags & Update && fiber.stateNode != null) {
          // A hydrated instance has no previous props; its payload holds the change.
          const newProps = fiber.memoizedProps;
          commitHostUpdate(
            fiber,
            newProps,
            prev !== null ? prev.memoizedProps : newProps,
          );
        }
        if (flags & FormReset) {
          needsFormReset = true;
          if (__DEV__) {
            if (fiber.type !== 'form') {
              console.error(
                'Unexpected host component type. Expected a form. This is a ' +
                  'bug in React.',
              );
            }
          }
        }
      } else if (supportsPersistence && prev !== null) {
        // Lets the previous shadow node and its subtree be collected.
        prev.stateNode = fiber.stateNode;
      }
      break;
    }
    case HostText:
      mutateChildrenAndPlace(root, fiber, lanes);
      if (flags & Update && supportsMutation) {
        if (fiber.stateNode === null) {
          throw new Error(
            'This should have a text node initialized. This error is likely ' +
              'caused by a bug in React. Please file an issue.',
          );
        }
        const newText: string = fiber.memoizedProps;
        commitHostTextUpdate(
          fiber,
          newText,
          prev !== null ? prev.memoizedProps : newText,
        );
      }
      break;
    case HostRoot: {
      const outerDuration = pushNestedEffectDurations();
      pushRootMutationContext();
      if (supportsResources) {
        prepareToCommitHoistables();
      }
      mutateChildrenAndPlaceInContainer(root, fiber, lanes, root.containerInfo);

      if (flags & Update) {
        if (
          supportsMutation &&
          supportsHydration &&
          prev !== null &&
          (prev.memoizedState as RootState).isDehydrated
        ) {
          commitHostHydratedContainer(root, fiber);
        }
        if (supportsPersistence) {
          commitHostRootContainerChildren(root, fiber);
        }
      }
      if (needsFormReset) {
        // After every other mutation, so that a defaultValue the action's result changed
        // is what the form resets to.
        needsFormReset = false;
        recursivelyResetForms(fiber);
      }
      if (enableProfilerTimer && enableProfilerCommitHooks) {
        root.effectDuration += popNestedEffectDurations(outerDuration);
      }
      popMutationContext(false);
      if (
        enableDefaultTransitionIndicator &&
        rootMutationContext &&
        includesLoadingIndicatorLanes(lanes)
      ) {
        // The mutation counts as a loading state the app rendered itself.
        markIndicatorHandled(root);
      }
      break;
    }
    case HostPortal: {
      // The host nodes of a portal are not inside those of its React parents, so each of
      // them has to be hidden when an Offscreen above is.
      const outerDirectParentIsHidden = offscreenDirectParentIsHidden;
      offscreenDirectParentIsHidden = offscreenSubtreeIsHidden;
      const outerMutationContext = pushMutationContext();
      mutateChildrenAndPlaceInContainer(
        root,
        fiber,
        lanes,
        fiber.stateNode.containerInfo,
      );
      if (viewTransitionMutationContext && inUpdateViewTransition) {
        // Which ViewTransition contains the container is unknown, so the root animates.
        rootViewTransitionAffected = true;
      }
      popMutationContext(outerMutationContext);
      offscreenDirectParentIsHidden = outerDirectParentIsHidden;
      if (flags & Update && supportsPersistence) {
        commitHostPortalContainerChildren(
          fiber.stateNode,
          fiber,
          fiber.stateNode.pendingChildren,
        );
      }
      break;
    }
    case Profiler: {
      const outerDuration = pushNestedEffectDurations();
      mutateChildrenAndPlace(root, fiber, lanes);
      if (enableProfilerTimer && enableProfilerCommitHooks) {
        fiber.stateNode.effectDuration +=
          bubbleNestedEffectDurations(outerDuration);
      }
      break;
    }
    case ActivityComponent:
    case SuspenseListComponent:
      mutateChildrenAndPlace(root, fiber, lanes);
      attachRetryListenersOfQueue(fiber, flags);
      break;
    case SuspenseComponent: {
      mutateChildrenAndPlace(root, fiber, lanes);
      // The Offscreen child may be reused from an earlier render with a stale flag, so the
      // states are compared as well.
      const primary: Fiber = fiber.child as any;
      if (primary.flags & Visibility) {
        const showsFallback = fiber.memoizedState !== null;
        const showedFallback = prev !== null && prev.memoizedState !== null;
        // Fallbacks are throttled from the time one appeared (or also disappeared).
        if (
          alwaysThrottleRetries
            ? showsFallback !== showedFallback
            : showsFallback && !showedFallback
        ) {
          markCommitTimeOfFallback();
        }
      }
      if (flags & Update) {
        try {
          commitSuspenseCallback(fiber);
        } catch (error) {
          captureCommitPhaseError(fiber, fiber.return, error);
        }
        attachRetryListenersOfQueue(fiber, flags);
      }
      break;
    }
    case OffscreenComponent: {
      const isHidden = fiber.memoizedState !== null;
      const wasHidden = prev !== null && prev.memoizedState !== null;

      const outerIsHidden = offscreenSubtreeIsHidden;
      const outerWasHidden = offscreenSubtreeWasHidden;
      const outerDirectParentIsHidden = offscreenDirectParentIsHidden;
      offscreenSubtreeIsHidden = outerIsHidden || isHidden;
      offscreenDirectParentIsHidden = outerDirectParentIsHidden || isHidden;
      offscreenSubtreeWasHidden = outerWasHidden || wasHidden;
      recursivelyTraverseMutationEffects(root, fiber, lanes);
      offscreenSubtreeWasHidden = outerWasHidden;
      offscreenDirectParentIsHidden = outerDirectParentIsHidden;
      offscreenSubtreeIsHidden = outerIsHidden;

      if (
        wasHidden &&
        !isHidden &&
        !outerIsHidden &&
        !outerWasHidden &&
        hasTimedEffects(fiber) &&
        effectsTookLong()
      ) {
        logComponentReappeared(
          fiber,
          componentEffectStartTime,
          componentEffectEndTime,
        );
      }

      commitReconciliationEffects(fiber);

      if (flags & Visibility) {
        // Events read the visibility from the instance.
        const instance: OffscreenInstance = fiber.stateNode;
        if (isHidden) {
          instance._visibility &= ~OffscreenVisible;
        } else {
          instance._visibility |= OffscreenVisible;
        }

        // Layout effects disappear at the topmost Offscreen that becomes hidden in an update.
        if (
          isHidden &&
          prev !== null &&
          !wasHidden &&
          !outerIsHidden &&
          !outerWasHidden
        ) {
          offscreenSubtreeIsHidden = true;
          recursivelyTraverseDisappearLayoutEffects(
            fiber,
            supportsSingletons
              ? IncludeHostSingletons
              : NoLayoutEffectTraversalFlags,
          );
          if (hasTimedEffects(fiber) && effectsTookLong()) {
            logComponentDisappeared(
              fiber,
              componentEffectStartTime,
              componentEffectEndTime,
            );
          }
          offscreenSubtreeIsHidden = false;
        }

        // Nothing is revealed under a parent that stays hidden.
        if (supportsMutation && (isHidden || !offscreenDirectParentIsHidden)) {
          hideOrUnhideAllChildren(fiber, isHidden);
        }
      }

      if (flags & Update) {
        const queue: OffscreenQueue | null = fiber.updateQueue as any;
        if (queue !== null && queue.retryQueue !== null) {
          const retryQueue = queue.retryQueue;
          queue.retryQueue = null;
          attachSuspenseRetryListeners(fiber, retryQueue);
        }
      }
      break;
    }
    case ViewTransitionComponent:
      if (enableViewTransition) {
        detachPreviousRef(prev, flags);
        const outerMutationContext = pushMutationContext();
        const outerInUpdate = inUpdateViewTransition;
        const eligible = includesOnlyViewTransitionEligibleLanes(lanes);
        const props = fiber.memoizedProps;
        inUpdateViewTransition =
          eligible &&
          getViewTransitionClassName(props.default, props.update) !== 'none';
        mutateChildrenAndPlace(root, fiber, lanes);
        if (eligible && prev !== null && viewTransitionMutationContext) {
          // Something below was mutated, so this boundary animates whatever is measured.
          fiber.flags |= Update;
        }
        inUpdateViewTransition = outerInUpdate;
        popMutationContext(outerMutationContext);
      }
      break;
    case ScopeComponent:
      if (enableScopeAPI) {
        mutateChildrenAndPlace(root, fiber, lanes);
        if (flags & Ref) {
          if (!offscreenSubtreeWasHidden && prev !== null) {
            safelyDetachRef(fiber, fiber.return);
          }
          if (!offscreenSubtreeIsHidden) {
            safelyAttachRef(fiber, fiber.return);
          }
        }
        if (flags & Update) {
          prepareScopeUpdate(fiber.stateNode, fiber);
        }
      }
      break;
    case Fragment:
      detachPreviousRef(prev, flags);
      if (prev && prev.stateNode !== null) {
        updateFragmentInstanceFiber(fiber, prev.stateNode);
      }
    // Fallthrough
    default:
      mutateChildrenAndPlace(root, fiber, lanes);
  }

  logTimedEffects(fiber, true);
  popEffectTimers();
}

function commitReconciliationEffects(fiber: Fiber): void {
  const flags = fiber.flags;
  if (flags & Placement) {
    commitHostPlacement(fiber);
    // Cleared before lifecycles such as componentDidMount run: isMounted reads it.
    fiber.flags &= ~Placement;
  }
  if (flags & Hydrating) {
    fiber.flags &= ~Hydrating;
  }
}

function recursivelyResetForms(parent: Fiber): void {
  if (parent.subtreeFlags & FormReset) {
    for (let child = parent.child; child !== null; child = child.sibling) {
      recursivelyResetForms(child);
      if (child.tag === HostComponent && child.flags & FormReset) {
        resetFormInstance(child.stateNode as FormInstance);
      }
    }
  }
}

// Only View Transitions have work here: the new tree is measured after it was mutated.
export function commitAfterMutationEffects(
  root: FiberRoot,
  finishedWork: Fiber,
  committedLanes: Lanes,
): void {
  if (enableViewTransition) {
    commitAfterMutationEffectsOnFiber(finishedWork, root);
  }
}

// Visits what the before mutation phase visited.
function recursivelyTraverseAfterMutationEffects(
  root: FiberRoot,
  parent: Fiber,
): void {
  if (parent.subtreeFlags & BeforeAndAfterMutationTransitionMask) {
    for (let child = parent.child; child !== null; child = child.sibling) {
      commitAfterMutationEffectsOnFiber(child, root);
    }
  } else {
    // Unchanged, but the parent may have moved or resized it: boundaries that measure the
    // same are restored so that they do not animate.
    measureNestedViewTransitions(parent, false);
  }
}

function commitAfterMutationEffectsOnFiber(
  fiber: Fiber,
  root: FiberRoot,
): void {
  const prev = fiber.alternate;
  if (prev === null) {
    // A new tree (its Placement flag is gone by now). Its first ViewTransitions enter;
    // the ones nested in them only if they have a named pair.
    commitEnterViewTransitions(fiber, false);
    return;
  }

  switch (fiber.tag) {
    case HostRoot:
      viewTransitionContextChanged = false;
      rootViewTransitionNameCanceled = false;
      pushViewTransitionCancelableScope();
      recursivelyTraverseAfterMutationEffects(root, fiber);
      if (!viewTransitionContextChanged && !rootViewTransitionAffected) {
        // No resize reached the root: the root does not animate, and neither do the
        // boundaries whose cancellation bubbled all the way up.
        const cancelable = viewTransitionCancelableChildren;
        if (cancelable !== null) {
          // Triples of instance, name and props.
          for (let i = 0; i < cancelable.length; i += 3) {
            cancelViewTransitionName(
              cancelable[i] as any as Instance,
              cancelable[i + 1] as any as string,
              cancelable[i + 2] as any as Props,
            );
          }
        }
        cancelRootViewTransitionName(root.containerInfo);
        rootViewTransitionNameCanceled = true;
      }
      popViewTransitionCancelableScope(null);
      break;
    case HostPortal: {
      const outerChanged = viewTransitionContextChanged;
      viewTransitionContextChanged = false;
      recursivelyTraverseAfterMutationEffects(root, fiber);
      if (viewTransitionContextChanged) {
        // As in the mutation phase: a resize in a portal may affect anything.
        rootViewTransitionAffected = true;
      }
      viewTransitionContextChanged = outerChanged;
      break;
    }
    case OffscreenComponent:
      if (fiber.memoizedState === null) {
        if (prev.memoizedState !== null) {
          // Revealed content enters; it is not visited as an update.
          commitEnterViewTransitions(fiber, false);
        } else {
          recursivelyTraverseAfterMutationEffects(root, fiber);
        }
      }
      break;
    case ViewTransitionComponent: {
      const outerChanged = viewTransitionContextChanged;
      const outerCancelable = pushViewTransitionCancelableScope();
      viewTransitionContextChanged = false;
      recursivelyTraverseAfterMutationEffects(root, fiber);
      if (viewTransitionContextChanged) {
        fiber.flags |= Update;
      }
      const inViewport = measureUpdateViewTransition(prev, fiber, false);
      if ((fiber.flags & Update) === NoFlags || !inViewport) {
        // Not updated, or outside the viewport before and after: its children may be
        // cancelable too, which the parent decides. Without a parent set, this boundary's
        // set is left in place to become the parent's.
        if (outerCancelable !== null) {
          outerCancelable.push.apply(
            outerCancelable,
            viewTransitionCancelableChildren,
          );
          popViewTransitionCancelableScope(outerCancelable);
        }
      } else {
        const props: ViewTransitionProps = fiber.memoizedProps;
        scheduleViewTransitionEvent(fiber, props.onUpdate);
        popViewTransitionCancelableScope(outerCancelable);
      }
      // A size change that may have made the parent lay out again is passed up.
      viewTransitionContextChanged =
        (fiber.flags & AffectedParentLayout) !== NoFlags || outerChanged;
      break;
    }
    default:
      recursivelyTraverseAfterMutationEffects(root, fiber);
  }
}

export function commitLayoutEffects(
  finishedWork: Fiber,
  root: FiberRoot,
  committedLanes: Lanes,
): void {
  inProgressLanes = committedLanes;
  inProgressRoot = root;

  resetComponentEffectTimers();

  commitLayoutEffectOnFiber(
    root,
    finishedWork.alternate,
    finishedWork,
    committedLanes,
  );

  inProgressLanes = null;
  inProgressRoot = null;
}

function recursivelyTraverseLayoutEffects(
  root: FiberRoot,
  parent: Fiber,
  lanes: Lanes,
): void {
  if (parent.subtreeFlags & LayoutMask) {
    for (let child = parent.child; child !== null; child = child.sibling) {
      commitLayoutEffectOnFiber(root, child.alternate, child, lanes);
    }
  }
}

function finishProfilerLayoutEffects(
  prev: Fiber | null,
  fiber: Fiber,
  outerDuration: number,
): void {
  const profiler = fiber.stateNode;
  if (enableProfilerTimer && enableProfilerCommitHooks) {
    // Not reset before the next render, so that DevTools can read it.
    profiler.effectDuration += bubbleNestedEffectDurations(outerDuration);
  }
  commitProfilerUpdate(fiber, prev, commitStartTime, profiler.effectDuration);
}

export function disappearLayoutEffectsForDEVValidation(finishedWork: Fiber) {
  if (__DEV__) {
    disappearLayoutEffects(finishedWork, NoLayoutEffectTraversalFlags);
  }
}

// Unmounts layout effects and detaches refs in a tree that becomes hidden. Reused fibers are
// visited too, so only static flags could be checked here.
function disappearLayoutEffects(
  fiber: Fiber,
  traversalFlags: LayoutEffectTraversalFlags,
): void {
  pushEffectTimers();
  const parent = fiber.return;
  let hasChildrenToVisit = true;
  switch (fiber.tag) {
    case FunctionComponent:
    case ForwardRef:
    case MemoComponent:
    case SimpleMemoComponent:
      commitHookLayoutUnmountEffects(fiber, parent, HookLayout);
      break;
    case ClassComponent: {
      safelyDetachRef(fiber, parent);
      const instance = fiber.stateNode;
      if (typeof instance.componentWillUnmount === 'function') {
        safelyCallComponentWillUnmount(fiber, parent, instance);
      }
      break;
    }
    case HostSingleton:
      if (supportsSingletons && traversalFlags & IncludeHostSingletons) {
        commitHostSingletonRelease(fiber);
      }
    // Fallthrough
    case HostComponent:
      safelyDetachRef(fiber, parent);
      commitFragmentInstanceDeletionEffects(fiber);
      break;
    case HostText:
      commitFragmentInstanceDeletionEffects(fiber);
      hasChildrenToVisit = false;
      break;
    case HostHoistable:
      safelyDetachRef(fiber, parent);
      // Only instances leave the document; resources are counted and stay until deleted.
      if (
        supportsResources &&
        fiber.memoizedState === null &&
        fiber.stateNode !== null &&
        !offscreenSubtreeWasHidden
      ) {
        unmountHoistable(fiber.stateNode);
      }
      break;
    case OffscreenComponent:
      // A nested tree that is hidden has no layout effects mounted.
      hasChildrenToVisit = fiber.memoizedState === null;
      break;
    case ViewTransitionComponent:
      if (enableViewTransition) {
        if (__DEV__ && fiber.flags & ViewTransitionNamedStatic) {
          untrackNamedViewTransition(fiber);
        }
        safelyDetachRef(fiber, parent);
      }
      break;
    case Fragment:
      safelyDetachRef(fiber, parent);
      break;
  }
  if (hasChildrenToVisit) {
    recursivelyTraverseDisappearLayoutEffects(fiber, traversalFlags);
  }
  logTimedEffects(fiber, false);
  popEffectTimers();
}

function recursivelyTraverseDisappearLayoutEffects(
  parent: Fiber,
  traversalFlags: LayoutEffectTraversalFlags,
): void {
  for (let child = parent.child; child !== null; child = child.sibling) {
    disappearLayoutEffects(child, traversalFlags);
  }
}

export function reappearLayoutEffectsForDEVValidation(
  finishedRoot: FiberRoot,
  current: Fiber | null,
  finishedWork: Fiber,
) {
  if (__DEV__) {
    reappearLayoutEffects(
      finishedRoot,
      current,
      finishedWork,
      NoLayoutEffectTraversalFlags,
    );
  }
}

// Mounts the layout effects and attaches the refs of a tree that becomes visible again. It
// is never a HostRoot. With IncludeWorkInProgressEffects, the effects that this commit's
// render scheduled fire as well; without it the fibers are reused ones, whose non-static
// flags mean nothing.
function reappearLayoutEffects(
  root: FiberRoot,
  prev: Fiber | null,
  fiber: Fiber,
  traversalFlags: LayoutEffectTraversalFlags,
): void {
  pushEffectTimers();
  const flags = fiber.flags;
  const parent = fiber.return;
  const includesWorkInProgress =
    (traversalFlags & IncludeWorkInProgressEffects) !==
    NoLayoutEffectTraversalFlags;
  const wasUpdated = includesWorkInProgress && (flags & Update) !== NoFlags;
  switch (fiber.tag) {
    case FunctionComponent:
    case ForwardRef:
    case SimpleMemoComponent:
      recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
      commitHookLayoutEffects(fiber, HookLayout);
      break;
    case ClassComponent:
      recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
      commitClassDidMount(fiber);
      commitClassHiddenCallbacks(fiber);
      if (includesWorkInProgress && flags & Callback) {
        commitClassCallbacks(fiber);
      }
      safelyAttachRef(fiber, parent);
      break;
    case HostSingleton:
      if (supportsSingletons && traversalFlags & IncludeHostSingletons) {
        commitHostSingletonAcquisition(fiber);
      }
    // Fallthrough
    case HostComponent:
      commitFragmentInstanceInsertionEffects(fiber);
      recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
      if (wasUpdated && prev === null) {
        commitHostMount(fiber);
      }
      safelyAttachRef(fiber, parent);
      break;
    case HostText:
      commitFragmentInstanceInsertionEffects(fiber);
      break;
    case HostHoistable: {
      // A hoistable instance returns to the document here, in the layout phase, because the
      // mutation phase skips an unchanged tree. An earlier sibling's layout effect can see
      // the document without it.
      const instance = fiber.stateNode;
      if (
        supportsResources &&
        fiber.memoizedState === null &&
        instance !== null &&
        !offscreenSubtreeIsHidden
      ) {
        // currentHoistableRoot is set in the mutation phase only. Hoistable instances go to
        // the head of their document.
        mountHoistable(
          getHoistableRoot(instance.ownerDocument),
          fiber.type,
          instance,
        );
      }
      recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
      if (wasUpdated && prev === null) {
        commitHostMount(fiber);
      }
      safelyAttachRef(fiber, parent);
      break;
    }
    case Profiler:
      if (wasUpdated) {
        const outerDuration = pushNestedEffectDurations();
        recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
        finishProfilerLayoutEffects(prev, fiber, outerDuration);
      } else {
        recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
      }
      break;
    case ActivityComponent:
      recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
      if (wasUpdated) {
        commitActivityHydrationCallbacks(root, fiber);
      }
      break;
    case SuspenseComponent:
      recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
      if (wasUpdated) {
        commitSuspenseHydrationCallbacks(root, fiber);
      }
      break;
    case OffscreenComponent:
      if (fiber.memoizedState === null) {
        recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
      }
      safelyAttachRef(fiber, parent);
      break;
    case ViewTransitionComponent:
      if (enableViewTransition) {
        recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
        if (__DEV__ && flags & ViewTransitionNamedStatic) {
          trackNamedViewTransition(fiber);
        }
        safelyAttachRef(fiber, parent);
      }
      break;
    case Fragment:
      safelyAttachRef(fiber, parent);
    // Fallthrough
    default:
      recursivelyTraverseReappearLayoutEffects(root, fiber, traversalFlags);
  }
  logTimedEffects(fiber, false);
  popEffectTimers();
}

function recursivelyTraverseReappearLayoutEffects(
  root: FiberRoot,
  parent: Fiber,
  traversalFlags: LayoutEffectTraversalFlags,
): void {
  const childTraversalFlags =
    (parent.subtreeFlags & LayoutMask) !== NoFlags
      ? traversalFlags
      : traversalFlags & ~IncludeWorkInProgressEffects;
  for (let child = parent.child; child !== null; child = child.sibling) {
    reappearLayoutEffects(root, child.alternate, child, childTraversalFlags);
  }
}

function cachePoolOf(fiber: Fiber | null): Cache | null {
  return fiber !== null &&
    fiber.memoizedState !== null &&
    fiber.memoizedState.cachePool !== null
    ? fiber.memoizedState.cachePool.pool
    : null;
}

function retainNextCache(next: ?Cache, previous: ?Cache): void {
  if (next !== previous) {
    if (next != null) {
      retainCache(next);
    }
    if (previous != null) {
      releaseCache(previous);
    }
  }
}

function commitOffscreenPassiveMountEffects(
  prev: Fiber | null,
  fiber: Fiber,
  instance: OffscreenInstance,
): void {
  // The cache of pending content. While the content is suspended, the Suspense parent's
  // Offscreen fiber holds it.
  retainNextCache(cachePoolOf(fiber), cachePoolOf(prev));

  if (enableTransitionTracing) {
    const isHidden = fiber.memoizedState !== null;
    const queue: OffscreenQueue | null = fiber.updateQueue as any;
    if (queue !== null) {
      if (isHidden) {
        // The transitions that the render associated with this boundary.
        const transitions = queue.transitions;
        if (transitions !== null) {
          transitions.forEach(transition => {
            if (instance._transitions === null) {
              instance._transitions = new Set();
            }
            instance._transitions.add(transition);
          });
        }
        const markerInstances = queue.markerInstances;
        if (markerInstances !== null) {
          markerInstances.forEach(marker => {
            const markerTransitions = marker.transitions;
            if (markerTransitions === null) {
              return;
            }
            markerTransitions.forEach(transition => {
              if (instance._transitions === null) {
                instance._transitions = new Set();
              } else if (instance._transitions.has(transition)) {
                // The marker waits on this boundary.
                if (marker.pendingBoundaries === null) {
                  marker.pendingBoundaries = new Map();
                }
                if (instance._pendingMarkers === null) {
                  instance._pendingMarkers = new Set();
                }
                instance._pendingMarkers.add(marker);
              }
            });
          });
        }
      }
      fiber.updateQueue = null;
    }

    commitTransitionProgress(fiber);

    if (!isHidden) {
      instance._transitions = null;
      instance._pendingMarkers = null;
    }
  }
}

// A cache boundary may borrow its parent's cache, but that is not known here, so the cache is
// always retained.
function commitCachePassiveMountEffect(fiber: Fiber): void {
  const prev = fiber.alternate;
  retainNextCache(
    fiber.memoizedState.cache,
    prev !== null ? prev.memoizedState.cache : null,
  );
}

// A marker that mounted without pending boundaries is complete at once.
function commitTracingMarkerPassiveMountEffect(fiber: Fiber): void {
  const instance = fiber.stateNode;
  if (instance.transitions !== null && instance.pendingBoundaries === null) {
    addMarkerCompleteCallbackToPendingTransition(
      fiber.memoizedProps.name,
      instance.transitions,
    );
    instance.transitions = null;
    instance.pendingBoundaries = null;
    instance.aborts = null;
    instance.name = null;
  }
}

export function commitPassiveMountEffects(
  root: FiberRoot,
  finishedWork: Fiber,
  committedLanes: Lanes,
  committedTransitions: Array<Transition> | null,
  renderEndTime: number, // Profiling-only
): void {
  resetComponentEffectTimers();

  commitPassiveMountOnFiber(
    root,
    finishedWork,
    committedLanes,
    committedTransitions,
    enableProfilerTimer && enableComponentPerformanceTrack ? renderEndTime : 0,
  );
}

// Whether `fiber` rendered its children in this commit while profiling: such a tree is
// visited to log its renders even if it has no passive effects.
function renderedWithProfiling(fiber: Fiber): boolean {
  return (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    fiber.actualDuration !== 0 &&
    (fiber.alternate === null || fiber.alternate.child !== fiber.child)
  );
}

// Profiling only: a fiber's render ended where its next sibling's started, or else where its
// parent's ended.
function renderEndTimeOf(child: Fiber, parentEndTime: number): number {
  const next = child.sibling;
  return enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    next !== null
    ? (next.actualStartTime as any as number)
    : parentEndTime;
}

function recursivelyTraversePassiveMountEffects(
  root: FiberRoot,
  parent: Fiber,
  lanes: Lanes,
  transitions: Array<Transition> | null,
  endTime: number,
): void {
  const eligible =
    enableViewTransition && includesOnlyViewTransitionEligibleLanes(lanes);
  const mask = eligible ? PassiveTransitionMask : PassiveMask;
  if (parent.subtreeFlags & mask || renderedWithProfiling(parent)) {
    for (let child = parent.child; child !== null; child = child.sibling) {
      commitPassiveMountOnFiber(
        root,
        child,
        lanes,
        transitions,
        renderEndTimeOf(child, endTime),
      );
    }
  } else if (eligible) {
    // The names of the unchanged boundaries below an updated parent are restored as well.
    restoreNestedViewTransitions(parent);
  }
}

// Performance track: whether the fiber being visited is in a tree that this commit hydrated.
let inHydratedSubtree = false;

function tracksRenderOf(fiber: Fiber): boolean {
  return (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    (fiber.mode & ProfileMode) !== NoMode &&
    (fiber.actualStartTime as any as number) > 0
  );
}

// Renders are logged after the fact, in the passive phase, so that logging neither distorts
// the render nor has to be undone for a render that does not commit.
function logRenderIfTracked(fiber: Fiber, endTime: number, lanes: Lanes): void {
  if (tracksRenderOf(fiber) && (fiber.flags & PerformedWork) !== NoFlags) {
    logComponentRender(
      fiber,
      fiber.actualStartTime as any as number,
      endTime,
      inHydratedSubtree,
      lanes,
    );
  }
}

// Sets inHydratedSubtree for the children of a root or boundary and returns the value to
// restore after them.
function enterHydrationBoundary(fiber: Fiber, endTime: number): boolean {
  const outer = inHydratedSubtree;
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    const prev = fiber.alternate;
    inHydratedSubtree = prev !== null && isHydratingParent(prev, fiber);
    if (inHydratedSubtree && fiber.tag !== HostRoot) {
      const deletions = fiber.deletions;
      if (
        deletions !== null &&
        deletions.length > 0 &&
        deletions[0].tag === DehydratedFragment
      ) {
        // The dehydrated content was deleted: the boundary rendered on the client instead.
        // Without errors that was intended.
        inHydratedSubtree = false;
        const hydrationErrors = (prev as any).memoizedState.hydrationErrors;
        if (hydrationErrors !== null) {
          logComponentErrored(
            fiber,
            fiber.actualStartTime as any as number,
            endTime,
            hydrationErrors,
          );
        }
      }
    }
  }
  return outer;
}

// endTime is profiling-only: the start time of the next fiber or the root's completion.
function commitPassiveMountOnFiber(
  root: FiberRoot,
  fiber: Fiber,
  lanes: Lanes,
  transitions: Array<Transition> | null,
  endTime: number,
): void {
  pushEffectTimers();
  const outerDeepEquality = pushDeepEquality();

  const prev = fiber.alternate;
  const parent = fiber.return;
  // Placement is cleared by now: the root of an insertion is a new fiber in an old parent.
  const isInsertion =
    prev === null && parent !== null && parent.alternate !== null;
  const eligible = enableViewTransition
    ? includesOnlyViewTransitionEligibleLanes(lanes)
    : false;
  if (eligible && isInsertion) {
    // The content may have entered: drop the names that the snapshot phase assigned.
    restoreEnterOrExitViewTransitions(fiber);
  }

  // reconnectPassiveEffects does most of the same for a tree whose effects reconnect.
  const flags = fiber.flags;
  switch (fiber.tag) {
    case FunctionComponent:
    case ForwardRef:
    case SimpleMemoComponent:
      logRenderIfTracked(fiber, endTime, lanes);
      recursivelyTraversePassiveMountEffects(
        root,
        fiber,
        lanes,
        transitions,
        endTime,
      );
      if (flags & Passive) {
        commitHookPassiveMountEffects(fiber, HookPassive | HookHasEffect);
      }
      break;
    case ClassComponent:
      if (tracksRenderOf(fiber) && (flags & DidCapture) !== NoFlags) {
        // The captured values are inside the closures of the error update: not logged.
        logComponentErrored(
          fiber,
          fiber.actualStartTime as any as number,
          endTime,
          [],
        );
      } else {
        logRenderIfTracked(fiber, endTime, lanes);
      }
      recursivelyTraversePassiveMountEffects(
        root,
        fiber,
        lanes,
        transitions,
        endTime,
      );
      break;
    case HostRoot: {
      const outerDuration = pushNestedEffectDurations();
      const outerInHydratedSubtree = enterHydrationBoundary(fiber, endTime);
      recursivelyTraversePassiveMountEffects(
        root,
        fiber,
        lanes,
        transitions,
        endTime,
      );
      inHydratedSubtree = outerInHydratedSubtree;

      if (eligible && supportsMutation && rootViewTransitionNameCanceled) {
        restoreRootViewTransitionName(root.containerInfo);
      }
      if (flags & Passive) {
        // The cache of the initial mount was retained when the root was created.
        commitCachePassiveMountEffect(fiber);

        if (enableTransitionTracing) {
          const incompleteTransitions = (fiber.stateNode as FiberRoot)
            .incompleteTransitions;
          if (transitions !== null) {
            transitions.forEach(transition => {
              addTransitionStartCallbackToPendingTransition(transition);
            });
            clearTransitionsForLanes(root, lanes);
          }
          incompleteTransitions.forEach((marker, transition) => {
            const pendingBoundaries = marker.pendingBoundaries;
            if (pendingBoundaries === null || pendingBoundaries.size === 0) {
              if (marker.aborts === null) {
                addTransitionCompleteCallbackToPendingTransition(transition);
              }
              incompleteTransitions.delete(transition);
            }
          });
          clearTransitionsForLanes(root, lanes);
        }
      }
      if (enableProfilerTimer && enableProfilerCommitHooks) {
        root.passiveEffectDuration += popNestedEffectDurations(outerDuration);
      }
      break;
    }
    case Profiler:
      // Passive is scheduled only on a Profiler with work below it.
      if (flags & Passive) {
        const outerDuration = pushNestedEffectDurations();
        recursivelyTraversePassiveMountEffects(
          root,
          fiber,
          lanes,
          transitions,
          endTime,
        );
        const profiler = fiber.stateNode;
        if (enableProfilerTimer && enableProfilerCommitHooks) {
          profiler.passiveEffectDuration +=
            bubbleNestedEffectDurations(outerDuration);
        }
        // commitStartTime is still that of this commit: it is reset when the next one starts.
        commitProfilerPostCommit(
          fiber,
          prev,
          commitStartTime,
          profiler.passiveEffectDuration,
        );
      } else {
        recursivelyTraversePassiveMountEffects(
          root,
          fiber,
          lanes,
          transitions,
          endTime,
        );
      }
      break;
    case ActivityComponent:
    case SuspenseComponent: {
      const outerInHydratedSubtree = enterHydrationBoundary(fiber, endTime);
      recursivelyTraversePassiveMountEffects(
        root,
        fiber,
        lanes,
        transitions,
        endTime,
      );
      inHydratedSubtree = outerInHydratedSubtree;
      break;
    }
    case LegacyHiddenComponent:
      if (enableLegacyHidden) {
        recursivelyTraversePassiveMountEffects(
          root,
          fiber,
          lanes,
          transitions,
          endTime,
        );
        if (flags & Passive) {
          commitOffscreenPassiveMountEffects(prev, fiber, fiber.stateNode);
        }
      }
      break;
    case OffscreenComponent: {
      const instance: OffscreenInstance = fiber.stateNode;
      const isHidden = fiber.memoizedState !== null;
      if (
        eligible &&
        prev !== null &&
        (prev.memoizedState !== null) !== isHidden
      ) {
        // Visibility changed, so the content may have exited or entered.
        restoreEnterOrExitViewTransitions(isHidden ? prev : fiber);
      }
      if (instance._visibility & OffscreenPassiveEffectsConnected) {
        recursivelyTraversePassiveMountEffects(
          root,
          fiber,
          lanes,
          transitions,
          endTime,
        );
      } else if (isHidden) {
        // Hidden with disconnected effects (also on the initial render): they stay
        // disconnected. Only the effects that have to fire in every commit do, such as the
        // reference counts of caches.
        recursivelyTraverseAtomicPassiveEffects(
          root,
          fiber,
          lanes,
          transitions,
          endTime,
        );
      } else {
        // Visible with disconnected effects (also on the initial render): connect them, and
        // fire the effects of trees that mounted in this commit.
        instance._visibility |= OffscreenPassiveEffectsConnected;
        recursivelyTraverseReconnectPassiveEffects(
          root,
          fiber,
          lanes,
          transitions,
          (fiber.subtreeFlags & PassiveMask) !== NoFlags ||
            renderedWithProfiling(fiber),
          endTime,
        );
        if (isProfiling(fiber) && !inHydratedSubtree) {
          const startTime = fiber.actualStartTime as any as number;
          if (startTime >= 0 && endTime - startTime > 0.05) {
            logComponentReappeared(fiber, startTime, endTime);
          }
          if (
            componentEffectStartTime >= 0 &&
            componentEffectEndTime >= 0 &&
            effectsTookLong()
          ) {
            logComponentReappeared(
              fiber,
              componentEffectStartTime,
              componentEffectEndTime,
            );
          }
        }
      }
      if (flags & Passive) {
        commitOffscreenPassiveMountEffects(prev, fiber, instance);
      }
      break;
    }
    case CacheComponent:
      recursivelyTraversePassiveMountEffects(
        root,
        fiber,
        lanes,
        transitions,
        endTime,
      );
      if (flags & Passive) {
        commitCachePassiveMountEffect(fiber);
      }
      break;
    case ViewTransitionComponent:
      if (enableViewTransition) {
        if (eligible && prev !== null) {
          // A mutation below may have named this boundary for a cross-fade.
          restoreUpdateViewTransition(prev, fiber);
        }
        recursivelyTraversePassiveMountEffects(
          root,
          fiber,
          lanes,
          transitions,
          endTime,
        );
        break;
      }
    // Fallthrough
    case TracingMarkerComponent:
      if (enableTransitionTracing) {
        recursivelyTraversePassiveMountEffects(
          root,
          fiber,
          lanes,
          transitions,
          endTime,
        );
        if (flags & Passive) {
          commitTracingMarkerPassiveMountEffect(fiber);
        }
        break;
      }
    // Fallthrough
    default:
      recursivelyTraversePassiveMountEffects(
        root,
        fiber,
        lanes,
        transitions,
        endTime,
      );
  }

  if (isProfiling(fiber)) {
    const isMount = !inHydratedSubtree && isInsertion;
    if (isMount) {
      // The mount as it rendered.
      const startTime = fiber.actualStartTime as any as number;
      if (startTime >= 0 && endTime - startTime > 0.05) {
        logComponentMount(fiber, startTime, endTime);
      }
    }
    if (componentEffectStartTime >= 0 && componentEffectEndTime >= 0) {
      if (componentEffectSpawnedUpdate || componentEffectDuration > 0.05) {
        logComponentEffect(
          fiber,
          componentEffectStartTime,
          componentEffectEndTime,
          componentEffectDuration,
          componentEffectErrors,
        );
      }
      if (isMount && effectsTookLong()) {
        logComponentMount(
          fiber,
          componentEffectStartTime,
          componentEffectEndTime,
        );
      }
    }
  }

  popEffectTimers();
  popDeepEquality(outerDeepEquality);
}

// Visits reused fibers as well as newly finished ones; non-static flags are meaningful only
// for the latter, which `includeWorkInProgressEffects` says they may be.
function recursivelyTraverseReconnectPassiveEffects(
  root: FiberRoot,
  parent: Fiber,
  lanes: Lanes,
  transitions: Array<Transition> | null,
  includeWorkInProgressEffects: boolean,
  endTime: number,
): void {
  const childIncludesWorkInProgressEffects =
    includeWorkInProgressEffects &&
    ((parent.subtreeFlags & PassiveMask) !== NoFlags ||
      renderedWithProfiling(parent));
  for (let child = parent.child; child !== null; child = child.sibling) {
    reconnectPassiveEffects(
      root,
      child,
      lanes,
      transitions,
      childIncludesWorkInProgressEffects,
      renderEndTimeOf(child, endTime),
    );
  }
}

// Mounts the passive effects of a tree that becomes visible, or whose effects are toggled
// inside a hidden tree. It is never a HostRoot.
export function reconnectPassiveEffects(
  finishedRoot: FiberRoot,
  finishedWork: Fiber,
  committedLanes: Lanes,
  committedTransitions: Array<Transition> | null,
  includeWorkInProgressEffects: boolean,
  endTime: number, // Profiling-only. The start time of the next Fiber or root completion.
) {
  const root = finishedRoot;
  const fiber = finishedWork;
  pushEffectTimers();
  const outerDeepEquality = pushDeepEquality();

  if (includeWorkInProgressEffects) {
    logRenderIfTracked(fiber, endTime, committedLanes);
  }

  const hasPassive =
    includeWorkInProgressEffects && (fiber.flags & Passive) !== NoFlags;
  let visitsChildren = true;
  switch (fiber.tag) {
    case LegacyHiddenComponent:
      visitsChildren = enableLegacyHidden;
      break;
    case OffscreenComponent: {
      const instance: OffscreenInstance = fiber.stateNode;
      if (fiber.memoizedState === null) {
        // Inside a reconnecting tree every effect fires, connected or not.
        instance._visibility |= OffscreenPassiveEffectsConnected;
      } else if (!(instance._visibility & OffscreenPassiveEffectsConnected)) {
        visitsChildren = false;
        recursivelyTraverseAtomicPassiveEffects(
          root,
          fiber,
          committedLanes,
          committedTransitions,
          endTime,
        );
      }
      break;
    }
  }
  if (visitsChildren) {
    recursivelyTraverseReconnectPassiveEffects(
      root,
      fiber,
      committedLanes,
      committedTransitions,
      includeWorkInProgressEffects,
      endTime,
    );
  }
  switch (fiber.tag) {
    case FunctionComponent:
    case ForwardRef:
    case SimpleMemoComponent:
      commitHookPassiveMountEffects(fiber, HookPassive);
      break;
    case LegacyHiddenComponent:
      if (!enableLegacyHidden) {
        break;
      }
    // Fallthrough
    case OffscreenComponent:
      if (hasPassive) {
        commitOffscreenPassiveMountEffects(
          fiber.alternate,
          fiber,
          fiber.stateNode,
        );
      }
      break;
    case CacheComponent:
      if (hasPassive) {
        commitCachePassiveMountEffect(fiber);
      }
      break;
    case TracingMarkerComponent:
      if (enableTransitionTracing && hasPassive) {
        commitTracingMarkerPassiveMountEffect(fiber);
      }
      break;
  }

  logTimedEffects(fiber, false);
  popEffectTimers();
  popDeepEquality(outerDeepEquality);
}

// For a hidden tree whose passive effects are disconnected: only what has to happen in every
// commit, even while prerendering, which is retaining and releasing caches.
function recursivelyTraverseAtomicPassiveEffects(
  root: FiberRoot,
  parent: Fiber,
  lanes: Lanes,
  transitions: Array<Transition> | null,
  endTime: number,
): void {
  if (parent.subtreeFlags & PassiveMask || renderedWithProfiling(parent)) {
    for (let child = parent.child; child !== null; child = child.sibling) {
      commitAtomicPassiveEffects(
        root,
        child,
        lanes,
        transitions,
        renderEndTimeOf(child, endTime),
      );
    }
  }
}

function commitAtomicPassiveEffects(
  root: FiberRoot,
  fiber: Fiber,
  lanes: Lanes,
  transitions: Array<Transition> | null,
  endTime: number,
): void {
  const outerDeepEquality = pushDeepEquality();

  // A hidden tree renders too.
  logRenderIfTracked(fiber, endTime, lanes);

  recursivelyTraverseAtomicPassiveEffects(
    root,
    fiber,
    lanes,
    transitions,
    endTime,
  );
  if (fiber.flags & Passive) {
    if (fiber.tag === OffscreenComponent) {
      commitOffscreenPassiveMountEffects(
        fiber.alternate,
        fiber,
        fiber.stateNode,
      );
    } else if (fiber.tag === CacheComponent) {
      commitCachePassiveMountEffect(fiber);
    }
  }

  popDeepEquality(outerDeepEquality);
}

export function commitPassiveUnmountEffects(finishedWork: Fiber): void {
  resetComponentEffectTimers();
  commitPassiveUnmountOnFiber(finishedWork);
}

// Which host components the commit may have to wait for. In a new tree, or one that was
// visible already, those marked ShouldSuspendCommit: the rest did not change. In a tree that
// is being revealed, all that MaySuspendCommit, since nothing of it was shown before. Named
// ViewTransitions share both bits, so that they are visited to find appearing pairs.
let suspenseyCommitFlag: Flags = ShouldSuspendCommit;

export function accumulateSuspenseyCommit(
  finishedWork: Fiber,
  committedLanes: Lanes,
  suspendedState: SuspendedState,
): void {
  resetAppearingViewTransitions();
  accumulateSuspenseyCommitOnFiber(
    finishedWork,
    committedLanes,
    suspendedState,
  );
}

function recursivelyAccumulateSuspenseyCommit(
  parent: Fiber,
  lanes: Lanes,
  suspendedState: SuspendedState,
): void {
  if (parent.subtreeFlags & suspenseyCommitFlag) {
    for (let child = parent.child; child !== null; child = child.sibling) {
      accumulateSuspenseyCommitOnFiber(child, lanes, suspendedState);
    }
  }
}

function accumulateSuspenseyCommitOnFiber(
  fiber: Fiber,
  lanes: Lanes,
  suspendedState: SuspendedState,
): void {
  const tag = fiber.tag;
  if (tag === OffscreenComponent) {
    // Nothing in a hidden tree holds up the commit.
    if (fiber.memoizedState === null) {
      const outerFlag = suspenseyCommitFlag;
      const prev = fiber.alternate;
      if (prev !== null && prev.memoizedState !== null) {
        suspenseyCommitFlag = MaySuspendCommit;
      }
      recursivelyAccumulateSuspenseyCommit(fiber, lanes, suspendedState);
      suspenseyCommitFlag = outerFlag;
    }
    return;
  }
  if (supportsResources && (tag === HostRoot || tag === HostPortal)) {
    const outerHoistableRoot = currentHoistableRoot;
    currentHoistableRoot = getHoistableRoot(fiber.stateNode.containerInfo);
    recursivelyAccumulateSuspenseyCommit(fiber, lanes, suspendedState);
    currentHoistableRoot = outerHoistableRoot;
    return;
  }
  if (
    enableViewTransition &&
    tag === ViewTransitionComponent &&
    (fiber.flags & suspenseyCommitFlag) !== NoFlags
  ) {
    const name = (fiber.memoizedProps as ViewTransitionProps).name;
    if (name != null && name !== 'auto') {
      // A named boundary that mounts or reappears: a deletion may pair with it.
      const state: ViewTransitionState = fiber.stateNode;
      // In case an earlier commit left a pair behind.
      state.paired = null;
      trackAppearingViewTransition(name, state);
    }
  }
  recursivelyAccumulateSuspenseyCommit(fiber, lanes, suspendedState);
  if (
    (tag === HostHoistable || tag === HostComponent) &&
    fiber.flags & suspenseyCommitFlag
  ) {
    const type = fiber.type;
    const props = fiber.memoizedProps;
    if (tag === HostHoistable && fiber.memoizedState !== null) {
      suspendResource(
        suspendedState,
        // Set by the HostRoot above.
        currentHoistableRoot as any,
        fiber.memoizedState,
        props,
      );
    } else if (
      includesOnlySuspenseyCommitEligibleLanes(lanes) ||
      maySuspendCommitInSyncRender(type, props)
    ) {
      suspendInstance(suspendedState, fiber.stateNode, type, props);
    }
  }
}

// A deleted fiber is still among the children of the parent's alternate, where a live
// sibling's alternate leads to it. Alternates of live fibers cannot be cut, but the child
// list of the previous parent can.
function detachAlternateSiblings(parent: Fiber): void {
  const previousParent = parent.alternate;
  if (previousParent !== null) {
    let child = previousParent.child;
    previousParent.child = null;
    while (child !== null) {
      const next = child.sibling;
      child.sibling = null;
      child = next;
    }
  }
}

// The passive effects of the trees deleted from `parent` unmount before any effect below it.
function commitPassiveUnmountEffectsOfDeletions(parent: Fiber): void {
  if ((parent.flags & ChildDeletion) === NoFlags) {
    return;
  }
  const deletions = parent.deletions;
  if (deletions !== null) {
    for (let i = 0; i < deletions.length; i++) {
      const deleted = deletions[i];
      const outerEffectStart = pushComponentEffectStart();
      commitPassiveUnmountEffectsInsideOfDeletedTree(deleted, parent);
      if (hasTimedEffects(deleted) && effectsTookLong()) {
        logComponentUnmount(
          deleted,
          componentEffectStartTime,
          componentEffectEndTime,
        );
      }
      popComponentEffectStart(outerEffectStart);
    }
  }
  detachAlternateSiblings(parent);
}

function recursivelyTraversePassiveUnmountEffects(parent: Fiber): void {
  commitPassiveUnmountEffectsOfDeletions(parent);
  if (parent.subtreeFlags & PassiveMask) {
    for (let child = parent.child; child !== null; child = child.sibling) {
      commitPassiveUnmountOnFiber(child);
    }
  }
}

function commitPassiveUnmountOnFiber(fiber: Fiber): void {
  pushEffectTimers();
  switch (fiber.tag) {
    case FunctionComponent:
    case ForwardRef:
    case SimpleMemoComponent:
      recursivelyTraversePassiveUnmountEffects(fiber);
      if (fiber.flags & Passive) {
        commitHookPassiveUnmountEffects(
          fiber,
          fiber.return,
          HookPassive | HookHasEffect,
        );
      }
      break;
    case HostRoot: {
      const outerDuration = pushNestedEffectDurations();
      recursivelyTraversePassiveUnmountEffects(fiber);
      if (enableProfilerTimer && enableProfilerCommitHooks) {
        (fiber.stateNode as FiberRoot).passiveEffectDuration +=
          popNestedEffectDurations(outerDuration);
      }
      break;
    }
    case Profiler: {
      const outerDuration = pushNestedEffectDurations();
      recursivelyTraversePassiveUnmountEffects(fiber);
      if (enableProfilerTimer && enableProfilerCommitHooks) {
        fiber.stateNode.passiveEffectDuration +=
          bubbleNestedEffectDurations(outerDuration);
      }
      break;
    }
    case OffscreenComponent: {
      const instance: OffscreenInstance = fiber.stateNode;
      const parent = fiber.return;
      if (
        fiber.memoizedState !== null &&
        instance._visibility & OffscreenPassiveEffectsConnected &&
        // The effects of a tree that only suspended stay connected.
        (parent === null || parent.tag !== SuspenseComponent)
      ) {
        instance._visibility &= ~OffscreenPassiveEffectsConnected;
        recursivelyTraverseDisconnectPassiveEffects(fiber);
        if (hasTimedEffects(fiber) && effectsTookLong()) {
          logComponentDisappeared(
            fiber,
            componentEffectStartTime,
            componentEffectEndTime,
          );
        }
      } else {
        recursivelyTraversePassiveUnmountEffects(fiber);
      }
      break;
    }
    default:
      recursivelyTraversePassiveUnmountEffects(fiber);
  }
  logTimedEffects(fiber, false);
  popEffectTimers();
}

function recursivelyTraverseDisconnectPassiveEffects(parent: Fiber): void {
  commitPassiveUnmountEffectsOfDeletions(parent);
  for (let child = parent.child; child !== null; child = child.sibling) {
    disconnectPassiveEffect(child);
  }
}

// Unmounts every passive effect of a tree that is hidden, parents before children as in a
// deletion.
export function disconnectPassiveEffect(finishedWork: Fiber): void {
  const fiber = finishedWork;
  pushEffectTimers();
  let isConnected = true;
  switch (fiber.tag) {
    case FunctionComponent:
    case ForwardRef:
    case SimpleMemoComponent:
      commitHookPassiveUnmountEffects(fiber, fiber.return, HookPassive);
      break;
    case OffscreenComponent: {
      const instance: OffscreenInstance = fiber.stateNode;
      isConnected =
        (instance._visibility & OffscreenPassiveEffectsConnected) !== 0;
      instance._visibility &= ~OffscreenPassiveEffectsConnected;
      break;
    }
  }
  if (isConnected) {
    recursivelyTraverseDisconnectPassiveEffects(fiber);
  }
  logTimedEffects(fiber, false);
  popEffectTimers();
}

// Unmounts the passive effects of a deleted tree, parents first, and clears each fiber once
// its subtree is done. That is more than detaching the tree's root would need.
function commitPassiveUnmountEffectsInsideOfDeletedTree(
  fiber: Fiber,
  nearestMountedAncestor: Fiber | null,
): void {
  commitPassiveUnmountInsideDeletedTreeOnFiber(fiber, nearestMountedAncestor);
  let child = fiber.child;
  while (child !== null) {
    // Read first: the child's fields are cleared when it is done.
    const next = child.sibling;
    child.return = fiber;
    commitPassiveUnmountEffectsInsideOfDeletedTree(
      child,
      nearestMountedAncestor,
    );
    child = next;
  }
  detachFiberAfterEffects(fiber);
}

function commitPassiveUnmountInsideDeletedTreeOnFiber(
  current: Fiber,
  nearestMountedAncestor: Fiber | null,
): void {
  pushEffectTimers();
  switch (current.tag) {
    case FunctionComponent:
    case ForwardRef:
    case SimpleMemoComponent:
      commitHookPassiveUnmountEffects(
        current,
        nearestMountedAncestor,
        HookPassive,
      );
      break;
    // A deleted HostRoot runs no passive unmount effects, so its cache is never released.
    case LegacyHiddenComponent:
    case OffscreenComponent: {
      const cache = cachePoolOf(current);
      if (cache != null) {
        retainCache(cache);
      }
      break;
    }
    case SuspenseComponent:
      if (enableTransitionTracing) {
        const offscreenFiber: Fiber = current.child as any;
        const instance: OffscreenInstance = offscreenFiber.stateNode;
        const transitions = instance._transitions;
        if (
          transitions !== null &&
          (current.memoizedState === null ||
            current.memoizedState.dehydrated === null)
        ) {
          abortTransitionsOfDeletedFiber(
            offscreenFiber,
            nearestMountedAncestor,
            {reason: 'suspense', name: current.memoizedProps.name || null},
            transitions,
            instance,
          );
        }
      }
      break;
    case CacheComponent:
      releaseCache(current.memoizedState.cache);
      break;
    case TracingMarkerComponent:
      if (enableTransitionTracing) {
        const transitions = (current.stateNode as TracingMarkerInstance)
          .transitions;
        if (transitions !== null) {
          abortTransitionsOfDeletedFiber(
            current,
            nearestMountedAncestor,
            {reason: 'marker', name: current.memoizedProps.name},
            transitions,
            null,
          );
        }
      }
      break;
  }
  logTimedEffects(current, false);
  popEffectTimers();
}

// Aborts the markers above a deleted boundary or marker: first the deleted ones, then the
// ones that stay mounted.
function abortTransitionsOfDeletedFiber(
  deletedFiber: Fiber,
  nearestMountedAncestor: Fiber | null,
  abort: TransitionAbort,
  transitions: Set<Transition>,
  deletedOffscreenInstance: OffscreenInstance | null,
): void {
  abortParentMarkerTransitionsForDeletedFiber(
    deletedFiber,
    abort,
    transitions,
    deletedOffscreenInstance,
    true,
  );
  if (nearestMountedAncestor !== null) {
    abortParentMarkerTransitionsForDeletedFiber(
      nearestMountedAncestor,
      abort,
      transitions,
      deletedOffscreenInstance,
      false,
    );
  }
}
