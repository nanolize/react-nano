/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

/* eslint-disable react-internal/prod-error-codes */

import type {ReactContext, StartTransitionOptions, Usable, Thenable, Awaited} from 'shared/ReactTypes';
import type {Fiber, FiberRoot, Dispatcher, HookType, MemoCache} from './ReactInternalTypes';
import type {Lanes, Lane} from './ReactFiberLane';
import type {HookFlags} from './ReactHookEffectTags';
import type {Flags} from './ReactFiberFlags';
import type {TransitionStatus} from './ReactFiberConfig';
import type {ScheduledGesture} from './ReactFiberGestureScheduler';
import type {ThenableState} from './ReactFiberThenable';
import type {Transition} from 'react/src/ReactStartTransition';

// The modules below import each other in circles: keep the order of the imports.
import {HostTransitionContext, NotPendingTransition, setCurrentUpdatePriority, getCurrentUpdatePriority} from './ReactFiberConfig';
import ReactSharedInternals from 'shared/ReactSharedInternals';
import {enableSchedulingProfiler, enableTransitionTracing, enableLegacyCache, enableNoCloningMemoCache, enableViewTransition, enableGestureTransition} from 'shared/ReactFeatureFlags';
import {REACT_CONTEXT_TYPE, REACT_RECOVERABLE_TYPE, REACT_MEMO_CACHE_SENTINEL} from 'shared/ReactSymbols';
import {NoMode, StrictEffectsMode, StrictLegacyMode} from './ReactTypeOfMode';
import {NoLane, SyncLane, OffscreenLane, DeferredLane, NoLanes, isSubsetOfLanes, includesBlockingLane, includesOnlyNonUrgentLanes, mergeLanes, removeLanes, intersectLanes, isTransitionLane, markRootEntangled, includesSomeLane, isGestureRender, GestureLane, UpdateLanes} from './ReactFiberLane';
import {ContinuousEventPriority, higherEventPriority} from './ReactEventPriorities';
import {readContext, checkIfContextChanged} from './ReactFiberNewContext';
import {HostRoot, CacheComponent, HostComponent} from './ReactWorkTags';
import {LayoutStatic, Passive as PassiveEffect, PassiveStatic, StaticMask, Update as UpdateEffect, StoreConsistency, MountLayoutDev, MountPassiveDev, FormReset} from './ReactFiberFlags';
import {NoFlags as HookNoFlags, HasEffect as HookHasEffect, Layout as HookLayout, Passive as HookPassive, Insertion as HookInsertion} from './ReactHookEffectTags';
import {getWorkInProgressRoot, getWorkInProgressRootRenderLanes, scheduleUpdateOnFiber, requestUpdateLane, requestDeferredLane, markSkippedUpdateLanes, isInvalidExecutionContextForEventFunction} from './ReactFiberWorkLoop';
import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import is from 'shared/objectIs';
import isArray from 'shared/isArray';
import {markWorkInProgressReceivedUpdate, checkIfWorkInProgressReceivedUpdate} from './ReactFiberBeginWork';
import {getIsHydrating, tryToClaimNextHydratableFormMarkerInstance} from './ReactFiberHydrationContext';
import {markStateUpdateScheduled, setIsStrictModeForDevtools} from './ReactFiberDevToolsHook';
import {startUpdateTimerByLane, startHostActionTimer} from './ReactProfilerTimer';
import {createCache} from './ReactFiberCacheComponent';
import {createUpdate as createLegacyQueueUpdate, enqueueUpdate as enqueueLegacyQueueUpdate, entangleTransitions as entangleLegacyQueueTransitions} from './ReactFiberClassUpdateQueue';
import {enqueueConcurrentHookUpdate, enqueueConcurrentHookUpdateAndEagerlyBailout, enqueueConcurrentRenderForLane} from './ReactFiberConcurrentUpdates';
import {getTreeId} from './ReactFiberTreeContext';
import {now} from './Scheduler';
import {trackUsedThenable, checkIfUseWrappedInTryCatch, checkIfUseWasUsedBefore, createThenableState, SuspenseException, SuspenseActionException} from './ReactFiberThenable';
import {peekEntangledActionLane, peekEntangledActionThenable, chainThenableValue} from './ReactFiberAsyncAction';
import {requestTransitionLane} from './ReactFiberRootScheduler';
import {isCurrentTreeHidden} from './ReactFiberHiddenContext';
import {requestCurrentTransition} from './ReactFiberTransition';
import {callComponentInDEV} from './ReactFiberCallUserSpace';
import {scheduleGesture} from './ReactFiberGestureScheduler';
import noop from 'shared/noop';

export type Update<S, A> = {
  // With the OffscreenLane bit when the update was made in a hidden tree.
  lane: Lane,
  // Of an optimistic update: the lane of its transition, whose render drops the update.
  revertLane: Lane,
  action: A,
  hasEagerState: boolean,
  eagerState: S | null,
  next: Update<S, A>,
  gesture: null | ScheduledGesture, // enableGestureTransition
};

export type UpdateQueue<S, A> = {
  // The last update of a circular list.
  pending: Update<S, A> | null,
  // A superset of the transition lanes that are pending in the queue.
  lanes: Lanes,
  dispatch: (A => mixed) | null,
  lastRenderedReducer: ((S, A) => S) | null,
  lastRenderedState: S | null,
};

// The hooks of a component are a linked list on the fiber's memoizedState.
export type Hook = {
  memoizedState: any,
  baseState: any,
  // The last update of a circular list: the updates that baseState does not include.
  baseQueue: Update<any, any> | null,
  queue: any,
  next: Hook | null,
};

// Shared by the Effect objects of all renders: `destroy` is the cleanup of the mounted effect.
type EffectInstance = {
  destroy: void | (() => void),
};

export type Effect = {
  tag: HookFlags,
  inst: EffectInstance,
  create: EffectCreate,
  deps: Deps,
  next: Effect,
};

type StoreInstance<T> = {
  value: T,
  getSnapshot: () => T,
};

type EventFunctionPayload<F> = {
  ref: {impl: F},
  nextImpl: F,
};

export type FunctionComponentUpdateQueue = {
  // The last effect of a circular list.
  lastEffect: Effect | null,
  events: Array<EventFunctionPayload<any>> | null,
  // Snapshots to compare with their stores before the commit.
  stores: Array<StoreInstance<any>> | null,
  memoCache: MemoCache | null,
};

type BasicStateAction<S> = (S => S) | S;

type EffectCreate = () => (() => void) | void;
type Deps = Array<mixed> | void | null;

type Dispatch<A> = A => void;

const didWarnAboutMismatchedHooksForComponent = new Set<string | null>();
const didWarnAboutUseWrappedInTryCatch = new Set<string | null>();
const didWarnAboutAsyncClientComponent = new Set<string | null>();
const didWarnAboutUseFormState = new Set<string | null>();
let didWarnUncachedGetSnapshot = false;

let renderLanes: Lanes = NoLanes;
let currentlyRenderingFiber: Fiber = null as any;

// The hooks that the last hook call worked on, of the current and of the work-in-progress fiber.
let currentHook: Hook | null = null;
let workInProgressHook: Hook | null = null;

// Whether a render phase update was scheduled in any pass of this render, and in this pass.
let didScheduleRenderPhaseUpdate: boolean = false;
let didScheduleRenderPhaseUpdateDuringThisPass: boolean = false;
let shouldDoubleInvokeUserFnsInHooksDEV: boolean = false;
let localIdCounter: number = 0;
let thenableIndexCounter: number = 0;
let thenableState: ThenableState | null = null;

// For ids made outside hydration, which are therefore not stable across render attempts.
let globalClientIdCounter: number = 0;

const RE_RENDER_LIMIT = 25;

const reactBug = 'This is a bug in React. Please file an issue.';

let currentHookNameInDev: ?HookType = null;
// The hooks of the first render in call order, which later renders are checked against.
let hookTypesDev: Array<HookType> | null = null;
let hookTypesUpdateIndexDev: number = -1;
// Set while a component is hot reloaded: every hook with dependencies runs again.
let ignorePreviousDependencies: boolean = false;

function isFirstWarning(warned: Set<string | null>, name: string | null) {
  if (warned.has(name)) {
    return false;
  }
  warned.add(name);
  return true;
}

function mountHookTypesDev(): void {
  const hookName: HookType = currentHookNameInDev as any;
  if (hookTypesDev === null) {
    hookTypesDev = [hookName];
  } else {
    hookTypesDev.push(hookName);
  }
}

function updateHookTypesDev(): void {
  const hookName: HookType = currentHookNameInDev as any;
  if (hookTypesDev !== null && hookTypesDev[++hookTypesUpdateIndexDev] !== hookName) {
    warnOnHookMismatchInDev(hookTypesDev, hookName);
  }
}

function checkDepsAreArrayDev(deps: mixed): void {
  if (deps !== undefined && deps !== null && !isArray(deps)) {
    console.error(
      '%s received a final argument that is not an array (instead, received `%s`). When specified, the final argument must be an array.',
      currentHookNameInDev,
      typeof deps,
    );
  }
}

function warnOnHookMismatchInDev(hookTypes: Array<HookType>, currentHookName: HookType): void {
  const componentName = getComponentNameFromFiber(currentlyRenderingFiber);
  if (!isFirstWarning(didWarnAboutMismatchedHooksForComponent, componentName)) {
    return;
  }
  let table = '';
  for (let i = 0; i <= hookTypesUpdateIndexDev; i++) {
    table +=
      `${i + 1}. ${hookTypes[i]}`.padEnd(30) +
      (i === hookTypesUpdateIndexDev ? currentHookName : hookTypes[i]) +
      '\n';
  }
  console.error(
    'React has detected a change in the order of Hooks called by %s. This will lead to bugs and errors if not fixed. For more information, read the Rules of Hooks: https://react.dev/link/rules-of-hooks\n\n' +
      '   Previous render            Next render\n' +
      '   ------------------------------------------------------\n' +
      '%s' +
      '   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^\n',
    componentName,
    table,
  );
}

function warnOnUseFormStateInDev(): void {
  const componentName = getComponentNameFromFiber(currentlyRenderingFiber);
  if (isFirstWarning(didWarnAboutUseFormState, componentName)) {
    console.error(
      'ReactDOM.useFormState has been renamed to React.useActionState. Please update %s to use React.useActionState.',
      componentName,
    );
  }
}

// Sees native async functions only; a transpiled one is caught where its promise is thrown.
function warnIfAsyncClientComponent(Component: Function) {
  const tag = Object.prototype.toString.call(Component);
  if (tag !== '[object AsyncFunction]' && tag !== '[object AsyncGeneratorFunction]') {
    return;
  }
  const componentName = getComponentNameFromFiber(currentlyRenderingFiber);
  if (isFirstWarning(didWarnAboutAsyncClientComponent, componentName)) {
    console.error(
      "%s is an async Client Component. Only Server Components can be async at the moment. This error is often caused by accidentally adding `'use client'` to a module that was originally written for the server.",
      componentName === null ? 'An unknown Component' : `<${componentName}>`,
    );
  }
}

function throwInvalidHookError() {
  throw new Error(
    'Invalid hook call. Hooks can only be called inside of the body of a function component. This could happen for one of the following reasons:\n' +
      '1. You might have mismatching versions of React and the renderer (such as React DOM)\n' +
      '2. You might be breaking the Rules of Hooks\n' +
      '3. You might have more than one copy of React in the same app\n' +
      'See https://react.dev/link/invalid-hook-call for tips about how to debug and fix this problem.',
  );
}

function areHookInputsEqual(nextDeps: Array<mixed>, prevDeps: Array<mixed> | null): boolean {
  if (__DEV__ && ignorePreviousDependencies) {
    return false;
  }
  if (prevDeps === null) {
    if (__DEV__) {
      console.error(
        '%s received a final argument during this render, but not during the previous render. Even though the final argument is optional, its type cannot change between renders.',
        currentHookNameInDev,
      );
    }
    return false;
  }
  if (__DEV__ && nextDeps.length !== prevDeps.length) {
    console.error(
      'The final argument passed to %s changed size between renders. The order and size of this array must remain constant.\n\n' +
        'Previous: %s\n' +
        'Incoming: %s',
      currentHookNameInDev,
      `[${prevDeps.join(', ')}]`,
      `[${nextDeps.join(', ')}]`,
    );
  }
  for (let i = 0; i < prevDeps.length && i < nextDeps.length; i++) {
    if (!is(nextDeps[i], prevDeps[i])) {
      return false;
    }
  }
  return true;
}

function isThenable(value: mixed): boolean {
  return value !== null && typeof value === 'object' && typeof value.then === 'function';
}

function callComponent<Props, SecondArg>(
  Component: (p: Props, arg: SecondArg) => any,
  props: Props,
  secondArg: SecondArg,
): any {
  return __DEV__ ? callComponentInDEV(Component, props, secondArg) : Component(props, secondArg);
}

// A component without state from its last render counts as mounting, also when it updates.
function getDispatcher(current: Fiber | null, checkHookTypes: boolean): Dispatcher {
  const isUpdate = current !== null && current.memoizedState !== null;
  if (__DEV__) {
    return isUpdate
      ? HooksDispatcherOnUpdateInDEV
      : checkHookTypes && hookTypesDev !== null
        ? HooksDispatcherOnMountWithHookTypesInDEV
        : HooksDispatcherOnMountInDEV;
  }
  return isUpdate ? HooksDispatcherOnUpdate : HooksDispatcherOnMount;
}

export function renderWithHooks<Props, SecondArg>(
  current: Fiber | null,
  workInProgress: Fiber,
  Component: (p: Props, arg: SecondArg) => any,
  props: Props,
  secondArg: SecondArg,
  nextRenderLanes: Lanes,
): any {
  renderLanes = nextRenderLanes;
  currentlyRenderingFiber = workInProgress;

  if (__DEV__) {
    hookTypesDev = current !== null ? (current._debugHookTypes as any) : null;
    hookTypesUpdateIndexDev = -1;
    ignorePreviousDependencies = current !== null && current.type !== workInProgress.type;
    warnIfAsyncClientComponent(Component);
  }

  workInProgress.memoizedState = null;
  workInProgress.updateQueue = null;
  workInProgress.lanes = NoLanes;

  ReactSharedInternals.H = getDispatcher(current, true);

  // The second pass of a Strict Mode render reuses the hook state of the first, so it is
  // the first pass that calls user functions twice: `use` needs the inputs of the pass
  // that made its thenable.
  const shouldDoubleRenderDEV = __DEV__ && (workInProgress.mode & StrictLegacyMode) !== NoMode;

  shouldDoubleInvokeUserFnsInHooksDEV = shouldDoubleRenderDEV;
  let children = callComponent(Component, props, secondArg);
  shouldDoubleInvokeUserFnsInHooksDEV = false;

  if (didScheduleRenderPhaseUpdateDuringThisPass) {
    children = renderWithHooksAgain(workInProgress, Component, props, secondArg);
  }

  if (shouldDoubleRenderDEV) {
    setIsStrictModeForDevtools(true);
    try {
      children = renderWithHooksAgain(workInProgress, Component, props, secondArg);
    } finally {
      setIsStrictModeForDevtools(false);
    }
  }

  finishRenderingHooks(current, workInProgress);
  return children;
}

function finishRenderingHooks(current: Fiber | null, workInProgress: Fiber): void {
  if (__DEV__) {
    workInProgress._debugHookTypes = hookTypesDev;
    // DevTools reads the thenables off the dependencies.
    const dependencies = workInProgress.dependencies;
    if (dependencies !== null) {
      dependencies._debugThenableState = thenableState;
    } else if (thenableState !== null) {
      workInProgress.dependencies = {
        lanes: NoLanes,
        firstContext: null,
        _debugThenableState: thenableState,
      };
    }
    checkIfUseWasUsedBefore(workInProgress, thenableState);
  }

  ReactSharedInternals.H = ContextOnlyDispatcher;

  const didRenderTooFewHooks = currentHook !== null && currentHook.next !== null;

  renderLanes = NoLanes;
  currentlyRenderingFiber = null as any;
  currentHook = null;
  workInProgressHook = null;

  if (__DEV__) {
    currentHookNameInDev = null;
    hookTypesDev = null;
    hookTypesUpdateIndexDev = -1;
    if (current !== null && (current.flags & StaticMask) !== (workInProgress.flags & StaticMask)) {
      console.error(
        'Internal React error: Expected static flag was missing. Please notify the React team.',
      );
    }
  }

  didScheduleRenderPhaseUpdate = false;
  // localIdCounter stays for checkDidRenderIdHook.
  thenableIndexCounter = 0;
  thenableState = null;

  if (didRenderTooFewHooks) {
    throw new Error(
      'Rendered fewer hooks than expected. This may be caused by an accidental early return statement.',
    );
  }

  // Contexts have no hook to compare them: without other changes they decide the bailout.
  if (current !== null && !checkIfWorkInProgressReceivedUpdate()) {
    const currentDependencies = current.dependencies;
    if (currentDependencies !== null && checkIfContextChanged(currentDependencies)) {
      markWorkInProgressReceivedUpdate();
    }
  }

  if (__DEV__ && checkIfUseWrappedInTryCatch()) {
    const componentName = getComponentNameFromFiber(workInProgress) || 'Unknown';
    // An async component suspending with `use` gets here too, and has its own warning.
    if (
      !didWarnAboutUseWrappedInTryCatch.has(componentName) &&
      !didWarnAboutAsyncClientComponent.has(componentName)
    ) {
      didWarnAboutUseWrappedInTryCatch.add(componentName);
      console.error(
        '`use` was called from inside a try/catch block. This is not allowed and can lead to unexpected behavior. To handle errors triggered by `use`, wrap your component in a error boundary.',
      );
    }
  }
}

// For a component that suspended, whose module state here is still that of the attempt.
export function replaySuspendedComponentWithHooks<Props, SecondArg>(
  current: Fiber | null,
  workInProgress: Fiber,
  Component: (p: Props, arg: SecondArg) => any,
  props: Props,
  secondArg: SecondArg,
): any {
  if (__DEV__) {
    hookTypesUpdateIndexDev = -1;
    ignorePreviousDependencies = current !== null && current.type !== workInProgress.type;
  }
  // Dropped rather than reset as for other passes, for unmount effects to come out right.
  workInProgress.updateQueue = null;
  const children = renderWithHooksAgain(workInProgress, Component, props, secondArg);
  finishRenderingHooks(current, workInProgress);
  return children;
}

// Passes over the component, reusing the hook state, until one schedules no render phase update.
function renderWithHooksAgain<Props, SecondArg>(
  workInProgress: Fiber,
  Component: (p: Props, arg: SecondArg) => any,
  props: Props,
  secondArg: SecondArg,
): any {
  currentlyRenderingFiber = workInProgress;

  let numberOfReRenders: number = 0;
  let children;
  do {
    if (didScheduleRenderPhaseUpdateDuringThisPass) {
      // The new state may lead to other thenables.
      thenableState = null;
    }
    thenableIndexCounter = 0;
    didScheduleRenderPhaseUpdateDuringThisPass = false;

    if (numberOfReRenders++ >= RE_RENDER_LIMIT) {
      throw new Error(
        'Too many re-renders. React limits the number of renders to prevent an infinite loop.',
      );
    }

    currentHook = null;
    workInProgressHook = null;

    const updateQueue: FunctionComponentUpdateQueue | null = workInProgress.updateQueue as any;
    if (updateQueue != null) {
      updateQueue.lastEffect = null;
      updateQueue.events = null;
      updateQueue.stores = null;
      // The memo cache keeps its data.
      if (updateQueue.memoCache != null) {
        updateQueue.memoCache.index = 0;
      }
    }

    if (__DEV__) {
      // A hot reload ignores dependencies in the first pass only, or the passes would not end.
      ignorePreviousDependencies = false;
      hookTypesUpdateIndexDev = -1;
    }

    ReactSharedInternals.H = __DEV__ ? HooksDispatcherOnRerenderInDEV : HooksDispatcherOnRerender;

    children = callComponent(Component, props, secondArg);
  } while (didScheduleRenderPhaseUpdateDuringThisPass);
  return children;
}

export function renderTransitionAwareHostComponentWithHooks(
  current: Fiber | null,
  workInProgress: Fiber,
  lanes: Lanes,
): TransitionStatus {
  return renderWithHooks(current, workInProgress, TransitionAwareHostComponent, null, null, lanes);
}

// The hooks of a host component that startHostTransition made stateful.
export function TransitionAwareHostComponent(): TransitionStatus {
  const dispatcher: any = ReactSharedInternals.H;
  const [maybeThenable] = dispatcher.useState();
  const status =
    typeof maybeThenable.then === 'function' ? useThenable(maybeThenable) : maybeThenable;

  // The second state is an object that requestFormReset replaces.
  const [nextResetState] = dispatcher.useState();
  const prevResetState = currentHook !== null ? currentHook.memoizedState : null;
  if (prevResetState !== nextResetState) {
    currentlyRenderingFiber.flags |= FormReset;
  }
  return status;
}

// To be called right after renderWithHooks, of whose result it is a part.
export function checkDidRenderIdHook(): boolean {
  const didRenderIdHook = localIdCounter !== 0;
  localIdCounter = 0;
  return didRenderIdHook;
}

export function bailoutHooks(current: Fiber, workInProgress: Fiber, lanes: Lanes): void {
  workInProgress.updateQueue = current.updateQueue;
  workInProgress.flags &= ~(
    PassiveEffect |
    UpdateEffect |
    strictEffectsFlagDEV(workInProgress, MountPassiveDev | MountLayoutDev)
  );
  current.lanes = removeLanes(current.lanes, lanes);
}

// The work loop may still replay the component: the rest is reset when it unwinds.
export function resetHooksAfterThrow(): void {
  currentlyRenderingFiber = null as any;
  ReactSharedInternals.H = ContextOnlyDispatcher;
}

export function resetHooksOnUnwind(workInProgress: Fiber): void {
  if (didScheduleRenderPhaseUpdate) {
    // Render phase updates do not outlive the render; only processed hooks are in this list.
    for (let hook: Hook | null = workInProgress.memoizedState; hook !== null; hook = hook.next) {
      const queue = hook.queue;
      if (queue !== null) {
        queue.pending = null;
      }
    }
    didScheduleRenderPhaseUpdate = false;
  }

  renderLanes = NoLanes;
  currentlyRenderingFiber = null as any;
  currentHook = null;
  workInProgressHook = null;

  if (__DEV__) {
    hookTypesDev = null;
    hookTypesUpdateIndexDev = -1;
    currentHookNameInDev = null;
  }

  didScheduleRenderPhaseUpdateDuringThisPass = false;
  localIdCounter = 0;
  thenableIndexCounter = 0;
  thenableState = null;
}

function createHook(): Hook {
  return {
    memoizedState: null,
    baseState: null,
    baseQueue: null,
    queue: null,
    next: null,
  };
}

function appendWorkInProgressHook(hook: Hook): Hook {
  if (workInProgressHook === null) {
    currentlyRenderingFiber.memoizedState = hook;
  } else {
    workInProgressHook.next = hook;
  }
  return (workInProgressHook = hook);
}

function mountWorkInProgressHook(): Hook {
  return appendWorkInProgressHook(createHook());
}

// The work-in-progress hook of the pass before when there is one, else a clone of the current hook.
function updateWorkInProgressHook(): Hook {
  const current = currentlyRenderingFiber.alternate;
  const nextCurrentHook: null | Hook =
    currentHook !== null ? currentHook.next : current !== null ? current.memoizedState : null;
  const nextWorkInProgressHook: null | Hook =
    workInProgressHook !== null ? workInProgressHook.next : currentlyRenderingFiber.memoizedState;

  if (nextWorkInProgressHook !== null) {
    currentHook = nextCurrentHook;
    return (workInProgressHook = nextWorkInProgressHook);
  }
  if (nextCurrentHook === null) {
    if (current === null) {
      // Unreachable while useThenable switches back to the mount dispatcher in time.
      throw new Error('Update hook called on initial render. This is likely a bug in React. Please file an issue.');
    }
    throw new Error('Rendered more hooks than during the previous render.');
  }
  currentHook = nextCurrentHook;
  const hook = createHook();
  hook.memoizedState = nextCurrentHook.memoizedState;
  hook.baseState = nextCurrentHook.baseState;
  hook.baseQueue = nextCurrentHook.baseQueue;
  hook.queue = nextCurrentHook.queue;
  return appendWorkInProgressHook(hook);
}

function getComponentUpdateQueue(): FunctionComponentUpdateQueue {
  let updateQueue: FunctionComponentUpdateQueue | null = currentlyRenderingFiber.updateQueue as any;
  if (updateQueue === null) {
    updateQueue = {
      lastEffect: null,
      events: null,
      stores: null,
      memoCache: null,
    };
    currentlyRenderingFiber.updateQueue = updateQueue as any;
  }
  return updateQueue;
}

function getWorkInProgressRootOrThrow(): FiberRoot {
  const root = getWorkInProgressRoot();
  if (root === null) {
    throw new Error('Expected a work-in-progress root. ' + reactBug);
  }
  return root;
}

function useThenable<T>(thenable: Thenable<T>): T {
  const index = thenableIndexCounter++;
  if (thenableState === null) {
    thenableState = createThenableState();
  }
  const result = trackUsedThenable(
    thenableState,
    thenable,
    index,
    __DEV__ ? currentlyRenderingFiber : null,
  );

  // A replayed component starts with the rerender dispatcher; past the last hook of the
  // suspended attempt, the mount or update dispatcher takes over again.
  const fiber = currentlyRenderingFiber;
  const nextWorkInProgressHook =
    workInProgressHook === null ? fiber.memoizedState : workInProgressHook.next;
  if (nextWorkInProgressHook === null) {
    ReactSharedInternals.H = getDispatcher(fiber.alternate, false);
  }
  return result;
}

function use<T>(usable: Usable<T>): T {
  if (usable !== null && typeof usable === 'object') {
    if (typeof usable.then === 'function') {
      return useThenable(usable as any);
    }
    if (usable.$$typeof === REACT_RECOVERABLE_TYPE) {
      // No host after Fiber has to recover this subtree: render through it.
      return undefined as any;
    }
    if (usable.$$typeof === REACT_CONTEXT_TYPE) {
      return readContext(usable as any);
    }
  }
  // eslint-disable-next-line react-internal/safe-string-coercion
  throw new Error('An unsupported type was passed to use(): ' + String(usable));
}

function useMemoCache(size: number): Array<mixed> {
  const updateQueue = getComponentUpdateQueue();
  let memoCache = updateQueue.memoCache;
  if (memoCache == null) {
    const current = currentlyRenderingFiber.alternate;
    const currentUpdateQueue: FunctionComponentUpdateQueue | null =
      current !== null ? (current.updateQueue as any) : null;
    const currentMemoCache = currentUpdateQueue !== null ? currentUpdateQueue.memoCache : null;
    memoCache = updateQueue.memoCache = {
      data:
        currentMemoCache == null
          ? []
          : // Shared by every render attempt, so that an interrupted one leaves its
            // computations behind (the compiler writes inputs and output together), or
            // else copied on write as fibers are.
            enableNoCloningMemoCache
            ? currentMemoCache.data
            : currentMemoCache.data.map(array => array.slice()),
      index: 0 as number,
    };
  }

  let data = memoCache.data[memoCache.index];
  if (data === undefined || (__DEV__ && ignorePreviousDependencies)) {
    data = memoCache.data[memoCache.index] = new Array(size);
    for (let i = 0; i < size; i++) {
      data[i] = REACT_MEMO_CACHE_SENTINEL;
    }
  } else if (__DEV__ && data.length !== size) {
    console.error(
      'Expected a constant size argument for each invocation of useMemoCache. The previous cache was allocated with size %s but size %s was requested.',
      data.length,
      size,
    );
  }
  memoCache.index++;
  return data;
}

function basicStateReducer<S>(state: S, action: BasicStateAction<S>): S {
  return typeof action === 'function' ? action(state) : action;
}

// The first pass of a Strict Mode render calls the functions of the user a second time.
function callAgainInStrictModeDEV(fn: () => mixed): void {
  if (shouldDoubleInvokeUserFnsInHooksDEV) {
    setIsStrictModeForDevtools(true);
    try {
      fn();
    } finally {
      setIsStrictModeForDevtools(false);
    }
  }
}

function createUpdate<S, A>(
  lane: Lane,
  revertLane: Lane,
  gesture: null | ScheduledGesture,
  action: A,
  hasEagerState: boolean,
  eagerState: S | null,
): Update<S, A> {
  return {
    lane,
    revertLane,
    gesture,
    action,
    hasEagerState,
    eagerState,
    next: null as any,
  };
}

function initializeState<S, A>(
  hook: Hook,
  state: S,
  reducer: ((S, A) => S) | null,
): UpdateQueue<S, A> {
  hook.memoizedState = hook.baseState = state;
  return (hook.queue = {
    pending: null,
    lanes: NoLanes,
    dispatch: null,
    lastRenderedReducer: reducer,
    // Queues without a reducer never compute state eagerly.
    lastRenderedState: reducer === null ? null : state,
  });
}

function getQueue(hook: Hook): any {
  const queue = hook.queue;
  if (queue === null) {
    throw new Error(
      'Should have a queue. You are likely calling Hooks conditionally, which is not allowed. (https://react.dev/link/invalid-hook-call)',
    );
  }
  return queue;
}

function mountReducer<S, I, A>(
  reducer: (S, A) => S,
  initialArg: I,
  init?: I => S,
): [S, Dispatch<A>] {
  const hook = mountWorkInProgressHook();
  let initialState: S = initialArg as any;
  if (init !== undefined) {
    initialState = init(initialArg);
    if (shouldDoubleInvokeUserFnsInHooksDEV) {
      callAgainInStrictModeDEV(() => init(initialArg));
    }
  }
  const queue = initializeState(hook, initialState, reducer);
  const dispatch: Dispatch<A> = (queue.dispatch = dispatchReducerAction.bind(
    null,
    currentlyRenderingFiber,
    queue,
  ) as any);
  return [hook.memoizedState, dispatch];
}

function updateReducer<S, I, A>(
  reducer: (S, A) => S,
  initialArg: I,
  init?: I => S,
): [S, Dispatch<A>] {
  const hook = updateWorkInProgressHook();
  return updateReducerImpl(hook, currentHook as any, reducer);
}

function updateReducerImpl<S, A>(
  hook: Hook,
  current: Hook,
  reducer: (S, A) => S,
): [S, Dispatch<A>] {
  const queue = getQueue(hook);
  queue.lastRenderedReducer = reducer;

  let baseQueue = hook.baseQueue;
  const pendingQueue = queue.pending;
  if (pendingQueue !== null) {
    if (baseQueue !== null) {
      const baseFirst = baseQueue.next;
      baseQueue.next = pendingQueue.next;
      pendingQueue.next = baseFirst;
    }
    if (__DEV__ && current.baseQueue !== baseQueue) {
      console.error('Internal error: Expected work-in-progress queue to be a clone. This is a bug in React.');
    }
    current.baseQueue = baseQueue = pendingQueue;
    queue.pending = null;
  }

  if (baseQueue === null) {
    // They differ only for useOptimistic, whose base state is new in every render.
    hook.memoizedState = hook.baseState;
    queue.lanes = NoLanes;
    return [hook.memoizedState, queue.dispatch];
  }

  const first = baseQueue.next;
  let newState = hook.baseState;
  let newBaseState = null;
  let newBaseQueueFirst = null;
  let newBaseQueueLast: Update<S, A> | null = null;
  let didReadFromEntangledAsyncAction = false;
  let update = first;
  do {
    const updateLane = removeLanes(update.lane, OffscreenLane);
    // For an update made in a hidden tree, the base lanes of that tree do not count.
    let shouldSkip = !isSubsetOfLanes(
      updateLane !== update.lane ? getWorkInProgressRootRenderLanes() : renderLanes,
      updateLane,
    );
    let isCancelledGesture = false;
    const gesture = update.gesture;
    if (enableGestureTransition && updateLane === GestureLane && gesture !== null) {
      // Applies only in the render of its gesture, taken to be the first pending on the root.
      if (gesture.count === 0 && !gesture.committing) {
        isCancelledGesture = true;
      } else {
        shouldSkip =
          !isGestureRender(renderLanes) ||
          getWorkInProgressRootOrThrow().pendingGestures !== gesture;
      }
    }

    const revertLane = update.revertLane;
    let shouldApply = false;
    let clone: Update<S, A> | null = null;
    let remainingLane = NoLane;
    if (isCancelledGesture) {
      // Dropped.
    } else if (shouldSkip) {
      clone = createUpdate(updateLane, revertLane, gesture, update.action, update.hasEagerState, update.eagerState);
      remainingLane = updateLane;
    } else if (revertLane === NoLane) {
      shouldApply = true;
      // Behind a skipped update it is rebased later, with NoLane, which is never skipped.
      if (newBaseQueueLast !== null) {
        clone = createUpdate(NoLane, NoLane, null, update.action, update.hasEagerState, update.eagerState);
      }
      if (updateLane === peekEntangledActionLane()) {
        didReadFromEntangledAsyncAction = true;
      }
    } else if (isSubsetOfLanes(renderLanes, revertLane)) {
      // The transition of this optimistic update renders: the update is gone.
      if (revertLane === peekEntangledActionLane()) {
        didReadFromEntangledAsyncAction = true;
      }
    } else {
      // Stays until its transition is done; once committed it is neither skipped nor a gesture's.
      shouldApply = true;
      clone = createUpdate(NoLane, revertLane, null, update.action, update.hasEagerState, update.eagerState);
      remainingLane = revertLane;
    }

    if (clone !== null) {
      if (newBaseQueueLast === null) {
        newBaseQueueFirst = newBaseQueueLast = clone;
        newBaseState = newState;
      } else {
        newBaseQueueLast = newBaseQueueLast.next = clone;
      }
      if (remainingLane !== NoLane) {
        currentlyRenderingFiber.lanes = mergeLanes(currentlyRenderingFiber.lanes, remainingLane);
        markSkippedUpdateLanes(remainingLane);
      }
    }

    if (shouldApply) {
      const action = update.action;
      if (shouldDoubleInvokeUserFnsInHooksDEV) {
        reducer(newState, action);
      }
      // The state that the dispatch computed eagerly, with the reducer of that time.
      newState = update.hasEagerState ? (update.eagerState as any) : reducer(newState, action);
    }
    update = update.next;
  } while (update !== null && update !== first);

  if (newBaseQueueLast === null) {
    newBaseState = newState;
  } else {
    newBaseQueueLast.next = newBaseQueueFirst as any;
  }

  if (!is(newState, hook.memoizedState)) {
    markWorkInProgressReceivedUpdate();
    // Suspend until the async action is done, to show its updates together.
    if (didReadFromEntangledAsyncAction) {
      const entangledActionThenable = peekEntangledActionThenable();
      if (entangledActionThenable !== null) {
        throw entangledActionThenable;
      }
    }
  }

  hook.memoizedState = newState;
  hook.baseState = newBaseState;
  hook.baseQueue = newBaseQueueLast;
  queue.lastRenderedState = newState;
  return [newState, queue.dispatch];
}

// After a render phase update: applies the updates of the last pass to the hook of that pass.
function rerenderReducer<S, I, A>(
  reducer: (S, A) => S,
  initialArg: I,
  init?: I => S,
): [S, Dispatch<A>] {
  const hook = updateWorkInProgressHook();
  const queue = getQueue(hook);
  queue.lastRenderedReducer = reducer;

  const lastRenderPhaseUpdate = queue.pending;
  let newState = hook.memoizedState;
  if (lastRenderPhaseUpdate !== null) {
    queue.pending = null;
    // All of them have the priority of this render.
    let update = lastRenderPhaseUpdate;
    do {
      update = update.next;
      newState = reducer(newState, update.action);
    } while (update !== lastRenderPhaseUpdate);

    if (!is(newState, hook.memoizedState)) {
      markWorkInProgressReceivedUpdate();
    }
    hook.memoizedState = newState;
    // Updates that are left over are rebased on a state without the render phase updates.
    if (hook.baseQueue === null) {
      hook.baseState = newState;
    }
    queue.lastRenderedState = newState;
  }
  return [newState, queue.dispatch];
}

function readStoreSnapshot<T>(
  getSnapshot: () => T,
  getServerSnapshot: void | (() => T),
  isHydrating: boolean,
): T {
  if (isHydrating) {
    if (getServerSnapshot === undefined) {
      throw new Error(
        'Missing getServerSnapshot, which is required for server-rendered content. Will revert to client rendering.',
      );
    }
    return getServerSnapshot();
  }
  const snapshot = getSnapshot();
  if (__DEV__ && !didWarnUncachedGetSnapshot && !is(snapshot, getSnapshot())) {
    console.error('The result of getSnapshot should be cached to avoid an infinite loop');
    didWarnUncachedGetSnapshot = true;
  }
  return snapshot;
}

function mountSyncExternalStore<T>(
  subscribe: (() => void) => () => void,
  getSnapshot: () => T,
  getServerSnapshot?: () => T,
): T {
  const fiber = currentlyRenderingFiber;
  const hook = mountWorkInProgressHook();

  const isHydrating = getIsHydrating();
  const nextSnapshot = readStoreSnapshot(getSnapshot, getServerSnapshot, isHydrating);
  if (isHydrating) {
    if (
      __DEV__ &&
      !didWarnUncachedGetSnapshot &&
      nextSnapshot !== (getServerSnapshot as any)()
    ) {
      console.error('The result of getServerSnapshot should be cached to avoid an infinite loop');
      didWarnUncachedGetSnapshot = true;
    }
  } else {
    // A render that can yield has its snapshots checked against the stores before the commit.
    getWorkInProgressRootOrThrow();
    if (!includesBlockingLane(getWorkInProgressRootRenderLanes())) {
      pushStoreConsistencyCheck(fiber, getSnapshot, nextSnapshot);
    }
  }

  hook.memoizedState = nextSnapshot;
  const inst: StoreInstance<T> = {
    value: nextSnapshot,
    getSnapshot,
  };
  hook.queue = inst;

  mountEffect(subscribeToStore.bind(null, fiber, inst, subscribe), [subscribe]);

  // Keeps `inst` up to date; without cleanup or deps it needs no hook and no static flag.
  fiber.flags |= PassiveEffect;
  pushEffect(
    HookHasEffect | HookPassive,
    createEffectInstance(),
    updateStoreInstance.bind(null, fiber, inst, nextSnapshot, getSnapshot),
    null,
  );
  return nextSnapshot;
}

function updateSyncExternalStore<T>(
  subscribe: (() => void) => () => void,
  getSnapshot: () => T,
  getServerSnapshot?: () => T,
): T {
  const fiber = currentlyRenderingFiber;
  const hook = updateWorkInProgressHook();
  // Read in every render, against the rules: it works because stores update synchronously.
  const isHydrating = getIsHydrating();
  const nextSnapshot = readStoreSnapshot(getSnapshot, getServerSnapshot, isHydrating);
  const snapshotChanged = !is((currentHook || hook).memoizedState, nextSnapshot);
  if (snapshotChanged) {
    hook.memoizedState = nextSnapshot;
    markWorkInProgressReceivedUpdate();
  }
  const inst = hook.queue;

  updateEffect(subscribeToStore.bind(null, fiber, inst, subscribe), [subscribe]);

  // A new subscribe function shows in the effect that was pushed just now.
  const storeChanged =
    inst.getSnapshot !== getSnapshot ||
    snapshotChanged ||
    (workInProgressHook !== null &&
      (workInProgressHook.memoizedState.tag & HookHasEffect) !== HookNoFlags);

  // Pushed without HasEffect when nothing changed, to run when a hidden tree, which was
  // not subscribed meanwhile, reconnects its passive effects.
  pushEffect(
    storeChanged ? HookHasEffect | HookPassive : HookPassive,
    createEffectInstance(),
    updateStoreInstance.bind(null, fiber, inst, nextSnapshot, getSnapshot),
    null,
  );

  if (storeChanged) {
    fiber.flags |= PassiveEffect;
    getWorkInProgressRootOrThrow();
    if (!isHydrating && !includesBlockingLane(renderLanes)) {
      pushStoreConsistencyCheck(fiber, getSnapshot, nextSnapshot);
    }
  }
  return nextSnapshot;
}

function pushStoreConsistencyCheck<T>(
  fiber: Fiber,
  getSnapshot: () => T,
  renderedSnapshot: T,
): void {
  fiber.flags |= StoreConsistency;
  const check: StoreInstance<T> = {
    getSnapshot,
    value: renderedSnapshot,
  };
  const updateQueue = getComponentUpdateQueue();
  if (updateQueue.stores === null) {
    updateQueue.stores = [check];
  } else {
    updateQueue.stores.push(check);
  }
}

// A passive effect: the store may have changed since the render read it.
function updateStoreInstance<T>(
  fiber: Fiber,
  inst: StoreInstance<T>,
  nextSnapshot: T,
  getSnapshot: () => T,
): void {
  inst.value = nextSnapshot;
  inst.getSnapshot = getSnapshot;
  if (checkIfSnapshotChanged(inst)) {
    forceStoreRerender(fiber);
  }
}

function subscribeToStore<T>(
  fiber: Fiber,
  inst: StoreInstance<T>,
  subscribe: (() => void) => () => void,
): any {
  return subscribe(() => {
    if (checkIfSnapshotChanged(inst)) {
      startUpdateTimerByLane(SyncLane, 'updateSyncExternalStore()', fiber);
      forceStoreRerender(fiber);
    }
  });
}

function checkIfSnapshotChanged<T>(inst: StoreInstance<T>): boolean {
  const latestGetSnapshot = inst.getSnapshot;
  try {
    return !is(inst.value, latestGetSnapshot());
  } catch (error) {
    return true;
  }
}

function forceStoreRerender(fiber: Fiber) {
  const root = enqueueConcurrentRenderForLane(fiber, SyncLane);
  if (root !== null) {
    scheduleUpdateOnFiber(root, fiber, SyncLane);
  }
}

// The queue gets no dispatch function here.
function mountStateImpl<S>(initialState: (() => S) | S): Hook {
  const hook = mountWorkInProgressHook();
  if (typeof initialState === 'function') {
    const initializer = initialState;
    initialState = initializer();
    callAgainInStrictModeDEV(initializer);
  }
  initializeState(hook, initialState, basicStateReducer);
  return hook;
}

function mountState<S>(initialState: (() => S) | S): [S, Dispatch<BasicStateAction<S>>] {
  const hook = mountStateImpl(initialState);
  const queue = hook.queue;
  const dispatch = (queue.dispatch = dispatchSetState.bind(null, currentlyRenderingFiber, queue));
  return [hook.memoizedState, dispatch as any];
}

function updateState<S>(initialState: (() => S) | S): [S, Dispatch<BasicStateAction<S>>] {
  return updateReducer(basicStateReducer, initialState);
}

function rerenderState<S>(initialState: (() => S) | S): [S, Dispatch<BasicStateAction<S>>] {
  return rerenderReducer(basicStateReducer, initialState);
}

function mountOptimistic<S, A>(passthrough: S, reducer: ?(S, A) => S): [S, (A) => void] {
  const hook = mountWorkInProgressHook();
  const queue = initializeState(hook, passthrough, null);
  const dispatch = (queue.dispatch = dispatchOptimisticSetState.bind(
    null,
    currentlyRenderingFiber,
    true,
    queue,
  ) as any);
  return [passthrough, dispatch];
}

function updateOptimistic<S, A>(passthrough: S, reducer: ?(S, A) => S): [S, (A) => void] {
  return updateOptimisticImpl(updateWorkInProgressHook(), passthrough, reducer);
}

function updateOptimisticImpl<S, A>(
  hook: Hook,
  passthrough: S,
  reducer: ?(S, A) => S,
): [S, (A) => void] {
  // The pending updates are rebased on the value that is passed in.
  hook.baseState = passthrough;
  return updateReducerImpl(
    hook,
    currentHook as any,
    typeof reducer === 'function' ? reducer : (basicStateReducer as any),
  );
}

// No render phase updates here; every pass applies the pending updates to the passthrough anew.
function rerenderOptimistic<S, A>(passthrough: S, reducer: ?(S, A) => S): [S, (A) => void] {
  const hook = updateWorkInProgressHook();
  if (currentHook !== null) {
    return updateOptimisticImpl(hook, passthrough, reducer);
  }
  hook.baseState = passthrough;
  return [passthrough, hook.queue.dispatch];
}

// The actions run one after the other, in events: each gets the state the one before returned.
type ActionStateQueue<S, P> = {
  // What the last finished action returned.
  state: Awaited<S>,
  dispatch: Dispatch<P>,
  // The action of the last commit. Null after an action threw: no further action runs.
  action: ((Awaited<S>, P) => S) | null,
  // The last node of a circular list, the first of which is running.
  pending: ActionStateQueueNode<S, P> | null,
};

// Also a thenable for the state that the action returns, which `use` unwraps.
type ActionStateQueueNode<S, P> = {
  payload: P,
  // The action as it was when dispatched, which the queue's may no longer be.
  action: (Awaited<S>, P) => S,
  next: ActionStateQueueNode<S, P>,
  // Whether it was dispatched in a transition, for running it in one.
  isTransition: boolean,
  then: (listener: () => void) => void,
  status: 'pending' | 'rejected' | 'fulfilled',
  value: any,
  reason: any,
  listeners: Array<() => void>,
};

function dispatchActionState<S, P>(
  fiber: Fiber,
  actionQueue: ActionStateQueue<S, P>,
  setPendingState: boolean => void,
  setState: Dispatch<ActionStateQueueNode<S, P>>,
  payload: P,
): void {
  if (isRenderPhaseUpdate(fiber)) {
    throw new Error('Cannot update action state while rendering.');
  }
  const currentAction = actionQueue.action;
  if (currentAction === null) {
    return;
  }

  const isTransition = ReactSharedInternals.T !== null;
  const actionNode: ActionStateQueueNode<S, P> = {
    payload,
    action: currentAction,
    next: null as any,
    isTransition,
    status: 'pending',
    value: null,
    reason: null,
    listeners: [],
    // Only `use` subscribes, and only while the node is pending.
    then(listener) {
      actionNode.listeners.push(listener);
    },
  };

  if (isTransition) {
    // Optimistic, as the pending state of useTransition: it reverts when the actions are done.
    setPendingState(true);
  }
  setState(actionNode);

  const last = actionQueue.pending;
  if (last === null) {
    actionNode.next = actionQueue.pending = actionNode;
    runActionStateAction(actionQueue, actionNode);
  } else {
    actionNode.next = last.next;
    actionQueue.pending = last.next = actionNode;
  }
}

function runActionStateAction<S, P>(
  actionQueue: ActionStateQueue<S, P>,
  node: ActionStateQueueNode<S, P>,
) {
  const action = node.action;
  const payload = node.payload;
  const prevState = actionQueue.state;

  if (!node.isTransition) {
    try {
      handleActionReturnValue(actionQueue, node, action(prevState, payload));
    } catch (error) {
      onActionError(actionQueue, node, error);
    }
    return;
  }
  const prevTransition = ReactSharedInternals.T;
  const currentTransition = enterTransition(prevTransition, null, false);
  try {
    const returnValue = action(prevState, payload);
    const onStartTransitionFinish = ReactSharedInternals.S;
    if (onStartTransitionFinish !== null) {
      onStartTransitionFinish(currentTransition, returnValue);
    }
    handleActionReturnValue(actionQueue, node, returnValue);
  } catch (error) {
    onActionError(actionQueue, node, error);
  } finally {
    exitTransition(prevTransition, currentTransition);
  }
}

function handleActionReturnValue<S, P>(
  actionQueue: ActionStateQueue<S, P>,
  node: ActionStateQueueNode<S, P>,
  returnValue: mixed,
) {
  if (!isThenable(returnValue)) {
    onActionSuccess(actionQueue, node, returnValue as any);
    return;
  }
  const thenable: Thenable<Awaited<S>> = returnValue as any;
  trackAsyncTransitionDEV(thenable);
  thenable.then(
    (nextState: Awaited<S>) => {
      onActionSuccess(actionQueue, node, nextState);
    },
    (error: mixed) => onActionError(actionQueue, node, error),
  );
  if (__DEV__ && !node.isTransition) {
    console.error(
      'An async function with useActionState was called outside of a transition. This is likely not what you intended (for example, isPending will not update correctly). Either call the returned function inside startTransition, or pass it to an `action` or `formAction` prop.',
    );
  }
}

function onActionSuccess<S, P>(
  actionQueue: ActionStateQueue<S, P>,
  actionNode: ActionStateQueueNode<S, P>,
  nextState: Awaited<S>,
) {
  actionNode.status = 'fulfilled';
  actionNode.value = nextState;
  notifyActionListeners(actionNode);

  actionQueue.state = nextState;

  const last = actionQueue.pending;
  if (last !== null) {
    const first = last.next;
    if (first === last) {
      actionQueue.pending = null;
    } else {
      const next = (last.next = first.next);
      runActionStateAction(actionQueue, next);
    }
  }
}

// The action that threw and all that are queued behind it are rejected.
function onActionError<S, P>(
  actionQueue: ActionStateQueue<S, P>,
  actionNode: ActionStateQueueNode<S, P>,
  error: mixed,
) {
  const last = actionQueue.pending;
  actionQueue.pending = null;
  if (last !== null) {
    const first = last.next;
    do {
      actionNode.status = 'rejected';
      actionNode.reason = error;
      notifyActionListeners(actionNode);
      actionNode = actionNode.next;
    } while (actionNode !== first);
  }
  actionQueue.action = null;
}

function notifyActionListeners<S, P>(actionNode: ActionStateQueueNode<S, P>) {
  // The listeners are React's own and do not throw.
  const listeners = actionNode.listeners;
  for (let i = 0; i < listeners.length; i++) {
    const listener = listeners[i];
    listener();
  }
}

function actionStateReducer<S>(oldState: S, newState: S): S {
  return newState;
}

// Three hooks: the state (a value, or the node of a running action), the pending flag,
// and the action queue with the action of the last commit.
function mountActionState<S, P>(
  action: (Awaited<S>, P) => S,
  initialStateProp: Awaited<S>,
  permalink?: string,
): [Awaited<S>, (P) => void, boolean] {
  const fiber = currentlyRenderingFiber;
  let initialState: Awaited<S> = initialStateProp;
  if (getIsHydrating()) {
    // The server left a marker for each of these hooks: whether the root's form state is its own.
    const ssrFormState = (getWorkInProgressRoot() as any).formState;
    if (ssrFormState !== null && tryToClaimNextHydratableFormMarkerInstance(fiber)) {
      initialState = ssrFormState[0];
    }
  }

  const stateQueue = initializeState(mountWorkInProgressHook(), initialState, actionStateReducer);
  const setState = (stateQueue.dispatch = dispatchSetState.bind(null, fiber, stateQueue));

  const setPendingState = dispatchOptimisticSetState.bind(
    null,
    fiber,
    false,
    mountStateImpl(false as Thenable<boolean> | boolean).queue,
  );

  const actionQueueHook = mountWorkInProgressHook();
  const actionQueue: ActionStateQueue<S, P> = {
    state: initialState,
    dispatch: null as any,
    action,
    pending: null,
  };
  actionQueueHook.queue = actionQueue;
  const dispatch = (actionQueue.dispatch = (dispatchActionState as any).bind(
    null,
    fiber,
    actionQueue,
    setPendingState,
    setState,
  ));
  actionQueueHook.memoizedState = action;
  return [initialState, dispatch, false];
}

function updateActionState<S, P>(
  action: (Awaited<S>, P) => S,
  initialState: Awaited<S>,
  permalink?: string,
): [Awaited<S>, (P) => void, boolean] {
  const stateHook = updateWorkInProgressHook();
  return updateActionStateImpl(stateHook, currentHook as any, action);
}

function updateActionStateImpl<S, P>(
  stateHook: Hook,
  currentStateHook: Hook,
  action: (Awaited<S>, P) => S,
): [Awaited<S>, (P) => void, boolean] {
  const [actionResult] = updateReducerImpl<S | Thenable<S>, S | Thenable<S>>(
    stateHook,
    currentStateHook,
    actionStateReducer,
  );
  const [isPending] = updateState(false);

  let state: Awaited<S>;
  if (isThenable(actionResult)) {
    try {
      state = useThenable(actionResult as any);
    } catch (x) {
      // Profiling tools tell an action that suspends from other suspensions by this.
      throw x === SuspenseException ? SuspenseActionException : x;
    }
  } else {
    state = actionResult as any;
  }

  const actionQueueHook = updateWorkInProgressHook();
  const actionQueue = actionQueueHook.queue;
  if (action !== actionQueueHook.memoizedState) {
    // The queue takes the new action when it commits.
    currentlyRenderingFiber.flags |= PassiveEffect;
    pushEffect(
      HookHasEffect | HookPassive,
      createEffectInstance(),
      actionStateActionEffect.bind(null, actionQueue, action),
      null,
    );
  }
  return [state, actionQueue.dispatch, isPending];
}

function actionStateActionEffect<S, P>(
  actionQueue: ActionStateQueue<S, P>,
  action: (Awaited<S>, P) => S,
): void {
  actionQueue.action = action;
}

// As rerenderOptimistic: no render phase updates, and an update is treated as in any pass.
function rerenderActionState<S, P>(
  action: (Awaited<S>, P) => S,
  initialState: Awaited<S>,
  permalink?: string,
): [Awaited<S>, (P) => void, boolean] {
  const stateHook = updateWorkInProgressHook();
  if (currentHook !== null) {
    return updateActionStateImpl(stateHook, currentHook, action);
  }
  updateWorkInProgressHook();
  const actionQueueHook = updateWorkInProgressHook();
  actionQueueHook.memoizedState = action;
  return [stateHook.memoizedState, actionQueueHook.queue.dispatch, false];
}

function pushEffect(
  tag: HookFlags,
  inst: EffectInstance,
  create: EffectCreate,
  deps: Deps,
): Effect {
  const effect: Effect = {
    tag,
    create,
    deps,
    inst,
    next: null as any,
  };
  const updateQueue = getComponentUpdateQueue();
  const lastEffect = updateQueue.lastEffect;
  if (lastEffect === null) {
    effect.next = effect;
  } else {
    effect.next = lastEffect.next;
    lastEffect.next = effect;
  }
  return (updateQueue.lastEffect = effect);
}

function createEffectInstance(): EffectInstance {
  return {destroy: undefined};
}

function mountRef<T>(initialValue: T): {current: T} {
  return (mountWorkInProgressHook().memoizedState = {current: initialValue});
}

function readMemoizedState(): any {
  return updateWorkInProgressHook().memoizedState;
}

// `flag` in DEV for a fiber whose effects Strict Mode mounts twice, else no flag.
function strictEffectsFlagDEV(fiber: Fiber, flag: Flags): Flags {
  return __DEV__ && (fiber.mode & StrictEffectsMode) !== NoMode ? flag : 0;
}

function mountEffectImpl(
  fiberFlags: Flags,
  hookFlags: HookFlags,
  create: EffectCreate,
  deps: Deps,
): void {
  const hook = mountWorkInProgressHook();
  currentlyRenderingFiber.flags |= fiberFlags;
  hook.memoizedState = pushEffect(
    HookHasEffect | hookFlags,
    createEffectInstance(),
    create,
    deps === undefined ? null : deps,
  );
}

function updateEffectImpl(
  fiberFlags: Flags,
  hookFlags: HookFlags,
  create: EffectCreate,
  deps: Deps,
): void {
  const hook = updateWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  const inst = hook.memoizedState.inst;
  // There is no current hook in a later pass of a mount.
  if (
    currentHook === null ||
    nextDeps === null ||
    !areHookInputsEqual(nextDeps, currentHook.memoizedState.deps)
  ) {
    currentlyRenderingFiber.flags |= fiberFlags;
    hookFlags |= HookHasEffect;
  }
  hook.memoizedState = pushEffect(hookFlags, inst, create, nextDeps);
}

function mountEffect(create: EffectCreate, deps: Deps): void {
  mountEffectImpl(
    PassiveEffect | PassiveStatic | strictEffectsFlagDEV(currentlyRenderingFiber, MountPassiveDev),
    HookPassive,
    create,
    deps,
  );
}

function updateEffect(create: EffectCreate, deps: Deps): void {
  updateEffectImpl(PassiveEffect, HookPassive, create, deps);
}

function createEventFunction<F: Function>(ref: {impl: F}): F {
  return function eventFn() {
    if (isInvalidExecutionContextForEventFunction()) {
      throw new Error("A function wrapped in useEffectEvent can't be called during rendering.");
    }
    return ref.impl.apply(undefined, arguments);
  };
}

function mountEvent<F: Function>(callback: F): F {
  return createEventFunction((mountWorkInProgressHook().memoizedState = {impl: callback}));
}

function updateEvent<F: Function>(callback: F): F {
  const ref = readMemoizedState();
  // The commit gives `ref` the new implementation.
  currentlyRenderingFiber.flags |= UpdateEffect;
  const payload = {ref, nextImpl: callback};
  const updateQueue = getComponentUpdateQueue();
  if (updateQueue.events === null) {
    updateQueue.events = [payload];
  } else {
    updateQueue.events.push(payload);
  }
  return createEventFunction(ref);
}

function mountInsertionEffect(create: EffectCreate, deps: Deps): void {
  mountEffectImpl(UpdateEffect, HookInsertion, create, deps);
}

function updateInsertionEffect(create: EffectCreate, deps: Deps): void {
  updateEffectImpl(UpdateEffect, HookInsertion, create, deps);
}

function mountLayoutEffect(create: EffectCreate, deps: Deps): void {
  mountEffectImpl(
    UpdateEffect | LayoutStatic | strictEffectsFlagDEV(currentlyRenderingFiber, MountLayoutDev),
    HookLayout,
    create,
    deps,
  );
}

function updateLayoutEffect(create: EffectCreate, deps: Deps): void {
  updateEffectImpl(UpdateEffect, HookLayout, create, deps);
}

type ImperativeRef<T> = {current: T | null} | ((inst: T | null) => mixed) | null | void;

function imperativeHandleEffect<T>(create: () => T, ref: ImperativeRef<T>): void | (() => void) {
  if (typeof ref === 'function') {
    const refCleanup = ref(create());
    return () => {
      if (typeof refCleanup === 'function') {
        refCleanup();
      } else {
        ref(null);
      }
    };
  }
  if (ref !== null && ref !== undefined) {
    if (__DEV__ && !ref.hasOwnProperty('current')) {
      console.error(
        'Expected useImperativeHandle() first argument to either be a ref callback or React.createRef() object. Instead received: %s.',
        'an object with keys {' + Object.keys(ref).join(', ') + '}',
      );
    }
    ref.current = create();
    return () => {
      ref.current = null;
    };
  }
}

function getImperativeHandleDeps<T>(
  ref: ImperativeRef<T>,
  create: () => T,
  deps: Deps,
): Array<mixed> | null {
  if (__DEV__ && typeof create !== 'function') {
    console.error(
      'Expected useImperativeHandle() second argument to be a function that creates a handle. Instead received: %s.',
      create !== null ? typeof create : 'null',
    );
  }
  return deps !== null && deps !== undefined ? deps.concat([ref]) : null;
}

function mountImperativeHandle<T>(ref: ImperativeRef<T>, create: () => T, deps: Deps): void {
  const effectDeps = getImperativeHandleDeps(ref, create, deps);
  mountEffectImpl(
    UpdateEffect | LayoutStatic | strictEffectsFlagDEV(currentlyRenderingFiber, MountLayoutDev),
    HookLayout,
    imperativeHandleEffect.bind(null, create, ref),
    effectDeps,
  );
}

function updateImperativeHandle<T>(ref: ImperativeRef<T>, create: () => T, deps: Deps): void {
  updateEffectImpl(
    UpdateEffect,
    HookLayout,
    imperativeHandleEffect.bind(null, create, ref),
    getImperativeHandleDeps(ref, create, deps),
  );
}

// react-debug-tools has its own implementation, which is how DevTools shows the values.
function useDebugValue<T>(value: T, formatterFn: ?(value: T) => mixed): void {}

function mountCallback<T>(callback: T, deps: Deps): T {
  mountWorkInProgressHook().memoizedState = [callback, deps === undefined ? null : deps];
  return callback;
}

function updateCallback<T>(callback: T, deps: Deps): T {
  const hook = updateWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  const prevState = hook.memoizedState;
  if (nextDeps !== null && areHookInputsEqual(nextDeps, prevState[1])) {
    return prevState[0];
  }
  hook.memoizedState = [callback, nextDeps];
  return callback;
}

function mountMemo<T>(nextCreate: () => T, deps: Deps): T {
  const hook = mountWorkInProgressHook();
  const nextValue = nextCreate();
  callAgainInStrictModeDEV(nextCreate);
  hook.memoizedState = [nextValue, deps === undefined ? null : deps];
  return nextValue;
}

function updateMemo<T>(nextCreate: () => T, deps: Deps): T {
  const hook = updateWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  const prevState = hook.memoizedState;
  if (nextDeps !== null && areHookInputsEqual(nextDeps, prevState[1])) {
    return prevState[0];
  }
  const nextValue = nextCreate();
  callAgainInStrictModeDEV(nextCreate);
  hook.memoizedState = [nextValue, nextDeps];
  return nextValue;
}

type DeferredValueState<T> = {
  value: T,
  // Whether `value` is the initialValue that the hook was given.
  isInitial: boolean,
};

function mountDeferredValue<T>(value: T, initialValue?: T): T {
  return mountDeferredValueImpl(mountWorkInProgressHook(), value, initialValue);
}

function updateDeferredValue<T>(value: T, initialValue?: T): T {
  const hook = updateWorkInProgressHook();
  return updateDeferredValueImpl(hook, (currentHook as any).memoizedState, value, initialValue);
}

function rerenderDeferredValue<T>(value: T, initialValue?: T): T {
  const hook = updateWorkInProgressHook();
  return currentHook === null
    ? mountDeferredValueImpl(hook, value, initialValue)
    : updateDeferredValueImpl(hook, currentHook.memoizedState, value, initialValue);
}

// A DeferredLane render that is not batched with an update.
function isRenderingDeferredWork(): boolean {
  return (
    includesSomeLane(renderLanes, DeferredLane) &&
    !includesSomeLane(getWorkInProgressRootRenderLanes(), UpdateLanes)
  );
}

function setDeferredValue<T>(hook: Hook, value: T): T {
  const state: DeferredValueState<T> = {value, isInitial: false};
  hook.memoizedState = state;
  return value;
}

function spawnDeferredRender(): void {
  const deferredLane = requestDeferredLane();
  currentlyRenderingFiber.lanes = mergeLanes(currentlyRenderingFiber.lanes, deferredLane);
  markSkippedUpdateLanes(deferredLane);
}

function mountDeferredValueImpl<T>(hook: Hook, value: T, initialValue?: T): T {
  // An initial value shows first, at any priority; a deferred render does not defer again.
  if (initialValue === undefined || is(value, initialValue) || isRenderingDeferredWork()) {
    return setDeferredValue(hook, value);
  }
  const initialState: DeferredValueState<T> = {
    value: initialValue,
    isInitial: true,
  };
  hook.memoizedState = initialState;
  spawnDeferredRender();
  return initialValue;
}

function updateDeferredValueImpl<T>(
  hook: Hook,
  prevState: DeferredValueState<T>,
  value: T,
  initialValue?: T,
): T {
  const prevValue = prevState.value;
  // Until the final value has committed, a new initial value takes the place of the old one.
  if (prevState.isInitial) {
    if (is(value, prevValue)) {
      // The final value is on screen: the initial state is over, whatever initialValue is now.
      return setDeferredValue(hook, value);
    }
    if (initialValue !== undefined) {
      return remountDeferredValue(hook, prevValue, value, initialValue);
    }
  }

  if (is(value, prevValue)) {
    return value;
  }
  if (isCurrentTreeHidden()) {
    // Revealing a prerendered tree counts as mounting it.
    return remountDeferredValue(hook, prevValue, value, initialValue);
  }
  if (!includesOnlyNonUrgentLanes(renderLanes) && !isRenderingDeferredWork()) {
    // An urgent render keeps the previous value and leaves the new one to a deferred render.
    spawnDeferredRender();
    return prevValue;
  }
  markWorkInProgressReceivedUpdate();
  return setDeferredValue(hook, value);
}

function remountDeferredValue<T>(hook: Hook, prevValue: T, value: T, initialValue?: T): T {
  const resultValue = mountDeferredValueImpl(hook, value, initialValue);
  if (!is(resultValue, prevValue)) {
    markWorkInProgressReceivedUpdate();
  }
  return resultValue;
}

function releaseAsyncTransition() {
  if (__DEV__) {
    ReactSharedInternals.asyncTransitions--;
  }
}

// The count of async transitions that still run is what a DEV warning goes by.
function trackAsyncTransitionDEV(thenable: Thenable<mixed>) {
  if (__DEV__) {
    ReactSharedInternals.asyncTransitions++;
    thenable.then(releaseAsyncTransition, releaseAsyncTransition);
  }
}

function enterTransition(
  prevTransition: Transition | null,
  name: null | string,
  hasStartTime: boolean,
): Transition {
  const transition: Transition = {} as any;
  if (enableViewTransition) {
    // A nested transition is entangled with its parent and shares its set of types.
    transition.types = prevTransition !== null ? prevTransition.types : null;
  }
  if (enableGestureTransition) {
    transition.gesture = null;
  }
  if (enableTransitionTracing) {
    transition.name = name;
    transition.startTime = hasStartTime ? now() : -1;
  }
  if (__DEV__) {
    transition._updatedFibers = new Set();
  }
  ReactSharedInternals.T = transition;
  return transition;
}

function exitTransition(prevTransition: Transition | null, transition: Transition): void {
  if (prevTransition !== null && transition.types !== null) {
    // A set of types that the inner transition created belongs to the outer one as well.
    if (__DEV__ && prevTransition.types !== null && prevTransition.types !== transition.types) {
      console.error(
        'We expected inner Transitions to have transferred the outer types set and that you cannot add to the outer Transition while inside the inner.This is a bug in React.',
      );
    }
    prevTransition.types = transition.types;
  }
  ReactSharedInternals.T = prevTransition;

  if (__DEV__ && prevTransition === null && transition._updatedFibers) {
    const updatedFibersCount = transition._updatedFibers.size;
    transition._updatedFibers.clear();
    if (updatedFibersCount > 10) {
      console.warn(
        'Detected a large number of updates inside startTransition. If this is due to a subscription please re-write it to use React provided hooks. Otherwise concurrent mode guarantees are off the table.',
      );
    }
  }
}

// `pendingState` is in the queue while `callback` and its async action scope run.
function startTransition<S>(
  fiber: Fiber,
  queue: UpdateQueue<S | Thenable<S>, BasicStateAction<S | Thenable<S>>>,
  pendingState: S,
  finishedState: S,
  callback: () => mixed,
  options?: StartTransitionOptions,
): void {
  const previousPriority = getCurrentUpdatePriority();
  setCurrentUpdatePriority(higherEventPriority(previousPriority, ContinuousEventPriority));

  const prevTransition = ReactSharedInternals.T;
  const currentTransition = enterTransition(
    prevTransition,
    options !== undefined && options.name !== undefined ? options.name : null,
    true,
  );
  // Optimistic, though the update below reverts it anyway, to share lanes with useOptimistic.
  dispatchOptimisticSetState(fiber, false, queue, pendingState);

  try {
    const returnValue = callback();
    const onStartTransitionFinish = ReactSharedInternals.S;
    if (onStartTransitionFinish !== null) {
      onStartTransitionFinish(currentTransition, returnValue);
    }
    let nextState: S | Thenable<S> = finishedState;
    if (isThenable(returnValue)) {
      // An async action: the render of the finished state suspends until it is done.
      const thenable: Thenable<mixed> = returnValue as any;
      trackAsyncTransitionDEV(thenable);
      nextState = chainThenableValue(thenable, finishedState) as any;
    }
    dispatchSetStateInternal(fiber, queue, nextState, requestUpdateLane(fiber));
  } catch (error) {
    // The hook unwraps the state with `use`, which throws the error into its render.
    dispatchSetStateInternal(
      fiber,
      queue,
      {then() {}, status: 'rejected', reason: error} as any,
      requestUpdateLane(fiber),
    );
  } finally {
    setCurrentUpdatePriority(previousPriority);
    exitTransition(prevTransition, currentTransition);
  }
}

export function startHostTransition<F>(
  formFiber: Fiber,
  pendingState: TransitionStatus,
  action: (F => mixed) | null,
  formData: F,
): void {
  if (formFiber.tag !== HostComponent) {
    throw new Error('Expected the form instance to be a HostComponent. This is a bug in React.');
  }
  const queue = ensureFormComponentIsStateful(formFiber).queue;
  startHostActionTimer(formFiber);
  startTransition(
    formFiber,
    queue,
    pendingState,
    NotPendingTransition,
    // Without an action there is still the pending status to set.
    action === null
      ? noop
      : () => {
          // The form resets when its action completes.
          requestFormReset(formFiber);
          return action(formData);
        },
  );
}

// Gives the fiber, on both alternates, the hooks that TransitionAwareHostComponent reads:
// the transition status and the reset state. Their queues have no dispatch function.
function ensureFormComponentIsStateful(formFiber: Fiber): Hook {
  const existingStateHook: Hook | null = formFiber.memoizedState;
  if (existingStateHook !== null) {
    return existingStateHook;
  }
  const stateHook = createHook();
  initializeState(stateHook, NotPendingTransition, basicStateReducer);
  const resetStateHook = (stateHook.next = createHook());
  initializeState(resetStateHook, {}, basicStateReducer);

  formFiber.memoizedState = stateHook;
  const alternate = formFiber.alternate;
  if (alternate !== null) {
    alternate.memoizedState = stateHook;
  }
  return stateHook;
}

export function requestFormReset(formFiber: Fiber) {
  const transition = requestCurrentTransition();
  if (transition === null) {
    if (__DEV__) {
      // Most likely called after an `await`: the reset will happen at default priority.
      console.error(
        'requestFormReset was called outside a transition or action. To fix, move to an action, or wrap with startTransition.',
      );
    }
  } else if (enableGestureTransition && transition.gesture) {
    throw new Error(
      'Cannot requestFormReset() inside a startGestureTransition. There should be no side-effects associated with starting a Gesture until its Action is invoked. Move side-effects to the Action instead.',
    );
  }

  let stateHook: Hook = ensureFormComponentIsStateful(formFiber);
  if (stateHook.next === null) {
    // The fiber may be the work in progress, in the middle of its hooks: go by the other one.
    stateHook = (formFiber.alternate as any).memoizedState;
  }
  dispatchSetStateInternal(
    formFiber,
    (stateHook.next as any).queue,
    {},
    requestUpdateLane(formFiber),
  );
}

type StartTransition = (callback: () => void, options?: StartTransitionOptions) => void;

function mountTransition(): [boolean, StartTransition] {
  const stateHook = mountStateImpl(false as Thenable<boolean> | boolean);
  const start = startTransition.bind(null, currentlyRenderingFiber, stateHook.queue, true, false);
  mountWorkInProgressHook().memoizedState = start;
  return [false, start];
}

// The state is a boolean, or a thenable that suspends until the async action scope is done.
function readTransition(booleanOrThenable: boolean | Thenable<boolean>): [boolean, StartTransition] {
  const start = readMemoizedState();
  return [
    typeof booleanOrThenable === 'boolean' ? booleanOrThenable : useThenable(booleanOrThenable),
    start,
  ];
}

function updateTransition(): [boolean, StartTransition] {
  return readTransition(updateState(false)[0]);
}

function rerenderTransition(): [boolean, StartTransition] {
  return readTransition(rerenderState(false)[0]);
}

function useHostTransitionStatus(): TransitionStatus {
  return readContext(HostTransitionContext);
}

function mountId(): string {
  const hook = mountWorkInProgressHook();
  const identifierPrefix = (getWorkInProgressRoot() as any as FiberRoot).identifierPrefix;

  let id;
  if (getIsHydrating()) {
    // As the server made it: the tree position, and the number of the useId call after the first.
    id = '_' + identifierPrefix + 'R_' + getTreeId();
    const localId = localIdCounter++;
    if (localId > 0) {
      id += 'H' + localId.toString(32);
    }
    id += '_';
  } else {
    id = '_' + identifierPrefix + 'r_' + (globalClientIdCounter++).toString(32) + '_';
  }
  return (hook.memoizedState = id);
}

function mountRefresh(): any {
  return (mountWorkInProgressHook().memoizedState = refreshCache.bind(
    null,
    currentlyRenderingFiber,
  ));
}

// Gives the nearest cache boundary above `fiber`, or the root, a new cache.
function refreshCache<T>(fiber: Fiber, seedKey: ?() => T, seedValue: T): void {
  let provider = fiber.return;
  while (provider !== null && provider.tag !== CacheComponent && provider.tag !== HostRoot) {
    provider = provider.return;
  }
  if (provider === null) {
    return;
  }
  const lane = requestUpdateLane(provider);
  const refreshUpdate = createLegacyQueueUpdate(lane);
  const root = enqueueLegacyQueueUpdate(provider, refreshUpdate, lane);
  if (root !== null) {
    startUpdateTimerByLane(lane, 'refresh()', fiber);
    scheduleUpdateOnFiber(root, provider, lane);
    entangleLegacyQueueTransitions(root, provider, lane);
  }

  const seededCache = createCache();
  if (seedKey !== null && seedKey !== undefined && root !== null) {
    if (enableLegacyCache) {
      seededCache.data.set(seedKey, seedValue);
    } else if (__DEV__) {
      console.error('The seed argument is not enabled outside experimental channels.');
    }
  }
  refreshUpdate.payload = {
    cache: seededCache,
  };
}

function warnOnCallbackArgument(callback: mixed) {
  if (typeof callback === 'function') {
    console.error(
      "State updates from the useState() and useReducer() Hooks don't support the second callback argument. To execute a side effect after rendering, declare it in the component body with useEffect().",
    );
  }
}

function dispatchReducerAction<S, A>(fiber: Fiber, queue: UpdateQueue<S, A>, action: A): void {
  if (__DEV__) {
    // Read off `arguments`, so that the function keeps its arity.
    warnOnCallbackArgument(arguments[3]);
  }

  const lane = requestUpdateLane(fiber);
  const update: Update<S, A> = createUpdate(lane, NoLane, null, action, false, null);
  if (isRenderPhaseUpdate(fiber)) {
    enqueueRenderPhaseUpdate(queue, update);
  } else {
    const root = enqueueConcurrentHookUpdate(fiber, queue, update, lane);
    if (root !== null) {
      startUpdateTimerByLane(lane, 'dispatch()', fiber);
      scheduleUpdateOnFiber(root, fiber, lane);
      entangleTransitionUpdate(root, queue, lane);
    }
  }
  markUpdateInDevTools(fiber, lane);
}

function dispatchSetState<S, A>(fiber: Fiber, queue: UpdateQueue<S, A>, action: A): void {
  if (__DEV__) {
    warnOnCallbackArgument(arguments[3]);
  }

  const lane = requestUpdateLane(fiber);
  if (dispatchSetStateInternal(fiber, queue, action, lane)) {
    startUpdateTimerByLane(lane, 'setState()', fiber);
  }
  markUpdateInDevTools(fiber, lane);
}

// Whether a render was scheduled.
function dispatchSetStateInternal<S, A>(
  fiber: Fiber,
  queue: UpdateQueue<S, A>,
  action: A,
  lane: Lane,
): boolean {
  const update: Update<S, A> = createUpdate(lane, NoLane, null, action, false, null);
  if (isRenderPhaseUpdate(fiber)) {
    enqueueRenderPhaseUpdate(queue, update);
    return false;
  }

  const alternate = fiber.alternate;
  const lastRenderedReducer = queue.lastRenderedReducer;
  if (
    fiber.lanes === NoLanes &&
    (alternate === null || alternate.lanes === NoLanes) &&
    lastRenderedReducer !== null
  ) {
    // With nothing else queued the state is computed here, and no render is needed if it stays.
    let prevDispatcher = null;
    if (__DEV__) {
      prevDispatcher = ReactSharedInternals.H;
      ReactSharedInternals.H = InvalidNestedHooksDispatcherOnUpdateInDEV;
    }
    try {
      const currentState: S = queue.lastRenderedState as any;
      const eagerState = lastRenderedReducer(currentState, action);
      update.hasEagerState = true;
      update.eagerState = eagerState;
      if (is(eagerState, currentState)) {
        // Queued all the same: a render for another reason may have to rebase it.
        enqueueConcurrentHookUpdateAndEagerlyBailout(fiber, queue, update);
        return false;
      }
    } catch (error) {
      // The render phase throws it again.
    } finally {
      if (__DEV__) {
        ReactSharedInternals.H = prevDispatcher;
      }
    }
  }

  const root = enqueueConcurrentHookUpdate(fiber, queue, update, lane);
  if (root === null) {
    return false;
  }
  scheduleUpdateOnFiber(root, fiber, lane);
  entangleTransitionUpdate(root, queue, lane);
  return true;
}

function dispatchOptimisticSetState<S, A>(
  fiber: Fiber,
  throwIfDuringRender: boolean,
  queue: UpdateQueue<S, A>,
  action: A,
): void {
  const transition = requestCurrentTransition();

  // Outside a transition this is a mistake, unless an async action is pending, which the
  // update is then taken to belong to (after an `await`).
  if (__DEV__ && transition === null && peekEntangledActionLane() === NoLane) {
    console.error(
      'An optimistic state update occurred outside a transition or action. To fix, move the update to an action, or wrap with startTransition.',
    );
  }

  // Committed synchronously, or with the gesture, and reverted by the render of the transition.
  const lane =
    enableGestureTransition && transition !== null && transition.gesture ? GestureLane : SyncLane;
  const update: Update<S, A> = createUpdate(
    lane,
    requestTransitionLane(transition),
    null,
    action,
    false,
    null,
  );

  if (isRenderPhaseUpdate(fiber)) {
    if (throwIfDuringRender) {
      throw new Error('Cannot update optimistic state while rendering.');
    }
    // startTransition in a render only warns: its second update overrides this one.
    if (__DEV__) {
      console.error('Cannot call startTransition while rendering.');
    }
  } else {
    const root = enqueueConcurrentHookUpdate(fiber, queue, update, lane);
    if (root !== null) {
      // The transition is taken never to render before this update: the update is sync.
      startUpdateTimerByLane(lane, 'setOptimistic()', fiber);
      scheduleUpdateOnFiber(root, fiber, lane);
      if (enableGestureTransition && transition !== null) {
        const provider = transition.gesture;
        if (provider !== null) {
          // All updates of a gesture revert in the same lane.
          const gesture = (update.gesture = scheduleGesture(root, provider));
          if (gesture.revertLane === NoLane) {
            gesture.revertLane = update.revertLane;
          } else {
            update.revertLane = gesture.revertLane;
          }
        }
      }
    }
  }
  markUpdateInDevTools(fiber, lane);
}

function isRenderPhaseUpdate(fiber: Fiber): boolean {
  const alternate = fiber.alternate;
  return (
    fiber === currentlyRenderingFiber ||
    (alternate !== null && alternate === currentlyRenderingFiber)
  );
}

// The update waits in the queue for the next pass over the component.
function enqueueRenderPhaseUpdate<S, A>(queue: UpdateQueue<S, A>, update: Update<S, A>): void {
  didScheduleRenderPhaseUpdateDuringThisPass = didScheduleRenderPhaseUpdate = true;
  const pending = queue.pending;
  if (pending === null) {
    update.next = update;
  } else {
    update.next = pending.next;
    pending.next = update;
  }
  queue.pending = update;
}

function entangleTransitionUpdate<S, A>(root: FiberRoot, queue: UpdateQueue<S, A>, lane: Lane): void {
  if (isTransitionLane(lane)) {
    // Lanes that the root has finished leave the set; the rest is entangled anew each time.
    const newQueueLanes = mergeLanes(intersectLanes(queue.lanes, root.pendingLanes), lane);
    queue.lanes = newQueueLanes;
    markRootEntangled(root, newQueueLanes);
  }
}

function markUpdateInDevTools(fiber: Fiber, lane: Lane): void {
  if (enableSchedulingProfiler) {
    markStateUpdateScheduled(fiber, lane);
  }
}

// The dispatchers are made when this module loads, which may be before readContext's has.
function useContext<T>(context: ReactContext<T>): T {
  return readContext(context);
}

const HooksDispatcherOnMount: Dispatcher = {
  readContext: useContext,

  use,
  useCallback: mountCallback,
  useContext,
  useEffect: mountEffect,
  useImperativeHandle: mountImperativeHandle,
  useLayoutEffect: mountLayoutEffect,
  useInsertionEffect: mountInsertionEffect,
  useMemo: mountMemo,
  useReducer: mountReducer,
  useRef: mountRef,
  useState: mountState,
  useDebugValue,
  useDeferredValue: mountDeferredValue,
  useTransition: mountTransition,
  useSyncExternalStore: mountSyncExternalStore,
  useId: mountId,
  useHostTransitionStatus,
  useFormState: mountActionState,
  useActionState: mountActionState,
  useOptimistic: mountOptimistic,
  useMemoCache,
  useCacheRefresh: mountRefresh,
  useEffectEvent: mountEvent,
};

const HooksDispatcherOnUpdate: Dispatcher = {
  ...HooksDispatcherOnMount,
  useCallback: updateCallback,
  useEffect: updateEffect,
  useImperativeHandle: updateImperativeHandle,
  useInsertionEffect: updateInsertionEffect,
  useLayoutEffect: updateLayoutEffect,
  useMemo: updateMemo,
  useReducer: updateReducer,
  useRef: readMemoizedState,
  useState: updateState,
  useDeferredValue: updateDeferredValue,
  useTransition: updateTransition,
  useSyncExternalStore: updateSyncExternalStore,
  useId: readMemoizedState,
  useFormState: updateActionState,
  useActionState: updateActionState,
  useOptimistic: updateOptimistic,
  useCacheRefresh: readMemoizedState,
  useEffectEvent: updateEvent,
};

// For the passes after the first one of a render.
const HooksDispatcherOnRerender: Dispatcher = {
  ...HooksDispatcherOnUpdate,
  useReducer: rerenderReducer,
  useState: rerenderState,
  useDeferredValue: rerenderDeferredValue,
  useTransition: rerenderTransition,
  useFormState: rerenderActionState,
  useActionState: rerenderActionState,
  useOptimistic: rerenderOptimistic,
};

// Outside of a render only `use` and readContext work.
export const ContextOnlyDispatcher: Dispatcher = {...HooksDispatcherOnMount};
for (const name in ContextOnlyDispatcher) {
  if (name !== 'readContext' && name !== 'use') {
    (ContextOnlyDispatcher as any)[name] = throwInvalidHookError;
  }
}

let HooksDispatcherOnMountInDEV: Dispatcher = null as any;
// Mounts, but checks the hook order like an update: for an update without earlier state.
let HooksDispatcherOnMountWithHookTypesInDEV: Dispatcher = null as any;
let HooksDispatcherOnUpdateInDEV: Dispatcher = null as any;
let HooksDispatcherOnRerenderInDEV: Dispatcher = null as any;
// In place while a function that the user gave to a hook runs, to warn about hooks in it.
let InvalidNestedHooksDispatcherOnUpdateInDEV: Dispatcher = null as any;

if (__DEV__) {
  const warnInvalidContextAccess = () => {
    console.error(
      'Context can only be read while React is rendering. In classes, you can read it in the render method or getDerivedStateFromProps. In function components, you can read it directly in the function body, but not inside Hooks like useReducer() or useMemo().',
    );
  };

  const warnInvalidHookAccess = () => {
    console.error(
      'Do not call Hooks inside useEffect(...), useMemo(...), or other built-in Hooks. You can only call Hooks at the top level of your React function. For more information, see https://react.dev/link/rules-of-hooks',
    );
  };

  // The position of the dependencies among the arguments.
  const depsArgument = {
    useCallback: 1,
    useEffect: 1,
    useImperativeHandle: 2,
    useInsertionEffect: 1,
    useLayoutEffect: 1,
    useMemo: 1,
  };

  // Stack frames show the name of a function: a hook has to read as `Object.useMemo`.
  const named = (name: string, fn: Function) => Object.defineProperty(fn, 'name', {value: name});

  // One hook of a DEV dispatcher. A function of its own, not the body of the loop below: the
  // build refuses a function that closes over the variables of a loop.
  const createHookInDEV = (
    name: string,
    impl: any,
    trackHookType: () => void,
    isInvalidNested: boolean,
    depsIndex: number | void,
    nested: Dispatcher,
  ): any => {
    if (name === 'useHostTransitionStatus') {
      return impl;
    }
    if (name === 'readContext' || name === 'use' || name === 'useMemoCache') {
      // No hook type of their own.
      if (!isInvalidNested) {
        return impl;
      }
      const warn = name === 'readContext' ? warnInvalidContextAccess : warnInvalidHookAccess;
      return named(name, function (arg: any) {
        warn();
        return impl(arg);
      });
    }
    const callsUserCode = name === 'useMemo' || name === 'useReducer' || name === 'useState';
    return named(name, function (a: any, b: any, c: any) {
      currentHookNameInDev = name as any;
      if (isInvalidNested && name !== 'useCacheRefresh') {
        warnInvalidHookAccess();
      }
      trackHookType();
      if (depsIndex !== undefined) {
        checkDepsAreArrayDev(depsIndex === 1 ? b : c);
      }
      if (name === 'useFormState' && !isInvalidNested) {
        warnOnUseFormStateInDev();
      }
      if (!callsUserCode) {
        return impl(a, b, c);
      }
      const prevDispatcher = ReactSharedInternals.H;
      ReactSharedInternals.H = nested;
      try {
        return impl(a, b, c);
      } finally {
        ReactSharedInternals.H = prevDispatcher;
      }
    });
  };

  // `nestedDispatcher` (by default the result itself) is in place while useMemo, useReducer
  // and useState run user code.
  const createDispatcherInDEV = (
    base: Dispatcher,
    trackHookType: () => void,
    isInvalidNested: boolean,
    shouldCheckDeps: boolean,
    nestedDispatcher?: Dispatcher,
  ): Dispatcher => {
    const dispatcher: any = {};
    const nested = nestedDispatcher || dispatcher;
    for (const name in base) {
      dispatcher[name] = createHookInDEV(
        name,
        (base as any)[name],
        trackHookType,
        isInvalidNested,
        shouldCheckDeps ? (depsArgument as any)[name] : undefined,
        nested,
      );
    }
    return dispatcher;
  };

  const InvalidNestedHooksDispatcherOnMountInDEV = createDispatcherInDEV(
    HooksDispatcherOnMount,
    mountHookTypesDev,
    true,
    false,
  );
  InvalidNestedHooksDispatcherOnUpdateInDEV = createDispatcherInDEV(
    HooksDispatcherOnUpdate,
    updateHookTypesDev,
    true,
    false,
  );
  HooksDispatcherOnMountInDEV = createDispatcherInDEV(
    HooksDispatcherOnMount,
    mountHookTypesDev,
    false,
    true,
    InvalidNestedHooksDispatcherOnMountInDEV,
  );
  HooksDispatcherOnMountWithHookTypesInDEV = createDispatcherInDEV(
    HooksDispatcherOnMount,
    updateHookTypesDev,
    false,
    false,
    InvalidNestedHooksDispatcherOnMountInDEV,
  );
  HooksDispatcherOnUpdateInDEV = createDispatcherInDEV(
    HooksDispatcherOnUpdate,
    updateHookTypesDev,
    false,
    false,
    InvalidNestedHooksDispatcherOnUpdateInDEV,
  );
  HooksDispatcherOnRerenderInDEV = createDispatcherInDEV(
    HooksDispatcherOnRerender,
    updateHookTypesDev,
    false,
    false,
    createDispatcherInDEV(
      HooksDispatcherOnRerender,
      updateHookTypesDev,
      true,
      false,
      InvalidNestedHooksDispatcherOnUpdateInDEV,
    ),
  );
}
