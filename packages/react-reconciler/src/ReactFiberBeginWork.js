/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {
  markComponentRenderStarted,
  markComponentRenderStopped,
  setIsStrictModeForDevtools,
} from './ReactFiberDevToolsHook';
import {
  FunctionComponent,
  ClassComponent,
  HostRoot,
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
  HostPortal,
  ForwardRef,
  Fragment,
  Mode,
  ContextProvider,
  ContextConsumer,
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
  Throw,
  ViewTransitionComponent,
  ActivityComponent,
} from './ReactWorkTags';
import {
  NoFlags,
  PerformedWork,
  Placement,
  PlacementDEV,
  Hydrating,
  Callback,
  ContentReset,
  DidCapture,
  Update,
  Ref,
  RefStatic,
  ChildDeletion,
  ForceUpdateForLegacySuspense,
  StaticMask,
  ShouldCapture,
  ForceClientRender,
  Passive,
  DidDefer,
  ViewTransitionNamedStatic,
  ViewTransitionNamedMount,
  LayoutStatic,
} from './ReactFiberFlags';
import {
  disableLegacyContext,
  disableLegacyContextForFunctionComponents,
  enableProfilerCommitHooks,
  enableProfilerTimer,
  enableScopeAPI,
  enableSchedulingProfiler,
  enableTransitionTracing,
  enableLegacyHidden,
  enableCPUSuspense,
  enableViewTransition,
} from 'shared/ReactFeatureFlags';
import shallowEqual from 'shared/shallowEqual';
import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import getComponentNameFromType from 'shared/getComponentNameFromType';
import ReactStrictModeWarnings from './ReactStrictModeWarnings';
import {
  REACT_LAZY_TYPE,
  REACT_FORWARD_REF_TYPE,
  REACT_MEMO_TYPE,
  REACT_CONTEXT_TYPE,
} from 'shared/ReactSymbols';
import {REACT_RECOVERABLE_DIGEST} from 'shared/ReactRecoverable';
import {setCurrentFiber} from './ReactCurrentFiber';
import {resolveTypeForHotReloading} from './ReactFiberHotReloading';
import {
  mountChildFibers,
  reconcileChildFibers,
  cloneChildFibers,
  validateSuspenseListChildren,
} from './ReactChildFiber';
import {
  processUpdateQueue,
  cloneUpdateQueue,
  initializeUpdateQueue,
  enqueueCapturedUpdate,
  suspendIfUpdateReadFromEntangledAsyncAction,
} from './ReactFiberClassUpdateQueue';
import {
  NoLane,
  NoLanes,
  OffscreenLane,
  DefaultLane,
  SomeRetryLane,
  includesSomeLane,
  includesOnlyRetries,
  laneToLanes,
  removeLanes,
  mergeLanes,
  getBumpedLaneForHydration,
  pickArbitraryLane,
} from './ReactFiberLane';
import {StrictLegacyMode} from './ReactTypeOfMode';
import {
  shouldSetTextContent,
  isSuspenseInstancePending,
  isSuspenseInstanceFallback,
  getSuspenseInstanceFallbackErrorDetails,
  supportsHydration,
  supportsResources,
  supportsSingletons,
  isPrimaryRenderer,
  getResource,
  createHoistableInstance,
  HostTransitionContext,
} from './ReactFiberConfig';
import {shouldError, shouldSuspend} from './ReactFiberReconciler';
import {
  pushHostContext,
  pushHostContainer,
  getRootHostContainer,
} from './ReactFiberHostContext';
import {
  suspenseStackCursor,
  pushSuspenseListContext,
  ForceSuspenseFallback,
  hasSuspenseListContext,
  setDefaultShallowSuspenseListContext,
  setShallowSuspenseListContext,
  pushPrimaryTreeSuspenseHandler,
  pushFallbackTreeSuspenseHandler,
  pushDehydratedActivitySuspenseHandler,
  pushOffscreenSuspenseHandler,
  reuseSuspenseHandlerOnStack,
  popSuspenseHandler,
} from './ReactFiberSuspenseContext';
import {
  pushHiddenContext,
  reuseHiddenContextOnStack,
  isCurrentTreeHidden,
} from './ReactFiberHiddenContext';
import {findFirstSuspended} from './ReactFiberSuspenseComponent';
import {
  pushProvider,
  propagateContextChange,
  lazilyPropagateParentContextChanges,
  propagateParentContextChangesToDeferredTree,
  checkIfContextChanged,
  readContext,
  prepareToReadContext,
  scheduleContextWorkOnParentPath,
} from './ReactFiberNewContext';
import {
  renderWithHooks,
  checkDidRenderIdHook,
  bailoutHooks,
  replaySuspendedComponentWithHooks,
  renderTransitionAwareHostComponentWithHooks,
} from './ReactFiberHooks';
import {stopProfilerTimerIfRunning} from './ReactProfilerTimer';
import {
  getMaskedContext,
  getUnmaskedContext,
  hasContextChanged as hasLegacyContextChanged,
  pushContextProvider as pushLegacyContextProvider,
  isContextProvider as isLegacyContextProvider,
  pushTopLevelContextObject,
  invalidateContextProvider,
} from './ReactFiberLegacyContext';
import {
  getIsHydrating,
  enterHydrationState,
  reenterHydrationStateFromDehydratedActivityInstance,
  reenterHydrationStateFromDehydratedSuspenseInstance,
  resetHydrationState,
  claimHydratableSingleton,
  tryToClaimNextHydratableInstance,
  tryToClaimNextHydratableTextInstance,
  claimNextHydratableActivityInstance,
  claimNextHydratableSuspenseInstance,
  warnIfHydrating,
  queueHydrationError,
} from './ReactFiberHydrationContext';
import {
  constructClassInstance,
  mountClassInstance,
  resumeMountClassInstance,
  updateClassInstance,
  resolveClassComponentProps,
} from './ReactFiberClassComponent';
import {
  createFiberFromTypeAndProps,
  createFiberFromFragment,
  createFiberFromOffscreen,
  createWorkInProgress,
  isSimpleFunctionComponent,
  isFunctionClassComponent,
} from './ReactFiber';
import {
  scheduleUpdateOnFiber,
  renderDidSuspendDelayIfPossible,
  markSkippedUpdateLanes,
  markRenderDerivedCause,
  getWorkInProgressRoot,
  peekDeferredLane,
} from './ReactFiberWorkLoop';
import {enqueueConcurrentRenderForLane} from './ReactFiberConcurrentUpdates';
import {pushCacheProvider, CacheContext} from './ReactFiberCacheComponent';
import {
  createCapturedValueFromError,
  createCapturedValueAtFiber,
} from './ReactCapturedValue';
import {OffscreenVisible} from './ReactFiberOffscreenComponent';
import {
  createClassErrorUpdate,
  initializeClassErrorUpdate,
} from './ReactFiberThrow';
import {
  getForksAtLevel,
  isForkedChild,
  pushTreeId,
  pushMaterializedTreeId,
} from './ReactFiberTreeContext';
import {
  requestCacheFromPool,
  pushRootTransition,
  getSuspendedCache,
  pushTransition,
  getOffscreenDeferredCache,
  getPendingTransitions,
} from './ReactFiberTransition';
import {
  getMarkerInstances,
  pushMarkerInstance,
  pushRootMarkerInstance,
  TransitionTracingMarker,
} from './ReactFiberTracingMarkerComponent';
import {callComponentInDEV, callRenderInDEV} from './ReactFiberCallUserSpace';
import {resolveLazy} from './ReactFiberThenable';

export const SelectiveHydrationException = new Error(
  "This is not a real error. It's an implementation detail of React's " +
    "selective hydration feature. If this leaks into userspace, it's a bug in " +
    'React. Please file an issue.',
);

// Whether the fiber being worked on has new props, state or context. Set by beginWork and by
// the hooks and context modules while it renders.
let didReceiveUpdate = false;

export let didWarnAboutReassigningProps = false;

// DEV warn-once registries, each keyed as its warning says.
const warnedBadClass = new Set();
const warnedContextTypeOnFunction = new Set();
const warnedContextTypes = new Set();
const warnedDerivedStateOnFunction = new Set();
// Plain objects: the keys are whatever value the user passed.
const warnedRevealOrder = {};
const warnedTailOptions = {};
const warnedViewTransitionClassName = {};
let warnedProviderWithoutValue = false;

function firstTime(registry, key) {
  if (registry.has(key)) {
    return false;
  }
  registry.add(key);
  return true;
}

// Returns the first child, which is the next unit of work.
export function reconcileChildren(
  current,
  workInProgress,
  nextChildren,
  renderLanes,
) {
  return (workInProgress.child =
    current === null
      ? mountChildFibers(workInProgress, null, nextChildren, renderLanes)
      : reconcileChildFibers(
          workInProgress,
          current.child,
          nextChildren,
          renderLanes,
        ));
}

// After an error the old children are all deleted and the new ones mounted, even where the
// keys match, so that no state survives the error.
function forceUnmountCurrentAndReconcile(
  current,
  workInProgress,
  nextChildren,
  renderLanes,
) {
  workInProgress.child = reconcileChildFibers(
    workInProgress,
    current.child,
    null,
    renderLanes,
  );
  workInProgress.child = reconcileChildFibers(
    workInProgress,
    null,
    nextChildren,
    renderLanes,
  );
}

function startHooksRender(workInProgress, renderLanes) {
  prepareToReadContext(workInProgress, renderLanes);
  if (enableSchedulingProfiler) {
    markComponentRenderStarted(workInProgress);
  }
}

function finishHooksRender(current, workInProgress, nextChildren, renderLanes) {
  const hasId = checkDidRenderIdHook();
  if (enableSchedulingProfiler) {
    markComponentRenderStopped();
  }

  if (current !== null && !didReceiveUpdate) {
    bailoutHooks(current, workInProgress, renderLanes);
    return bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes);
  }

  if (getIsHydrating() && hasId) {
    pushMaterializedTreeId(workInProgress);
  }

  workInProgress.flags |= PerformedWork;
  return reconcileChildren(current, workInProgress, nextChildren, renderLanes);
}

function updateForwardRef(
  current,
  workInProgress,
  Component,
  nextProps,
  renderLanes,
) {
  let render = Component.render;
  if (__DEV__) {
    const latest = resolveTypeForHotReloading(render);
    if (latest !== render) {
      render = latest;
      if (current !== null) {
        didReceiveUpdate = true;
      }
    }
  }

  let propsWithoutRef = nextProps;
  if ('ref' in nextProps) {
    propsWithoutRef = {};
    for (const key in nextProps) {
      if (key !== 'ref') {
        propsWithoutRef[key] = nextProps[key];
      }
    }
  }

  startHooksRender(workInProgress, renderLanes);
  const nextChildren = renderWithHooks(
    current,
    workInProgress,
    render,
    propsWithoutRef,
    workInProgress.ref,
    renderLanes,
  );
  return finishHooksRender(current, workInProgress, nextChildren, renderLanes);
}

function setOnlyChild(workInProgress, child) {
  child.ref = workInProgress.ref;
  child.return = workInProgress;
  return (workInProgress.child = child);
}

function updateMemoComponent(
  current,
  workInProgress,
  Component,
  nextProps,
  renderLanes,
) {
  if (current === null) {
    const type = Component.type;
    if (isSimpleFunctionComponent(type) && Component.compare === null) {
      // A plain function compared the default way needs no fiber of its own: this fiber is it.
      const resolvedType = __DEV__ ? resolveTypeForHotReloading(type) : type;
      workInProgress.tag = SimpleMemoComponent;
      workInProgress.type = resolvedType;
      if (__DEV__) {
        validateFunctionComponentInDev(workInProgress, type);
      }
      return updateSimpleMemoComponent(
        current,
        workInProgress,
        resolvedType,
        nextProps,
        renderLanes,
      );
    }
    return setOnlyChild(
      workInProgress,
      createFiberFromTypeAndProps(
        type,
        null,
        nextProps,
        workInProgress,
        workInProgress.mode,
        renderLanes,
      ),
    );
  }

  const currentChild = current.child;
  if (!checkScheduledUpdateOrContext(current, renderLanes)) {
    const compare = Component.compare !== null ? Component.compare : shallowEqual;
    if (
      compare(currentChild.memoizedProps, nextProps) &&
      current.ref === workInProgress.ref
    ) {
      return bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes);
    }
  }
  workInProgress.flags |= PerformedWork;
  return setOnlyChild(
    workInProgress,
    createWorkInProgress(currentChild, nextProps),
  );
}

function updateSimpleMemoComponent(
  current,
  workInProgress,
  Component,
  nextProps,
  renderLanes,
) {
  if (current !== null) {
    const prevProps = current.memoizedProps;
    if (
      shallowEqual(prevProps, nextProps) &&
      current.ref === workInProgress.ref &&
      // A hot reload changes the type without changing the props.
      (__DEV__ ? workInProgress.type === current.type : true)
    ) {
      didReceiveUpdate = false;
      // Shallow-equal props: the old object is kept, also if the render does not bail out.
      workInProgress.pendingProps = nextProps = prevProps;

      if (!checkScheduledUpdateOrContext(current, renderLanes)) {
        // beginWork cleared the lanes; this fiber keeps its pending work.
        workInProgress.lanes = current.lanes;
        return bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes);
      }
      if (current.flags & ForceUpdateForLegacySuspense) {
        didReceiveUpdate = true;
      }
    }
  }
  return updateFunctionComponent(
    current,
    workInProgress,
    Component,
    nextProps,
    renderLanes,
  );
}

const createOffscreenInstance = () => ({
  _visibility: OffscreenVisible,
  _pendingMarkers: null,
  _retryCache: null,
  _transitions: null,
});

function updateOffscreenComponent(
  current,
  workInProgress,
  renderLanes,
  nextProps,
) {
  const prevState = current !== null ? current.memoizedState : null;

  if (current === null && workInProgress.stateNode === null) {
    workInProgress.stateNode = createOffscreenInstance();
  }

  const isHidden =
    nextProps.mode === 'hidden' ||
    (enableLegacyHidden && nextProps.mode === 'unstable-defer-without-hiding');

  if (isHidden) {
    const nextBaseLanes =
      prevState !== null
        ? mergeLanes(prevState.baseLanes, renderLanes)
        : renderLanes;

    if (workInProgress.flags & DidCapture) {
      // Something suspended in the hidden tree, which has no fallback: keep the current children.
      let remainingChildLanes = NoLanes;
      if (current !== null) {
        let childLanes = NoLanes;
        for (
          let child = (workInProgress.child = current.child);
          child !== null;
          child = child.sibling
        ) {
          childLanes = mergeLanes(
            mergeLanes(childLanes, child.lanes),
            child.childLanes,
          );
        }
        remainingChildLanes = removeLanes(childLanes, nextBaseLanes);
      } else {
        workInProgress.child = null;
      }
      return deferHiddenOffscreenComponent(
        current,
        workInProgress,
        nextBaseLanes,
        renderLanes,
        remainingChildLanes,
      );
    }

    if (!includesSomeLane(renderLanes, OffscreenLane)) {
      const remainingChildLanes = (workInProgress.lanes =
        laneToLanes(OffscreenLane));
      return deferHiddenOffscreenComponent(
        current,
        workInProgress,
        nextBaseLanes,
        renderLanes,
        remainingChildLanes,
      );
    }

    workInProgress.memoizedState = {baseLanes: NoLanes, cachePool: null};
    if (current !== null) {
      pushTransition(
        workInProgress,
        prevState !== null ? prevState.cachePool : null,
        null,
      );
    }
    if (prevState !== null) {
      pushHiddenContext(workInProgress, prevState);
    } else {
      reuseHiddenContextOnStack(workInProgress);
    }
    pushOffscreenSuspenseHandler(workInProgress);
  } else if (prevState !== null) {
    let transitions = null;
    if (enableTransitionTracing) {
      const instance = workInProgress.stateNode;
      if (instance !== null && instance._transitions != null) {
        transitions = Array.from(instance._transitions);
      }
    }
    pushTransition(workInProgress, prevState.cachePool, transitions);
    pushHiddenContext(workInProgress, prevState);
    reuseSuspenseHandlerOnStack(workInProgress);
    workInProgress.memoizedState = null;
  } else {
    if (current !== null) {
      pushTransition(workInProgress, null, null);
    }
    reuseHiddenContextOnStack(workInProgress);
    reuseSuspenseHandlerOnStack(workInProgress);
  }

  return reconcileChildren(
    current,
    workInProgress,
    nextProps.children,
    renderLanes,
  );
}

// Skips the Offscreen fiber `workInProgress` without rendering it; its sibling is next.
function bailoutOffscreenComponent(current, workInProgress) {
  if (
    (current === null || current.tag !== OffscreenComponent) &&
    workInProgress.stateNode === null
  ) {
    workInProgress.stateNode = createOffscreenInstance();
  }
  return workInProgress.sibling;
}

function deferHiddenOffscreenComponent(
  current,
  workInProgress,
  nextBaseLanes,
  renderLanes,
  remainingChildLanes,
) {
  workInProgress.memoizedState = {
    baseLanes: nextBaseLanes,
    cachePool: getOffscreenDeferredCache(),
  };
  if (current !== null) {
    pushTransition(workInProgress, null, null);
  }
  // The stacks are pushed although nothing renders, because the complete phase pops them.
  reuseHiddenContextOnStack(workInProgress);
  pushOffscreenSuspenseHandler(workInProgress);

  if (current !== null) {
    propagateParentContextChangesToDeferredTree(
      current,
      workInProgress,
      renderLanes,
    );
  }

  workInProgress.childLanes = remainingChildLanes;
  return null;
}

function mountActivityChildren(workInProgress, nextProps, renderLanes) {
  if (__DEV__) {
    const hiddenProp = nextProps.hidden;
    if (hiddenProp !== undefined) {
      console.error(
        '<Activity> doesn\'t accept a hidden prop. Use mode="hidden" instead.\n' +
          '- <Activity %s>\n' +
          '+ <Activity %s>',
        hiddenProp === true
          ? 'hidden'
          : hiddenProp === false
            ? 'hidden={false}'
            : 'hidden={...}',
        hiddenProp ? 'mode="hidden"' : 'mode="visible"',
      );
    }
  }
  return setOnlyChild(
    workInProgress,
    createFiberFromOffscreen(
      {mode: nextProps.mode, children: nextProps.children},
      workInProgress.mode,
      NoLanes,
      null,
    ),
  );
}

function retryActivityComponentWithoutHydrating(
  current,
  workInProgress,
  renderLanes,
) {
  // Deletes the dehydrated content.
  reconcileChildFibers(workInProgress, current.child, null, renderLanes);

  const primaryChildFragment = mountActivityChildren(
    workInProgress,
    workInProgress.pendingProps,
    renderLanes,
  );
  primaryChildFragment.flags |= Placement;

  popSuspenseHandler(workInProgress);
  workInProgress.memoizedState = null;
  return primaryChildFragment;
}

// Whether the props above a dehydrated boundary, or a context its content reads, changed.
function didChangeAboveDehydratedBoundary(current, workInProgress, renderLanes) {
  if (!didReceiveUpdate) {
    lazilyPropagateParentContextChanges(current, workInProgress, renderLanes);
  }
  return didReceiveUpdate || includesSomeLane(renderLanes, current.childLanes);
}

// An update reached a boundary that is not hydrated yet. Where hydrating it first at a
// slightly higher priority is still possible, that is scheduled and this render is abandoned
// by throwing; returning means the boundary has to be rendered on the client.
function attemptHydrationAtHigherPriority(current, boundaryState, renderLanes) {
  const root = getWorkInProgressRoot();
  if (root !== null) {
    const lane = getBumpedLaneForHydration(root, renderLanes);
    if (lane !== NoLane && lane !== boundaryState.retryLane) {
      // The lane is remembered so that a second attempt at it falls through.
      boundaryState.retryLane = lane;
      enqueueConcurrentRenderForLane(current, lane);
      scheduleUpdateOnFiber(root, current, lane);
      throw SelectiveHydrationException;
    }
  }
}

function updateDehydratedActivityComponent(
  current,
  workInProgress,
  didSuspend,
  nextProps,
  activityInstance,
  activityState,
  renderLanes,
) {
  pushDehydratedActivitySuspenseHandler(workInProgress);

  if (didSuspend) {
    if (workInProgress.flags & ForceClientRender) {
      workInProgress.flags &= ~ForceClientRender;
      return retryActivityComponentWithoutHydrating(
        current,
        workInProgress,
        renderLanes,
      );
    }
    if (workInProgress.memoizedState !== null) {
      // Suspended while hydrating: stay dehydrated.
      workInProgress.child = current.child;
      workInProgress.flags |= DidCapture;
      return null;
    }
    throw new Error(
      'Client rendering an Activity suspended it again. This is a bug in React.',
    );
  }

  warnIfHydrating();
  if (includesSomeLane(renderLanes, OffscreenLane)) {
    markRenderDerivedCause(workInProgress);
  }

  if (didChangeAboveDehydratedBoundary(current, workInProgress, renderLanes)) {
    if (!isCurrentTreeHidden()) {
      attemptHydrationAtHigherPriority(current, activityState, renderLanes);
      renderDidSuspendDelayIfPossible();
    }
    return retryActivityComponentWithoutHydrating(
      current,
      workInProgress,
      renderLanes,
    );
  }

  reenterHydrationStateFromDehydratedActivityInstance(
    workInProgress,
    activityInstance,
    activityState.treeContext,
  );
  const primaryChildFragment = mountActivityChildren(
    workInProgress,
    nextProps,
    renderLanes,
  );
  primaryChildFragment.flags |= Hydrating | PlacementDEV;
  return primaryChildFragment;
}

function updateActivityComponent(current, workInProgress, renderLanes) {
  const nextProps = workInProgress.pendingProps;
  const didSuspend = (workInProgress.flags & DidCapture) !== NoFlags;
  workInProgress.flags &= ~DidCapture;

  if (current === null) {
    if (!getIsHydrating()) {
      return mountActivityChildren(workInProgress, nextProps, renderLanes);
    }
    if (nextProps.mode === 'hidden') {
      const primaryChildFragment = mountActivityChildren(
        workInProgress,
        nextProps,
        renderLanes,
      );
      workInProgress.lanes = laneToLanes(OffscreenLane);
      primaryChildFragment.memoizedState = {baseLanes: NoLanes, cachePool: null};
      return bailoutOffscreenComponent(null, primaryChildFragment);
    }
    pushDehydratedActivitySuspenseHandler(workInProgress);
    claimNextHydratableActivityInstance(workInProgress);
    // The content stays dehydrated until an Offscreen priority render.
    workInProgress.lanes = laneToLanes(OffscreenLane);
    return null;
  }

  const prevState = current.memoizedState;
  if (prevState !== null) {
    return updateDehydratedActivityComponent(
      current,
      workInProgress,
      didSuspend,
      nextProps,
      prevState.dehydrated,
      prevState,
      renderLanes,
    );
  }

  if (
    includesSomeLane(renderLanes, OffscreenLane) &&
    includesSomeLane(renderLanes, current.lanes)
  ) {
    markRenderDerivedCause(workInProgress);
  }

  return setOnlyChild(
    workInProgress,
    createWorkInProgress(current.child, {
      mode: nextProps.mode,
      children: nextProps.children,
    }),
  );
}

function updateCacheComponent(current, workInProgress, renderLanes) {
  prepareToReadContext(workInProgress, renderLanes);
  const parentCache = readContext(CacheContext);

  if (current === null) {
    const freshCache = requestCacheFromPool(renderLanes);
    workInProgress.memoizedState = {parent: parentCache, cache: freshCache};
    initializeUpdateQueue(workInProgress);
    pushCacheProvider(workInProgress, freshCache);
  } else {
    if (includesSomeLane(current.lanes, renderLanes)) {
      cloneUpdateQueue(current, workInProgress);
      processUpdateQueue(workInProgress, null, null, renderLanes);
      suspendIfUpdateReadFromEntangledAsyncAction();
    }
    const prevState = current.memoizedState;
    if (prevState.parent !== parentCache) {
      // The parent refreshed: this boundary goes back to using the parent's cache.
      const derivedState = {parent: parentCache, cache: parentCache};
      workInProgress.memoizedState = derivedState;
      if (workInProgress.lanes === NoLanes) {
        workInProgress.updateQueue.baseState = derivedState;
      }
      pushCacheProvider(workInProgress, parentCache);
    } else {
      const nextCache = workInProgress.memoizedState.cache;
      pushCacheProvider(workInProgress, nextCache);
      if (nextCache !== prevState.cache) {
        propagateContextChange(workInProgress, CacheContext, renderLanes);
      }
    }
  }

  return reconcileChildren(
    current,
    workInProgress,
    workInProgress.pendingProps.children,
    renderLanes,
  );
}

function updateTracingMarkerComponent(current, workInProgress, renderLanes) {
  if (!enableTransitionTracing) {
    return null;
  }
  const nextProps = workInProgress.pendingProps;

  if (current === null) {
    const currentTransitions = getPendingTransitions();
    if (currentTransitions !== null) {
      workInProgress.stateNode = {
        tag: TransitionTracingMarker,
        transitions: new Set(currentTransitions),
        pendingBoundaries: null,
        name: nextProps.name,
        aborts: null,
      };
      workInProgress.flags |= Passive;
    }
  } else if (__DEV__ && current.memoizedProps.name !== nextProps.name) {
    console.error(
      'Changing the name of a tracing marker after mount is not supported. ' +
        'To remount the tracing marker, pass it a new key.',
    );
  }

  const instance = workInProgress.stateNode;
  if (instance !== null) {
    pushMarkerInstance(workInProgress, instance);
  }
  return reconcileChildren(
    current,
    workInProgress,
    nextProps.children,
    renderLanes,
  );
}

function updateFragment(current, workInProgress, renderLanes) {
  markRef(current, workInProgress);
  return reconcileChildren(
    current,
    workInProgress,
    workInProgress.pendingProps,
    renderLanes,
  );
}

// Mode, and every other fiber that only passes its `children` prop on.
function updatePassthrough(current, workInProgress, renderLanes) {
  return reconcileChildren(
    current,
    workInProgress,
    workInProgress.pendingProps.children,
    renderLanes,
  );
}

function resetProfilerEffectDurations(workInProgress) {
  if (enableProfilerCommitHooks) {
    workInProgress.flags |= Passive;
    const stateNode = workInProgress.stateNode;
    stateNode.effectDuration = -0;
    stateNode.passiveEffectDuration = -0;
  }
}

function updateProfiler(current, workInProgress, renderLanes) {
  if (enableProfilerTimer) {
    workInProgress.flags |= Update;
    resetProfilerEffectDurations(workInProgress);
  }
  return updatePassthrough(current, workInProgress, renderLanes);
}

function markRef(current, workInProgress) {
  const ref = workInProgress.ref;
  if (ref === null) {
    if (current !== null && current.ref !== null) {
      // The old ref has to be detached.
      workInProgress.flags |= Ref | RefStatic;
    }
    return;
  }
  if (typeof ref !== 'function' && typeof ref !== 'object') {
    throw new Error(
      'Expected ref to be a function, an object returned by React.createRef(), or undefined/null.',
    );
  }
  if (current === null || current.ref !== ref) {
    workInProgress.flags |= Ref | RefStatic;
  }
}

function warnAboutFunctionComponent(current, workInProgress, Component) {
  if (Component.prototype && typeof Component.prototype.render === 'function') {
    const componentName = getComponentNameFromType(Component) || 'Unknown';
    if (firstTime(warnedBadClass, componentName)) {
      console.error(
        "The <%s /> component appears to have a render method, but doesn't extend React.Component. " +
          'This is likely to cause errors. Change %s to extend React.Component instead.',
        componentName,
        componentName,
      );
    }
  }

  if (workInProgress.mode & StrictLegacyMode) {
    ReactStrictModeWarnings.recordLegacyContextWarning(workInProgress, null);
  }

  if (current === null) {
    validateFunctionComponentInDev(workInProgress, workInProgress.type);

    if (Component.contextTypes) {
      const componentName = getComponentNameFromType(Component) || 'Unknown';
      if (firstTime(warnedContextTypes, componentName)) {
        console.error(
          `%s uses the legacy contextTypes API which ${
            disableLegacyContext
              ? 'was removed in React 19'
              : 'will be removed soon'
          }. Use React.createContext() with React.useContext() instead. ` +
            '(https://react.dev/link/legacy-context)',
          componentName,
        );
      }
    }
  }
}

function updateFunctionComponent(
  current,
  workInProgress,
  Component,
  nextProps,
  renderLanes,
) {
  if (__DEV__) {
    warnAboutFunctionComponent(current, workInProgress, Component);
  }

  let context;
  if (!disableLegacyContext && !disableLegacyContextForFunctionComponents) {
    context = getMaskedContext(
      workInProgress,
      getUnmaskedContext(workInProgress, Component, true),
    );
  }

  startHooksRender(workInProgress, renderLanes);
  const nextChildren = renderWithHooks(
    current,
    workInProgress,
    Component,
    nextProps,
    context,
    renderLanes,
  );
  return finishHooksRender(current, workInProgress, nextChildren, renderLanes);
}

// Renders again a component that suspended, keeping the work its hooks already did.
export function replayFunctionComponent(
  current,
  workInProgress,
  nextProps,
  Component,
  secondArg,
  renderLanes,
) {
  startHooksRender(workInProgress, renderLanes);
  const nextChildren = replaySuspendedComponentWithHooks(
    current,
    workInProgress,
    Component,
    nextProps,
    secondArg,
  );
  return finishHooksRender(current, workInProgress, nextChildren, renderLanes);
}

// DEV: DevTools can force an error boundary to show its error state (true) or to
// recover from it (false).
function applyErrorOverrideFromDevTools(workInProgress, renderLanes) {
  const override = shouldError(workInProgress);
  if (override === false) {
    // Back to the state a fresh instance would start with.
    const instance = workInProgress.stateNode;
    const pristine = new workInProgress.type(
      workInProgress.memoizedProps,
      instance.context,
    );
    instance.updater.enqueueSetState(instance, pristine.state, null);
  } else if (override === true) {
    workInProgress.flags |= DidCapture | ShouldCapture;
    const error = new Error('Simulated error coming from DevTools');
    const lane = pickArbitraryLane(renderLanes);
    workInProgress.lanes = mergeLanes(workInProgress.lanes, lane);
    const root = getWorkInProgressRoot();
    if (root === null) {
      throw new Error(
        'Expected a work-in-progress root. This is a bug in React. Please file an issue.',
      );
    }
    const update = createClassErrorUpdate(lane);
    initializeClassErrorUpdate(
      update,
      root,
      workInProgress,
      createCapturedValueAtFiber(error, workInProgress),
    );
    enqueueCapturedUpdate(workInProgress, update);
  }
}

function updateClassComponent(
  current,
  workInProgress,
  Component,
  nextProps,
  renderLanes,
) {
  if (__DEV__) {
    applyErrorOverrideFromDevTools(workInProgress, renderLanes);
  }

  // The legacy context is pushed before rendering, although the value may change, so that
  // the stack stays balanced if the render throws.
  const hasContext = isLegacyContextProvider(Component);
  if (hasContext) {
    pushLegacyContextProvider(workInProgress);
  }
  prepareToReadContext(workInProgress, renderLanes);

  let shouldUpdate = true;
  if (workInProgress.stateNode === null) {
    constructClassInstance(workInProgress, Component, nextProps);
    mountClassInstance(workInProgress, Component, nextProps, renderLanes);
  } else if (current === null) {
    // The instance exists from a mount that did not complete.
    shouldUpdate = resumeMountClassInstance(
      workInProgress,
      Component,
      nextProps,
      renderLanes,
    );
  } else {
    shouldUpdate = updateClassInstance(
      current,
      workInProgress,
      Component,
      nextProps,
      renderLanes,
    );
  }
  const nextUnitOfWork = finishClassComponent(
    current,
    workInProgress,
    Component,
    shouldUpdate,
    hasContext,
    renderLanes,
  );
  if (
    __DEV__ &&
    shouldUpdate &&
    workInProgress.stateNode.props !== nextProps
  ) {
    if (!didWarnAboutReassigningProps) {
      console.error(
        'It looks like %s is reassigning its own `this.props` while rendering. ' +
          'This is not supported and can lead to confusing bugs.',
        getComponentNameFromFiber(workInProgress) || 'a component',
      );
    }
    didWarnAboutReassigningProps = true;
  }
  return nextUnitOfWork;
}

function finishClassComponent(
  current,
  workInProgress,
  Component,
  shouldUpdate,
  hasContext,
  renderLanes,
) {
  // Refs are updated even when shouldComponentUpdate returns false.
  markRef(current, workInProgress);

  const didCaptureError = (workInProgress.flags & DidCapture) !== NoFlags;

  if (!shouldUpdate && !didCaptureError) {
    if (hasContext) {
      invalidateContextProvider(workInProgress, Component, false);
    }
    return bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes);
  }

  const instance = workInProgress.stateNode;
  if (__DEV__) {
    setCurrentFiber(workInProgress);
  }

  let nextChildren;
  if (
    didCaptureError &&
    typeof Component.getDerivedStateFromError !== 'function'
  ) {
    // A boundary that only has componentDidCatch unmounts its children for this render; the
    // lifecycle then schedules the render that shows the recovery UI.
    nextChildren = null;
    if (enableProfilerTimer) {
      stopProfilerTimerIfRunning(workInProgress);
    }
  } else {
    if (enableSchedulingProfiler) {
      markComponentRenderStarted(workInProgress);
    }
    if (__DEV__) {
      nextChildren = callRenderInDEV(instance);
      if (workInProgress.mode & StrictLegacyMode) {
        setIsStrictModeForDevtools(true);
        try {
          callRenderInDEV(instance);
        } finally {
          setIsStrictModeForDevtools(false);
        }
      }
    } else {
      nextChildren = instance.render();
    }
    if (enableSchedulingProfiler) {
      markComponentRenderStopped();
    }
  }

  workInProgress.flags |= PerformedWork;
  if (current !== null && didCaptureError) {
    forceUnmountCurrentAndReconcile(
      current,
      workInProgress,
      nextChildren,
      renderLanes,
    );
  } else {
    reconcileChildren(current, workInProgress, nextChildren, renderLanes);
  }

  workInProgress.memoizedState = instance.state;

  if (hasContext) {
    invalidateContextProvider(workInProgress, Component, true);
  }
  return workInProgress.child;
}

function pushHostRootContext(workInProgress) {
  const root = workInProgress.stateNode;
  if (root.pendingContext) {
    pushTopLevelContextObject(
      workInProgress,
      root.pendingContext,
      root.pendingContext !== root.context,
    );
  } else if (root.context) {
    pushTopLevelContextObject(workInProgress, root.context, false);
  }
  pushHostContainer(workInProgress, root.containerInfo);
}

function pushRootProviders(workInProgress, cache, renderLanes) {
  pushRootTransition(workInProgress, workInProgress.stateNode, renderLanes);
  if (enableTransitionTracing) {
    pushRootMarkerInstance(workInProgress);
  }
  pushCacheProvider(workInProgress, cache);
}

function mountHostRootWithoutHydrating(
  current,
  workInProgress,
  nextChildren,
  renderLanes,
) {
  resetHydrationState();
  workInProgress.flags |= ForceClientRender;
  return reconcileChildren(current, workInProgress, nextChildren, renderLanes);
}

function updateHostRoot(current, workInProgress, renderLanes) {
  pushHostRootContext(workInProgress);

  if (current === null) {
    throw new Error('Should have a current fiber. This is a bug in React.');
  }

  const prevState = workInProgress.memoizedState;
  const prevChildren = prevState.element;
  cloneUpdateQueue(current, workInProgress);
  processUpdateQueue(
    workInProgress,
    workInProgress.pendingProps,
    null,
    renderLanes,
  );

  const nextState = workInProgress.memoizedState;
  const nextCache = nextState.cache;
  pushRootProviders(workInProgress, nextCache, renderLanes);
  if (nextCache !== prevState.cache) {
    propagateContextChange(workInProgress, CacheContext, renderLanes);
  }

  // Only now, with the providers on the stack, may the render be abandoned.
  suspendIfUpdateReadFromEntangledAsyncAction();

  const nextChildren = nextState.element;
  if (!(supportsHydration && prevState.isDehydrated)) {
    resetHydrationState();
    if (nextChildren === prevChildren) {
      return bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes);
    }
    return reconcileChildren(current, workInProgress, nextChildren, renderLanes);
  }

  // The first render of a hydration root. isDehydrated is flipped already, on the base
  // state as well, so that it stays flipped if this render is thrown away.
  const overrideState = {
    element: nextChildren,
    isDehydrated: false,
    cache: nextState.cache,
  };
  workInProgress.updateQueue.baseState = overrideState;
  workInProgress.memoizedState = overrideState;

  if (workInProgress.flags & ForceClientRender) {
    return mountHostRootWithoutHydrating(
      current,
      workInProgress,
      nextChildren,
      renderLanes,
    );
  }
  if (nextChildren !== prevChildren) {
    queueHydrationError(
      createCapturedValueAtFiber(
        new Error(
          'This root received an early update, before anything was able ' +
            'hydrate. Switched the entire root to client rendering.',
        ),
        workInProgress,
      ),
    );
    return mountHostRootWithoutHydrating(
      current,
      workInProgress,
      nextChildren,
      renderLanes,
    );
  }

  enterHydrationState(workInProgress);
  const child = mountChildFibers(workInProgress, null, nextChildren, renderLanes);
  workInProgress.child = child;
  // The children are hydrated, not inserted.
  for (let node = child; node; node = node.sibling) {
    node.flags = (node.flags & ~Placement) | Hydrating | PlacementDEV;
  }
  return child;
}

function updateHostComponent(current, workInProgress, renderLanes) {
  if (current === null) {
    tryToClaimNextHydratableInstance(workInProgress);
  }
  pushHostContext(workInProgress);

  const type = workInProgress.type;
  const nextProps = workInProgress.pendingProps;
  const prevProps = current !== null ? current.memoizedProps : null;

  let nextChildren = nextProps.children;
  if (shouldSetTextContent(type, nextProps)) {
    // A lone text child is set by the host directly and gets no fiber.
    nextChildren = null;
  } else if (prevProps !== null && shouldSetTextContent(type, prevProps)) {
    workInProgress.flags |= ContentReset;
  }

  if (workInProgress.memoizedState !== null) {
    // A host component with transition state (a form) keeps it in hooks, read through a context.
    const newState = renderTransitionAwareHostComponentWithHooks(
      current,
      workInProgress,
      renderLanes,
    );
    if (isPrimaryRenderer) {
      HostTransitionContext._currentValue = newState;
    } else {
      HostTransitionContext._currentValue2 = newState;
    }
  }

  markRef(current, workInProgress);
  return reconcileChildren(current, workInProgress, nextChildren, renderLanes);
}

function updateHostHoistable(current, workInProgress, renderLanes) {
  markRef(current, workInProgress);

  const type = workInProgress.type;
  const nextProps = workInProgress.pendingProps;
  if (current !== null) {
    workInProgress.memoizedState = getResource(
      type,
      current.memoizedProps,
      nextProps,
      current.memoizedState,
    );
    return null;
  }
  const resource = getResource(type, null, nextProps, null);
  if (resource) {
    workInProgress.memoizedState = resource;
  } else if (!getIsHydrating()) {
    workInProgress.stateNode = createHoistableInstance(
      type,
      nextProps,
      getRootHostContainer(),
      workInProgress,
    );
  }
  return null;
}

function updateHostSingleton(current, workInProgress, renderLanes) {
  pushHostContext(workInProgress);
  if (current === null) {
    claimHydratableSingleton(workInProgress);
  }
  updatePassthrough(current, workInProgress, renderLanes);
  markRef(current, workInProgress);
  if (current === null) {
    workInProgress.flags |= LayoutStatic;
  }
  return workInProgress.child;
}

function updateHostText(current, workInProgress) {
  if (current === null) {
    tryToClaimNextHydratableTextInstance(workInProgress);
  }
  return null;
}

function mountLazyComponent(workInProgress, elementType, renderLanes) {
  const props = workInProgress.pendingProps;
  let Component = resolveLazy(elementType);
  if (__DEV__) {
    Component = resolveTypeForHotReloading(Component);
  }
  workInProgress.type = Component;

  // From here on the fiber has the tag of what the lazy type resolved to.
  if (typeof Component === 'function') {
    if (isFunctionClassComponent(Component)) {
      workInProgress.tag = ClassComponent;
      return updateClassComponent(
        null,
        workInProgress,
        Component,
        resolveClassComponentProps(Component, props),
        renderLanes,
      );
    }
    workInProgress.tag = FunctionComponent;
    if (__DEV__) {
      validateFunctionComponentInDev(workInProgress, Component);
    }
    return updateFunctionComponent(
      null,
      workInProgress,
      Component,
      props,
      renderLanes,
    );
  }
  if (Component !== undefined && Component !== null) {
    const $$typeof = Component.$$typeof;
    if ($$typeof === REACT_FORWARD_REF_TYPE) {
      workInProgress.tag = ForwardRef;
      return updateForwardRef(null, workInProgress, Component, props, renderLanes);
    }
    if ($$typeof === REACT_MEMO_TYPE) {
      workInProgress.tag = MemoComponent;
      return updateMemoComponent(
        null,
        workInProgress,
        Component,
        props,
        renderLanes,
      );
    }
    if ($$typeof === REACT_CONTEXT_TYPE) {
      workInProgress.tag = ContextProvider;
      return updateContextProvider(null, workInProgress, renderLanes);
    }
  }

  let hint = '';
  if (
    __DEV__ &&
    Component !== null &&
    typeof Component === 'object' &&
    Component.$$typeof === REACT_LAZY_TYPE
  ) {
    hint = ' Did you wrap a component in React.lazy() more than once?';
  }

  const loggedComponent = getComponentNameFromType(Component) || Component;

  throw new Error(
    `Element type is invalid. Received a promise that resolves to: ${loggedComponent}. ` +
      `Lazy element type must resolve to a class or function.${hint}`,
  );
}

function validateFunctionComponentInDev(workInProgress, Component) {
  if (!__DEV__) {
    return;
  }
  if (Component && Component.childContextTypes) {
    console.error(
      'childContextTypes cannot be defined on a function component.\n' +
        '  %s.childContextTypes = ...',
      Component.displayName || Component.name || 'Component',
    );
  }

  const warnUnsupported = (registry, feature) => {
    const componentName = getComponentNameFromType(Component) || 'Unknown';
    if (firstTime(registry, componentName)) {
      console.error(
        `%s: Function components do not support ${feature}.`,
        componentName,
      );
    }
  };
  if (typeof Component.getDerivedStateFromProps === 'function') {
    warnUnsupported(warnedDerivedStateOnFunction, 'getDerivedStateFromProps');
  }
  if (
    typeof Component.contextType === 'object' &&
    Component.contextType !== null
  ) {
    warnUnsupported(warnedContextTypeOnFunction, 'contextType');
  }
}

// The memoizedState of a Suspense boundary that shows its fallback and is not dehydrated.
const SUSPENDED_MARKER = {
  dehydrated: null,
  treeContext: null,
  retryLane: NoLane,
  hydrationErrors: null,
};

function mountSuspenseOffscreenState(renderLanes) {
  return {baseLanes: renderLanes, cachePool: getSuspendedCache()};
}

function updateSuspenseOffscreenState(prevOffscreenState, renderLanes) {
  let cachePool = prevOffscreenState.cachePool;
  if (cachePool === null) {
    cachePool = getSuspendedCache();
  } else {
    const parentCache = isPrimaryRenderer
      ? CacheContext._currentValue
      : CacheContext._currentValue2;
    if (cachePool.parent !== parentCache) {
      cachePool = {parent: parentCache, pool: parentCache};
    }
  }
  return {
    baseLanes: mergeLanes(prevOffscreenState.baseLanes, renderLanes),
    cachePool,
  };
}

// A boundary that already shows its content never goes back to the fallback because of a
// SuspenseList; one that is mounting or still on its fallback obeys the list.
function shouldRemainOnFallback(current) {
  if (current !== null && current.memoizedState === null) {
    return false;
  }
  return hasSuspenseListContext(
    suspenseStackCursor.current,
    ForceSuspenseFallback,
  );
}

function getRemainingWorkInPrimaryTree(
  current,
  primaryTreeDidDefer,
  renderLanes,
) {
  const remainingLanes =
    current !== null ? removeLanes(current.childLanes, renderLanes) : NoLanes;
  return primaryTreeDidDefer
    ? mergeLanes(remainingLanes, peekDeferredLane())
    : remainingLanes;
}

function suspendPrimaryTree(
  current,
  workInProgress,
  primaryChildFragment,
  offscreenState,
  didPrimaryChildrenDefer,
  renderLanes,
) {
  primaryChildFragment.memoizedState = offscreenState;
  primaryChildFragment.childLanes = getRemainingWorkInPrimaryTree(
    current,
    didPrimaryChildrenDefer,
    renderLanes,
  );
  workInProgress.memoizedState = SUSPENDED_MARKER;
}

// Transition tracing: the hidden primary tree remembers the transitions that suspended it.
// `sharedQueue` is a queue object the fragment may still share and so must not be written to.
function recordSuspendedTransitions(primaryChildFragment, sharedQueue) {
  if (!enableTransitionTracing) {
    return;
  }
  const transitions = getPendingTransitions();
  if (transitions === null) {
    return;
  }
  const markerInstances = getMarkerInstances();
  const queue = primaryChildFragment.updateQueue;
  if (queue === null || queue === sharedQueue) {
    primaryChildFragment.updateQueue = {
      transitions,
      markerInstances,
      retryQueue: queue === null ? null : queue.retryQueue,
    };
  } else {
    queue.transitions = transitions;
    queue.markerInstances = markerInstances;
  }
}

function updateSuspenseComponent(current, workInProgress, renderLanes) {
  const nextProps = workInProgress.pendingProps;

  if (__DEV__ && shouldSuspend(workInProgress)) {
    // DevTools forces the fallback.
    workInProgress.flags |= DidCapture;
  }

  const didSuspend = (workInProgress.flags & DidCapture) !== NoFlags;
  const showFallback = didSuspend || shouldRemainOnFallback(current);
  if (showFallback) {
    workInProgress.flags &= ~DidCapture;
  }

  const didPrimaryChildrenDefer = (workInProgress.flags & DidDefer) !== NoFlags;
  workInProgress.flags &= ~DidDefer;

  if (current === null) {
    if (getIsHydrating()) {
      if (showFallback) {
        pushPrimaryTreeSuspenseHandler(workInProgress);
      } else {
        pushFallbackTreeSuspenseHandler(workInProgress);
      }
      const dehydrated = claimNextHydratableSuspenseInstance(workInProgress);
      // Left dehydrated in this pass. A boundary the server gave up on is client rendered
      // soon; any other one is hydrated when there is nothing more urgent.
      workInProgress.lanes = laneToLanes(
        isSuspenseInstanceFallback(dehydrated) ? DefaultLane : OffscreenLane,
      );
      return null;
    }

    const isCPUBound = enableCPUSuspense && nextProps.defer === true;
    if (!showFallback && !isCPUBound) {
      pushPrimaryTreeSuspenseHandler(workInProgress);
      return mountSuspensePrimaryChildren(
        workInProgress,
        nextProps.children,
        renderLanes,
      );
    }

    pushFallbackTreeSuspenseHandler(workInProgress);
    mountSuspenseFallbackChildren(
      workInProgress,
      'hidden',
      nextProps.children,
      nextProps.fallback,
      renderLanes,
    );
    const primaryChildFragment = workInProgress.child;
    suspendPrimaryTree(
      current,
      workInProgress,
      primaryChildFragment,
      mountSuspenseOffscreenState(renderLanes),
      didPrimaryChildrenDefer,
      renderLanes,
    );
    if (showFallback) {
      recordSuspendedTransitions(primaryChildFragment, undefined);
    } else {
      // An expensive tree that asked to be deferred: the fallback commits first and the
      // content is rendered in a retry.
      workInProgress.lanes = SomeRetryLane;
    }
    return bailoutOffscreenComponent(null, primaryChildFragment);
  }

  const prevState = current.memoizedState;
  if (prevState !== null && prevState.dehydrated !== null) {
    return updateDehydratedSuspenseComponent(
      current,
      workInProgress,
      didSuspend,
      didPrimaryChildrenDefer,
      nextProps,
      prevState.dehydrated,
      prevState,
      renderLanes,
    );
  }

  if (showFallback) {
    pushFallbackTreeSuspenseHandler(workInProgress);
    updateSuspenseFallbackChildren(
      current,
      workInProgress,
      nextProps.children,
      nextProps.fallback,
      renderLanes,
    );
    const primaryChildFragment = workInProgress.child;
    const prevOffscreenState = current.child.memoizedState;
    recordSuspendedTransitions(primaryChildFragment, current.updateQueue);
    suspendPrimaryTree(
      current,
      workInProgress,
      primaryChildFragment,
      prevOffscreenState === null
        ? mountSuspenseOffscreenState(renderLanes)
        : updateSuspenseOffscreenState(prevOffscreenState, renderLanes),
      didPrimaryChildrenDefer,
      renderLanes,
    );
    return bailoutOffscreenComponent(current.child, primaryChildFragment);
  }

  if (
    prevState !== null &&
    includesOnlyRetries(renderLanes) &&
    includesSomeLane(renderLanes, current.lanes)
  ) {
    markRenderDerivedCause(workInProgress);
  }

  pushPrimaryTreeSuspenseHandler(workInProgress);
  const primaryChildFragment = updateSuspensePrimaryChildren(
    current,
    workInProgress,
    nextProps.children,
    renderLanes,
  );
  workInProgress.memoizedState = null;
  return primaryChildFragment;
}

function mountSuspensePrimaryChildren(
  workInProgress,
  primaryChildren,
  renderLanes,
) {
  const primaryChildFragment = createFiberFromOffscreen(
    {mode: 'visible', children: primaryChildren},
    workInProgress.mode,
    NoLanes,
    null,
  );
  primaryChildFragment.return = workInProgress;
  return (workInProgress.child = primaryChildFragment);
}

// The primary tree is the first child, wrapped in an Offscreen fiber of the given mode, and
// the fallback its sibling. Returns the fallback fragment.
function mountSuspenseFallbackChildren(
  workInProgress,
  primaryMode,
  primaryChildren,
  fallbackChildren,
  renderLanes,
) {
  const mode = workInProgress.mode;
  const primaryChildFragment = createFiberFromOffscreen(
    {mode: primaryMode, children: primaryChildren},
    mode,
    NoLanes,
    null,
  );
  const fallbackChildFragment = createFiberFromFragment(
    fallbackChildren,
    mode,
    renderLanes,
    null,
  );
  primaryChildFragment.return = workInProgress;
  fallbackChildFragment.return = workInProgress;
  primaryChildFragment.sibling = fallbackChildFragment;
  workInProgress.child = primaryChildFragment;
  return fallbackChildFragment;
}

function scheduleChildDeletion(returnFiber, childToDelete) {
  const deletions = returnFiber.deletions;
  if (deletions === null) {
    returnFiber.deletions = [childToDelete];
    returnFiber.flags |= ChildDeletion;
  } else {
    deletions.push(childToDelete);
  }
}

function updateSuspensePrimaryChildren(
  current,
  workInProgress,
  primaryChildren,
  renderLanes,
) {
  const currentPrimaryChildFragment = current.child;
  const currentFallbackChildFragment = currentPrimaryChildFragment.sibling;

  const primaryChildFragment = createWorkInProgress(
    currentPrimaryChildFragment,
    {mode: 'visible', children: primaryChildren},
  );
  primaryChildFragment.return = workInProgress;
  primaryChildFragment.sibling = null;
  if (currentFallbackChildFragment !== null) {
    scheduleChildDeletion(workInProgress, currentFallbackChildFragment);
  }
  return (workInProgress.child = primaryChildFragment);
}

function updateSuspenseFallbackChildren(
  current,
  workInProgress,
  primaryChildren,
  fallbackChildren,
  renderLanes,
) {
  const currentPrimaryChildFragment = current.child;
  const currentFallbackChildFragment = currentPrimaryChildFragment.sibling;

  const primaryChildFragment = createWorkInProgress(
    currentPrimaryChildFragment,
    {mode: 'hidden', children: primaryChildren},
  );
  // The primary tree is not rendered in this pass, so the complete phase will not compute
  // its subtree flags: the static ones are carried over here.
  primaryChildFragment.subtreeFlags =
    currentPrimaryChildFragment.subtreeFlags & StaticMask;

  let fallbackChildFragment;
  if (currentFallbackChildFragment !== null) {
    fallbackChildFragment = createWorkInProgress(
      currentFallbackChildFragment,
      fallbackChildren,
    );
  } else {
    fallbackChildFragment = createFiberFromFragment(
      fallbackChildren,
      workInProgress.mode,
      renderLanes,
      null,
    );
    fallbackChildFragment.flags |= Placement;
  }

  fallbackChildFragment.return = workInProgress;
  primaryChildFragment.return = workInProgress;
  primaryChildFragment.sibling = fallbackChildFragment;
  workInProgress.child = primaryChildFragment;
  return bailoutOffscreenComponent(null, primaryChildFragment);
}

function retrySuspenseComponentWithoutHydrating(
  current,
  workInProgress,
  renderLanes,
) {
  // Deletes the dehydrated boundary.
  reconcileChildFibers(workInProgress, current.child, null, renderLanes);

  const primaryChildFragment = mountSuspensePrimaryChildren(
    workInProgress,
    workInProgress.pendingProps.children,
    renderLanes,
  );
  // Placed explicitly: the boundary has a current fiber, so its new child is not placed
  // along with it.
  primaryChildFragment.flags |= Placement;
  workInProgress.memoizedState = null;
  return primaryChildFragment;
}

// The server gave up on the boundary: report why, unless it marked the error recoverable.
function queueServerFallbackError(suspenseInstance) {
  const details = getSuspenseInstanceFallbackErrorDetails(suspenseInstance);
  const digest = details.digest;
  if (digest === REACT_RECOVERABLE_DIGEST) {
    return;
  }
  // The message, stack and component stack only come over the wire in DEV.
  const error =
    __DEV__ && details.message
      ? new Error(details.message)
      : new Error(
          'The server could not finish this Suspense boundary, likely ' +
            'due to an error during server rendering. ' +
            'Switched to client rendering.',
        );
  error.stack = (__DEV__ && details.stack) || '';
  error.digest = digest;
  const componentStack = __DEV__ ? details.componentStack : null;
  queueHydrationError(
    createCapturedValueFromError(
      error,
      componentStack === undefined ? null : componentStack,
    ),
  );
}

function updateDehydratedSuspenseComponent(
  current,
  workInProgress,
  didSuspend,
  didPrimaryChildrenDefer,
  nextProps,
  suspenseInstance,
  suspenseState,
  renderLanes,
) {
  if (didSuspend) {
    if (workInProgress.flags & ForceClientRender) {
      pushPrimaryTreeSuspenseHandler(workInProgress);
      workInProgress.flags &= ~ForceClientRender;
      return retrySuspenseComponentWithoutHydrating(
        current,
        workInProgress,
        renderLanes,
      );
    }
    pushFallbackTreeSuspenseHandler(workInProgress);
    if (workInProgress.memoizedState !== null) {
      // Suspended while hydrating: stay dehydrated and keep the server content.
      workInProgress.child = current.child;
      workInProgress.flags |= DidCapture;
      return null;
    }
    // Suspended while client rendering after giving up on hydration: show the fallback.
    const fallbackChildFragment = mountSuspenseFallbackChildren(
      workInProgress,
      'visible',
      nextProps.children,
      nextProps.fallback,
      renderLanes,
    );
    fallbackChildFragment.flags |= Placement;
    reconcileChildFibers(workInProgress, current.child, null, renderLanes);

    const primaryChildFragment = workInProgress.child;
    suspendPrimaryTree(
      current,
      workInProgress,
      primaryChildFragment,
      mountSuspenseOffscreenState(renderLanes),
      didPrimaryChildrenDefer,
      renderLanes,
    );
    return bailoutOffscreenComponent(null, primaryChildFragment);
  }

  pushPrimaryTreeSuspenseHandler(workInProgress);
  warnIfHydrating();
  if (includesSomeLane(renderLanes, OffscreenLane)) {
    markRenderDerivedCause(workInProgress);
  }

  if (isSuspenseInstanceFallback(suspenseInstance)) {
    queueServerFallbackError(suspenseInstance);
    return retrySuspenseComponentWithoutHydrating(
      current,
      workInProgress,
      renderLanes,
    );
  }

  if (didChangeAboveDehydratedBoundary(current, workInProgress, renderLanes)) {
    if (!isCurrentTreeHidden()) {
      attemptHydrationAtHigherPriority(current, suspenseState, renderLanes);
      // While the server is still streaming the boundary, its fallback shows at once.
      if (!isSuspenseInstancePending(suspenseInstance)) {
        renderDidSuspendDelayIfPossible();
      }
    }
    return retrySuspenseComponentWithoutHydrating(
      current,
      workInProgress,
      renderLanes,
    );
  }

  if (isSuspenseInstancePending(suspenseInstance)) {
    // The server has not sent the content yet. Stay dehydrated; Callback registers a
    // retry for when it arrives.
    workInProgress.flags |= DidCapture | Callback;
    workInProgress.child = current.child;
    return null;
  }

  reenterHydrationStateFromDehydratedSuspenseInstance(
    workInProgress,
    suspenseInstance,
    suspenseState.treeContext,
  );
  const primaryChildFragment = mountSuspensePrimaryChildren(
    workInProgress,
    nextProps.children,
    renderLanes,
  );
  primaryChildFragment.flags |= Hydrating | PlacementDEV;
  return primaryChildFragment;
}

function scheduleSuspenseWorkOnFiber(fiber, renderLanes, propagationRoot) {
  fiber.lanes = mergeLanes(fiber.lanes, renderLanes);
  const alternate = fiber.alternate;
  if (alternate !== null) {
    alternate.lanes = mergeLanes(alternate.lanes, renderLanes);
  }
  scheduleContextWorkOnParentPath(fiber.return, renderLanes, propagationRoot);
}

// The SuspenseList context changed: every boundary below that shows a fallback, and every
// nested list, has to render again. Their own subtrees are theirs to visit.
function propagateSuspenseContextChange(workInProgress, firstChild, renderLanes) {
  let node = firstChild;
  while (node !== null) {
    const tag = node.tag;
    if (tag === SuspenseComponent || tag === SuspenseListComponent) {
      if (tag === SuspenseListComponent || node.memoizedState !== null) {
        scheduleSuspenseWorkOnFiber(node, renderLanes, workInProgress);
      }
    } else if (node.child !== null) {
      node.child.return = node;
      node = node.child;
      continue;
    }
    if (node === workInProgress) {
      return;
    }
    while (node.sibling === null) {
      const parent = node.return;
      if (parent === null || parent === workInProgress) {
        return;
      }
      node = parent;
    }
    node.sibling.return = node.return;
    node = node.sibling;
  }
}

const isRevealedRow = row =>
  row.alternate !== null && findFirstSuspended(row.alternate) === null;

// The last row that already shows its content.
function findLastContentRow(firstChild) {
  let lastContentRow = null;
  for (let row = firstChild; row !== null; row = row.sibling) {
    if (isRevealedRow(row)) {
      lastContentRow = row;
    }
  }
  return lastContentRow;
}

const DID_YOU_MEAN_REVEAL_ORDER =
  'Did you mean "independent", "together", "forwards" or "backwards"?';

function validateRevealOrder(revealOrder) {
  if (
    revealOrder == null ||
    revealOrder === 'forwards' ||
    revealOrder === 'backwards' ||
    revealOrder === 'unstable_legacy-backwards' ||
    revealOrder === 'together' ||
    revealOrder === 'independent' ||
    warnedRevealOrder[revealOrder]
  ) {
    return;
  }
  warnedRevealOrder[revealOrder] = true;
  if (typeof revealOrder !== 'string') {
    console.error(
      '%s is not a supported value for revealOrder on <SuspenseList />. ' +
        DID_YOU_MEAN_REVEAL_ORDER,
      revealOrder,
    );
    return;
  }
  const lowerCase = revealOrder.toLowerCase();
  switch (lowerCase) {
    case 'together':
    case 'forwards':
    case 'backwards':
    case 'independent':
      console.error(
        '"%s" is not a valid value for revealOrder on <SuspenseList />. Use lowercase "%s" instead.',
        revealOrder,
        lowerCase,
      );
      break;
    case 'forward':
    case 'backward':
      console.error(
        '"%s" is not a valid value for revealOrder on <SuspenseList />. ' +
          'React uses the -s suffix in the spelling. Use "%ss" instead.',
        revealOrder,
        lowerCase,
      );
      break;
    default:
      console.error(
        '"%s" is not a supported revealOrder on <SuspenseList />. ' +
          DID_YOU_MEAN_REVEAL_ORDER,
        revealOrder,
      );
  }
}

function validateTailOptions(tailMode, revealOrder) {
  if (tailMode == null || warnedTailOptions[tailMode]) {
    return;
  }
  if (
    tailMode !== 'visible' &&
    tailMode !== 'collapsed' &&
    tailMode !== 'hidden'
  ) {
    warnedTailOptions[tailMode] = true;
    console.error(
      '"%s" is not a supported value for tail on <SuspenseList />. ' +
        'Did you mean "visible", "collapsed" or "hidden"?',
      tailMode,
    );
  } else if (
    revealOrder != null &&
    revealOrder !== 'forwards' &&
    revealOrder !== 'backwards' &&
    revealOrder !== 'unstable_legacy-backwards'
  ) {
    warnedTailOptions[tailMode] = true;
    console.error(
      '<SuspenseList tail="%s" /> is only valid if revealOrder is ' +
        '"forwards" (default) or "backwards". ' +
        'Did you mean to specify revealOrder="forwards"?',
      tailMode,
    );
  }
}

// `tail` is the list of rows still to render, `last` the last row already in place.
function initSuspenseListRenderState(
  workInProgress,
  isBackwards,
  tail,
  last,
  tailMode,
  treeForkCount,
) {
  const renderState = workInProgress.memoizedState;
  if (renderState === null) {
    workInProgress.memoizedState = {
      isBackwards,
      rendering: null,
      renderingStartTime: 0,
      last,
      tail,
      tailMode,
      treeForkCount,
    };
  } else {
    renderState.isBackwards = isBackwards;
    renderState.rendering = null;
    renderState.renderingStartTime = 0;
    renderState.last = last;
    renderState.tail = tail;
    renderState.tailMode = tailMode;
    renderState.treeForkCount = treeForkCount;
  }
}

function reverseChildren(fiber) {
  let reversed = null;
  let row = fiber.child;
  while (row !== null) {
    const next = row.sibling;
    row.sibling = reversed;
    reversed = row;
    row = next;
  }
  fiber.child = reversed;
}

// Only the rows that already show content are rendered by the list's begin phase; the
// complete phase then renders the tail one row at a time, and inserts each row at its place.
function updateSuspenseListComponent(current, workInProgress, renderLanes) {
  const nextProps = workInProgress.pendingProps;
  const revealOrder = nextProps.revealOrder;
  const tailMode = nextProps.tail;
  const newChildren = nextProps.children;

  let suspenseContext = suspenseStackCursor.current;

  if (workInProgress.flags & DidCapture) {
    // The second pass of a list that suspended: the complete phase goes on with the rows.
    pushSuspenseListContext(workInProgress, suspenseContext);
    return null;
  }

  const shouldForceFallback = hasSuspenseListContext(
    suspenseContext,
    ForceSuspenseFallback,
  );
  if (shouldForceFallback) {
    suspenseContext = setShallowSuspenseListContext(
      suspenseContext,
      ForceSuspenseFallback,
    );
    workInProgress.flags |= DidCapture;
  } else {
    suspenseContext = setDefaultShallowSuspenseListContext(suspenseContext);
  }
  pushSuspenseListContext(workInProgress, suspenseContext);

  if (__DEV__) {
    validateRevealOrder(revealOrder);
    validateTailOptions(tailMode, revealOrder);
  }
  validateSuspenseListChildren(newChildren, revealOrder);

  if (revealOrder === 'backwards' && current !== null) {
    // The rows of a backwards list are kept in reverse order, so the current ones are put
    // back in source order for the reconciliation.
    reverseChildren(current);
    reconcileChildren(current, workInProgress, newChildren, renderLanes);
    reverseChildren(current);
  } else {
    reconcileChildren(current, workInProgress, newChildren, renderLanes);
  }
  // Read before the rows are cut up below.
  const treeForkCount = getIsHydrating() ? getForksAtLevel(workInProgress) : 0;

  if (
    !shouldForceFallback &&
    current !== null &&
    current.flags & DidCapture
  ) {
    // The list forced fallbacks before and no longer does: the boundaries that stayed on
    // their fallback because of it may now show their content.
    propagateSuspenseContextChange(
      workInProgress,
      workInProgress.child,
      renderLanes,
    );
  }

  if (revealOrder === 'independent') {
    workInProgress.memoizedState = null;
  } else if (revealOrder === 'together') {
    initSuspenseListRenderState(
      workInProgress,
      false,
      null,
      null,
      undefined,
      treeForkCount,
    );
  } else if (revealOrder === 'unstable_legacy-backwards') {
    // Rows up to the first revealed one form the tail, reversed; the rest are rendered now.
    let tail = null;
    let row = workInProgress.child;
    workInProgress.child = null;
    while (row !== null) {
      if (isRevealedRow(row)) {
        workInProgress.child = row;
        break;
      }
      const nextRow = row.sibling;
      row.sibling = tail;
      tail = row;
      row = nextRow;
    }
    initSuspenseListRenderState(
      workInProgress,
      true,
      tail,
      null,
      tailMode,
      treeForkCount,
    );
  } else {
    // 'forwards', which is also what an unknown value means, and 'backwards'.
    const isBackwards = revealOrder === 'backwards';
    const lastContentRow = findLastContentRow(workInProgress.child);
    let tail;
    if (lastContentRow === null) {
      tail = workInProgress.child;
      workInProgress.child = null;
    } else {
      tail = lastContentRow.sibling;
      lastContentRow.sibling = null;
      if (isBackwards) {
        reverseChildren(workInProgress);
      }
    }
    initSuspenseListRenderState(
      workInProgress,
      isBackwards,
      tail,
      isBackwards ? null : lastContentRow,
      tailMode,
      treeForkCount,
    );
  }
  return workInProgress.child;
}

function updateViewTransition(current, workInProgress, renderLanes) {
  if (workInProgress.stateNode === null) {
    workInProgress.stateNode = {
      autoName: null,
      paired: null,
      clones: null,
      ref: null,
    };
  }

  const pendingProps = workInProgress.pendingProps;
  if (pendingProps.name != null && pendingProps.name !== 'auto') {
    workInProgress.flags |=
      current === null
        ? ViewTransitionNamedMount | ViewTransitionNamedStatic
        : ViewTransitionNamedStatic;
  } else if (getIsHydrating()) {
    pushMaterializedTreeId(workInProgress);
  }

  if (__DEV__ && pendingProps.className !== undefined) {
    const example =
      typeof pendingProps.className === 'string'
        ? JSON.stringify(pendingProps.className)
        : '{...}';
    if (!warnedViewTransitionClassName[example]) {
      warnedViewTransitionClassName[example] = true;
      console.error(
        '<ViewTransition> doesn\'t accept a "className" prop. It has been renamed to "default".\n' +
          '-   <ViewTransition className=%s>\n' +
          '+   <ViewTransition default=%s>',
        example,
        example,
      );
    }
  }

  if (current !== null && current.memoizedProps.name !== pendingProps.name) {
    // The ref instance depends on the name, so the ref is attached again.
    workInProgress.flags |= Ref | RefStatic;
  } else {
    markRef(current, workInProgress);
  }
  return reconcileChildren(
    current,
    workInProgress,
    pendingProps.children,
    renderLanes,
  );
}

function updatePortalComponent(current, workInProgress, renderLanes) {
  pushHostContainer(workInProgress, workInProgress.stateNode.containerInfo);
  const nextChildren = workInProgress.pendingProps;
  if (current !== null) {
    return reconcileChildren(current, workInProgress, nextChildren, renderLanes);
  }
  // A portal's children are placed in the commit that mounts it, not appended while it
  // completes, so even on mount each child is tracked on its own.
  return (workInProgress.child = reconcileChildFibers(
    workInProgress,
    null,
    nextChildren,
    renderLanes,
  ));
}

function updateContextProvider(current, workInProgress, renderLanes) {
  const newProps = workInProgress.pendingProps;

  if (__DEV__ && !('value' in newProps) && !warnedProviderWithoutValue) {
    warnedProviderWithoutValue = true;
    console.error(
      'The `value` prop is required for the `<Context.Provider>`. Did you misspell it or forget to pass it?',
    );
  }

  pushProvider(workInProgress, workInProgress.type, newProps.value);
  return reconcileChildren(
    current,
    workInProgress,
    newProps.children,
    renderLanes,
  );
}

function updateContextConsumer(current, workInProgress, renderLanes) {
  const context = workInProgress.type._context;
  const render = workInProgress.pendingProps.children;

  if (__DEV__ && typeof render !== 'function') {
    console.error(
      'A context consumer was rendered with multiple children, or a child ' +
        "that isn't a function. A context consumer expects a single child " +
        'that is a function. If you did pass a function, make sure there ' +
        'is no trailing or leading whitespace around it.',
    );
  }

  prepareToReadContext(workInProgress, renderLanes);
  const newValue = readContext(context);
  if (enableSchedulingProfiler) {
    markComponentRenderStarted(workInProgress);
  }
  const newChildren = __DEV__
    ? callComponentInDEV(render, newValue, undefined)
    : render(newValue);
  if (enableSchedulingProfiler) {
    markComponentRenderStopped();
  }

  workInProgress.flags |= PerformedWork;
  return reconcileChildren(current, workInProgress, newChildren, renderLanes);
}

function updateScopeComponent(current, workInProgress, renderLanes) {
  markRef(current, workInProgress);
  return updatePassthrough(current, workInProgress, renderLanes);
}

export function markWorkInProgressReceivedUpdate() {
  didReceiveUpdate = true;
}

export function checkIfWorkInProgressReceivedUpdate() {
  return didReceiveUpdate;
}

// Skips rendering this fiber. Returns its first child, cloned, if anything below has work
// in these lanes, and null if the whole subtree can be skipped.
function bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes) {
  if (current !== null) {
    workInProgress.dependencies = current.dependencies;
  }

  if (enableProfilerTimer) {
    stopProfilerTimerIfRunning(workInProgress);
  }

  markSkippedUpdateLanes(workInProgress.lanes);

  if (!includesSomeLane(renderLanes, workInProgress.childLanes)) {
    if (current === null) {
      return null;
    }
    // A context change above may not have been propagated down to here yet: that happens
    // now, and may schedule work on the children after all.
    lazilyPropagateParentContextChanges(current, workInProgress, renderLanes);
    if (!includesSomeLane(renderLanes, workInProgress.childLanes)) {
      return null;
    }
  }

  cloneChildFibers(current, workInProgress);
  return workInProgress.child;
}

// DEV (Fast Refresh): replaces a fiber whose type changed incompatibly by a new one in the
// same position, and deletes the old.
function remountFiber(current, oldWorkInProgress, newWorkInProgress) {
  if (!__DEV__) {
    throw new Error(
      'Did not expect this call in production. ' +
        'This is a bug in React. Please file an issue.',
    );
  }
  const returnFiber = oldWorkInProgress.return;
  if (returnFiber === null) {
    throw new Error('Cannot swap the root fiber.');
  }

  current.alternate = null;
  oldWorkInProgress.alternate = null;

  newWorkInProgress.index = oldWorkInProgress.index;
  newWorkInProgress.sibling = oldWorkInProgress.sibling;
  newWorkInProgress.return = returnFiber;
  newWorkInProgress.ref = oldWorkInProgress.ref;
  newWorkInProgress._debugInfo = oldWorkInProgress._debugInfo;

  if (oldWorkInProgress === returnFiber.child) {
    returnFiber.child = newWorkInProgress;
  } else {
    let prevSibling = returnFiber.child;
    if (prevSibling === null) {
      throw new Error('Expected parent to have a child.');
    }
    while (prevSibling.sibling !== oldWorkInProgress) {
      prevSibling = prevSibling.sibling;
      if (prevSibling === null) {
        throw new Error('Expected to find the previous sibling.');
      }
    }
    prevSibling.sibling = newWorkInProgress;
  }

  scheduleChildDeletion(returnFiber, current);
  newWorkInProgress.flags |= Placement | PlacementDEV;
  return newWorkInProgress;
}

function checkScheduledUpdateOrContext(current, renderLanes) {
  if (includesSomeLane(current.lanes, renderLanes)) {
    return true;
  }
  const dependencies = current.dependencies;
  return dependencies !== null && checkIfContextChanged(dependencies);
}

// The fiber itself has no work. What it would have pushed on the stacks is pushed all the
// same, and a few kinds of fiber still need a look before the bailout.
function attemptEarlyBailoutIfNoScheduledUpdate(
  current,
  workInProgress,
  renderLanes,
) {
  switch (workInProgress.tag) {
    case HostRoot:
      pushHostRootContext(workInProgress);
      pushRootProviders(
        workInProgress,
        current.memoizedState.cache,
        renderLanes,
      );
      resetHydrationState();
      break;
    case HostSingleton:
    case HostComponent:
      pushHostContext(workInProgress);
      break;
    case ClassComponent:
      if (isLegacyContextProvider(workInProgress.type)) {
        pushLegacyContextProvider(workInProgress);
      }
      break;
    case HostPortal:
      pushHostContainer(workInProgress, workInProgress.stateNode.containerInfo);
      break;
    case ContextProvider:
      pushProvider(
        workInProgress,
        workInProgress.type,
        workInProgress.memoizedProps.value,
      );
      break;
    case Profiler:
      if (enableProfilerTimer) {
        if (includesSomeLane(renderLanes, workInProgress.childLanes)) {
          workInProgress.flags |= Update;
        }
        resetProfilerEffectDurations(workInProgress);
      }
      break;
    case ActivityComponent:
      if (workInProgress.memoizedState !== null) {
        // Still dehydrated: left as it is.
        workInProgress.flags |= DidCapture;
        pushDehydratedActivitySuspenseHandler(workInProgress);
        return null;
      }
      break;
    case SuspenseComponent: {
      const state = workInProgress.memoizedState;
      if (state === null) {
        pushPrimaryTreeSuspenseHandler(workInProgress);
        break;
      }
      if (state.dehydrated !== null) {
        pushPrimaryTreeSuspenseHandler(workInProgress);
        workInProgress.flags |= DidCapture;
        return null;
      }
      // The boundary shows its fallback. If the hidden primary tree has work in these
      // lanes, the boundary is attempted again.
      const contextChanged = lazilyPropagateParentContextChanges(
        current,
        workInProgress,
        renderLanes,
      );
      if (
        contextChanged ||
        includesSomeLane(renderLanes, workInProgress.child.childLanes)
      ) {
        return updateSuspenseComponent(current, workInProgress, renderLanes);
      }
      // Otherwise only the fallback, the primary fragment's sibling, may have work.
      pushPrimaryTreeSuspenseHandler(workInProgress);
      const child = bailoutOnAlreadyFinishedWork(
        current,
        workInProgress,
        renderLanes,
      );
      return child !== null ? child.sibling : null;
    }
    case SuspenseListComponent: {
      if (workInProgress.flags & DidCapture) {
        // The second pass of a list that suspended.
        return updateSuspenseListComponent(current, workInProgress, renderLanes);
      }
      let hasChildWork = includesSomeLane(
        renderLanes,
        workInProgress.childLanes,
      );
      if (!hasChildWork) {
        lazilyPropagateParentContextChanges(current, workInProgress, renderLanes);
        hasChildWork = includesSomeLane(renderLanes, workInProgress.childLanes);
      }

      if (current.flags & DidCapture) {
        if (hasChildWork) {
          return updateSuspenseListComponent(
            current,
            workInProgress,
            renderLanes,
          );
        }
        workInProgress.flags |= DidCapture;
      }

      const renderState = workInProgress.memoizedState;
      if (renderState !== null) {
        renderState.rendering = null;
        renderState.tail = null;
        renderState.lastEffect = null;
      }
      pushSuspenseListContext(workInProgress, suspenseStackCursor.current);

      if (!hasChildWork) {
        return null;
      }
      break;
    }
    case OffscreenComponent:
      workInProgress.lanes = NoLanes;
      return updateOffscreenComponent(
        current,
        workInProgress,
        renderLanes,
        workInProgress.pendingProps,
      );
    case CacheComponent:
      pushCacheProvider(workInProgress, current.memoizedState.cache);
      break;
    case TracingMarkerComponent:
      if (enableTransitionTracing) {
        const instance = workInProgress.stateNode;
        if (instance !== null) {
          pushMarkerInstance(workInProgress, instance);
        }
        break;
      }
    // eslint-disable-next-line no-fallthrough
    case LegacyHiddenComponent:
      if (enableLegacyHidden) {
        workInProgress.lanes = NoLanes;
        return updateOffscreenComponent(
          current,
          workInProgress,
          renderLanes,
          workInProgress.pendingProps,
        );
      }
  }
  return bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes);
}

function beginWork(current, workInProgress, renderLanes) {
  if (__DEV__ && workInProgress._debugNeedsRemount && current !== null) {
    // Fast Refresh could not preserve this fiber.
    const copiedFiber = createFiberFromTypeAndProps(
      resolveTypeForHotReloading(workInProgress.elementType),
      workInProgress.key,
      workInProgress.pendingProps,
      workInProgress._debugOwner || null,
      workInProgress.mode,
      workInProgress.lanes,
    );
    copiedFiber._debugStack = workInProgress._debugStack;
    copiedFiber._debugTask = workInProgress._debugTask;
    return remountFiber(current, workInProgress, copiedFiber);
  }

  if (current === null) {
    didReceiveUpdate = false;
    if (getIsHydrating() && isForkedChild(workInProgress)) {
      // The position among forked siblings is part of the ids that useId makes below.
      pushTreeId(
        workInProgress,
        getForksAtLevel(workInProgress),
        workInProgress.index,
      );
    }
  } else if (
    current.memoizedProps !== workInProgress.pendingProps ||
    hasLegacyContextChanged() ||
    // A hot reload changed the implementation.
    (__DEV__ ? workInProgress.type !== current.type : false)
  ) {
    didReceiveUpdate = true;
  } else {
    if (
      !checkScheduledUpdateOrContext(current, renderLanes) &&
      // An error boundary or a Suspense boundary on its second pass has work to do
      // although nothing is scheduled on it.
      !(workInProgress.flags & DidCapture)
    ) {
      didReceiveUpdate = false;
      return attemptEarlyBailoutIfNoScheduledUpdate(
        current,
        workInProgress,
        renderLanes,
      );
    }
    // An update is scheduled, yet nothing is known to have changed: the component decides
    // when it processes its queue. Legacy Suspense forces the update.
    didReceiveUpdate = (current.flags & ForceUpdateForLegacySuspense) !== NoFlags;
  }

  workInProgress.lanes = NoLanes;

  const tag = workInProgress.tag;
  const type = workInProgress.type;
  const props = workInProgress.pendingProps;
  switch (tag) {
    case LazyComponent:
      return mountLazyComponent(
        workInProgress,
        workInProgress.elementType,
        renderLanes,
      );
    case FunctionComponent:
      return updateFunctionComponent(
        current,
        workInProgress,
        type,
        props,
        renderLanes,
      );
    case ClassComponent:
      return updateClassComponent(
        current,
        workInProgress,
        type,
        resolveClassComponentProps(type, props),
        renderLanes,
      );
    case HostRoot:
      return updateHostRoot(current, workInProgress, renderLanes);
    case HostHoistable:
    case HostSingleton:
    case HostComponent:
      // A host without resources or singletons treats those fibers as plain components.
      if (tag === HostHoistable && supportsResources) {
        return updateHostHoistable(current, workInProgress, renderLanes);
      }
      if (tag !== HostComponent && supportsSingletons) {
        return updateHostSingleton(current, workInProgress, renderLanes);
      }
      return updateHostComponent(current, workInProgress, renderLanes);
    case HostText:
      return updateHostText(current, workInProgress);
    case SuspenseComponent:
      return updateSuspenseComponent(current, workInProgress, renderLanes);
    case HostPortal:
      return updatePortalComponent(current, workInProgress, renderLanes);
    case ForwardRef:
      return updateForwardRef(current, workInProgress, type, props, renderLanes);
    case Fragment:
      return updateFragment(current, workInProgress, renderLanes);
    case Mode:
      return updatePassthrough(current, workInProgress, renderLanes);
    case Profiler:
      return updateProfiler(current, workInProgress, renderLanes);
    case ContextProvider:
      return updateContextProvider(current, workInProgress, renderLanes);
    case ContextConsumer:
      return updateContextConsumer(current, workInProgress, renderLanes);
    case MemoComponent:
      return updateMemoComponent(
        current,
        workInProgress,
        type,
        props,
        renderLanes,
      );
    case SimpleMemoComponent:
      return updateSimpleMemoComponent(
        current,
        workInProgress,
        type,
        props,
        renderLanes,
      );
    case SuspenseListComponent:
      return updateSuspenseListComponent(current, workInProgress, renderLanes);
    case ScopeComponent:
      if (enableScopeAPI) {
        return updateScopeComponent(current, workInProgress, renderLanes);
      }
      break;
    case ActivityComponent:
      return updateActivityComponent(current, workInProgress, renderLanes);
    case OffscreenComponent:
      return updateOffscreenComponent(
        current,
        workInProgress,
        renderLanes,
        props,
      );
    case LegacyHiddenComponent:
      if (enableLegacyHidden) {
        return updateOffscreenComponent(
          current,
          workInProgress,
          renderLanes,
          props,
        );
      }
      break;
    case CacheComponent:
      return updateCacheComponent(current, workInProgress, renderLanes);
    case TracingMarkerComponent:
      if (enableTransitionTracing) {
        return updateTracingMarkerComponent(
          current,
          workInProgress,
          renderLanes,
        );
      }
      break;
    case ViewTransitionComponent:
      if (enableViewTransition) {
        return updateViewTransition(current, workInProgress, renderLanes);
      }
      break;
    case Throw:
      // The pending props of a Throw fiber are the error to rethrow.
      throw props;
  }

  throw new Error(
    `Unknown unit of work tag (${workInProgress.tag}). This error is likely caused by a bug in ` +
      'React. Please file an issue.',
  );
}

export {beginWork};
