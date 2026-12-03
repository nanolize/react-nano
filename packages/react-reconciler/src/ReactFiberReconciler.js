/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {
  Fiber,
  FiberRoot,
  SuspenseHydrationCallbacks,
  TransitionTracingCallbacks,
} from './ReactInternalTypes';
import type {RootTag} from './ReactRootTags';
import type {
  Container,
  PublicInstance,
  RendererInspectionConfig,
} from './ReactFiberConfig';
import type {ReactNodeList, ReactFormState} from 'shared/ReactTypes';
import type {Lane} from './ReactFiberLane';

import {
  findCurrentHostFiber,
  findCurrentHostFiberWithNoPortals,
} from './ReactFiberTreeReflection';
import {get as getInstance} from 'shared/ReactInstanceMap';
import {
  HostComponent,
  HostSingleton,
  ClassComponent,
  HostRoot,
  SuspenseComponent,
  ActivityComponent,
} from './ReactWorkTags';
import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import isArray from 'shared/isArray';
import assign from 'shared/assign';
import {enableSchedulingProfiler} from 'shared/ReactFeatureFlags';
import ReactSharedInternals from 'shared/ReactSharedInternals';
import {
  getPublicInstance,
  rendererVersion,
  rendererPackageName,
  extraDevToolsConfig,
} from './ReactFiberConfig';
import {
  findCurrentUnmaskedContext,
  processChildContext,
  emptyContextObject,
  isContextProvider as isLegacyContextProvider,
} from './ReactFiberLegacyContext';
import {createFiberRoot} from './ReactFiberRoot';
import {isRootDehydrated} from './ReactFiberShellHydration';
import {
  injectInternals,
  markRenderScheduled,
  onScheduleRoot,
  injectProfilingHooks,
} from './ReactFiberDevToolsHook';
import {startUpdateTimerByLane} from './ReactProfilerTimer';
import {
  requestUpdateLane,
  scheduleUpdateOnFiber,
  scheduleInitialHydrationOnRoot,
  flushRoot,
  batchedUpdates,
  flushSyncFromReconciler,
  flushSyncWork,
  isAlreadyRendering,
  deferredUpdates,
  discreteUpdates,
  flushPendingEffects,
} from './ReactFiberWorkLoop';
import {enqueueConcurrentRenderForLane} from './ReactFiberConcurrentUpdates';
import {
  createUpdate,
  enqueueUpdate,
  entangleTransitions,
} from './ReactFiberClassUpdateQueue';
import {
  isRendering as ReactCurrentFiberIsRendering,
  current as ReactCurrentFiberCurrent,
  runWithFiberInDEV,
} from './ReactCurrentFiber';
import {StrictLegacyMode} from './ReactTypeOfMode';
import {
  SyncLane,
  SelectiveHydrationLane,
  getHighestPriorityPendingLanes,
  higherPriorityLane,
  getBumpedLaneForHydrationByLane,
  claimNextRetryLane,
} from './ReactFiberLane';
import {
  scheduleRefresh,
  scheduleRoot,
  setRefreshHandler,
} from './ReactFiberHotReloading';
import ReactVersion from 'shared/ReactVersion';
import {getLabelForLane, TotalLanes} from 'react-reconciler/src/ReactFiberLane';
import {registerDefaultIndicator} from './ReactFiberAsyncAction';

export {createPortal} from './ReactPortal';
export {
  createComponentSelector,
  createHasPseudoClassSelector,
  createRoleSelector,
  createTestNameSelector,
  createTextSelector,
  getFindAllNodesFailureDescription,
  findAllNodes,
  findBoundingRects,
  focusWithin,
  observeVisibleRects,
} from './ReactTestSelectors';
export {startHostTransition} from './ReactFiberHooks';
export {
  defaultOnUncaughtError,
  defaultOnCaughtError,
  defaultOnRecoverableError,
} from './ReactFiberErrorLogger';
export {
  batchedUpdates,
  deferredUpdates,
  discreteUpdates,
  flushSyncFromReconciler,
  flushSyncWork,
  isAlreadyRendering,
  flushPendingEffects as flushPassiveEffects,
};

type OpaqueRoot = FiberRoot;

type OnError = (error: mixed, errorInfo: {+componentStack?: ?string}) => void;
type OnCaughtError = (
  error: mixed,
  errorInfo: {
    +componentStack?: ?string,
    +errorBoundary?: ?component(...props: any),
  },
) => void;

type Path = Array<string | number>;

let didWarnAboutNestedUpdates = false;
const didWarnAboutFindNodeInStrictMode: {[string]: boolean} = {};

function getContextForSubtree(
  parentComponent: ?component(...props: any),
): Object {
  if (!parentComponent) {
    return emptyContextObject;
  }
  const fiber = getInstance(parentComponent);
  const parentContext = findCurrentUnmaskedContext(fiber);
  return fiber.tag === ClassComponent && isLegacyContextProvider(fiber.type)
    ? processChildContext(fiber, fiber.type, parentContext)
    : parentContext;
}

function getFiberOfComponent(component: Object): Fiber {
  const fiber = getInstance(component);
  if (fiber === undefined) {
    if (typeof component.render === 'function') {
      throw new Error('Unable to find node on an unmounted component.');
    }
    const keys = Object.keys(component).join(',');
    throw new Error(
      `Argument appears to not be a ReactComponent. Keys: ${keys}`,
    );
  }
  return fiber;
}

function getPublicInstanceOfHostFiber(
  hostFiber: Fiber | null,
): PublicInstance | null {
  return hostFiber === null ? null : getPublicInstance(hostFiber.stateNode);
}

export function findHostInstance(component: Object): PublicInstance | null {
  return getPublicInstanceOfHostFiber(
    findCurrentHostFiber(getFiberOfComponent(component)),
  );
}

export function findHostInstanceWithWarning(
  component: Object,
  methodName: string,
): PublicInstance | null {
  if (__DEV__) {
    const fiber = getFiberOfComponent(component);
    const hostFiber = findCurrentHostFiber(fiber);
    if (hostFiber !== null && hostFiber.mode & StrictLegacyMode) {
      const componentName = getComponentNameFromFiber(fiber) || 'Component';
      if (!didWarnAboutFindNodeInStrictMode[componentName]) {
        didWarnAboutFindNodeInStrictMode[componentName] = true;
        runWithFiberInDEV(hostFiber, () => {
          if (fiber.mode & StrictLegacyMode) {
            console.error(
              '%s is deprecated in StrictMode. ' +
                '%s was passed an instance of %s which is inside StrictMode. ' +
                'Instead, add a ref directly to the element you want to reference. ' +
                'Learn more about using refs safely here: ' +
                'https://react.dev/link/strict-mode-find-node',
              methodName,
              methodName,
              componentName,
            );
          } else {
            console.error(
              '%s is deprecated in StrictMode. ' +
                '%s was passed an instance of %s which renders StrictMode children. ' +
                'Instead, add a ref directly to the element you want to reference. ' +
                'Learn more about using refs safely here: ' +
                'https://react.dev/link/strict-mode-find-node',
              methodName,
              methodName,
              componentName,
            );
          }
        });
      }
    }
    return getPublicInstanceOfHostFiber(hostFiber);
  }
  return findHostInstance(component);
}

export function findHostInstanceWithNoPortals(
  fiber: Fiber,
): PublicInstance | null {
  return getPublicInstanceOfHostFiber(findCurrentHostFiberWithNoPortals(fiber));
}

// `tag` and `concurrentUpdatesByDefaultOverride` are ignored.
export function createContainer(
  containerInfo: Container,
  tag: RootTag,
  hydrationCallbacks: null | SuspenseHydrationCallbacks,
  isStrictMode: boolean,
  concurrentUpdatesByDefaultOverride: null | boolean,
  identifierPrefix: string,
  onUncaughtError: OnError,
  onCaughtError: OnCaughtError,
  onRecoverableError: OnError,
  onDefaultTransitionIndicator: () => void | (() => void),
  transitionCallbacks: null | TransitionTracingCallbacks,
): OpaqueRoot {
  const root = createFiberRoot(
    containerInfo,
    false,
    null,
    hydrationCallbacks,
    isStrictMode,
    identifierPrefix,
    null,
    onUncaughtError,
    onCaughtError,
    onRecoverableError,
    onDefaultTransitionIndicator,
    transitionCallbacks,
  );
  registerDefaultIndicator(onDefaultTransitionIndicator);
  return root;
}

// `tag` and `concurrentUpdatesByDefaultOverride` are ignored.
export function createHydrationContainer(
  initialChildren: ReactNodeList,
  callback: ?Function,
  containerInfo: Container,
  tag: RootTag,
  hydrationCallbacks: null | SuspenseHydrationCallbacks,
  isStrictMode: boolean,
  concurrentUpdatesByDefaultOverride: null | boolean,
  identifierPrefix: string,
  onUncaughtError: OnError,
  onCaughtError: OnCaughtError,
  onRecoverableError: OnError,
  onDefaultTransitionIndicator: () => void | (() => void),
  transitionCallbacks: null | TransitionTracingCallbacks,
  formState: ReactFormState<any, any> | null,
): OpaqueRoot {
  const root = createFiberRoot(
    containerInfo,
    true,
    initialChildren,
    hydrationCallbacks,
    isStrictMode,
    identifierPrefix,
    formState,
    onUncaughtError,
    onCaughtError,
    onRecoverableError,
    onDefaultTransitionIndicator,
    transitionCallbacks,
  );
  registerDefaultIndicator(onDefaultTransitionIndicator);
  root.context = getContextForSubtree(null);

  // The initial render of a hydration root has to match the server's output, so
  // the update that schedules it carries no payload: only the callback, if any.
  const current = root.current;
  const lane = getBumpedLaneForHydrationByLane(requestUpdateLane(current));
  const update = createUpdate(lane);
  update.callback = callback != null ? callback : null;
  enqueueUpdate(current, update, lane);
  startUpdateTimerByLane(lane, 'hydrateRoot()', null);
  scheduleInitialHydrationOnRoot(root, lane);
  return root;
}

export function updateContainer(
  element: ReactNodeList,
  container: OpaqueRoot,
  parentComponent: ?component(...props: any),
  callback: ?Function,
): Lane {
  const lane = requestUpdateLane(container.current);
  updateContainerAtLane(lane, element, container, parentComponent, callback);
  return lane;
}

export function updateContainerSync(
  element: ReactNodeList,
  container: OpaqueRoot,
  parentComponent: ?component(...props: any),
  callback: ?Function,
): Lane {
  updateContainerAtLane(
    SyncLane,
    element,
    container,
    parentComponent,
    callback,
  );
  return SyncLane;
}

function updateContainerAtLane(
  lane: Lane,
  element: ReactNodeList,
  container: OpaqueRoot,
  parentComponent: ?component(...props: any),
  callback: ?Function,
): void {
  const rootFiber = container.current;
  if (__DEV__) {
    onScheduleRoot(container, element);
  }
  if (enableSchedulingProfiler) {
    markRenderScheduled(lane);
  }

  const context = getContextForSubtree(parentComponent);
  if (container.context === null) {
    container.context = context;
  } else {
    container.pendingContext = context;
  }

  if (__DEV__) {
    if (
      ReactCurrentFiberIsRendering &&
      ReactCurrentFiberCurrent !== null &&
      !didWarnAboutNestedUpdates
    ) {
      didWarnAboutNestedUpdates = true;
      console.error(
        'Render methods should be a pure function of props and state; ' +
          'triggering nested component updates from render is not allowed. ' +
          'If necessary, trigger nested updates in componentDidUpdate.\n\n' +
          'Check the render method of %s.',
        getComponentNameFromFiber(ReactCurrentFiberCurrent) || 'Unknown',
      );
    }
  }

  const update = createUpdate(lane);
  // React DevTools reads the property `element`.
  update.payload = {element};
  if (callback !== undefined && callback !== null) {
    if (__DEV__) {
      if (typeof callback !== 'function') {
        console.error(
          'Expected the last optional `callback` argument to be a ' +
            'function. Instead received: %s.',
          callback,
        );
      }
    }
    update.callback = callback;
  }

  const root = enqueueUpdate(rootFiber, update, lane);
  if (root !== null) {
    startUpdateTimerByLane(lane, 'root.render()', null);
    scheduleUpdateOnFiber(root, rootFiber, lane);
    entangleTransitions(root, rootFiber, lane);
  }
}

export function getPublicRootInstance(
  container: OpaqueRoot,
): component(...props: any) | PublicInstance | null {
  const child = container.current.child;
  if (!child) {
    return null;
  }
  return child.tag === HostSingleton || child.tag === HostComponent
    ? getPublicInstance(child.stateNode)
    : child.stateNode;
}

function scheduleRenderOnFiber(fiber: Fiber, lane: Lane): void {
  const root = enqueueConcurrentRenderForLane(fiber, lane);
  if (root !== null) {
    scheduleUpdateOnFiber(root, fiber, lane);
  }
}

function isDehydratedBoundaryTag(fiber: Fiber): boolean {
  return fiber.tag === SuspenseComponent || fiber.tag === ActivityComponent;
}

function raiseRetryLane(fiber: Fiber, retryLane: Lane) {
  const state = fiber.memoizedState;
  if (state !== null && state.dehydrated !== null) {
    state.retryLane = higherPriorityLane(state.retryLane, retryLane);
  }
}

// While the boundary stays dehydrated, the thenables that resolve inside it retry
// it at this lane or a higher one.
function markRetryLaneIfNotHydrated(fiber: Fiber, retryLane: Lane) {
  raiseRetryLane(fiber, retryLane);
  if (fiber.alternate) {
    raiseRetryLane(fiber.alternate, retryLane);
  }
}

export function attemptSynchronousHydration(fiber: Fiber): void {
  if (fiber.tag === HostRoot) {
    const root: FiberRoot = fiber.stateNode;
    if (isRootDehydrated(root)) {
      flushRoot(root, getHighestPriorityPendingLanes(root));
    }
  } else if (isDehydratedBoundaryTag(fiber)) {
    scheduleRenderOnFiber(fiber, SyncLane);
    flushSyncWork();
    markRetryLaneIfNotHydrated(fiber, SyncLane);
  }
}

// The two below ignore a HostRoot: its priority can only be raised by flushing it
// synchronously, and a root is not supposed to suspend on I/O.
export function attemptContinuousHydration(fiber: Fiber): void {
  if (isDehydratedBoundaryTag(fiber)) {
    scheduleRenderOnFiber(fiber, SelectiveHydrationLane);
    markRetryLaneIfNotHydrated(fiber, SelectiveHydrationLane);
  }
}

export function attemptHydrationAtCurrentPriority(fiber: Fiber): void {
  if (isDehydratedBoundaryTag(fiber)) {
    const lane = getBumpedLaneForHydrationByLane(requestUpdateLane(fiber));
    scheduleRenderOnFiber(fiber, lane);
    markRetryLaneIfNotHydrated(fiber, lane);
  }
}

let shouldErrorImpl: Fiber => ?boolean = fiber => null;
let shouldSuspendImpl = (fiber: Fiber) => false;

export function shouldError(fiber: Fiber): ?boolean {
  return shouldErrorImpl(fiber);
}

export function shouldSuspend(fiber: Fiber): boolean {
  return shouldSuspendImpl(fiber);
}

// The functions below, up to injectIntoDevTools, are handed to DevTools in DEV.

// Copies the containers along `path` and lets `edit` change the copy of the
// innermost one, to which the last key of the path refers.
function copyWithEdit(
  obj: Object | Array<any>,
  path: Path,
  index: number,
  edit: (container: any, key: string | number) => void,
): $FlowFixMe {
  const key = path[index];
  const updated: any = isArray(obj) ? obj.slice() : {...obj};
  if (index + 1 === path.length) {
    edit(updated, key);
  } else {
    // $FlowFixMe[incompatible-use]
    updated[key] = copyWithEdit(obj[key], path, index + 1, edit);
  }
  return updated;
}

function removeKey(container: any, key: string | number): void {
  if (isArray(container)) {
    container.splice(key as any as number, 1);
  } else {
    delete container[key];
  }
}

function copyWithSet(obj: Object | Array<any>, path: Path, value: any): any {
  return path.length === 0
    ? value
    : copyWithEdit(obj, path, 0, (container, key) => {
        container[key] = value;
      });
}

function copyWithDelete(obj: Object | Array<any>, path: Path): any {
  return copyWithEdit(obj, path, 0, removeKey);
}

// The paths may differ in their last key only.
function copyWithRename(
  obj: Object | Array<any>,
  oldPath: Path,
  newPath: Path,
): any {
  if (oldPath.length !== newPath.length) {
    console.warn('copyWithRename() expects paths of the same length');
    return;
  }
  for (let i = 0; i < newPath.length - 1; i++) {
    if (oldPath[i] !== newPath[i]) {
      console.warn(
        'copyWithRename() expects paths to be the same except for the deepest key',
      );
      return;
    }
  }
  return copyWithEdit(obj, oldPath, 0, (container, oldKey) => {
    container[newPath[oldPath.length - 1]] = container[oldKey];
    removeKey(container, oldKey);
  });
}

// `id` is the index of the hook among the fiber's stateful hooks.
function editHookState(fiber: Fiber, id: number, edit: (state: any) => any) {
  let hook = fiber.memoizedState;
  for (; hook !== null && id > 0; id--) {
    hook = hook.next;
  }
  if (hook !== null) {
    hook.memoizedState = hook.baseState = edit(hook.memoizedState);
    // No update is queued (useReducer has no action that would fit), so React
    // would bail out of the render: new props keep it from doing that.
    fiber.memoizedProps = {...fiber.memoizedProps};
    scheduleRenderOnFiber(fiber, SyncLane);
  }
}

function overrideHookState(fiber: Fiber, id: number, path: Path, value: any) {
  editHookState(fiber, id, state => copyWithSet(state, path, value));
}

function overrideHookStateDeletePath(fiber: Fiber, id: number, path: Path) {
  editHookState(fiber, id, state => copyWithDelete(state, path));
}

function overrideHookStateRenamePath(
  fiber: Fiber,
  id: number,
  oldPath: Path,
  newPath: Path,
) {
  editHookState(fiber, id, state => copyWithRename(state, oldPath, newPath));
}

function setPendingProps(fiber: Fiber, props: any) {
  fiber.pendingProps = props;
  if (fiber.alternate) {
    fiber.alternate.pendingProps = props;
  }
  scheduleRenderOnFiber(fiber, SyncLane);
}

function overrideProps(fiber: Fiber, path: Path, value: any) {
  setPendingProps(fiber, copyWithSet(fiber.memoizedProps, path, value));
}

function overridePropsDeletePath(fiber: Fiber, path: Path) {
  setPendingProps(fiber, copyWithDelete(fiber.memoizedProps, path));
}

function overridePropsRenamePath(fiber: Fiber, oldPath: Path, newPath: Path) {
  setPendingProps(fiber, copyWithRename(fiber.memoizedProps, oldPath, newPath));
}

function scheduleUpdate(fiber: Fiber) {
  scheduleRenderOnFiber(fiber, SyncLane);
}

function scheduleRetry(fiber: Fiber) {
  scheduleRenderOnFiber(fiber, claimNextRetryLane());
}

function setErrorHandler(newShouldErrorImpl: Fiber => ?boolean) {
  shouldErrorImpl = newShouldErrorImpl;
}

function setSuspenseHandler(newShouldSuspendImpl: Fiber => boolean) {
  shouldSuspendImpl = newShouldSuspendImpl;
}

function getCurrentFiberForDevTools() {
  return ReactCurrentFiberCurrent;
}

function getLaneLabelMap(): Map<Lane, string> | null {
  if (!enableSchedulingProfiler) {
    return null;
  }
  const map: Map<Lane, string> = new Map();
  // Doubled, not shifted: the last lane's key is a positive number.
  let lane = 1;
  for (let index = 0; index < TotalLanes; index++) {
    map.set(lane, getLabelForLane(lane) as any);
    lane *= 2;
  }
  return map;
}

export function injectIntoDevTools(): boolean {
  const internals: Object = {
    bundleType: __DEV__ ? 1 : 0,
    version: rendererVersion,
    rendererPackageName,
    currentDispatcherRef: ReactSharedInternals,
    reconcilerVersion: ReactVersion,
  };
  if (extraDevToolsConfig !== null) {
    internals.rendererConfig = extraDevToolsConfig as RendererInspectionConfig;
  }
  if (__DEV__) {
    assign(internals, {
      overrideHookState,
      overrideHookStateDeletePath,
      overrideHookStateRenamePath,
      overrideProps,
      overridePropsDeletePath,
      overridePropsRenamePath,
      scheduleUpdate,
      scheduleRetry,
      setErrorHandler,
      setSuspenseHandler,
      scheduleRefresh,
      scheduleRoot,
      setRefreshHandler,
      getCurrentFiber: getCurrentFiberForDevTools,
    });
  }
  if (enableSchedulingProfiler) {
    // DevTools detects the Timeline profiler by the presence of these two.
    internals.getLaneLabelMap = getLaneLabelMap;
    internals.injectProfilingHooks = injectProfilingHooks;
  }
  return injectInternals(internals);
}
