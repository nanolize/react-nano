/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {RootState} from './ReactFiberRoot';
import type {Lanes, Lane} from './ReactFiberLane';
import type {
  Instance,
  TextInstance,
  Type,
  Props,
  Container,
  ChildSet,
  Resource,
} from './ReactFiberConfig';
import type {
  SuspenseState,
  SuspenseListRenderState,
  RetryQueue,
} from './ReactFiberSuspenseComponent';
import type {OffscreenQueue} from './ReactFiberOffscreenComponent';
import type {Cache} from './ReactFiberCacheComponent';
import type {Flags} from './ReactFiberFlags';

import {
  enableLegacyHidden,
  enableSuspenseCallback,
  enableScopeAPI,
  enableProfilerTimer,
  enableTransitionTracing,
  passChildrenWhenCloningPersistedNodes,
  enableViewTransition,
  enableViewTransitionParentEnterExit,
  enableSuspenseyImages,
} from 'shared/ReactFeatureFlags';
import {now} from './Scheduler';
import {
  FunctionComponent,
  ClassComponent,
  HostRoot,
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
  HostPortal,
  ContextProvider,
  ContextConsumer,
  ForwardRef,
  Fragment,
  Mode,
  Profiler,
  SuspenseComponent,
  SuspenseListComponent,
  MemoComponent,
  SimpleMemoComponent,
  LazyComponent,
  ScopeComponent,
  OffscreenComponent,
  LegacyHiddenComponent,
  CacheComponent,
  TracingMarkerComponent,
  ViewTransitionComponent,
  ActivityComponent,
} from './ReactWorkTags';
import {NoMode, ProfileMode, SuspenseyImagesMode} from './ReactTypeOfMode';
import {
  Placement,
  Update,
  Visibility,
  NoFlags,
  DidCapture,
  Snapshot,
  ChildDeletion,
  StaticMask,
  Passive,
  ForceClientRender,
  MaySuspendCommit,
  ScheduleRetry,
  ShouldSuspendCommit,
  Cloned,
  ViewTransitionStatic,
  ViewTransitionStaticParent,
  Hydrate,
  PortalStatic,
} from './ReactFiberFlags';
import {
  createInstance,
  createTextInstance,
  resolveSingletonInstance,
  appendInitialChild,
  finalizeInitialChildren,
  finalizeHydratedChildren,
  supportsMutation,
  supportsPersistence,
  supportsResources,
  supportsSingletons,
  cloneInstance,
  cloneHiddenInstance,
  cloneHiddenTextInstance,
  createContainerChildSet,
  appendChildToContainerChildSet,
  finalizeContainerChildren,
  preparePortalMount,
  prepareScopeUpdate,
  maySuspendCommit,
  maySuspendCommitOnUpdate,
  maySuspendCommitInSyncRender,
  mayResourceSuspendCommit,
  preloadInstance,
  preloadResource,
} from './ReactFiberConfig';
import {
  getRootHostContainer,
  popHostContext,
  getHostContext,
  popHostContainer,
} from './ReactFiberHostContext';
import {
  suspenseStackCursor,
  popSuspenseListContext,
  popSuspenseHandler,
  pushSuspenseListContext,
  pushSuspenseListCatch,
  setShallowSuspenseListContext,
  ForceSuspenseFallback,
  setDefaultShallowSuspenseListContext,
} from './ReactFiberSuspenseContext';
import {popHiddenContext} from './ReactFiberHiddenContext';
import {findFirstSuspended} from './ReactFiberSuspenseComponent';
import {
  isContextProvider as isLegacyContextProvider,
  popContext as popLegacyContext,
  popTopLevelContextObject as popTopLevelLegacyContextObject,
} from './ReactFiberLegacyContext';
import {popProvider} from './ReactFiberNewContext';
import {
  prepareToHydrateHostInstance,
  prepareToHydrateHostTextInstance,
  prepareToHydrateHostActivityInstance,
  prepareToHydrateHostSuspenseInstance,
  popHydrationState,
  resetHydrationState,
  getIsHydrating,
  upgradeHydrationErrorsToRecoverable,
  emitPendingHydrationWarnings,
} from './ReactFiberHydrationContext';
import {
  renderHasNotSuspendedYet,
  getRenderTargetTime,
  getWorkInProgressTransitions,
  shouldRemainOnPreviousScreen,
  markSpawnedRetryLane,
} from './ReactFiberWorkLoop';
import {
  OffscreenLane,
  SomeRetryLane,
  NoLanes,
  includesSomeLane,
  mergeLanes,
  claimNextRetryLane,
  includesOnlySuspenseyCommitEligibleLanes,
} from './ReactFiberLane';
import {resetChildFibers} from './ReactChildFiber';
import {createScopeInstance} from './ReactFiberScope';
import {transferActualDuration} from './ReactProfilerTimer';
import {popCacheProvider} from './ReactFiberCacheComponent';
import {popTreeContext, pushTreeFork} from './ReactFiberTreeContext';
import {popRootTransition, popTransition} from './ReactFiberTransition';
import {
  popMarkerInstance,
  popRootMarkerInstance,
} from './ReactFiberTracingMarkerComponent';
import {suspendCommit} from './ReactFiberThenable';

function markUpdate(fiber: Fiber): void {
  fiber.flags |= Update;
}

// Persistent renderers: this fiber got a new instance, so its ancestors need new ones too.
function markCloned(fiber: Fiber): void {
  if (supportsPersistence) {
    fiber.flags |= Cloned;
  }
}

const NEEDS_CLONE = Cloned | Visibility | Placement | ChildDeletion;

// Persistent renderers: whether the host children below `fiber` changed.
function childrenChanged(current: null | Fiber, fiber: Fiber): boolean {
  if (current !== null && current.child === fiber.child) {
    return false;
  }
  if ((fiber.flags & ChildDeletion) !== NoFlags) {
    return true;
  }
  for (let child = fiber.child; child !== null; child = child.sibling) {
    if (((child.flags | child.subtreeFlags) & NEEDS_CLONE) !== NoFlags) {
      return true;
    }
  }
  return false;
}

// Hands the nearest host instances below `parent` to `append`, in document order. Portals (and
// singletons of a mutating renderer) place themselves. With `persistent`, instances in a hidden
// Offscreen are handed over as hidden clones; returns whether there was such an Offscreen.
function forEachHostChild(
  parent: Fiber,
  persistent: boolean,
  hidden: boolean,
  append: (Instance | TextInstance) => void,
): boolean {
  let foundHiddenOffscreen = false;
  let node = parent.child;
  while (node !== null) {
    const tag = node.tag;
    if (tag === HostComponent || tag === HostText) {
      let instance = node.stateNode;
      if (hidden) {
        instance =
          tag === HostComponent
            ? cloneHiddenInstance(instance, node.type, node.memoizedProps)
            : cloneHiddenTextInstance(instance, node.memoizedProps);
      }
      append(instance);
    } else if (
      tag === HostPortal ||
      (!persistent && supportsSingletons && tag === HostSingleton)
    ) {
      // Not part of this parent's children.
    } else if (
      persistent &&
      tag === OffscreenComponent &&
      node.memoizedState !== null
    ) {
      if (node.child !== null) {
        node.child.return = node;
      }
      forEachHostChild(node, true, true, append);
      foundHiddenOffscreen = true;
    } else if (node.child !== null) {
      node.child.return = node;
      node = node.child;
      continue;
    }
    while (node.sibling === null) {
      if (node.return === null || node.return === parent) {
        return foundHiddenOffscreen;
      }
      node = node.return;
    }
    node.sibling.return = node.return;
    node = node.sibling;
  }
  return foundHiddenOffscreen;
}

function appendAllChildren(parent: Instance, fiber: Fiber): void {
  if (supportsMutation || supportsPersistence) {
    forEachHostChild(fiber, !supportsMutation, false, child =>
      appendInitialChild(parent, child),
    );
  }
}

function appendAllChildrenToContainer(
  childSet: ChildSet,
  fiber: Fiber,
): boolean {
  return (
    supportsPersistence &&
    forEachHostChild(fiber, true, false, child =>
      appendChildToContainerChildSet(childSet, child),
    )
  );
}

function updateHostContainer(current: null | Fiber, fiber: Fiber): void {
  if (supportsPersistence && childrenChanged(current, fiber)) {
    const portalOrRoot: {
      containerInfo: Container,
      pendingChildren: ChildSet,
      ...
    } = fiber.stateNode;
    const childSet = createContainerChildSet();
    appendAllChildrenToContainer(childSet, fiber);
    portalOrRoot.pendingChildren = childSet;
    // The commit swaps the container's children.
    markUpdate(fiber);
    finalizeContainerChildren(portalOrRoot.containerInfo, childSet);
  }
}

function updateHostComponent(
  current: Fiber,
  fiber: Fiber,
  type: Type,
  newProps: Props,
): void {
  const oldProps = current.memoizedProps;
  if (supportsMutation) {
    // Children that change are placed by their own effects.
    if (oldProps !== newProps) {
      markUpdate(fiber);
    }
    return;
  }
  if (!supportsPersistence) {
    return;
  }
  const oldInstance = current.stateNode;
  const withNewChildren = childrenChanged(current, fiber);
  if (!withNewChildren && oldProps === newProps) {
    fiber.stateNode = oldInstance;
    return;
  }
  const hostContext = getHostContext();

  let childSet = null;
  let hasHiddenOffscreen = false;
  if (withNewChildren && passChildrenWhenCloningPersistedNodes) {
    markCloned(fiber);
    childSet = createContainerChildSet();
    hasHiddenOffscreen = appendAllChildrenToContainer(childSet, fiber);
  }
  // Hidden children are clones that have to be appended one by one, not passed as a set.
  const newInstance = cloneInstance(
    oldInstance,
    type,
    oldProps,
    newProps,
    !withNewChildren,
    hasHiddenOffscreen ? undefined : childSet,
  );
  if (newInstance === oldInstance) {
    fiber.stateNode = oldInstance;
    return;
  }
  markCloned(fiber);
  if (finalizeInitialChildren(newInstance, type, newProps, hostContext)) {
    markUpdate(fiber);
  }
  fiber.stateNode = newInstance;
  if (
    withNewChildren &&
    (!passChildrenWhenCloningPersistedNodes || hasHiddenOffscreen)
  ) {
    appendAllChildren(newInstance, fiber);
  }
}

// Not ready: the commit suspends later (ShouldSuspendCommit) when the previous screen can stay,
// otherwise the render suspends here.
function suspendCommitUnlessReady(fiber: Fiber, isReady: boolean): void {
  if (!isReady) {
    if (shouldRemainOnPreviousScreen()) {
      fiber.flags |= ShouldSuspendCommit;
    } else {
      suspendCommit();
    }
  }
}

function preloadInstanceAndSuspendIfNeeded(
  fiber: Fiber,
  type: Type,
  oldProps: null | Props,
  newProps: Props,
  renderLanes: Lanes,
): void {
  const maySuspend =
    (enableSuspenseyImages ||
      (fiber.mode & SuspenseyImagesMode) !== NoMode) &&
    (oldProps === null
      ? maySuspendCommit(type, newProps)
      : maySuspendCommitOnUpdate(type, oldProps, newProps));
  if (!maySuspend) {
    fiber.flags &= ~MaySuspendCommit;
    return;
  }
  fiber.flags |= MaySuspendCommit;
  if (
    includesOnlySuspenseyCommitEligibleLanes(renderLanes) ||
    maySuspendCommitInSyncRender(type, newProps)
  ) {
    if (preloadInstance(fiber.stateNode, type, newProps)) {
      // Loaded already, but the commit may still wait to coordinate with other instances.
      fiber.flags |= ShouldSuspendCommit;
    } else {
      suspendCommitUnlessReady(fiber, false);
    }
  }
}

function preloadResourceAndSuspendIfNeeded(
  fiber: Fiber,
  resource: Resource,
): void {
  if (!mayResourceSuspendCommit(resource)) {
    fiber.flags &= ~MaySuspendCommit;
    return;
  }
  fiber.flags |= MaySuspendCommit;
  suspendCommitUnlessReady(fiber, preloadResource(resource));
}

function scheduleRetryEffect(
  fiber: Fiber,
  retryQueue: RetryQueue | null,
): void {
  if (retryQueue !== null) {
    // The commit attaches a retry listener to each wakeable.
    fiber.flags |= Update;
  }
  if (fiber.flags & ScheduleRetry) {
    const retryLane =
      fiber.tag === OffscreenComponent ? OffscreenLane : claimNextRetryLane();
    fiber.lanes = mergeLanes(fiber.lanes, retryLane);
    markSpawnedRetryLane(retryLane);
  }
}

function updateHostText(current: Fiber, fiber: Fiber, newText: string): void {
  const changed = current.memoizedProps !== newText;
  if (supportsMutation) {
    if (changed) {
      markUpdate(fiber);
    }
  } else if (supportsPersistence) {
    if (changed) {
      const rootContainer = getRootHostContainer();
      const hostContext = getHostContext();
      markCloned(fiber);
      fiber.stateNode = createTextInstance(
        newText,
        rootContainer,
        hostContext,
        fiber,
      );
    } else {
      fiber.stateNode = current.stateNode;
    }
  }
}

// Drops the rows of a SuspenseList's tail that have not been inserted yet (never while
// hydrating). In 'collapsed' mode one fallback row stays unless one was rendered already.
function cutOffTailIfNeeded(
  renderState: SuspenseListRenderState,
  hasRenderedATailFallback: boolean,
): void {
  const tailMode = renderState.tailMode;
  if (getIsHydrating() || tailMode === 'visible') {
    return;
  }
  let lastMounted = null;
  for (let row = renderState.tail; row !== null; row = row.sibling) {
    if (row.alternate !== null) {
      lastMounted = row;
    }
  }
  if (lastMounted !== null) {
    lastMounted.sibling = null;
  } else if (
    tailMode === 'collapsed' &&
    !hasRenderedATailFallback &&
    renderState.tail !== null
  ) {
    renderState.tail.sibling = null;
  } else {
    renderState.tail = null;
  }
}

function isOnlyNewMounts(tail: Fiber): boolean {
  for (let row: null | Fiber = tail; row !== null; row = row.sibling) {
    if (row.alternate !== null) {
      return false;
    }
  }
  return true;
}

// Collects childLanes, subtreeFlags and, when profiling, the durations from the children.
// Returns whether the children were reused from current, in which case only static flags bubble
// and no time was spent in them.
function bubbleProperties(fiber: Fiber): boolean {
  const twin = fiber.alternate;
  const didBailout = twin !== null && twin.child === fiber.child;
  const profiling =
    enableProfilerTimer && (fiber.mode & ProfileMode) !== NoMode;
  const bubbling: Flags = didBailout ? StaticMask : ~NoFlags;

  let childLanes: Lanes = NoLanes;
  let subtreeFlags: Flags = NoFlags;
  let actualDuration = profiling ? fiber.actualDuration : 0;
  let treeBaseDuration = profiling
    ? (fiber.selfBaseDuration as any as number)
    : 0;
  for (let child = fiber.child; child !== null; child = child.sibling) {
    childLanes = mergeLanes(
      childLanes,
      mergeLanes(child.lanes, child.childLanes),
    );
    subtreeFlags |= (child.subtreeFlags | child.flags) & bubbling;
    if (profiling) {
      actualDuration += child.actualDuration;
      treeBaseDuration += child.treeBaseDuration;
    } else {
      child.return = fiber;
    }
  }
  if (profiling) {
    if (!didBailout) {
      fiber.actualDuration = actualDuration;
    }
    fiber.treeBaseDuration = treeBaseDuration;
  }
  fiber.subtreeFlags |= subtreeFlags;
  fiber.childLanes = childLanes;
  return didBailout;
}

// A boundary that shows its fallback does not count the primary tree's base duration.
function excludePrimaryTreeBaseDuration(fiber: Fiber): void {
  if (enableProfilerTimer && (fiber.mode & ProfileMode) !== NoMode) {
    const primary = fiber.child;
    if (primary !== null) {
      fiber.treeBaseDuration -= primary.treeBaseDuration as any as number;
    }
  }
}

// For an Activity or Suspense boundary that mounts or was dehydrated. Returns true when
// hydration is over and the boundary completes like any other; false when it stays dehydrated
// or was only scheduled to be hydrated, having bubbled already.
function completeDehydratedBoundary(
  current: Fiber | null,
  fiber: Fiber,
  isDehydrated: boolean,
  prepareToHydrate: Fiber => void,
): boolean {
  const wasHydrated = popHydrationState(fiber);
  if (!isDehydrated) {
    // Errors are attached to the boundary as late as possible, so they come after earlier ones.
    const hydrationErrors = upgradeHydrationErrorsToRecoverable();
    if (current !== null && current.memoizedState !== null) {
      current.memoizedState.hydrationErrors = hydrationErrors;
    }
    return true;
  }
  let showsFallback = true;
  if (current === null) {
    if (!wasHydrated) {
      throw new Error(
        'A dehydrated suspense component was completed without a hydrated node. ' +
          'This is probably a bug in React.',
      );
    }
    prepareToHydrate(fiber);
  } else {
    emitPendingHydrationWarnings();
    // Hydration was only scheduled here, or the children suspended: leave the hydration state.
    resetHydrationState();
    if ((fiber.flags & DidCapture) === NoFlags) {
      // Hydrated: the boundary is no longer dehydrated.
      fiber.memoizedState = null;
      showsFallback = false;
    }
    // The commit notifies the host that the boundary hydrated, or retries what suspended.
    fiber.flags |= Update;
  }
  bubbleProperties(fiber);
  if (showsFallback) {
    excludePrimaryTreeBaseDuration(fiber);
  }
  return false;
}

function assertInstanceExists(fiber: Fiber): void {
  if (fiber.stateNode === null) {
    throw new Error(
      'We must have new props for new mounts. This error is likely ' +
        'caused by a bug in React. Please file an issue.',
    );
  }
}

// ViewTransitionStatic says that a ViewTransition has no host element between it and the
// fiber, so a host fiber does not pass it on.
function bubbleHostProperties(fiber: Fiber): void {
  bubbleProperties(fiber);
  if (enableViewTransition) {
    fiber.subtreeFlags &= ~ViewTransitionStatic;
  }
}

function poolOf(fiber: null | Fiber): Cache | null {
  return fiber !== null &&
    fiber.memoizedState !== null &&
    fiber.memoizedState.cachePool !== null
    ? fiber.memoizedState.cachePool.pool
    : null;
}

// Returns a fiber to work on next: the fiber itself to render it again, or a SuspenseList row.
function completeWork(
  current: Fiber | null,
  workInProgress: Fiber,
  renderLanes: Lanes,
): Fiber | null {
  const fiber = workInProgress;
  const newProps = fiber.pendingProps;
  popTreeContext(fiber);
  switch (fiber.tag) {
    case LazyComponent:
    case SimpleMemoComponent:
    case FunctionComponent:
    case ForwardRef:
    case Fragment:
    case Mode:
    case Profiler:
    case ContextConsumer:
    case MemoComponent:
      bubbleProperties(fiber);
      return null;
    case ClassComponent:
      if (isLegacyContextProvider(fiber.type)) {
        popLegacyContext(fiber);
      }
      bubbleProperties(fiber);
      return null;
    case HostRoot: {
      const root = fiber.stateNode as FiberRoot;
      if (enableTransitionTracing && getWorkInProgressTransitions() !== null) {
        fiber.flags |= Passive;
      }
      const cache: Cache = fiber.memoizedState.cache;
      if (cache !== (current !== null ? current.memoizedState.cache : null)) {
        // The passive phase releases the previous cache.
        fiber.flags |= Passive;
      }
      popCacheProvider(fiber, cache);
      if (enableTransitionTracing) {
        popRootMarkerInstance(fiber);
      }
      popRootTransition(fiber, root, renderLanes);
      popHostContainer(fiber);
      popTopLevelLegacyContextObject(fiber);
      if (root.pendingContext) {
        root.context = root.pendingContext;
        root.pendingContext = null;
      }
      if (current === null || current.child === null) {
        if (popHydrationState(fiber)) {
          emitPendingHydrationWarnings();
          // Tells the commit that the container was hydrated.
          markUpdate(fiber);
        } else if (current !== null) {
          const prevState: RootState = current.memoizedState;
          if (
            !prevState.isDehydrated ||
            (fiber.flags & ForceClientRender) !== NoFlags
          ) {
            // Client render into an existing container: the commit clears it first.
            fiber.flags |= Snapshot;
            upgradeHydrationErrorsToRecoverable();
          }
        }
      }
      updateHostContainer(current, fiber);
      bubbleProperties(fiber);
      if (
        enableTransitionTracing &&
        (fiber.subtreeFlags & Visibility) !== NoFlags
      ) {
        fiber.flags |= Passive;
      }
      return null;
    }
    case HostHoistable:
      if (supportsResources) {
        const type = fiber.type;
        const resource: Resource | null = fiber.memoizedState;
        if (
          current !== null &&
          resource &&
          resource === current.memoizedState
        ) {
          bubbleProperties(fiber);
          fiber.flags &= ~MaySuspendCommit;
          return null;
        }
        let oldProps = null;
        if (current === null || resource) {
          markUpdate(fiber);
        } else {
          // A hoistable that is an instance updates like any host component.
          oldProps = current.memoizedProps;
          if (!supportsMutation) {
            updateHostComponent(current, fiber, type, newProps);
          } else if (oldProps !== newProps) {
            markUpdate(fiber);
          }
        }
        bubbleProperties(fiber);
        if (resource) {
          preloadResourceAndSuspendIfNeeded(fiber, resource);
        } else {
          preloadInstanceAndSuspendIfNeeded(
            fiber,
            type,
            oldProps,
            newProps,
            renderLanes,
          );
        }
        return null;
      }
    // Fallthrough
    case HostSingleton:
      if (supportsSingletons) {
        popHostContext(fiber);
        const rootContainer = getRootHostContainer();
        const type = fiber.type;
        if (current !== null && fiber.stateNode != null) {
          if (!supportsMutation) {
            updateHostComponent(current, fiber, type, newProps);
          } else if (current.memoizedProps !== newProps) {
            markUpdate(fiber);
          }
        } else if (!newProps) {
          assertInstanceExists(fiber);
        } else {
          const hostContext = getHostContext();
          if (popHydrationState(fiber)) {
            prepareToHydrateHostInstance(fiber, hostContext);
          } else {
            fiber.stateNode = resolveSingletonInstance(
              type,
              newProps,
              rootContainer,
              hostContext,
              true,
            );
            markUpdate(fiber);
          }
        }
        bubbleHostProperties(fiber);
        return null;
      }
    // Fallthrough
    case HostComponent: {
      popHostContext(fiber);
      const type = fiber.type;
      if (current !== null && fiber.stateNode != null) {
        updateHostComponent(current, fiber, type, newProps);
      } else if (!newProps) {
        assertInstanceExists(fiber);
        bubbleHostProperties(fiber);
        return null;
      } else {
        const hostContext = getHostContext();
        if (popHydrationState(fiber)) {
          prepareToHydrateHostInstance(fiber, hostContext);
          if (
            finalizeHydratedChildren(
              fiber.stateNode,
              type,
              newProps,
              hostContext,
            )
          ) {
            fiber.flags |= Hydrate;
          }
        } else {
          const instance = createInstance(
            type,
            newProps,
            getRootHostContainer(),
            hostContext,
            fiber,
          );
          markCloned(fiber);
          appendAllChildren(instance, fiber);
          fiber.stateNode = instance;
          // True when the instance needs a commit effect, such as autoFocus.
          if (finalizeInitialChildren(instance, type, newProps, hostContext)) {
            markUpdate(fiber);
          }
        }
      }
      bubbleHostProperties(fiber);
      preloadInstanceAndSuspendIfNeeded(
        fiber,
        type,
        current === null ? null : current.memoizedProps,
        newProps,
        renderLanes,
      );
      return null;
    }
    case HostText: {
      if (current && fiber.stateNode != null) {
        updateHostText(current, fiber, newProps);
      } else {
        if (typeof newProps !== 'string') {
          assertInstanceExists(fiber);
        }
        const rootContainer = getRootHostContainer();
        const hostContext = getHostContext();
        if (popHydrationState(fiber)) {
          prepareToHydrateHostTextInstance(fiber);
        } else {
          markCloned(fiber);
          fiber.stateNode = createTextInstance(
            newProps,
            rootContainer,
            hostContext,
            fiber,
          );
        }
      }
      bubbleProperties(fiber);
      return null;
    }
    case ActivityComponent:
      if (current === null || current.memoizedState !== null) {
        const hydrationIsOver = completeDehydratedBoundary(
          current,
          fiber,
          fiber.memoizedState !== null,
          prepareToHydrateHostActivityInstance,
        );
        if (!hydrationIsOver) {
          popSuspenseHandler(fiber);
          // ForceClientRender: nodes were left unhydrated, so render again on the client.
          return fiber.flags & ForceClientRender ? fiber : null;
        }
        if ((fiber.flags & DidCapture) !== NoFlags) {
          // The client render pushes no handler, so it cannot have been captured here.
          throw new Error(
            'Client rendering an Activity suspended it again. This is a bug in React.',
          );
        }
      }
      bubbleProperties(fiber);
      return null;
    case SuspenseComponent: {
      const nextState: null | SuspenseState = fiber.memoizedState;
      if (
        current === null ||
        (current.memoizedState !== null &&
          current.memoizedState.dehydrated !== null)
      ) {
        const hydrationIsOver = completeDehydratedBoundary(
          current,
          fiber,
          nextState !== null && nextState.dehydrated !== null,
          prepareToHydrateHostSuspenseInstance,
        );
        if (!hydrationIsOver) {
          popSuspenseHandler(fiber);
          return fiber.flags & ForceClientRender ? fiber : null;
        }
      }
      popSuspenseHandler(fiber);

      if ((fiber.flags & DidCapture) !== NoFlags) {
        // Suspended: render again with the fallback, without bubbling.
        fiber.lanes = renderLanes;
        if (enableProfilerTimer && (fiber.mode & ProfileMode) !== NoMode) {
          transferActualDuration(fiber);
        }
        return fiber;
      }

      const showsFallback = nextState !== null;
      const showedFallback = current !== null && current.memoizedState !== null;
      const primary: Fiber = fiber.child as any;
      if (showsFallback && poolOf(primary) !== poolOf(primary.alternate)) {
        primary.flags |= Passive;
      }
      if (showsFallback !== showedFallback) {
        if (enableTransitionTracing) {
          primary.flags |= Passive;
        }
        if (showsFallback) {
          // Only hiding is marked: revealing a tree is handled by the Offscreen fiber itself.
          primary.flags |= Visibility;
        }
      }
      scheduleRetryEffect(fiber, fiber.updateQueue as any);
      if (
        enableSuspenseCallback &&
        fiber.updateQueue !== null &&
        fiber.memoizedProps.suspenseCallback != null
      ) {
        fiber.flags |= Update;
      }
      bubbleProperties(fiber);
      if (showsFallback) {
        excludePrimaryTreeBaseDuration(fiber);
      }
      return null;
    }
    case HostPortal:
      popHostContainer(fiber);
      updateHostContainer(current, fiber);
      if (current === null) {
        preparePortalMount(fiber.stateNode.containerInfo);
      }
      fiber.flags |= PortalStatic;
      bubbleProperties(fiber);
      return null;
    case ContextProvider:
      popProvider(fiber.type, fiber);
      bubbleProperties(fiber);
      return null;
    case SuspenseListComponent:
      return completeSuspenseList(current, fiber, renderLanes);
    case ScopeComponent:
      if (enableScopeAPI) {
        if (current === null) {
          fiber.stateNode = createScopeInstance();
          prepareScopeUpdate(fiber.stateNode, fiber);
        }
        if (fiber.ref !== null) {
          // A scope with a ref always has work in the commit.
          markUpdate(fiber);
        }
        bubbleProperties(fiber);
        return null;
      }
      break;
    case OffscreenComponent:
    case LegacyHiddenComponent: {
      popSuspenseHandler(fiber);
      popHiddenContext(fiber);
      const isHidden = fiber.memoizedState !== null;
      // LegacyHidden never toggles the visibility of its children.
      const togglesVisibility =
        !enableLegacyHidden || fiber.tag !== LegacyHiddenComponent;
      if (
        togglesVisibility &&
        (current !== null ? current.memoizedState !== null : false) !== isHidden
      ) {
        fiber.flags |= Visibility;
      }
      // A hidden tree bubbles only in the render that works on the hidden content itself.
      if (!isHidden) {
        bubbleProperties(fiber);
      } else if (
        includesSomeLane(renderLanes, OffscreenLane as Lane) &&
        (fiber.flags & DidCapture) === NoLanes
      ) {
        bubbleProperties(fiber);
        if (togglesVisibility && fiber.subtreeFlags & (Placement | Update)) {
          // What was inserted or updated while hidden has to be hidden as well.
          fiber.flags |= Visibility;
        }
      }
      const queue: OffscreenQueue | null = fiber.updateQueue as any;
      if (queue !== null) {
        scheduleRetryEffect(fiber, queue.retryQueue);
      }
      if (poolOf(fiber) !== poolOf(current)) {
        fiber.flags |= Passive;
      }
      popTransition(fiber, current);
      return null;
    }
    case CacheComponent: {
      const cache: Cache = fiber.memoizedState.cache;
      if (cache !== (current !== null ? current.memoizedState.cache : null)) {
        fiber.flags |= Passive;
      }
      popCacheProvider(fiber, cache);
      bubbleProperties(fiber);
      return null;
    }
    case TracingMarkerComponent:
      if (enableTransitionTracing) {
        if (fiber.stateNode !== null) {
          popMarkerInstance(fiber);
        }
        bubbleProperties(fiber);
      }
      return null;
    case ViewTransitionComponent:
      if (enableViewTransition) {
        fiber.flags |= ViewTransitionStatic;
        if (enableViewTransitionParentEnterExit) {
          if (
            newProps.parentEnter !== undefined ||
            newProps.parentExit !== undefined ||
            newProps.onParentEnter != null ||
            newProps.onParentExit != null ||
            newProps.onGestureParentEnter != null ||
            newProps.onGestureParentExit != null
          ) {
            fiber.flags |= ViewTransitionStaticParent;
          } else {
            fiber.flags &= ~ViewTransitionStaticParent;
          }
        }
        bubbleProperties(fiber);
      }
      return null;
  }

  throw new Error(
    `Unknown unit of work tag (${fiber.tag}). This error is likely caused by a bug in ` +
      'React. Please file an issue.',
  );
}

// Marks the list as suspended and takes over the retry queue of the row that suspended.
function captureSuspendedRow(list: Fiber, suspended: Fiber): void {
  list.flags |= DidCapture;
  const retryQueue: RetryQueue | null = suspended.updateQueue as any;
  list.updateQueue = retryQueue;
  scheduleRetryEffect(list, retryQueue);
}

// The rows of a list with a render state are rendered one at a time: completing the list
// returns the next row of the tail until none is left.
function completeSuspenseList(
  current: Fiber | null,
  fiber: Fiber,
  renderLanes: Lanes,
): Fiber | null {
  popSuspenseListContext(fiber);
  const renderState: null | SuspenseListRenderState = fiber.memoizedState;
  if (renderState === null) {
    bubbleProperties(fiber);
    return null;
  }

  let didSuspendAlready = (fiber.flags & DidCapture) !== NoFlags;
  const renderedTail = renderState.rendering;
  if (renderedTail === null) {
    // The head rows were just rendered.
    if (didSuspendAlready) {
      cutOffTailIfNeeded(renderState, false);
    } else {
      // A row that still shows its fallback from an earlier render does not suspend this one,
      // so unless neither is possible, look for one.
      const cannotBeSuspended =
        renderHasNotSuspendedYet() &&
        (current === null || (current.flags & DidCapture) === NoFlags);
      if (!cannotBeSuspended) {
        for (let row = fiber.child; row !== null; row = row.sibling) {
          const suspended = findFirstSuspended(row);
          if (suspended !== null) {
            captureSuspendedRow(fiber, suspended);
            cutOffTailIfNeeded(renderState, false);
            // Second pass over the children, forcing the fallbacks that the mode asks for.
            fiber.subtreeFlags = NoFlags;
            resetChildFibers(fiber, renderLanes);
            pushSuspenseListContext(
              fiber,
              setShallowSuspenseListContext(
                suspenseStackCursor.current,
                ForceSuspenseFallback,
              ),
            );
            if (getIsHydrating()) {
              pushTreeFork(fiber, renderState.treeForkCount);
            }
            return fiber.child;
          }
        }
      }
      if (renderState.tail !== null && now() > getRenderTargetTime()) {
        // Out of time: show the rest as fallbacks and retry them later.
        fiber.flags |= DidCapture;
        didSuspendAlready = true;
        cutOffTailIfNeeded(renderState, false);
        fiber.lanes = SomeRetryLane;
      }
    }
  } else {
    if (!didSuspendAlready) {
      const suspended = findFirstSuspended(renderedTail);
      if (suspended !== null) {
        didSuspendAlready = true;
        captureSuspendedRow(fiber, suspended);
        cutOffTailIfNeeded(renderState, true);
        if (
          renderState.tail === null &&
          renderState.tailMode !== 'collapsed' &&
          renderState.tailMode !== 'visible' &&
          !renderedTail.alternate &&
          !getIsHydrating()
        ) {
          // The last row is a new fallback in hidden mode: it is left out altogether.
          bubbleProperties(fiber);
          return null;
        }
      } else if (
        // Assumes the next row takes as long as this one did.
        now() * 2 - renderState.renderingStartTime > getRenderTargetTime() &&
        renderLanes !== OffscreenLane
      ) {
        fiber.flags |= DidCapture;
        didSuspendAlready = true;
        cutOffTailIfNeeded(renderState, false);
        fiber.lanes = SomeRetryLane;
      }
    }
    if (renderState.isBackwards) {
      renderedTail.sibling = fiber.child;
      fiber.child = renderedTail;
    } else {
      const lastRow = renderState.last;
      if (lastRow !== null) {
        lastRow.sibling = renderedTail;
      } else {
        fiber.child = renderedTail;
      }
      renderState.last = renderedTail;
    }
  }

  const next = renderState.tail;
  if (next === null) {
    bubbleProperties(fiber);
    return null;
  }
  const onlyNewMounts = isOnlyNewMounts(next);
  renderState.rendering = next;
  renderState.tail = next.sibling;
  renderState.renderingStartTime = now();
  next.sibling = null;

  const outerContext = suspenseStackCursor.current;
  const rowContext = didSuspendAlready
    ? setShallowSuspenseListContext(outerContext, ForceSuspenseFallback)
    : setDefaultShallowSuspenseListContext(outerContext);
  if (
    renderState.tailMode === 'visible' ||
    renderState.tailMode === 'collapsed' ||
    !onlyNewMounts ||
    getIsHydrating()
  ) {
    pushSuspenseListContext(fiber, rowContext);
  } else {
    // Hidden tail of new rows: a row that suspends is dropped instead of suspending the list.
    pushSuspenseListCatch(fiber, rowContext);
  }
  if (getIsHydrating()) {
    pushTreeFork(fiber, renderState.treeForkCount);
  }
  return next;
}

export {completeWork};
