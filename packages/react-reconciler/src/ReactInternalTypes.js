/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {
  RefObject,
  ReactContext,
  StartTransitionOptions,
  Wakeable,
  Usable,
  ReactFormState,
  Awaited,
  ReactComponentInfo,
  ReactDebugInfo,
  ReactKey,
} from 'shared/ReactTypes';
import type {TransitionTypes} from 'react/src/ReactTransitionType';
import type {Ledger} from 'react-server/src/ReactFlightLedgers';
import type {WorkTag} from './ReactWorkTags';
import type {TypeOfMode} from './ReactTypeOfMode';
import type {Flags} from './ReactFiberFlags';
import type {Lane, Lanes, LaneMap} from './ReactFiberLane';
import type {RootTag} from './ReactRootTags';
import type {
  Container,
  Instance,
  TimeoutHandle,
  NoTimeout,
  ActivityInstance,
  SuspenseInstance,
  TransitionStatus,
} from './ReactFiberConfig';
import type {Cache} from './ReactFiberCacheComponent';
import type {Transition} from 'react/src/ReactStartTransition';
import type {TracingMarkerInstance} from './ReactFiberTracingMarkerComponent';
import type {ConcurrentUpdate} from './ReactFiberConcurrentUpdates';
import type {ComponentStackNode} from 'react-server/src/ReactFizzComponentStack';
import type {ThenableState} from './ReactFiberThenable';
import type {ScheduledGesture} from './ReactFiberGestureScheduler';

export type HookType =
  | 'useState'
  | 'useReducer'
  | 'useContext'
  | 'useRef'
  | 'useEffect'
  | 'useEffectEvent'
  | 'useInsertionEffect'
  | 'useLayoutEffect'
  | 'useCallback'
  | 'useMemo'
  | 'useImperativeHandle'
  | 'useDebugValue'
  | 'useDeferredValue'
  | 'useTransition'
  | 'useSyncExternalStore'
  | 'useId'
  | 'useCacheRefresh'
  | 'useOptimistic'
  | 'useFormState'
  | 'useActionState';

export type ContextDependency<T> = {
  context: ReactContext<T>,
  next: ContextDependency<mixed> | null,
  memoizedValue: T,
  ...
};

export type Dependencies = {
  lanes: Lanes,
  firstContext: ContextDependency<mixed> | null,
  // DEV only.
  _debugThenableState?: null | ThenableState,
  ...
};

export type MemoCache = {
  data: Array<Array<any>>,
  index: number,
};

type Deps = Array<mixed> | void | null;
type EffectCreate = () => (() => void) | void;

// One unit of work on a component, done or still to do. A component has up to two: the
// current one and its alternate, the work in progress.
export type Fiber = {
  tag: WorkTag,
  key: ReactKey,
  // element.type, which keeps the identity of the child across reconciliations.
  elementType: any,
  // The function, class or host type that elementType resolved to.
  type: any,
  // The component's instance, shared by both fibers of the pair.
  stateNode: any,

  // The parent being processed, as the return address of a stack frame is.
  return: Fiber | null,
  child: Fiber | null,
  sibling: Fiber | null,
  index: number,

  ref:
    | null
    | (((handle: mixed) => void) & {_stringRef: ?string, ...})
    | RefObject,
  refCleanup: null | (() => void),

  pendingProps: any,
  // The props, and the state, that the current output was made from.
  memoizedProps: any,
  updateQueue: mixed,
  memoizedState: any,
  dependencies: Dependencies | null,

  // Inherited from the parent when the fiber is created, and fixed from then on.
  mode: TypeOfMode,

  flags: Flags,
  subtreeFlags: Flags,
  deletions: Array<Fiber> | null,

  lanes: Lanes,
  childLanes: Lanes,

  alternate: Fiber | null,

  // The four below are only set with enableProfilerTimer.
  // Time spent rendering this fiber and its descendants for the current update: zero at
  // the start of a render, and only added to when the fiber does not bail out.
  actualDuration?: number,
  // When the render-phase work on this fiber began, while it is being worked on.
  actualStartTime?: number,
  // Duration of the most recent render of this fiber alone; kept through bailouts.
  selfBaseDuration?: number,
  // Sum of the base durations of all descendants, bubbled up in the complete phase.
  treeBaseDuration?: number,

  // DEV only.
  _debugInfo?: ReactDebugInfo | null,
  _debugOwner?: ReactComponentInfo | Fiber | null,
  _debugStack?: Error | null,
  _debugTask?: ConsoleTask | null,
  _debugNeedsRemount?: boolean,
  // Checks that the order of hooks is the same in every render.
  _debugHookTypes?: Array<HookType> | null,
};

type ErrorInfo = {+componentStack?: ?string};

type BaseFiberRootProperties = {
  tag: RootTag,
  containerInfo: Container,
  // Persistent updates only.
  pendingChildren: any,
  current: Fiber,

  pingCache: WeakMap<Wakeable, Set<mixed>> | Map<Wakeable, Set<mixed>> | null,

  // A pending timeout of the host (scheduleTimeout), cancelled when a new one supersedes it.
  timeoutHandle: TimeoutHandle | NoTimeout,
  // Cancels a commit that is scheduled and waiting.
  cancelPendingCommit: null | (() => void),
  // Top-level legacy context, used by renderSubtreeIntoContainer.
  context: Object | null,
  pendingContext: Object | null,

  // Links the roots with pending work.
  next: FiberRoot | null,

  // The Scheduler task that will next render this root, and the priority it has.
  callbackNode: any,
  callbackPriority: Lane,
  expirationTimes: LaneMap<number>,
  hiddenUpdates: LaneMap<Array<ConcurrentUpdate> | null>,

  pendingLanes: Lanes,
  suspendedLanes: Lanes,
  pingedLanes: Lanes,
  warmLanes: Lanes,
  expiredLanes: Lanes,
  // enableDefaultTransitionIndicator only.
  indicatorLanes: Lanes,
  errorRecoveryDisabledLanes: Lanes,
  shellSuspendCounter: number,

  entangledLanes: Lanes,
  entanglements: LaneMap<Lanes>,

  pooledCache: Cache | null,
  pooledCacheLanes: Lanes,

  identifierPrefix: string,

  onUncaughtError: (error: mixed, errorInfo: ErrorInfo) => void,
  onCaughtError: (
    error: mixed,
    errorInfo: {
      +componentStack?: ?string,
      +errorBoundary?: ?component(...props: any),
    },
  ) => void,
  onRecoverableError: (error: mixed, errorInfo: ErrorInfo) => void,

  // enableDefaultTransitionIndicator only.
  onDefaultTransitionIndicator: () => void | (() => void),
  pendingIndicator: null | (() => void),

  formState: ReactFormState<any, any> | null,

  // enableViewTransition only.
  transitionTypes: null | TransitionTypes,
  // enableGestureTransition only.
  pendingGestures: null | ScheduledGesture,
  gestureClone: null | Instance,
};

// DEV builds only: lets the DevTools Profiler show which fibers scheduled a commit.
type UpdaterTrackingOnlyFiberRootProperties = {
  memoizedUpdaters: Set<Fiber>,
  pendingUpdatersLaneMap: LaneMap<Set<Fiber>>,
};

type HydrationBoundaryCallback = (
  hydrationBoundary: SuspenseInstance | ActivityInstance,
) => void;

export type SuspenseHydrationCallbacks = {
  +onHydrated?: HydrationBoundaryCallback,
  +onDeleted?: HydrationBoundaryCallback,
  ...
};

// enableSuspenseCallback only.
type SuspenseCallbackOnlyFiberRootProperties = {
  hydrationCallbacks: null | SuspenseHydrationCallbacks,
};

type PendingBoundaryNames = Array<{name: null | string}>;
type TracedDeletions = Array<{
  type: string,
  name?: string | null,
  endTime: number,
}>;

export type TransitionTracingCallbacks = {
  onTransitionStart?: (transitionName: string, startTime: number) => void,
  onTransitionProgress?: (
    transitionName: string,
    startTime: number,
    currentTime: number,
    pending: PendingBoundaryNames,
  ) => void,
  onTransitionIncomplete?: (
    transitionName: string,
    startTime: number,
    deletions: TracedDeletions,
  ) => void,
  onTransitionComplete?: (
    transitionName: string,
    startTime: number,
    endTime: number,
  ) => void,
  onMarkerProgress?: (
    transitionName: string,
    marker: string,
    startTime: number,
    currentTime: number,
    pending: PendingBoundaryNames,
  ) => void,
  onMarkerIncomplete?: (
    transitionName: string,
    marker: string,
    startTime: number,
    deletions: TracedDeletions,
  ) => void,
  onMarkerComplete?: (
    transitionName: string,
    marker: string,
    startTime: number,
    endTime: number,
  ) => void,
};

// Transition tracing, in profiling builds only.
type TransitionTracingOnlyFiberRootProperties = {
  transitionCallbacks: null | TransitionTracingCallbacks,
  transitionLanes: LaneMap<Set<Transition> | null>,
  // Each root transition with the tracing marker that holds its pending Suspense
  // boundaries; the transition is complete when that set is empty.
  incompleteTransitions: Map<Transition, TracingMarkerInstance>,
};

type ProfilerCommitHooksOnlyFiberRootProperties = {
  effectDuration: number,
  passiveEffectDuration: number,
};

// Holds the flag-gated properties too, so that no caller needs a cast.
export type FiberRoot = {
  ...BaseFiberRootProperties,
  ...SuspenseCallbackOnlyFiberRootProperties,
  ...UpdaterTrackingOnlyFiberRootProperties,
  ...TransitionTracingOnlyFiberRootProperties,
  ...ProfilerCommitHooksOnlyFiberRootProperties,
};

type BasicStateAction<S> = (S => S) | S;
type Dispatch<A> = A => void;
type UseActionState = <S, P>(
  action: (Awaited<S>, P) => S,
  initialState: Awaited<S>,
  permalink?: string,
) => [Awaited<S>, (P) => void, boolean];

export type Dispatcher = {
  use: <T>(Usable<T>) => T,
  readContext<T>(context: ReactContext<T>): T,
  useState<S>(initialState: (() => S) | S): [S, Dispatch<BasicStateAction<S>>],
  useReducer<S, I, A>(
    reducer: (S, A) => S,
    initialArg: I,
    init?: (I) => S,
  ): [S, Dispatch<A>],
  useContext<T>(context: ReactContext<T>): T,
  useRef<T>(initialValue: T): {current: T},
  useEffect(create: EffectCreate, deps: Deps): void,
  useEffectEvent: <Args, F: (...Array<Args>) => mixed>(callback: F) => F,
  useInsertionEffect(create: EffectCreate, deps: Deps): void,
  useLayoutEffect(create: EffectCreate, deps: Deps): void,
  useCallback<T>(callback: T, deps: Deps): T,
  useMemo<T>(nextCreate: () => T, deps: Deps): T,
  useImperativeHandle<T>(
    ref: {current: T | null} | ((inst: T | null) => mixed) | null | void,
    create: () => T,
    deps: Deps,
  ): void,
  useDebugValue<T>(value: T, formatterFn: ?(value: T) => mixed): void,
  useDeferredValue<T>(value: T, initialValue?: T): T,
  useTransition(): [
    boolean,
    (callback: () => void, options?: StartTransitionOptions) => void,
  ],
  useSyncExternalStore<T>(
    subscribe: (() => void) => () => void,
    getSnapshot: () => T,
    getServerSnapshot?: () => T,
  ): T,
  useId(): string,
  useCacheRefresh: () => <T>(?() => T, ?T) => void,
  useMemoCache: (size: number) => Array<any>,
  useHostTransitionStatus: () => TransitionStatus,
  useOptimistic: <S, A>(
    passthrough: S,
    reducer: ?(S, A) => S,
  ) => [S, (A) => void],
  useFormState: UseActionState,
  useActionState: UseActionState,
};

// How React.cache tells the renderer that a unit of work was reused, which Flight uses to
// track cached Ledger writes.
export type UnitCacheHooks = {
  hit: (unit: mixed) => void,
  miss: <T>(
    cacheEntry: {u: mixed, ...},
    fn: (...Array<mixed>) => T,
    args: Array<mixed>,
  ) => T,
};

export type AsyncDispatcher = {
  getCacheForType: <T>(resourceType: () => T) => T,
  cacheSignal: () => null | AbortSignal,
  // Set by Flight where the host has async context.
  units: null | UnitCacheHooks,
  addToLedger?: (ledger: Ledger<empty>, entry: mixed) => void,
  // DEV only.
  getOwner: () => null | Fiber | ReactComponentInfo | ComponentStackNode,
};
