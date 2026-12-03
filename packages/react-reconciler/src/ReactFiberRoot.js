/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {ReactNodeList, ReactFormState} from 'shared/ReactTypes';
import type {
  FiberRoot,
  SuspenseHydrationCallbacks,
  TransitionTracingCallbacks,
} from './ReactInternalTypes';
import type {Cache} from './ReactFiberCacheComponent';
import type {Container} from './ReactFiberConfig';

import {noTimeout} from './ReactFiberConfig';
import {createHostRootFiber} from './ReactFiber';
import {
  NoLane,
  NoLanes,
  NoTimestamp,
  TotalLanes,
  createLaneMap,
} from './ReactFiberLane';
import {
  enableSuspenseCallback,
  enableProfilerCommitHooks,
  enableProfilerTimer,
  enableUpdaterTracking,
  enableTransitionTracing,
  enableViewTransition,
  enableGestureTransition,
  enableDefaultTransitionIndicator,
} from 'shared/ReactFeatureFlags';
import {initializeUpdateQueue} from './ReactFiberClassUpdateQueue';
import {ConcurrentRoot} from './ReactRootTags';
import {createCache, retainCache} from './ReactFiberCacheComponent';

export type RootState = {
  element: any,
  isDehydrated: boolean,
  cache: Cache,
};

function FiberRootNode(
  this: $FlowFixMe,
  containerInfo: any,
  hydrate: any,
  identifierPrefix: any,
  formState: ReactFormState<any, any> | null,
  onUncaughtError: any,
  onCaughtError: any,
  onRecoverableError: any,
  onDefaultTransitionIndicator: any,
) {
  this.tag = ConcurrentRoot;
  this.containerInfo = containerInfo;
  this.pendingChildren = this.current = this.pingCache = null;
  this.timeoutHandle = noTimeout;
  this.cancelPendingCommit = this.context = this.pendingContext = null;
  this.next = this.callbackNode = null;
  this.callbackPriority = NoLane;
  this.expirationTimes = createLaneMap(NoTimestamp);

  this.pendingLanes = this.suspendedLanes = this.pingedLanes = NoLanes;
  this.warmLanes = this.expiredLanes = NoLanes;
  if (enableDefaultTransitionIndicator) {
    this.indicatorLanes = NoLanes;
  }
  this.errorRecoveryDisabledLanes = NoLanes;
  this.shellSuspendCounter = 0;
  this.entangledLanes = NoLanes;
  this.entanglements = createLaneMap(NoLanes);
  this.hiddenUpdates = createLaneMap(null);

  this.identifierPrefix = identifierPrefix;
  this.onUncaughtError = onUncaughtError;
  this.onCaughtError = onCaughtError;
  this.onRecoverableError = onRecoverableError;
  if (enableDefaultTransitionIndicator) {
    this.onDefaultTransitionIndicator = onDefaultTransitionIndicator;
    this.pendingIndicator = null;
  }

  this.pooledCache = null;
  this.pooledCacheLanes = NoLanes;
  if (enableSuspenseCallback) {
    this.hydrationCallbacks = null;
  }
  this.formState = formState;
  if (enableViewTransition) {
    this.transitionTypes = null;
  }
  if (enableGestureTransition) {
    this.pendingGestures = this.gestureClone = null;
  }

  this.incompleteTransitions = new Map();
  if (enableTransitionTracing) {
    this.transitionCallbacks = null;
    this.transitionLanes = createLaneMap(null);
  }
  if (enableProfilerTimer && enableProfilerCommitHooks) {
    this.effectDuration = this.passiveEffectDuration = -0;
  }
  if (enableUpdaterTracking) {
    this.memoizedUpdaters = new Set();
    this.pendingUpdatersLaneMap = Array.from(
      {length: TotalLanes},
      () => new Set(),
    );
  }
  if (__DEV__) {
    this._debugRootType = hydrate ? 'hydrateRoot()' : 'createRoot()';
  }
}

export function createFiberRoot(
  containerInfo: Container,
  hydrate: boolean,
  initialChildren: ReactNodeList,
  hydrationCallbacks: null | SuspenseHydrationCallbacks,
  isStrictMode: boolean,
  identifierPrefix: string,
  formState: ReactFormState<any, any> | null,
  onUncaughtError: (
    error: mixed,
    errorInfo: {+componentStack?: ?string},
  ) => void,
  onCaughtError: (
    error: mixed,
    errorInfo: {
      +componentStack?: ?string,
      +errorBoundary?: ?component(...props: any),
    },
  ) => void,
  onRecoverableError: (
    error: mixed,
    errorInfo: {+componentStack?: ?string},
  ) => void,
  onDefaultTransitionIndicator: () => void | (() => void),
  transitionCallbacks: null | TransitionTracingCallbacks,
): FiberRoot {
  // $FlowFixMe[invalid-constructor]
  const root: FiberRoot = new FiberRootNode(
    containerInfo,
    hydrate,
    identifierPrefix,
    formState,
    onUncaughtError,
    onCaughtError,
    onRecoverableError,
    onDefaultTransitionIndicator,
  ) as any;
  if (enableSuspenseCallback) {
    root.hydrationCallbacks = hydrationCallbacks;
  }
  if (enableTransitionTracing) {
    root.transitionCallbacks = transitionCallbacks;
  }

  const hostRoot = createHostRootFiber(isStrictMode);
  root.current = hostRoot;
  hostRoot.stateNode = root;

  // Retained twice: once as the root fiber's cache, once as the pooled cache for
  // new boundaries, which a render releases or hands to an Offscreen on its own.
  const cache = createCache();
  retainCache(cache);
  retainCache(cache);
  root.pooledCache = cache;
  const initialState: RootState = {
    element: initialChildren,
    isDehydrated: hydrate,
    cache,
  };
  hostRoot.memoizedState = initialState;
  initializeUpdateQueue(hostRoot);
  return root;
}
