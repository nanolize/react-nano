/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {REACT_STRICT_MODE_TYPE} from 'shared/ReactSymbols';

import type {
  Wakeable,
  Thenable,
  GestureOptionsRequired,
} from 'shared/ReactTypes';
import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {Lanes, Lane} from './ReactFiberLane';
import type {EventPriority} from './ReactEventPriorities';
import type {ActivityState} from './ReactFiberActivityComponent';
import type {SuspenseState} from './ReactFiberSuspenseComponent';
import type {FunctionComponentUpdateQueue} from './ReactFiberHooks';
import type {Transition} from 'react/src/ReactStartTransition';
import type {
  PendingTransitionCallbacks,
  PendingBoundaries,
  TransitionAbort,
} from './ReactFiberTracingMarkerComponent';
import type {OffscreenInstance} from './ReactFiberOffscreenComponent';
import type {
  Resource,
  ViewTransitionInstance,
  RunningViewTransition,
  GestureTimeline,
  SuspendedState,
} from './ReactFiberConfig';
import type {RootState} from './ReactFiberRoot';
import {
  getViewTransitionName,
  type ViewTransitionState,
} from './ReactFiberViewTransitionComponent';
import type {TransitionTypes} from 'react/src/ReactTransitionType';

import {
  enableCreateEventHandleAPI,
  enableProfilerTimer,
  enableProfilerCommitHooks,
  enableProfilerNestedUpdatePhase,
  enableSchedulingProfiler,
  enableUpdaterTracking,
  enableTransitionTracing,
  disableLegacyContext,
  alwaysThrottleRetries,
  enableInfiniteRenderLoopDetection,
  enableInfiniteRenderLoopDetectionForceThrow,
  enableComponentPerformanceTrack,
  enableYieldingBeforePassive,
  enableThrottledScheduling,
  enableViewTransition,
  enableGestureTransition,
  enableDefaultTransitionIndicator,
} from 'shared/ReactFeatureFlags';
import {resetOwnerStackLimit} from 'shared/ReactOwnerStackReset';
import ReactSharedInternals from 'shared/ReactSharedInternals';
import noop from 'shared/noop';
import is from 'shared/objectIs';
import reportGlobalError from 'shared/reportGlobalError';

import {
  scheduleCallback as Scheduler_scheduleCallback,
  shouldYield,
  requestPaint,
  now,
  NormalPriority as NormalSchedulerPriority,
  IdlePriority as IdleSchedulerPriority,
} from './Scheduler';
import {
  logBlockingStart,
  logGestureStart,
  logTransitionStart,
  logRenderPhase,
  logInterruptedRenderPhase,
  logSuspendedRenderPhase,
  logRecoveredRenderPhase,
  logErroredRenderPhase,
  logInconsistentRender,
  logSuspendedWithDelayPhase,
  logSuspendedCommitPhase,
  logSuspendedViewTransitionPhase,
  logCommitPhase,
  logPaintYieldPhase,
  logStartViewTransitionYieldPhase,
  logAnimatingPhase,
  logPassiveCommitPhase,
  logYieldTime,
  logActionYieldTime,
  logSuspendedYieldTime,
  setCurrentTrackFromLanes,
  markAllLanesInOrder,
  logApplyGesturePhase,
} from './ReactFiberPerformanceTrack';
import {
  resetAfterCommit,
  scheduleTimeout,
  cancelTimeout,
  noTimeout,
  afterActiveInstanceBlur,
  startSuspendingCommit,
  suspendOnActiveViewTransition,
  waitForCommitToBeReady,
  getSuspendedCommitReason,
  preloadInstance,
  preloadResource,
  supportsHydration,
  setCurrentUpdatePriority,
  getCurrentUpdatePriority,
  resolveUpdatePriority,
  trackSchedulerEvent,
  startViewTransition,
  startGestureTransition,
  stopViewTransition,
  addViewTransitionFinishedListener,
  createViewTransitionInstance,
  flushHydrationEvents,
} from './ReactFiberConfig';
import {createWorkInProgress, resetWorkInProgress} from './ReactFiber';
import {isRootDehydrated} from './ReactFiberShellHydration';
import {
  getIsHydrating,
  popHydrationStateOnInterruptedWork,
} from './ReactFiberHydrationContext';
import {
  NoMode,
  ProfileMode,
  StrictLegacyMode,
  StrictEffectsMode,
} from './ReactTypeOfMode';
import {
  HostRoot,
  ClassComponent,
  ActivityComponent,
  SuspenseComponent,
  SuspenseListComponent,
  OffscreenComponent,
  FunctionComponent,
  ForwardRef,
  MemoComponent,
  SimpleMemoComponent,
  HostComponent,
  HostHoistable,
  HostSingleton,
} from './ReactWorkTags';
import {
  NoFlags,
  Incomplete,
  StoreConsistency,
  HostEffectMask,
  ForceClientRender,
  BeforeMutationMask,
  MutationMask,
  LayoutMask,
  PassiveMask,
  PlacementDEV,
  Visibility,
  DidDefer,
  ShouldSuspendCommit,
  MaySuspendCommit,
  ScheduleRetry,
  PassiveTransitionMask,
} from './ReactFiberFlags';
import {
  NoLanes,
  NoLane,
  SyncLane,
  claimNextRetryLane,
  includesSyncLane,
  isSubsetOfLanes,
  mergeLanes,
  removeLanes,
  pickArbitraryLane,
  includesNonIdleWork,
  includesOnlyRetries,
  includesOnlyTransitions,
  includesBlockingLane,
  includesTransitionLane,
  includesRetryLane,
  includesIdleGroupLanes,
  includesExpiredLane,
  getNextLanes,
  getEntangledLanes,
  DeferredLane,
  getLanesToRetrySynchronouslyOnError,
  upgradePendingLanesToSync,
  markRootSuspended as _markRootSuspended,
  markRootUpdated as _markRootUpdated,
  markRootPinged as _markRootPinged,
  markRootFinished,
  addFiberToLanesMap,
  movePendingFibersToMemoized,
  addTransitionToLanesMap,
  getTransitionsForLanes,
  includesSomeLane,
  OffscreenLane,
  SyncUpdateLanes,
  UpdateLanes,
  claimNextTransitionDeferredLane,
  checkIfRootIsPrerendering,
  includesOnlyViewTransitionEligibleLanes,
  isGestureRender,
  GestureLane,
  SomeTransitionLane,
  SomeRetryLane,
  IdleLane,
} from './ReactFiberLane';
import {
  DiscreteEventPriority,
  DefaultEventPriority,
  lowerEventPriority,
  lanesToEventPriority,
  eventPriorityToLane,
} from './ReactEventPriorities';
import {requestCurrentTransition} from './ReactFiberTransition';
import {
  SelectiveHydrationException,
  beginWork,
  replayFunctionComponent,
} from './ReactFiberBeginWork';
import {completeWork} from './ReactFiberCompleteWork';
import {unwindWork, unwindInterruptedWork} from './ReactFiberUnwindWork';
import {
  throwException,
  createRootErrorUpdate,
  createClassErrorUpdate,
  initializeClassErrorUpdate,
} from './ReactFiberThrow';
import {
  commitBeforeMutationEffects,
  shouldFireAfterActiveInstanceBlur,
  commitAfterMutationEffects,
  commitLayoutEffects,
  commitMutationEffects,
  commitPassiveMountEffects,
  commitPassiveUnmountEffects,
  disappearLayoutEffectsForDEVValidation,
  reconnectPassiveEffects,
  reappearLayoutEffectsForDEVValidation,
  disconnectPassiveEffect,
  accumulateSuspenseyCommit,
} from './ReactFiberCommitWork';
import {
  resetShouldStartViewTransition,
  shouldStartViewTransition,
} from './ReactFiberCommitViewTransitions';
import {
  insertDestinationClones,
  applyDepartureTransitions,
  startGestureAnimations,
} from './ReactFiberApplyGesture';
import {enqueueUpdate} from './ReactFiberClassUpdateQueue';
import {resetContextDependencies} from './ReactFiberNewContext';
import {
  resetHooksAfterThrow,
  resetHooksOnUnwind,
  ContextOnlyDispatcher,
} from './ReactFiberHooks';
import {DefaultAsyncDispatcher} from './ReactFiberAsyncDispatcher';
import {
  createCapturedValueAtFiber,
  type CapturedValue,
} from './ReactCapturedValue';
import {
  enqueueConcurrentRenderForLane,
  finishQueueingConcurrentUpdates,
  getConcurrentlyUpdatedLanes,
} from './ReactFiberConcurrentUpdates';
import {
  blockingClampTime,
  blockingUpdateTime,
  blockingUpdateTask,
  blockingUpdateType,
  blockingUpdateMethodName,
  blockingUpdateComponentName,
  blockingEventTime,
  blockingEventType,
  blockingEventRepeatTime,
  blockingSuspendedTime,
  gestureClampTime,
  gestureUpdateTime,
  gestureUpdateTask,
  gestureUpdateType,
  gestureUpdateMethodName,
  gestureUpdateComponentName,
  gestureEventTime,
  gestureEventType,
  gestureEventRepeatTime,
  gestureSuspendedTime,
  transitionClampTime,
  transitionStartTime,
  transitionUpdateTime,
  transitionUpdateTask,
  transitionUpdateType,
  transitionUpdateMethodName,
  transitionUpdateComponentName,
  transitionEventTime,
  transitionEventType,
  transitionEventRepeatTime,
  transitionSuspendedTime,
  clearBlockingTimers,
  clearGestureTimers,
  clearGestureUpdates,
  clearTransitionTimers,
  clampBlockingTimers,
  clampGestureTimers,
  clampTransitionTimers,
  clampRetryTimers,
  clampIdleTimers,
  markNestedUpdateScheduled,
  renderStartTime,
  commitStartTime,
  commitEndTime,
  commitErrors,
  recordRenderTime,
  recordCommitTime,
  recordCommitEndTime,
  startProfilerTimer,
  stopProfilerTimerIfRunningAndRecordDuration,
  stopProfilerTimerIfRunningAndRecordIncompleteDuration,
  trackSuspendedTime,
  startYieldTimer,
  yieldStartTime,
  yieldReason,
  startPingTimerByLanes,
  recordEffectError,
  resetCommitErrors,
  PINGED_UPDATE,
  SPAWNED_UPDATE,
  startAnimating,
  stopAnimating,
  animatingLanes,
  retryClampTime,
  idleClampTime,
  animatingTask,
} from './ReactProfilerTimer';
import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import ReactStrictModeWarnings from './ReactStrictModeWarnings';
import {
  isRendering as ReactCurrentDebugFiberIsRenderingInDEV,
  resetCurrentFiber,
  runWithFiberInDEV,
} from './ReactCurrentFiber';
import {
  isDevToolsPresent,
  markCommitStarted,
  markCommitStopped,
  markComponentRenderStopped,
  markComponentSuspended,
  markComponentErrored,
  markLayoutEffectsStarted,
  markLayoutEffectsStopped,
  markPassiveEffectsStarted,
  markPassiveEffectsStopped,
  markRenderStarted,
  markRenderYielded,
  markRenderStopped,
  onCommitRoot as onCommitRootDevTools,
  onPostCommitRoot as onPostCommitRootDevTools,
  setIsStrictModeForDevtools,
} from './ReactFiberDevToolsHook';
import {onCommitRoot as onCommitRootTestSelector} from './ReactTestSelectors';
import {releaseCache} from './ReactFiberCacheComponent';
import {isConcurrentActEnvironment} from './ReactFiberAct';
import {processTransitionCallbacks} from './ReactFiberTracingMarkerComponent';
import {
  SuspenseException,
  SuspenseActionException,
  SuspenseyCommitException,
  getSuspendedThenable,
  isThenableResolved,
  hasPotentialUseWarnings,
  clearUseWarnings,
} from './ReactFiberThenable';
import {schedulePostPaintCallback} from './ReactPostPaintCallback';
import {
  getSuspenseHandler,
  getShellBoundary,
} from './ReactFiberSuspenseContext';
import {resetChildReconcilerOnUnwind} from './ReactChildFiber';
import {
  ensureRootIsScheduled,
  flushSyncWorkOnAllRoots,
  requestTransitionLane,
} from './ReactFiberRootScheduler';
import {getMaskedContext, getUnmaskedContext} from './ReactFiberLegacyContext';
import {logUncaughtError} from './ReactFiberErrorLogger';
import {
  scheduleGestureCommit,
  stopCommittedGesture,
} from './ReactFiberGestureScheduler';
import {claimQueuedTransitionTypes} from './ReactFiberTransitionTypes';

const PossiblyWeakMap = typeof WeakMap === 'function' ? WeakMap : Map;


type ExecutionContext = number;

export const NoContext = 0b000;
const BatchedContext = 0b001;
export const RenderContext = 0b010;
export const CommitContext = 0b100;

type RootExitStatus = 0 | 1 | 2 | 3 | 4 | 5 | 6;
const RootInProgress = 0;
const RootFatalErrored = 1;
const RootErrored = 2;
const RootSuspended = 3;
const RootSuspendedWithDelay = 4;
const RootCompleted = 5;
const RootSuspendedAtTheShell = 6;

// Why the work loop stopped at `workInProgress`, and with it what to do with that fiber
// when the loop is entered again.
export opaque type SuspendedReason = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
const NotSuspended: SuspendedReason = 0;
const SuspendedOnError: SuspendedReason = 1;
const SuspendedOnData: SuspendedReason = 2;
const SuspendedOnImmediate: SuspendedReason = 3;
const SuspendedOnInstance: SuspendedReason = 4;
const SuspendedOnInstanceAndReadyToContinue: SuspendedReason = 5;
const SuspendedOnDeprecatedThrowPromise: SuspendedReason = 6;
const SuspendedAndReadyToContinue: SuspendedReason = 7;
const SuspendedOnHydration: SuspendedReason = 8;
const SuspendedOnAction: SuspendedReason = 9;

let executionContext: ExecutionContext = NoContext;

// The render in progress: its root, the next fiber to work on and the lanes it renders.
// The `wip` variables below describe that render and start afresh in prepareFreshStack.
let wipRoot: FiberRoot | null = null;
let workInProgress: Fiber | null = null;
let wipLanes: Lanes = NoLanes;

let wipSuspendedReason: SuspendedReason = NotSuspended;
let wipThrownValue: mixed = null;
// Whether a suspended fiber's siblings were left unrendered, to show a fallback sooner.
let wipDidSkipSuspendedSiblings: boolean = false;
// Whether this render only warms up what cannot commit yet; it then yields like a
// concurrent one, whatever its lanes.
let wipIsPrerendering: boolean = false;
let wipDidAttachPingListener: boolean = false;

// The render lanes together with the lanes entangled with them, which is what fibers are
// rendered at. A hidden subtree adds its own while it renders (setEntangledRenderLanes).
export let entangledRenderLanes: Lanes = NoLanes;

let wipExitStatus: RootExitStatus = RootInProgress;
// Lanes of updates that this render came across and left for later.
let wipSkippedLanes: Lanes = NoLanes;
// Lanes updated by an interleaved event, and lanes updated during the render phase.
let wipInterleavedUpdatedLanes: Lanes = NoLanes;
let wipRenderPhaseUpdatedLanes: Lanes = NoLanes;
let wipPingedLanes: Lanes = NoLanes;
// The lane of work that this render deferred (useDeferredValue).
let wipDeferredLane: Lane = NoLane;
let wipSuspendedRetryLanes: Lanes = NoLanes;
let wipConcurrentErrors: Array<CapturedValue<mixed>> | null = null;
let wipRecoverableErrors: Array<CapturedValue<mixed>> | null = null;
let wipDidIncludeRecursiveRenderUpdate: boolean = false;
let wipTransitions: Array<Transition> | null = null;
let wipUpdateTask: null | ConsoleTask = null;

let didIncludeCommitPhaseUpdate: boolean = false;

// When a fallback, and a transition, last committed: fallbacks that follow within
// FALLBACK_THROTTLE_MS are held back so that they do not appear in quick succession.
let globalMostRecentFallbackTime: number = 0;
let globalMostRecentTransitionTime: number = 0;
const FALLBACK_THROTTLE_MS: number = 300;

// The time by which the render should be done. A SuspenseList that is past it leaves its
// remaining rows for later (see getRenderTargetTime).
let wipRenderTargetTime: number = Infinity;
const RENDER_TIMEOUT_MS = 500;

let currentPendingTransitionCallbacks: PendingTransitionCallbacks | null = null;
let currentEndTime: number | null = null;

let legacyErrorBoundariesThatAlreadyFailed: Set<mixed> | null = null;

type SuspendedCommitReason = null | string;

type DelayedCommitReason = 0 | 1 | 2 | 3;
const IMMEDIATE_COMMIT = 0;
const ABORTED_VIEW_TRANSITION_COMMIT = 1;
const DELAYED_PASSIVE_COMMIT = 2;
const ANIMATION_STARTED_COMMIT = 3;

// The part of the commit in progress that comes next. A commit goes through them in this
// order, the gesture stages being those of applying a gesture instead; each flush function
// does its stage only when it is the next one.
const NO_PENDING_EFFECTS = 0;
const PENDING_MUTATION_PHASE = 1;
const PENDING_LAYOUT_PHASE = 2;
const PENDING_AFTER_MUTATION_PHASE = 3;
const PENDING_SPAWNED_WORK = 4;
const PENDING_PASSIVE_PHASE = 5;
const PENDING_GESTURE_MUTATION_PHASE = 6;
const PENDING_GESTURE_ANIMATION_PHASE = 7;
let commitStage: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 = NO_PENDING_EFFECTS;

// The commit in progress. The lanes are also those of a commit that is suspended or
// throttled and has not started.
let committingRoot: FiberRoot = null as any;
let committingWork: Fiber = null as any;
let committingLanes: Lanes = NoLanes;
let committingRemainingLanes: Lanes = NoLanes;
let committingRecoverableErrors: null | Array<CapturedValue<mixed>> = null;
let committingDidIncludeRenderPhaseUpdate: boolean = false;
let pendingPassiveTransitions: Array<Transition> | null = null;
// Set from startViewTransition until the transition has started.
let pendingViewTransition: null | RunningViewTransition = null;
let pendingViewTransitionEvents: Array<
  (types: Array<string>) => void | (() => void),
> | null = null;
let pendingTransitionTypes: null | TransitionTypes = null;
// Profiling only.
let committingRenderEndTime: number = -0;
let suspendedCommitReason: SuspendedCommitReason = null;
let delayedCommitReason: DelayedCommitReason = IMMEDIATE_COMMIT;
let suspendedViewTransitionReason: null | string = null;

// Commits of one root that each left synchronous work behind are counted to catch
// infinite update loops; the kind says what the last one was caused by.
const NESTED_UPDATE_LIMIT = 50;
let nestedUpdateCount: number = 0;
let rootWithNestedUpdates: FiberRoot | null = null;
const NO_NESTED_UPDATE = 0;
const NESTED_UPDATE_SYNC_LANE = 1;
const NESTED_UPDATE_PHASE_SPAWN = 2;
let nestedUpdateKind: 0 | 1 | 2 = NO_NESTED_UPDATE;

// DEV only: the same for passive effects that schedule updates.
const NESTED_PASSIVE_UPDATE_LIMIT = 50;
let nestedPassiveUpdateCount: number = 0;
let rootWithPassiveNestedUpdates: FiberRoot | null = null;
let isFlushingPassiveEffects = false;
let didScheduleUpdateDuringPassiveEffects = false;

let isRunningInsertionEffect = false;

// A render that completed, as its commit needs it: what would otherwise be read from the
// `wip` variables, which the next render overwrites while this commit is still waiting.
type CompletedRender = {
  root: FiberRoot,
  finishedWork: null | Fiber,
  lanes: Lanes,
  recoverableErrors: null | Array<CapturedValue<mixed>>,
  transitions: Array<Transition> | null,
  didIncludeRenderPhaseUpdate: boolean,
  spawnedLane: Lane,
  updatedLanes: Lanes,
  suspendedRetryLanes: Lanes,
  didSkipSuspendedSiblings: boolean,
  exitStatus: RootExitStatus,
  suspendedState: null | SuspendedState,
  // Profiling only.
  suspendedCommitReason: SuspendedCommitReason,
  renderStartTime: number,
  renderEndTime: number,
};

function isWorking(): boolean {
  return (executionContext & (RenderContext | CommitContext)) !== NoContext;
}

function hasEffects(fiber: Fiber, mask: number): boolean {
  return ((fiber.subtreeFlags | fiber.flags) & mask) !== NoFlags;
}

// Runs fn at the given update priority and outside any transition.
function runWithPriority<R>(priority: EventPriority, fn: () => R): R {
  const prevTransition = ReactSharedInternals.T;
  const prevPriority = getCurrentUpdatePriority();
  try {
    setCurrentUpdatePriority(priority);
    ReactSharedInternals.T = null;
    return fn();
  } finally {
    setCurrentUpdatePriority(prevPriority);
    ReactSharedInternals.T = prevTransition;
  }
}

// Runs fn as a part of a commit: in CommitContext, at discrete priority, outside any
// transition.
function runInCommitContext(fn: () => void): void {
  const prevTransition = ReactSharedInternals.T;
  ReactSharedInternals.T = null;
  const prevPriority = getCurrentUpdatePriority();
  setCurrentUpdatePriority(DiscreteEventPriority);
  const prevExecutionContext = executionContext;
  executionContext |= CommitContext;
  try {
    fn();
  } finally {
    executionContext = prevExecutionContext;
    setCurrentUpdatePriority(prevPriority);
    ReactSharedInternals.T = prevTransition;
  }
}

export function getWorkInProgressTransitions(): null | Array<Transition> {
  return wipTransitions;
}

function getPendingTransitionCallbacks(): PendingTransitionCallbacks {
  if (currentPendingTransitionCallbacks === null) {
    currentPendingTransitionCallbacks = {
      transitionStart: null,
      transitionProgress: null,
      transitionComplete: null,
      markerProgress: null,
      markerIncomplete: null,
      markerComplete: null,
    };
  }
  return currentPendingTransitionCallbacks;
}

export function addTransitionStartCallbackToPendingTransition(
  transition: Transition,
) {
  if (enableTransitionTracing) {
    const callbacks = getPendingTransitionCallbacks();
    if (callbacks.transitionStart === null) {
      callbacks.transitionStart = [];
    }
    callbacks.transitionStart.push(transition);
  }
}

export function addMarkerProgressCallbackToPendingTransition(
  markerName: string,
  transitions: Set<Transition>,
  pendingBoundaries: PendingBoundaries,
) {
  if (enableTransitionTracing) {
    const callbacks = getPendingTransitionCallbacks();
    if (callbacks.markerProgress === null) {
      callbacks.markerProgress = new Map();
    }
    callbacks.markerProgress.set(markerName, {pendingBoundaries, transitions});
  }
}

export function addMarkerIncompleteCallbackToPendingTransition(
  markerName: string,
  transitions: Set<Transition>,
  aborts: Array<TransitionAbort>,
) {
  if (enableTransitionTracing) {
    const callbacks = getPendingTransitionCallbacks();
    if (callbacks.markerIncomplete === null) {
      callbacks.markerIncomplete = new Map();
    }
    callbacks.markerIncomplete.set(markerName, {transitions, aborts});
  }
}

export function addMarkerCompleteCallbackToPendingTransition(
  markerName: string,
  transitions: Set<Transition>,
) {
  if (enableTransitionTracing) {
    const callbacks = getPendingTransitionCallbacks();
    if (callbacks.markerComplete === null) {
      callbacks.markerComplete = new Map();
    }
    callbacks.markerComplete.set(markerName, transitions);
  }
}

export function addTransitionProgressCallbackToPendingTransition(
  transition: Transition,
  boundaries: PendingBoundaries,
) {
  if (enableTransitionTracing) {
    const callbacks = getPendingTransitionCallbacks();
    if (callbacks.transitionProgress === null) {
      callbacks.transitionProgress = new Map();
    }
    callbacks.transitionProgress.set(transition, boundaries);
  }
}

export function addTransitionCompleteCallbackToPendingTransition(
  transition: Transition,
) {
  if (enableTransitionTracing) {
    const callbacks = getPendingTransitionCallbacks();
    if (callbacks.transitionComplete === null) {
      callbacks.transitionComplete = [];
    }
    callbacks.transitionComplete.push(transition);
  }
}

function resetRenderTimer() {
  wipRenderTargetTime = now() + RENDER_TIMEOUT_MS;
}

export function getRenderTargetTime(): number {
  return wipRenderTargetTime;
}

export function getWorkInProgressRoot(): FiberRoot | null {
  return wipRoot;
}

export function getCommittingRoot(): FiberRoot | null {
  return committingRoot;
}

export function getWorkInProgressRootRenderLanes(): Lanes {
  return wipLanes;
}

export function hasPendingCommitEffects(): boolean {
  return (
    commitStage !== NO_PENDING_EFFECTS && commitStage !== PENDING_PASSIVE_PHASE
  );
}

export function getRootWithPendingPassiveEffects(): FiberRoot | null {
  return commitStage === PENDING_PASSIVE_PHASE ? committingRoot : null;
}

export function getPendingPassiveEffectsLanes(): Lanes {
  return committingLanes;
}

export function getPendingTransitionTypes(): null | TransitionTypes {
  return pendingTransitionTypes;
}

export function isWorkLoopSuspendedOnData(): boolean {
  return (
    wipSuspendedReason === SuspendedOnData ||
    wipSuspendedReason === SuspendedOnAction
  );
}

export function getCurrentTime(): number {
  return now();
}

export function requestUpdateLane(fiber: Fiber): Lane {
  if ((executionContext & RenderContext) !== NoContext && wipLanes !== NoLanes) {
    // A render phase update joins the render that is in progress.
    return pickArbitraryLane(wipLanes);
  }

  const transition = requestCurrentTransition();
  if (transition === null) {
    const priority = resolveUpdatePriority();
    if (__DEV__ && priority === DiscreteEventPriority) {
      clearUseWarnings();
    }
    return eventPriorityToLane(priority);
  }

  if (enableGestureTransition && transition.gesture) {
    throw new Error(
      'Cannot setState on regular state inside a startGestureTransition. ' +
        'Gestures can only update the useOptimistic() hook. There should be no ' +
        'side-effects associated with starting a Gesture until its Action is ' +
        'invoked. Move side-effects to the Action instead.',
    );
  }
  if (__DEV__) {
    if (!transition._updatedFibers) {
      transition._updatedFibers = new Set();
    }
    transition._updatedFibers.add(fiber);
    if (
      hasPotentialUseWarnings() &&
      resolveUpdatePriority() === DiscreteEventPriority
    ) {
      clearUseWarnings();
    }
  }
  return requestTransitionLane(transition);
}

// The lane for work that the current render defers. Every deferral of one render gets
// the same lane, and the Suspense boundary around it is marked as having deferred.
export function requestDeferredLane(): Lane {
  if (wipDeferredLane === NoLane) {
    // What a prerender of hidden content defers stays hidden work. OffscreenLane is also
    // the lane of incremental hydration, which is no prerender.
    wipDeferredLane =
      includesSomeLane(wipLanes, OffscreenLane) && !getIsHydrating()
        ? OffscreenLane
        : claimNextTransitionDeferredLane();
  }
  const suspenseHandler = getSuspenseHandler();
  if (suspenseHandler !== null) {
    suspenseHandler.flags |= DidDefer;
  }
  return wipDeferredLane;
}

export function peekDeferredLane(): Lane {
  return wipDeferredLane;
}

function getViewTransitionInstance(fiber: Fiber): ViewTransitionInstance {
  const state: ViewTransitionState = fiber.stateNode;
  let instance = state.ref;
  if (instance === null) {
    instance = state.ref = createViewTransitionInstance(
      getViewTransitionName(fiber.memoizedProps, state),
    );
  }
  return instance;
}

function queueViewTransitionEvent(
  event: (types: Array<string>) => void | (() => void),
): void {
  if (pendingViewTransitionEvents === null) {
    pendingViewTransitionEvents = [];
  }
  pendingViewTransitionEvents.push(event);
}

// Queues a ViewTransition event callback (onEnter, onUpdate and the like) of the fiber,
// to be called with the transition types once the commit has started its transition.
export function scheduleViewTransitionEvent(
  fiber: Fiber,
  callback: ?(
    instance: ViewTransitionInstance,
    types: Array<string>,
  ) => void | (() => void),
): void {
  if (enableViewTransition && callback != null) {
    queueViewTransitionEvent(
      callback.bind(null, getViewTransitionInstance(fiber)),
    );
  }
}

// The same for the gesture being applied on the committing root, whose timeline and range
// the callback gets first.
export function scheduleGestureTransitionEvent(
  fiber: Fiber,
  callback: ?(
    timeline: GestureTimeline,
    options: GestureOptionsRequired,
    instance: ViewTransitionInstance,
    types: Array<string>,
  ) => void | (() => void),
): void {
  if (enableGestureTransition && callback != null) {
    const gesture = committingRoot.pendingGestures;
    if (gesture !== null) {
      const instance = getViewTransitionInstance(fiber);
      const options = {
        rangeStart: gesture.rangeStart,
        rangeEnd: gesture.rangeEnd,
      };
      queueViewTransitionEvent(
        callback.bind(null, gesture.provider, options, instance),
      );
    }
  }
}

export function scheduleUpdateOnFiber(
  root: FiberRoot,
  fiber: Fiber,
  lane: Lane,
) {
  if (__DEV__) {
    if (isRunningInsertionEffect) {
      console.error('useInsertionEffect must not schedule updates.');
    }
    if (isFlushingPassiveEffects) {
      didScheduleUpdateDuringPassiveEffects = true;
    }
  }

  // A render waiting for data, or a commit waiting to be ready, is given up for a new
  // attempt that includes this update: it might unblock what they wait for.
  if (
    (root === wipRoot && isWorkLoopSuspendedOnData()) ||
    root.cancelPendingCommit !== null
  ) {
    prepareFreshStack(root, NoLanes);
    markRootSuspended(root, wipLanes, wipDeferredLane, false);
  }

  markRootUpdated(root, lane);

  if ((executionContext & RenderContext) !== NoContext && root === wipRoot) {
    warnAboutRenderPhaseUpdatesInDEV(fiber);
    wipRenderPhaseUpdatedLanes = mergeLanes(wipRenderPhaseUpdatedLanes, lane);
    return;
  }

  if (enableUpdaterTracking && isDevToolsPresent) {
    addFiberToLanesMap(root, fiber, lane);
  }
  warnIfUpdatesNotWrappedWithActDEV(fiber);

  if (enableTransitionTracing) {
    const transition = ReactSharedInternals.T;
    if (transition !== null && transition.name != null) {
      if (transition.startTime === -1) {
        transition.startTime = now();
      }
      addTransitionToLanesMap(root, transition, lane);
    }
  }

  if (root === wipRoot) {
    if ((executionContext & RenderContext) === NoContext) {
      wipInterleavedUpdatedLanes = mergeLanes(wipInterleavedUpdatedLanes, lane);
    }
    if (wipExitStatus === RootSuspendedWithDelay) {
      // The render will not commit as it is. Marking it suspended now lets the new update
      // interrupt it.
      markRootSuspended(root, wipLanes, wipDeferredLane, false);
    }
  }
  ensureRootIsScheduled(root);
}

export function scheduleInitialHydrationOnRoot(root: FiberRoot, lane: Lane) {
  // Hydration is no update: the lane goes on the root fiber itself, with no update queued.
  root.current.lanes = lane;
  markRootUpdated(root, lane);
  ensureRootIsScheduled(root);
}

export function isUnsafeClassRenderPhaseUpdate(fiber: Fiber): boolean {
  return (executionContext & RenderContext) !== NoContext;
}

function logEndedRender(
  logPhase: (number, number, Lanes, null | ConsoleTask) => void,
  lanes: Lanes,
  renderEndTime: number,
): void {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    setCurrentTrackFromLanes(lanes);
    logPhase(renderStartTime, renderEndTime, lanes, wipUpdateTask);
    finalizeRender(lanes, renderEndTime);
  }
}

// Renders the lanes of the root, or goes on with their render, and commits the result
// unless the render yielded or cannot commit yet.
export function performWorkOnRoot(
  root: FiberRoot,
  lanes: Lanes,
  forceSync: boolean,
): void {
  if (isWorking()) {
    throw new Error('Should not already be working.');
  }

  if (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    wipLanes !== NoLanes &&
    workInProgress !== null
  ) {
    const yieldEndTime = now();
    if (yieldReason === SuspendedOnImmediate || yieldReason === SuspendedOnData) {
      logSuspendedYieldTime(yieldStartTime, yieldEndTime, workInProgress);
    } else if (yieldReason === SuspendedOnAction) {
      logActionYieldTime(yieldStartTime, yieldEndTime, workInProgress);
    } else {
      logYieldTime(yieldStartTime, yieldEndTime);
    }
  }

  // Blocking and expired lanes render without yielding, as does a forced sync render;
  // prerendering always yields, so that it never blocks the main thread.
  const shouldTimeSlice =
    (!forceSync &&
      !includesBlockingLane(lanes) &&
      !includesExpiredLane(root, lanes)) ||
    checkIfRootIsPrerendering(root, lanes);

  let renderWasConcurrent = shouldTimeSlice;
  let exitStatus = renderRoot(root, lanes, shouldTimeSlice, true);

  while (true) {
    if (exitStatus === RootInProgress) {
      if (wipIsPrerendering && !shouldTimeSlice) {
        // A sync render that turned into a prerender: suspend the lanes so that the rest
        // is done by the concurrent loop.
        markRootSuspended(root, lanes, NoLane, false);
      }
      if (enableProfilerTimer && enableComponentPerformanceTrack) {
        startYieldTimer(wipSuspendedReason);
      }
      break;
    }

    let renderEndTime =
      enableProfilerTimer && enableComponentPerformanceTrack ? now() : 0;
    const finishedWork: Fiber = root.current.alternate as any;

    if (
      renderWasConcurrent &&
      !isRenderConsistentWithExternalStores(finishedWork)
    ) {
      // A store changed in an interleaved event while the render was yielding: render
      // again without yielding, so that it cannot happen a second time.
      if (enableProfilerTimer && enableComponentPerformanceTrack) {
        setCurrentTrackFromLanes(lanes);
        logInconsistentRender(renderStartTime, renderEndTime, wipUpdateTask);
        finalizeRender(lanes, renderEndTime);
      }
      exitStatus = renderRoot(root, lanes, false, false);
      renderWasConcurrent = false;
      continue;
    }

    if (exitStatus === RootErrored) {
      const erroredLanes = lanes;
      const retryLanes = getLanesToRetrySynchronouslyOnError(root, erroredLanes);
      if (retryLanes !== NoLanes) {
        logEndedRender(logErroredRenderPhase, lanes, renderEndTime);
        lanes = retryLanes;
        exitStatus = recoverFromConcurrentError(root, erroredLanes, retryLanes);
        renderWasConcurrent = false;
        if (exitStatus !== RootErrored) {
          continue;
        }
        if (enableProfilerTimer && enableComponentPerformanceTrack) {
          renderEndTime = now();
        }
      }
    }

    if (exitStatus === RootFatalErrored) {
      logEndedRender(logErroredRenderPhase, lanes, renderEndTime);
      prepareFreshStack(root, NoLanes);
      markRootSuspended(root, lanes, NoLane, true);
    } else {
      finishConcurrentRender(root, exitStatus, finishedWork, lanes, renderEndTime);
    }
    break;
  }

  ensureRootIsScheduled(root);
}

// Renders once more, synchronously, after an error: it may have been caused by an
// interleaved mutation of something the render read, or by a hydration mismatch, which a
// client render recovers from.
function recoverFromConcurrentError(
  root: FiberRoot,
  originallyAttemptedLanes: Lanes,
  errorRetryLanes: Lanes,
): RootExitStatus {
  const errorsFromFirstAttempt = wipConcurrentErrors;
  const wasRootDehydrated = supportsHydration && isRootDehydrated(root);
  if (wasRootDehydrated) {
    prepareFreshStack(root, errorRetryLanes).flags |= ForceClientRender;
  }

  const exitStatus = renderRoot(root, errorRetryLanes, false, false);
  if (exitStatus === RootSuspendedAtTheShell) {
    if (!wasRootDehydrated) {
      // The retry suspended in the shell: do not retry these lanes like this again.
      root.errorRecoveryDisabledLanes = mergeLanes(
        root.errorRecoveryDisabledLanes,
        mergeLanes(originallyAttemptedLanes, wipDeferredLane),
      );
    }
  } else if (exitStatus !== RootErrored) {
    if (wipDidAttachPingListener && !wasRootDehydrated) {
      // The retry suspended on new data, which the errored attempt may never have reached.
      // Do not commit a fallback for it: turn error recovery off for these lanes and
      // render them again, as if they had been updated meanwhile.
      root.errorRecoveryDisabledLanes = mergeLanes(
        root.errorRecoveryDisabledLanes,
        originallyAttemptedLanes,
      );
      wipInterleavedUpdatedLanes |= originallyAttemptedLanes;
      return RootSuspendedWithDelay;
    }
    // The retry recovered. The errors of the first attempt are reported as recoverable,
    // ahead of those of the retry.
    const errorsFromSecondAttempt = wipRecoverableErrors;
    wipRecoverableErrors = errorsFromFirstAttempt;
    if (errorsFromSecondAttempt !== null) {
      queueRecoverableErrors(errorsFromSecondAttempt);
    }
  }
  return exitStatus;
}

export function queueRecoverableErrors(errors: Array<CapturedValue<mixed>>) {
  if (wipRecoverableErrors === null) {
    wipRecoverableErrors = errors;
  } else {
    wipRecoverableErrors.push.apply(wipRecoverableErrors, errors);
  }
}

function finishConcurrentRender(
  root: FiberRoot,
  exitStatus: RootExitStatus,
  finishedWork: Fiber,
  lanes: Lanes,
  renderEndTime: number,
) {
  if (exitStatus === RootInProgress || exitStatus === RootFatalErrored) {
    throw new Error('Root did not complete. This is a bug in React.');
  }
  if (
    exitStatus === RootSuspendedAtTheShell ||
    (exitStatus === RootSuspendedWithDelay &&
      (includesOnlyTransitions(lanes) || includesOnlyRetries(lanes)))
  ) {
    // Nothing to commit: a transition (or a retry) waits for its data instead of showing
    // a fallback in place of content that is already visible.
    logEndedRender(logSuspendedRenderPhase, lanes, renderEndTime);
    if (enableProfilerTimer && enableComponentPerformanceTrack) {
      trackSuspendedTime(lanes, renderEndTime);
    }
    markRootSuspended(root, lanes, wipDeferredLane, !wipDidSkipSuspendedSiblings);
    return;
  }
  if (exitStatus === RootErrored) {
    // The errors were not recovered from: they are reported as uncaught or caught ones.
    wipRecoverableErrors = null;
  } else if (
    exitStatus !== RootSuspended &&
    exitStatus !== RootSuspendedWithDelay &&
    exitStatus !== RootCompleted
  ) {
    throw new Error('Unknown root exit status.');
  }

  const completed: CompletedRender = {
    root,
    finishedWork,
    lanes,
    recoverableErrors: wipRecoverableErrors,
    transitions: wipTransitions,
    didIncludeRenderPhaseUpdate: wipDidIncludeRecursiveRenderUpdate,
    spawnedLane: wipDeferredLane,
    updatedLanes: wipInterleavedUpdatedLanes,
    suspendedRetryLanes: wipSuspendedRetryLanes,
    didSkipSuspendedSiblings: wipDidSkipSuspendedSiblings,
    exitStatus,
    suspendedState: null,
    suspendedCommitReason: null,
    renderStartTime,
    renderEndTime,
  };

  if (shouldForceFlushFallbacksInDEV()) {
    // Inside act(), fallbacks commit at once and commits never wait.
    completeRoot(completed);
    return;
  }

  if (
    includesOnlyRetries(lanes) &&
    (alwaysThrottleRetries || exitStatus === RootSuspended)
  ) {
    // A retry reveals content that was suspended. Hold it back until the fallback before
    // it has been on screen for a moment, unless that is only a few ms away.
    const msUntilTimeout =
      globalMostRecentFallbackTime + FALLBACK_THROTTLE_MS - now();
    if (msUntilTimeout > 10) {
      markRootSuspended(
        root,
        lanes,
        wipDeferredLane,
        !wipDidSkipSuspendedSiblings,
      );
      if (getNextLanes(root, NoLanes, true) !== NoLanes) {
        // There is other work: do that first, this render is done again after it.
        return;
      }
      // The lanes are read when a new render cancels the timeout (prepareFreshStack).
      committingLanes = lanes;
      completed.suspendedCommitReason = 'Throttled';
      root.timeoutHandle = scheduleTimeout(
        completeRootWhenReady.bind(null, completed),
        msUntilTimeout,
      );
      return;
    }
  }
  completeRootWhenReady(completed);
}

// Commits the render, once the host says that everything the commit needs has loaded
// (stylesheets, images, fonts, a view transition that is still running).
function completeRootWhenReady(completed: CompletedRender) {
  const root = completed.root;
  const finishedWork: Fiber = completed.finishedWork as any;
  const lanes = completed.lanes;

  root.timeoutHandle = noTimeout;

  const subtreeFlags = finishedWork.subtreeFlags;
  const isViewTransitionEligible =
    enableViewTransition && includesOnlyViewTransitionEligibleLanes(lanes);
  const isGestureTransition = enableGestureTransition && isGestureRender(lanes);
  const appearingMaySuspend = Visibility | MaySuspendCommit;
  const maySuspendCommit =
    subtreeFlags & ShouldSuspendCommit ||
    (subtreeFlags & appearingMaySuspend) === appearingMaySuspend;

  if (isViewTransitionEligible || maySuspendCommit || isGestureTransition) {
    const suspendedState = startSuspendingCommit();
    completed.suspendedState = suspendedState;
    accumulateSuspenseyCommit(finishedWork, lanes, suspendedState);
    if (
      isViewTransitionEligible ||
      (isGestureTransition &&
        root.pendingGestures !== null &&
        root.pendingGestures.running === null)
    ) {
      suspendOnActiveViewTransition(suspendedState, root.containerInfo);
    }
    // How long the commit has already been held back, as a negative offset.
    const timeoutOffset = includesOnlyRetries(lanes)
      ? globalMostRecentFallbackTime - now()
      : includesOnlyTransitions(lanes)
        ? globalMostRecentTransitionTime - now()
        : 0;
    const schedulePendingCommit = waitForCommitToBeReady(
      suspendedState,
      timeoutOffset,
    );
    if (schedulePendingCommit !== null) {
      // Not ready. The host calls back when it is; a new update cancels the wait, since
      // it may change what the commit would wait for.
      committingLanes = lanes;
      completed.suspendedCommitReason = enableProfilerTimer
        ? getSuspendedCommitReason(suspendedState, root.containerInfo)
        : null;
      root.cancelPendingCommit = schedulePendingCommit(
        completeRoot.bind(null, completed),
      );
      markRootSuspended(
        root,
        lanes,
        completed.spawnedLane,
        !completed.didSkipSuspendedSiblings,
      );
      return;
    }
  }
  completeRoot(completed);
}

function isConsistentWithStores(fiber: Fiber): boolean {
  const queue: FunctionComponentUpdateQueue | null = fiber.updateQueue as any;
  const checks = queue !== null ? queue.stores : null;
  if (checks !== null) {
    for (let i = 0; i < checks.length; i++) {
      const getSnapshot = checks[i].getSnapshot;
      const renderedValue = checks[i].value;
      try {
        if (!is(getSnapshot(), renderedValue)) {
          return false;
        }
      } catch (error) {
        // A snapshot that throws now is taken to have changed.
        return false;
      }
    }
  }
  return true;
}

// Whether every external store that the finished tree read still has the value that was
// rendered. Only the paths flagged with StoreConsistency are searched.
function isRenderConsistentWithExternalStores(finishedWork: Fiber): boolean {
  let node: Fiber = finishedWork;
  while (true) {
    const tag = node.tag;
    if (
      (tag === FunctionComponent ||
        tag === ForwardRef ||
        tag === SimpleMemoComponent) &&
      node.flags & StoreConsistency &&
      !isConsistentWithStores(node)
    ) {
      return false;
    }
    const child = node.child;
    if (node.subtreeFlags & StoreConsistency && child !== null) {
      child.return = node;
      node = child;
      continue;
    }
    if (node === finishedWork) {
      return true;
    }
    while (node.sibling === null) {
      if (node.return === null || node.return === finishedWork) {
        return true;
      }
      node = node.return;
    }
    node.sibling.return = node.return;
    node = node.sibling;
  }
  // Flow knows of no way out of the loop.
  // eslint-disable-next-line no-unreachable
  return true;
}

// With enableInfiniteRenderLoopDetection, updates and pings that come from within a
// render or a commit count towards the nested update limit.
function trackRecursiveUpdate(): void {
  if (enableInfiniteRenderLoopDetection) {
    if (executionContext & RenderContext) {
      wipDidIncludeRecursiveRenderUpdate = true;
    } else if (executionContext & CommitContext) {
      didIncludeCommitPhaseUpdate = true;
    }
    throwIfInfiniteUpdateLoopDetected(true);
  }
}

function markRootUpdated(root: FiberRoot, updatedLanes: Lanes) {
  _markRootUpdated(root, updatedLanes);
  trackRecursiveUpdate();
}

function markRootPinged(root: FiberRoot, pingedLanes: Lanes) {
  _markRootPinged(root, pingedLanes);
  trackRecursiveUpdate();
}

function markRootSuspended(
  root: FiberRoot,
  suspendedLanes: Lanes,
  spawnedLane: Lane,
  didAttemptEntireTree: boolean,
) {
  // Everything entangled with the lanes is suspended with them. When a deferred lane is
  // among those, the lanes that the entanglement added are only marked as prewarmed.
  const entangledLanes = getEntangledLanes(root, suspendedLanes);
  let prewarmedLanes = NoLanes;
  if (includesSomeLane(entangledLanes, DeferredLane)) {
    prewarmedLanes = removeLanes(
      entangledLanes,
      mergeLanes(suspendedLanes, DeferredLane),
    );
  } else {
    suspendedLanes = entangledLanes;
  }
  // Lanes that were pinged or updated during the render have work to do again.
  const excludedLanes = mergeLanes(wipPingedLanes, wipInterleavedUpdatedLanes);
  _markRootSuspended(
    root,
    removeLanes(suspendedLanes, excludedLanes),
    removeLanes(prewarmedLanes, excludedLanes),
    spawnedLane,
    didAttemptEntireTree,
  );
}

// Renders and commits the given lanes of the root synchronously, now if nothing is
// rendering or committing and else as soon as that is done.
export function flushRoot(root: FiberRoot, lanes: Lanes) {
  if (lanes !== NoLanes) {
    upgradePendingLanesToSync(root, lanes);
    ensureRootIsScheduled(root);
    if (!isWorking()) {
      resetRenderTimer();
      flushSyncWorkOnAllRoots();
    }
  }
}

export function getExecutionContext(): ExecutionContext {
  return executionContext;
}

export function deferredUpdates<A>(fn: () => A): A {
  return runWithPriority(DefaultEventPriority, fn);
}

export function batchedUpdates<A, R>(fn: A => R, a: A): R {
  return fn(a);
}

export function discreteUpdates<A, B, C, D, R>(
  fn: (A, B, C, D) => R,
  a: A,
  b: B,
  c: C,
  d: D,
): R {
  try {
    return runWithPriority(DiscreteEventPriority, () => fn(a, b, c, d));
  } finally {
    if (executionContext === NoContext) {
      resetRenderTimer();
    }
  }
}

declare function flushSyncFromReconciler<R>(fn: () => R): R;
declare function flushSyncFromReconciler(void): void;
// Runs fn, if there is one, at discrete priority and then flushes all synchronous work,
// unless this is called from within a render or a commit.
export function flushSyncFromReconciler<R>(fn: (() => R) | void): R | void {
  const prevExecutionContext = executionContext;
  executionContext |= BatchedContext;
  try {
    return runWithPriority(DiscreteEventPriority, () =>
      fn ? fn() : undefined,
    );
  } finally {
    executionContext = prevExecutionContext;
    if (!isWorking()) {
      flushSyncWorkOnAllRoots();
    }
  }
}

// Returns whether React is rendering or committing, in which case nothing was flushed.
export function flushSyncWork(): boolean {
  if (isWorking()) {
    return true;
  }
  flushSyncWorkOnAllRoots();
  return false;
}

export function isAlreadyRendering(): boolean {
  return isWorking();
}

export function isInvalidExecutionContextForEventFunction(): boolean {
  return (executionContext & RenderContext) !== NoContext;
}

export function setEntangledRenderLanes(newEntangledRenderLanes: Lanes) {
  entangledRenderLanes = newEntangledRenderLanes;
}

export function getEntangledRenderLanes(): Lanes {
  return entangledRenderLanes;
}

// Unwinds the fibers of an abandoned render, innermost first, to pop what they pushed.
function resetWorkInProgressStack() {
  if (workInProgress === null) {
    return;
  }
  let interruptedWork;
  if (wipSuspendedReason === NotSuspended) {
    // The work loop was between fibers: workInProgress itself has not begun.
    interruptedWork = workInProgress.return;
  } else {
    // The work loop is suspended inside workInProgress, which has begun.
    resetSuspendedWorkLoopOnUnwind(workInProgress);
    interruptedWork = workInProgress;
  }
  while (interruptedWork !== null) {
    unwindInterruptedWork(interruptedWork.alternate, interruptedWork, wipLanes);
    interruptedWork = interruptedWork.return;
  }
  workInProgress = null;
}

// Closes the tracks of the lanes at the given time: nothing earlier is logged on them.
function finalizeRender(lanes: Lanes, finalizationTime: number): void {
  if (!(enableProfilerTimer && enableComponentPerformanceTrack)) {
    return;
  }
  if (isGestureRender(lanes)) {
    clampGestureTimers(finalizationTime);
  } else if (includesBlockingLane(lanes)) {
    clampBlockingTimers(finalizationTime);
  }
  if (includesTransitionLane(lanes)) {
    clampTransitionTimers(finalizationTime);
  }
  if (includesRetryLane(lanes)) {
    clampRetryTimers(finalizationTime);
  }
  if (includesIdleGroupLanes(lanes)) {
    clampIdleTimers(finalizationTime);
  }
}

const clampTime = (time: number, minimum: number): number =>
  time >= 0 && time < minimum ? minimum : time;

// Logs what a track did between the end of its previous render (`clampedTo`) and the
// start of this one (`startTime`): it was suspended, or it showed an animation.
function logTrackInterval(
  trackLane: Lane,
  suspendedTime: number,
  isAnimating: boolean,
  clampedTo: number,
  startTime: number,
  lanes: Lanes,
  task: null | ConsoleTask,
): void {
  if (suspendedTime >= 0) {
    setCurrentTrackFromLanes(trackLane);
    logSuspendedWithDelayPhase(suspendedTime, startTime, lanes, task);
  } else if (isAnimating) {
    setCurrentTrackFromLanes(trackLane);
    logAnimatingPhase(clampedTo, startTime, animatingTask);
  }
}

// Performance track bookkeeping for the start of a render: logs the render it replaces,
// if there is one, and the update and event that each track of the new one started with.
function logRenderStart(lanes: Lanes): void {
  markAllLanesInOrder();

  const previousRenderStartTime = renderStartTime;
  recordRenderTime();
  if (wipLanes !== NoLanes && previousRenderStartTime > 0) {
    setCurrentTrackFromLanes(wipLanes);
    const logPhase =
      wipExitStatus === RootSuspended || wipExitStatus === RootSuspendedWithDelay
        ? logSuspendedRenderPhase
        : logInterruptedRenderPhase;
    logPhase(previousRenderStartTime, renderStartTime, lanes, wipUpdateTask);
    finalizeRender(wipLanes, renderStartTime);
  }

  const previousUpdateTask = wipUpdateTask;
  wipUpdateTask = null;
  // Updates and events from before the end of the track's previous render are shown as
  // starting at that end. The interval before this render ends at its first event or
  // update.
  if (isGestureRender(lanes)) {
    wipUpdateTask = gestureUpdateTask;
    const updateTime = clampTime(gestureUpdateTime, gestureClampTime);
    const eventTime = clampTime(gestureEventTime, gestureClampTime);
    logTrackInterval(
      GestureLane,
      gestureSuspendedTime,
      isGestureRender(animatingLanes),
      gestureClampTime,
      eventTime >= 0 ? eventTime : updateTime >= 0 ? updateTime : renderStartTime,
      lanes,
      wipUpdateTask,
    );
    logGestureStart(
      updateTime,
      eventTime,
      gestureEventType,
      gestureEventRepeatTime > 0,
      gestureUpdateType === PINGED_UPDATE,
      renderStartTime,
      gestureUpdateTask,
      gestureUpdateMethodName,
      gestureUpdateComponentName,
    );
    clearGestureTimers();
  } else if (includesBlockingLane(lanes)) {
    wipUpdateTask = blockingUpdateTask;
    const updateTime = clampTime(blockingUpdateTime, blockingClampTime);
    const eventTime = clampTime(blockingEventTime, blockingClampTime);
    logTrackInterval(
      SyncLane,
      blockingSuspendedTime,
      !isGestureRender(animatingLanes) && includesBlockingLane(animatingLanes),
      blockingClampTime,
      eventTime >= 0 ? eventTime : updateTime >= 0 ? updateTime : renderStartTime,
      lanes,
      previousUpdateTask,
    );
    logBlockingStart(
      updateTime,
      eventTime,
      blockingEventType,
      blockingEventRepeatTime > 0,
      blockingUpdateType === SPAWNED_UPDATE,
      blockingUpdateType === PINGED_UPDATE,
      renderStartTime,
      lanes,
      blockingUpdateTask,
      blockingUpdateMethodName,
      blockingUpdateComponentName,
    );
    clearBlockingTimers();
  }
  if (includesTransitionLane(lanes)) {
    wipUpdateTask = transitionUpdateTask;
    const startTime = clampTime(transitionStartTime, transitionClampTime);
    const updateTime = clampTime(transitionUpdateTime, transitionClampTime);
    const eventTime = clampTime(transitionEventTime, transitionClampTime);
    logTrackInterval(
      SomeTransitionLane,
      transitionSuspendedTime,
      includesTransitionLane(animatingLanes),
      transitionClampTime,
      eventTime >= 0 ? eventTime : updateTime >= 0 ? updateTime : renderStartTime,
      lanes,
      wipUpdateTask,
    );
    logTransitionStart(
      startTime,
      updateTime,
      eventTime,
      transitionEventType,
      transitionEventRepeatTime > 0,
      transitionUpdateType === PINGED_UPDATE,
      renderStartTime,
      transitionUpdateTask,
      transitionUpdateMethodName,
      transitionUpdateComponentName,
    );
    clearTransitionTimers();
  }
  if (includesRetryLane(lanes) && includesRetryLane(animatingLanes)) {
    setCurrentTrackFromLanes(SomeRetryLane);
    logAnimatingPhase(retryClampTime, renderStartTime, animatingTask);
  }
  if (includesIdleGroupLanes(lanes) && includesIdleGroupLanes(animatingLanes)) {
    setCurrentTrackFromLanes(IdleLane);
    logAnimatingPhase(idleClampTime, renderStartTime, animatingTask);
  }
}

// Abandons whatever render or pending commit there is and starts a render of the given
// lanes of the root from its top. Returns the root's work-in-progress fiber.
function prepareFreshStack(root: FiberRoot, lanes: Lanes): Fiber {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    logRenderStart(lanes);
  }

  const timeoutHandle = root.timeoutHandle;
  if (timeoutHandle !== noTimeout) {
    // A throttled commit was waiting: it is dropped, and its lanes can render again.
    root.timeoutHandle = noTimeout;
    cancelTimeout(timeoutHandle);
    markRootPinged(root, committingLanes);
  }
  const cancelPendingCommit = root.cancelPendingCommit;
  if (cancelPendingCommit !== null) {
    root.cancelPendingCommit = null;
    cancelPendingCommit();
  }
  committingLanes = NoLanes;

  resetWorkInProgressStack();
  wipRoot = root;
  const rootWorkInProgress = createWorkInProgress(root.current, null);
  workInProgress = rootWorkInProgress;
  wipLanes = lanes;
  wipSuspendedReason = NotSuspended;
  wipThrownValue = null;
  wipDidSkipSuspendedSiblings = false;
  wipIsPrerendering = checkIfRootIsPrerendering(root, lanes);
  wipDidAttachPingListener = false;
  wipExitStatus = RootInProgress;
  wipSkippedLanes = NoLanes;
  wipInterleavedUpdatedLanes = NoLanes;
  wipRenderPhaseUpdatedLanes = NoLanes;
  wipPingedLanes = NoLanes;
  wipDeferredLane = NoLane;
  wipSuspendedRetryLanes = NoLanes;
  wipConcurrentErrors = null;
  wipRecoverableErrors = null;
  wipDidIncludeRecursiveRenderUpdate = false;
  entangledRenderLanes = getEntangledLanes(root, lanes);

  finishQueueingConcurrentUpdates();

  if (__DEV__) {
    resetOwnerStackLimit();
    ReactStrictModeWarnings.discardPendingWarnings();
  }
  return rootWorkInProgress;
}

function resetSuspendedWorkLoopOnUnwind(fiber: Fiber) {
  resetContextDependencies();
  resetHooksOnUnwind(fiber);
  resetChildReconcilerOnUnwind();
}

// Records what was thrown while rendering workInProgress, and with it how the work loop
// is to go on. The stack is not unwound here: the loop does that when it is entered again,
// or resumes the fiber if what it waited for has arrived by then.
function handleThrow(root: FiberRoot, thrownValue: any): void {
  resetHooksAfterThrow();
  if (__DEV__) {
    resetCurrentFiber();
  }

  if (
    thrownValue === SuspenseException ||
    thrownValue === SuspenseActionException
  ) {
    // use() suspended: the thenable is what was really thrown.
    thrownValue = getSuspendedThenable();
    wipSuspendedReason = SuspendedOnImmediate;
  } else if (thrownValue === SuspenseyCommitException) {
    thrownValue = getSuspendedThenable();
    wipSuspendedReason = SuspendedOnInstance;
  } else if (thrownValue === SelectiveHydrationException) {
    // An update reached a dehydrated boundary, which has to hydrate first, at a higher
    // priority: this render is given up.
    wipSuspendedReason = SuspendedOnHydration;
  } else {
    // A thrown thenable is the legacy way to suspend. Anything else is an error.
    wipSuspendedReason =
      thrownValue !== null &&
      typeof thrownValue === 'object' &&
      typeof thrownValue.then === 'function'
        ? SuspendedOnDeprecatedThrowPromise
        : SuspendedOnError;
  }
  wipThrownValue = thrownValue;

  const erroredWork = workInProgress;
  if (erroredWork === null) {
    // Thrown outside of any fiber, which only a bug in React does.
    wipExitStatus = RootFatalErrored;
    logUncaughtError(
      root,
      createCapturedValueAtFiber(thrownValue, root.current),
    );
    return;
  }

  if (enableProfilerTimer && erroredWork.mode & ProfileMode) {
    stopProfilerTimerIfRunningAndRecordDuration(erroredWork);
  }

  if (enableSchedulingProfiler) {
    markComponentRenderStopped();
    if (wipSuspendedReason === SuspendedOnError) {
      markComponentErrored(erroredWork, thrownValue, wipLanes);
    } else if (
      wipSuspendedReason === SuspendedOnImmediate ||
      wipSuspendedReason === SuspendedOnDeprecatedThrowPromise
    ) {
      markComponentSuspended(erroredWork, thrownValue as Wakeable, wipLanes);
    }
  }
}

// Whether a component that suspends now should leave what is on screen as it is, the
// render waiting for the data, instead of committing the fallback of the nearest boundary.
export function shouldRemainOnPreviousScreen(): boolean {
  const handler = getSuspenseHandler();
  if (handler === null) {
    return true;
  }
  if (includesOnlyTransitions(wipLanes)) {
    // A transition never hides the shell: it waits, unless the suspended content is
    // inside a boundary that is new or already shows its fallback.
    return getShellBoundary() === null;
  }
  if (
    includesOnlyRetries(wipLanes) ||
    includesSomeLane(wipLanes, OffscreenLane)
  ) {
    // Retries and hidden work wait when the nearest boundary is the shell boundary.
    return handler === getShellBoundary();
  }
  return false;
}

export function markRenderDerivedCause(fiber: Fiber): void {
  if (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    __DEV__ &&
    wipUpdateTask === null
  ) {
    wipUpdateTask = fiber._debugTask == null ? null : fiber._debugTask;
  }
}

export function markTransitionStarted() {
  globalMostRecentTransitionTime = now();
}

export function markCommitTimeOfFallback() {
  globalMostRecentFallbackTime = now();
}

export function markSkippedUpdateLanes(lane: Lane | Lanes): void {
  wipSkippedLanes = mergeLanes(lane, wipSkippedLanes);
}

export function renderDidSuspend(): void {
  if (wipExitStatus === RootInProgress) {
    wipExitStatus = RootSuspended;
  }
}

// The render suspended and should rather wait than commit a fallback.
export function renderDidSuspendDelayIfPossible(): void {
  wipExitStatus = RootSuspendedWithDelay;

  if (
    !wipDidSkipSuspendedSiblings &&
    (includesOnlyTransitions(wipLanes) || getSuspenseHandler() === null)
  ) {
    // This render will not commit, so all that is left to do is to prerender the rest.
    wipIsPrerendering = true;
  }

  if (
    (includesNonIdleWork(wipSkippedLanes) ||
      includesNonIdleWork(wipInterleavedUpdatedLanes)) &&
    wipRoot !== null
  ) {
    // There are updates that this render did not process and that might unsuspend it:
    // mark it suspended right away, so that they interrupt it.
    markRootSuspended(wipRoot, wipLanes, wipDeferredLane, false);
  }
}

export function renderDidError() {
  if (wipExitStatus !== RootSuspendedWithDelay) {
    wipExitStatus = RootErrored;
  }
}

export function queueConcurrentError(error: CapturedValue<mixed>) {
  if (wipConcurrentErrors === null) {
    wipConcurrentErrors = [error];
  } else {
    wipConcurrentErrors.push(error);
  }
}

export function renderHasNotSuspendedYet(): boolean {
  return wipExitStatus === RootInProgress;
}

// Renders the lanes of the root, starting anew unless they are what is in progress, until
// the tree is complete, the render gives up or, where it may, it yields. Synchronous
// rendering (isConcurrent false) only yields while prerendering and if
// shouldYieldForPrerendering allows it.
function renderRoot(
  root: FiberRoot,
  lanes: Lanes,
  isConcurrent: boolean,
  shouldYieldForPrerendering: boolean,
): RootExitStatus {
  const prevExecutionContext = executionContext;
  executionContext |= RenderContext;
  const prevDispatcher = ReactSharedInternals.H;
  ReactSharedInternals.H = ContextOnlyDispatcher;
  const prevAsyncDispatcher = ReactSharedInternals.A;
  ReactSharedInternals.A = DefaultAsyncDispatcher;

  if (wipRoot !== root || wipLanes !== lanes) {
    if (enableUpdaterTracking && isDevToolsPresent) {
      const memoizedUpdaters = root.memoizedUpdaters;
      if (memoizedUpdaters.size > 0) {
        // The render that was in progress is thrown out: its updaters go back to pending.
        restorePendingUpdaters(root, wipLanes);
        memoizedUpdaters.clear();
      }
      movePendingFibersToMemoized(root, lanes);
    }
    wipTransitions = getTransitionsForLanes(root, lanes);
    if (isConcurrent) {
      resetRenderTimer();
    }
    prepareFreshStack(root, lanes);
  } else if (isConcurrent) {
    // A continuation: something may have pinged or updated the root since the yield.
    wipIsPrerendering = checkIfRootIsPrerendering(root, lanes);
  }

  if (enableSchedulingProfiler) {
    markRenderStarted(lanes);
  }

  let exitStatus: RootExitStatus = RootInProgress;
  if (isConcurrent) {
    workOnRootConcurrently(root, lanes);
  } else {
    exitStatus = workOnRootSynchronously(root, shouldYieldForPrerendering);
  }

  resetContextDependencies();
  executionContext = prevExecutionContext;
  // The dispatcher is never left null once something has rendered.
  ReactSharedInternals.H =
    prevDispatcher === null ? ContextOnlyDispatcher : prevDispatcher;
  ReactSharedInternals.A = prevAsyncDispatcher;

  if (workInProgress !== null) {
    if (enableSchedulingProfiler) {
      if (isConcurrent) {
        markRenderYielded();
      } else {
        markRenderStopped();
      }
    }
    return exitStatus;
  }

  if (enableSchedulingProfiler) {
    markRenderStopped();
  }
  wipRoot = null;
  wipLanes = NoLanes;
  finishQueueingConcurrentUpdates();
  return isConcurrent ? wipExitStatus : exitStatus;
}

function workOnRootSynchronously(
  root: FiberRoot,
  shouldYieldForPrerendering: boolean,
): RootExitStatus {
  let didSuspendInShell = false;
  let exitStatus = wipExitStatus;
  do {
    try {
      const unitOfWork = workInProgress;
      const reason = wipSuspendedReason;
      if (reason !== NotSuspended && unitOfWork !== null) {
        // The fiber threw. A synchronous render does not wait for anything: unwind to
        // the nearest boundary.
        if (reason === SuspendedOnHydration) {
          resetWorkInProgressStack();
          exitStatus = RootSuspendedAtTheShell;
          break;
        }
        const didSuspend =
          reason === SuspendedOnImmediate ||
          reason === SuspendedOnData ||
          reason === SuspendedOnAction ||
          reason === SuspendedOnDeprecatedThrowPromise;
        if (didSuspend && getSuspenseHandler() === null) {
          didSuspendInShell = true;
        }
        throwAndUnwindWorkLoop(root, unitOfWork, wipThrownValue, reason);
        if (didSuspend && shouldYieldForPrerendering && wipIsPrerendering) {
          // What is left is prerendering: hand it over to the concurrent work loop.
          exitStatus = RootInProgress;
          break;
        }
      }
      workLoopSync();
      exitStatus = wipExitStatus;
      break;
    } catch (thrownValue) {
      handleThrow(root, thrownValue);
    }
  } while (true);

  if (didSuspendInShell) {
    root.shellSuspendCounter++;
  }
  return exitStatus;
}

/** @noinline */
function workLoopSync() {
  while (workInProgress !== null) {
    performUnitOfWork(workInProgress);
  }
}

function workOnRootConcurrently(root: FiberRoot, lanes: Lanes): void {
  outer: do {
    try {
      const unitOfWork = workInProgress;
      if (wipSuspendedReason !== NotSuspended && unitOfWork !== null) {
        const thrownValue = wipThrownValue;
        switch (wipSuspendedReason) {
          case SuspendedOnData:
          case SuspendedOnAction: {
            const thenable: Thenable<mixed> = thrownValue as any;
            if (isThenableResolved(thenable)) {
              replaySuspendedUnitOfWork(unitOfWork);
              break;
            }
            // Wait in place for the data instead of unwinding, so that the fiber can be
            // replayed once it is there. If this render is still the one in progress
            // then, it is marked ready and the root is scheduled to go on.
            const onResolution = () => {
              if (isWorkLoopSuspendedOnData() && wipRoot === root) {
                wipSuspendedReason = SuspendedAndReadyToContinue;
              }
              ensureRootIsScheduled(root);
            };
            thenable.then(onResolution, onResolution);
            break outer;
          }
          case SuspendedOnImmediate:
            // Yield once, to the microtasks: the thenable may already be resolved by
            // the time the loop is back.
            wipSuspendedReason = SuspendedAndReadyToContinue;
            break outer;
          case SuspendedOnInstance:
            wipSuspendedReason = SuspendedOnInstanceAndReadyToContinue;
            break outer;
          case SuspendedAndReadyToContinue:
            if (isThenableResolved(thrownValue as any)) {
              replaySuspendedUnitOfWork(unitOfWork);
            } else {
              throwAndUnwindWorkLoop(
                root,
                unitOfWork,
                thrownValue,
                SuspendedAndReadyToContinue,
              );
            }
            break;
          case SuspendedOnInstanceAndReadyToContinue: {
            const tag = unitOfWork.tag;
            let isReady = false;
            if (
              tag === HostHoistable ||
              tag === HostComponent ||
              tag === HostSingleton
            ) {
              const resource: null | Resource =
                tag === HostHoistable ? unitOfWork.memoizedState : null;
              isReady = resource
                ? preloadResource(resource)
                : preloadInstance(
                    unitOfWork.stateNode,
                    unitOfWork.type,
                    unitOfWork.pendingProps,
                  );
            } else if (__DEV__) {
              console.error(
                'Unexpected type of fiber triggered a suspensey commit. ' +
                  'This is a bug in React.',
              );
            }
            if (isReady) {
              // The instance loaded meanwhile. Its fiber is complete already, so go on
              // with what comes after it.
              wipSuspendedReason = NotSuspended;
              wipThrownValue = null;
              const sibling = unitOfWork.sibling;
              const returnFiber = unitOfWork.return;
              if (sibling !== null) {
                workInProgress = sibling;
              } else if (returnFiber !== null) {
                workInProgress = returnFiber;
                completeUnitOfWork(returnFiber);
              } else {
                workInProgress = null;
              }
            } else {
              throwAndUnwindWorkLoop(
                root,
                unitOfWork,
                thrownValue,
                SuspendedOnInstanceAndReadyToContinue,
              );
            }
            break;
          }
          case SuspendedOnError:
          case SuspendedOnDeprecatedThrowPromise:
            throwAndUnwindWorkLoop(
              root,
              unitOfWork,
              thrownValue,
              wipSuspendedReason,
            );
            break;
          case SuspendedOnHydration:
            resetWorkInProgressStack();
            wipExitStatus = RootSuspendedAtTheShell;
            break outer;
          default:
            throw new Error(
              'Unexpected SuspendedReason. This is a bug in React.',
            );
        }
      }

      if (__DEV__ && ReactSharedInternals.actQueue !== null) {
        // Inside act() the Scheduler is not used and nothing yields.
        workLoopSync();
      } else if (enableThrottledScheduling) {
        workLoopConcurrent(includesNonIdleWork(lanes));
      } else {
        workLoopConcurrentByScheduler();
      }
      break;
    } catch (thrownValue) {
      handleThrow(root, thrownValue);
    }
  } while (true);
}

// Yields by its own clock: after 25ms for transitions and retries, which keeps other
// main thread work such as animations at about 30 frames per second on purpose, and
// after 5ms for idle work.
/** @noinline */
function workLoopConcurrent(nonIdle: boolean) {
  if (workInProgress !== null) {
    const yieldAfter = now() + (nonIdle ? 25 : 5);
    do {
      performUnitOfWork(workInProgress);
    } while (workInProgress !== null && now() < yieldAfter);
  }
}

/** @noinline */
function workLoopConcurrentByScheduler() {
  while (workInProgress !== null && !shouldYield()) {
    performUnitOfWork(workInProgress);
  }
}

function finishBeginPhase(unitOfWork: Fiber, next: null | Fiber): void {
  unitOfWork.memoizedProps = unitOfWork.pendingProps;
  if (next === null) {
    completeUnitOfWork(unitOfWork);
  } else {
    workInProgress = next;
  }
}

function performUnitOfWork(unitOfWork: Fiber): void {
  const current = unitOfWork.alternate;
  const isProfiling =
    enableProfilerTimer && (unitOfWork.mode & ProfileMode) !== NoMode;
  if (isProfiling) {
    startProfilerTimer(unitOfWork);
  }
  const next = __DEV__
    ? runWithFiberInDEV(
        unitOfWork,
        beginWork,
        current,
        unitOfWork,
        entangledRenderLanes,
      )
    : beginWork(current, unitOfWork, entangledRenderLanes);
  if (isProfiling) {
    stopProfilerTimerIfRunningAndRecordDuration(unitOfWork);
  }
  finishBeginPhase(unitOfWork, next);
}

// Renders a fiber again that suspended and whose data has arrived. Unlike a first
// attempt, this goes on from where it stopped: the hooks keep their work-in-progress state.
function replaySuspendedUnitOfWork(unitOfWork: Fiber): void {
  wipSuspendedReason = NotSuspended;
  wipThrownValue = null;
  finishBeginPhase(
    unitOfWork,
    __DEV__
      ? runWithFiberInDEV(unitOfWork, replayBeginWork, unitOfWork)
      : replayBeginWork(unitOfWork),
  );
}

function replayBeginWork(unitOfWork: Fiber): null | Fiber {
  const current = unitOfWork.alternate;
  const isProfiling =
    enableProfilerTimer && (unitOfWork.mode & ProfileMode) !== NoMode;
  if (isProfiling) {
    startProfilerTimer(unitOfWork);
  }

  let next;
  const tag = unitOfWork.tag;
  if (
    tag === FunctionComponent ||
    tag === SimpleMemoComponent ||
    tag === ForwardRef
  ) {
    // Function components resume. Their second argument is the forwarded ref or, where
    // legacy context still exists, the masked context.
    let Component = unitOfWork.type;
    let secondArg: any;
    if (tag === ForwardRef) {
      Component = Component.render;
      secondArg = unitOfWork.ref;
    } else if (!disableLegacyContext) {
      secondArg = getMaskedContext(
        unitOfWork,
        getUnmaskedContext(unitOfWork, Component, true),
      );
    }
    next = replayFunctionComponent(
      current,
      unitOfWork,
      unitOfWork.pendingProps,
      Component,
      secondArg,
      wipLanes,
    );
  } else {
    // Every other type starts over: unwind what the fiber pushed and begin it afresh.
    if (tag === HostComponent) {
      // A stateful host component (form actions) does not reuse its hooks, and its
      // hydration cursor has to be put back for the retry.
      resetHooksOnUnwind(unitOfWork);
      popHydrationStateOnInterruptedWork(unitOfWork);
    }
    unwindInterruptedWork(current, unitOfWork, wipLanes);
    unitOfWork = workInProgress = resetWorkInProgress(
      unitOfWork,
      entangledRenderLanes,
    );
    next = beginWork(current, unitOfWork, entangledRenderLanes);
  }

  if (isProfiling) {
    stopProfilerTimerIfRunningAndRecordDuration(unitOfWork);
  }
  return next;
}

// Gives the thrown value of a fiber to the nearest boundary that handles it and moves the
// work loop on: to unwinding towards that boundary or, for a fiber that completes
// nevertheless, to completing it.
function throwAndUnwindWorkLoop(
  root: FiberRoot,
  unitOfWork: Fiber,
  thrownValue: mixed,
  suspendedReason: SuspendedReason,
) {
  wipSuspendedReason = NotSuspended;
  wipThrownValue = null;
  resetSuspendedWorkLoopOnUnwind(unitOfWork);

  const returnFiber = unitOfWork.return;
  try {
    if (throwException(root, returnFiber, unitOfWork, thrownValue, wipLanes)) {
      panicOnRootError(root, thrownValue);
      return;
    }
  } catch (error) {
    // Handling the throw threw: the parent handles the new error instead.
    if (returnFiber !== null) {
      workInProgress = returnFiber;
      throw error;
    }
    panicOnRootError(root, thrownValue);
    return;
  }

  if (!(unitOfWork.flags & Incomplete)) {
    completeUnitOfWork(unitOfWork);
    return;
  }

  // Unwind to the boundary. The siblings on the way are skipped after an error and while
  // hydrating. After a suspension they are skipped as well, to get to the fallback at
  // once, unless this render is a prerender or renders hidden content.
  let skipSiblings = true;
  if (!getIsHydrating() && suspendedReason !== SuspendedOnError) {
    if (wipIsPrerendering || includesSomeLane(wipLanes, OffscreenLane)) {
      skipSiblings = false;
    } else {
      wipDidSkipSuspendedSiblings = true;
      if (
        suspendedReason === SuspendedOnData ||
        suspendedReason === SuspendedOnAction ||
        suspendedReason === SuspendedOnImmediate ||
        suspendedReason === SuspendedOnDeprecatedThrowPromise
      ) {
        // The skipped siblings still have to be prewarmed: have the boundary schedule a
        // retry for that when it commits its fallback.
        const boundary = getSuspenseHandler();
        if (boundary !== null && boundary.tag === SuspenseComponent) {
          boundary.flags |= ScheduleRetry;
        }
      }
    }
  }
  unwindUnitOfWork(unitOfWork, skipSiblings);
}

export function markSpawnedRetryLane(lane: Lane): void {
  wipSuspendedRetryLanes = mergeLanes(wipSuspendedRetryLanes, lane);
}

// Ends the render with a fatal error. The stack is left as it is: nothing is unwound.
function panicOnRootError(root: FiberRoot, error: mixed) {
  wipExitStatus = RootFatalErrored;
  logUncaughtError(root, createCapturedValueAtFiber(error, root.current));
  workInProgress = null;
}

function completeUnitOfWork(unitOfWork: Fiber): void {
  let completedWork: null | Fiber = unitOfWork;
  do {
    if ((completedWork.flags & Incomplete) !== NoFlags) {
      // Something below did not complete: this fiber unwinds instead.
      unwindUnitOfWork(completedWork, wipDidSkipSuspendedSiblings);
      return;
    }

    const current = completedWork.alternate;
    const returnFiber: null | Fiber = completedWork.return;
    startProfilerTimer(completedWork);
    const next = __DEV__
      ? runWithFiberInDEV(
          completedWork,
          completeWork,
          current,
          completedWork,
          entangledRenderLanes,
        )
      : completeWork(current, completedWork, entangledRenderLanes);
    if (enableProfilerTimer && (completedWork.mode & ProfileMode) !== NoMode) {
      stopProfilerTimerIfRunningAndRecordIncompleteDuration(completedWork);
    }
    if (next !== null) {
      workInProgress = next;
      return;
    }

    const siblingFiber = completedWork.sibling;
    if (siblingFiber !== null) {
      workInProgress = siblingFiber;
      return;
    }
    workInProgress = completedWork = returnFiber;
  } while (completedWork !== null);

  if (wipExitStatus === RootInProgress) {
    wipExitStatus = RootCompleted;
  }
}

// Unwinds from a fiber that did not complete, up to the nearest boundary that captures
// what was thrown, which is rendered again. Without one the whole render is abandoned.
function unwindUnitOfWork(unitOfWork: Fiber, skipSiblings: boolean): void {
  let incompleteWork: null | Fiber = unitOfWork;
  do {
    const next = unwindWork(
      incompleteWork.alternate,
      incompleteWork,
      entangledRenderLanes,
    );
    if (next !== null) {
      // A boundary captured it. Only its host effects are kept: what the incomplete
      // render left on it is gone, and it begins again.
      next.flags &= HostEffectMask;
      workInProgress = next;
      return;
    }

    if (enableProfilerTimer && (incompleteWork.mode & ProfileMode) !== NoMode) {
      stopProfilerTimerIfRunningAndRecordIncompleteDuration(incompleteWork);
      let actualDuration: number = incompleteWork.actualDuration as any;
      for (
        let child = incompleteWork.child;
        child !== null;
        child = child.sibling
      ) {
        actualDuration += child.actualDuration as any;
      }
      incompleteWork.actualDuration = actualDuration;
    }

    const returnFiber: null | Fiber = incompleteWork.return;
    if (returnFiber !== null) {
      returnFiber.flags |= Incomplete;
      returnFiber.subtreeFlags = NoFlags;
      returnFiber.deletions = null;
    }

    if (!skipSiblings) {
      // The siblings are rendered nevertheless, to prewarm them.
      const siblingFiber = incompleteWork.sibling;
      if (siblingFiber !== null) {
        workInProgress = siblingFiber;
        return;
      }
    }
    workInProgress = incompleteWork = returnFiber;
  } while (incompleteWork !== null);

  wipExitStatus = RootSuspendedAtTheShell;
  workInProgress = null;
}

// Commits a completed render, or first applies it as a gesture preview. Runs at once from
// the render, or later from the host or a timer that a suspended commit was waiting for.
function completeRoot(completed: CompletedRender): void {
  const {root, finishedWork, lanes, recoverableErrors} = completed;
  root.cancelPendingCommit = null;

  do {
    // The passive effects of an earlier commit come first; they can schedule more.
    flushPendingEffects();
  } while (commitStage !== NO_PENDING_EFFECTS);
  flushRenderPhaseStrictModeWarningsInDEV();

  if (isWorking()) {
    throw new Error('Should not already be working.');
  }

  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    setCurrentTrackFromLanes(lanes);
    if (isGestureRender(lanes)) {
      if (completed.renderStartTime < gestureClampTime) {
        completed.renderStartTime = gestureClampTime;
      }
      if (completed.renderEndTime < gestureClampTime) {
        completed.renderEndTime = gestureClampTime;
      }
    }
    const startTime = completed.renderStartTime;
    const endTime = completed.renderEndTime;
    if (completed.exitStatus === RootErrored) {
      logErroredRenderPhase(startTime, endTime, lanes, wipUpdateTask);
    } else if (recoverableErrors !== null) {
      const hydrationFailed =
        finishedWork !== null &&
        finishedWork.alternate !== null &&
        (finishedWork.alternate.memoizedState as RootState).isDehydrated &&
        (finishedWork.flags & ForceClientRender) !== NoFlags;
      logRecoveredRenderPhase(
        startTime,
        endTime,
        lanes,
        recoverableErrors,
        hydrationFailed,
        wipUpdateTask,
      );
    } else {
      logRenderPhase(startTime, endTime, lanes, wipUpdateTask);
    }
  }

  if (enableSchedulingProfiler) {
    markCommitStarted(lanes);
  }

  if (finishedWork === null) {
    if (enableSchedulingProfiler) {
      markCommitStopped();
    }
    if (enableGestureTransition && isGestureRender(lanes)) {
      stopCommittedGesture(root);
    }
    return;
  }
  if (__DEV__) {
    if (lanes === NoLanes) {
      console.error(
        'finishedLanes should not be empty during a commit. This is a ' +
          'bug in React.',
      );
    }
  }
  if (finishedWork === root.current) {
    throw new Error(
      'Cannot commit the same tree as before. This error is likely caused by ' +
        'a bug in React. Please file an issue.',
    );
  }

  if (root === wipRoot) {
    wipRoot = null;
    workInProgress = null;
    wipLanes = NoLanes;
  }

  const commitReason = completed.suspendedCommitReason;
  committingWork = finishedWork;
  committingRoot = root;
  committingLanes = lanes;
  pendingPassiveTransitions = completed.transitions;
  committingRecoverableErrors = recoverableErrors;
  committingDidIncludeRenderPhaseUpdate = completed.didIncludeRenderPhaseUpdate;
  if (enableProfilerTimer) {
    committingRenderEndTime = completed.renderEndTime;
    suspendedCommitReason = commitReason;
    delayedCommitReason = IMMEDIATE_COMMIT;
    suspendedViewTransitionReason = null;
  }

  if (enableGestureTransition && isGestureRender(lanes)) {
    const gesture = root.pendingGestures;
    if (gesture !== null && !gesture.committing) {
      // The gesture is still going on: its render is only shown as a preview, by a
      // gesture transition that starts now unless one is running. The commit itself
      // waits until the gesture is released.
      markRootSuspended(
        root,
        lanes,
        completed.spawnedLane,
        !completed.didSkipSuspendedSiblings,
      );
      if (gesture.running === null) {
        applyGestureOnRoot(root, finishedWork, completed.suspendedState);
      } else {
        if (enableProfilerTimer && enableComponentPerformanceTrack) {
          finalizeRender(lanes, completed.renderEndTime);
        }
        committingRoot = null as any;
        committingWork = null as any;
        committingLanes = NoLanes;
      }
      completed.suspendedCommitReason = 'Waiting for the Gesture to finish';
      root.cancelPendingCommit = scheduleGestureCommit(
        gesture,
        completeRoot.bind(null, completed),
      );
      return;
    }
  }

  commitRoot(completed, finishedWork, commitReason);
}

// Whether the commit of this tree has a passive phase. A tree that rendered with
// profiling always has one, in which its components are logged.
function rootHasPassiveEffects(finishedWork: Fiber, lanes: Lanes): boolean {
  return (
    (enableProfilerTimer &&
      enableComponentPerformanceTrack &&
      finishedWork.actualDuration !== 0) ||
    hasEffects(
      finishedWork,
      enableViewTransition && includesOnlyViewTransitionEligibleLanes(lanes)
        ? PassiveTransitionMask
        : PassiveMask,
    )
  );
}

function flushPassiveEffectsTask(): null {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    trackSchedulerEvent();
  }
  if (delayedCommitReason === IMMEDIATE_COMMIT) {
    delayedCommitReason = DELAYED_PASSIVE_COMMIT;
  }
  flushPassiveEffects();
  return null;
}

// Starts the commit: marks the lanes finished, runs the before-mutation effects and then
// the remaining phases, which a view transition calls back for in its own time.
function commitRoot(
  completed: CompletedRender,
  finishedWork: Fiber,
  commitReason: SuspendedCommitReason,
) {
  const {root, lanes} = completed;

  // What is left to do on the root after this commit: the work this render skipped, and
  // the updates that came in while it rendered and are still in the concurrent queue.
  let remainingLanes = mergeLanes(finishedWork.lanes, finishedWork.childLanes);
  committingRemainingLanes = remainingLanes;
  remainingLanes = mergeLanes(remainingLanes, getConcurrentlyUpdatedLanes());
  if (enableGestureTransition && root.pendingGestures === null) {
    // No gesture is left, so whatever was optimistic about one is settled.
    if (enableProfilerTimer && (remainingLanes & GestureLane) !== NoLanes) {
      clearGestureUpdates();
    }
    remainingLanes &= ~GestureLane;
  }
  markRootFinished(
    root,
    lanes,
    remainingLanes,
    completed.spawnedLane,
    completed.updatedLanes,
    completed.suspendedRetryLanes,
  );
  didIncludeCommitPhaseUpdate = false;

  if (enableViewTransition) {
    pendingViewTransitionEvents = null;
    pendingTransitionTypes = includesOnlyViewTransitionEligibleLanes(lanes)
      ? claimQueuedTransitionTypes(root)
      : null;
  }

  // The passive effects get a task of their own, scheduled before anything of the commit
  // can schedule other work. With enableYieldingBeforePassive they are flushed by the
  // root's own task instead, which therefore stays.
  const hasPassiveEffects = rootHasPassiveEffects(finishedWork, lanes);
  if (!hasPassiveEffects || !enableYieldingBeforePassive) {
    root.callbackNode = null;
    root.callbackPriority = NoLane;
    if (hasPassiveEffects) {
      scheduleCallback(NormalSchedulerPriority, flushPassiveEffectsTask);
    }
  }

  if (enableProfilerTimer) {
    resetCommitErrors();
    recordCommitTime();
    if (enableComponentPerformanceTrack && commitReason !== null) {
      logSuspendedCommitPhase(
        completed.renderEndTime,
        commitStartTime,
        commitReason,
        wipUpdateTask,
      );
    }
  }

  resetShouldStartViewTransition();

  if (hasEffects(finishedWork, BeforeMutationMask | MutationMask)) {
    runInCommitContext(() =>
      commitBeforeMutationEffects(root, finishedWork, lanes),
    );
  }

  if (enableGestureTransition && isGestureRender(lanes)) {
    // The real commit takes over from the gesture's preview.
    stopCommittedGesture(root);
  }

  commitStage = PENDING_MUTATION_PHASE;
  if (enableViewTransition && shouldStartViewTransition) {
    if (enableProfilerTimer && enableComponentPerformanceTrack) {
      startAnimating(lanes);
    }
    pendingViewTransition = startViewTransition(
      completed.suspendedState,
      root.containerInfo,
      pendingTransitionTypes,
      flushMutationEffects,
      flushLayoutEffects,
      flushAfterMutationEffects,
      flushSpawnedWork,
      flushPassiveEffects,
      reportViewTransitionError,
      enableProfilerTimer ? suspendedViewTransition : (null as any),
      enableProfilerTimer
        ? // Called after the commit is over, hence with the lanes bound.
          finishedViewTransition.bind(null, lanes)
        : (null as any),
    );
  } else {
    flushMutationEffects();
    flushLayoutEffects();
    flushSpawnedWork();
  }
}

function reportViewTransitionError(error: mixed) {
  // An error of a transition whose commit is over is no longer about this root.
  if (commitStage !== NO_PENDING_EFFECTS) {
    const onRecoverableError = committingRoot.onRecoverableError;
    onRecoverableError(error, makeErrorInfo(null));
  }
}

function logCommitPhaseEnd(): void {
  recordCommitEndTime();
  logCommitPhase(
    suspendedCommitReason === null ? committingRenderEndTime : commitStartTime,
    commitEndTime,
    commitErrors,
    delayedCommitReason === ABORTED_VIEW_TRANSITION_COMMIT,
    wipUpdateTask,
  );
}

// The view transition holds the commit back between its mutation and layout phases, for
// the given reason: the first part of the commit ends here.
function suspendedViewTransition(reason: string): void {
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    logCommitPhaseEnd();
    suspendedViewTransitionReason = reason;
    suspendedCommitReason = reason;
  }
}

function finishedViewTransition(lanes: Lanes): void {
  if (
    !(enableProfilerTimer && enableComponentPerformanceTrack) ||
    (animatingLanes & lanes) === NoLanes
  ) {
    // Another transition took these lanes over.
    return;
  }
  const task = animatingTask;
  stopAnimating(lanes);
  // The animation is logged on each of its tracks that has nothing newer rendering or
  // committing, which would log it as the start of its own entry.
  const logAnimation = (
    includes: (Lanes) => boolean,
    trackLane: Lane,
    clampedTo: number,
  ) => {
    if (includes(lanes) && !includes(wipLanes) && !includes(committingLanes)) {
      setCurrentTrackFromLanes(trackLane);
      logAnimatingPhase(clampedTo, now(), task);
    }
  };
  logAnimation(isGestureRender, GestureLane, gestureClampTime);
  logAnimation(includesTransitionLane, SomeTransitionLane, transitionClampTime);
  logAnimation(includesRetryLane, SomeRetryLane, retryClampTime);
  logAnimation(includesIdleGroupLanes, IdleLane, idleClampTime);
}

function flushAfterMutationEffects(): void {
  if (commitStage !== PENDING_AFTER_MUTATION_PHASE) {
    return;
  }
  commitStage = NO_PENDING_EFFECTS;
  commitAfterMutationEffects(committingRoot, committingWork, committingLanes);
  commitStage = PENDING_SPAWNED_WORK;
}

function flushMutationEffects(): void {
  if (commitStage !== PENDING_MUTATION_PHASE) {
    return;
  }
  commitStage = NO_PENDING_EFFECTS;

  const root = committingRoot;
  const finishedWork = committingWork;
  const lanes = committingLanes;
  if (hasEffects(finishedWork, MutationMask)) {
    runInCommitContext(() => {
      commitMutationEffects(root, finishedWork, lanes);
      if (enableCreateEventHandleAPI && shouldFireAfterActiveInstanceBlur) {
        afterActiveInstanceBlur();
      }
      resetAfterCommit(root.containerInfo);
    });
  }

  // The finished tree is the current one from here on: after the mutations, in which
  // componentWillUnmount still sees the old tree, and before the layout effects, in which
  // componentDidMount and componentDidUpdate see the new one.
  root.current = finishedWork;
  commitStage = PENDING_LAYOUT_PHASE;
}

function flushLayoutEffects(): void {
  if (commitStage !== PENDING_LAYOUT_PHASE) {
    return;
  }
  commitStage = NO_PENDING_EFFECTS;

  if (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    suspendedViewTransitionReason !== null
  ) {
    // The second part of a commit that a view transition held back begins.
    recordCommitTime();
    logSuspendedViewTransitionPhase(
      commitEndTime,
      commitStartTime,
      suspendedViewTransitionReason,
      animatingTask,
    );
  }

  const root = committingRoot;
  const finishedWork = committingWork;
  const lanes = committingLanes;

  if (enableDefaultTransitionIndicator) {
    const cleanUpIndicator = root.pendingIndicator;
    if (cleanUpIndicator !== null && root.indicatorLanes === NoLanes) {
      // No transition is pending on the root any more: its indicator goes away.
      root.pendingIndicator = null;
      runInCommitContext(() => {
        try {
          cleanUpIndicator();
        } catch (x) {
          reportGlobalError(x);
        }
      });
    }
  }

  if (hasEffects(finishedWork, LayoutMask)) {
    runInCommitContext(() => {
      if (enableSchedulingProfiler) {
        markLayoutEffectsStarted(lanes);
      }
      commitLayoutEffects(finishedWork, root, lanes);
      if (enableSchedulingProfiler) {
        markLayoutEffectsStopped();
      }
    });
  }

  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    logCommitPhaseEnd();
  }
  commitStage = PENDING_AFTER_MUTATION_PHASE;
}

function logViewTransitionStart(): void {
  const startTime = commitEndTime;
  recordCommitEndTime();
  logStartViewTransitionYieldPhase(
    startTime,
    commitEndTime,
    delayedCommitReason === ABORTED_VIEW_TRANSITION_COMMIT,
    animatingTask,
  );
  if (delayedCommitReason !== ABORTED_VIEW_TRANSITION_COMMIT) {
    delayedCommitReason = ANIMATION_STARTED_COMMIT;
  }
}

// Calls the ViewTransition event callbacks that the commit queued with the transition
// types, if the transition they are about did start; a cleanup function that one returns
// runs when that transition has finished.
function dispatchViewTransitionEvents(
  transition: null | RunningViewTransition,
): void {
  const events = pendingViewTransitionEvents;
  let types = pendingTransitionTypes;
  pendingTransitionTypes = null;
  if (events !== null) {
    pendingViewTransitionEvents = null;
    if (types === null) {
      types = [];
    }
    if (transition !== null) {
      for (let i = 0; i < events.length; i++) {
        const cleanup = events[i](types);
        if (cleanup !== undefined) {
          addViewTransitionFinishedListener(transition, cleanup);
        }
      }
    }
  }
}

function reportRecoverableErrors(
  root: FiberRoot,
  errors: Array<CapturedValue<mixed>>,
): void {
  const onRecoverableError = root.onRecoverableError;
  for (let i = 0; i < errors.length; i++) {
    const recoverableError = errors[i];
    const errorInfo = makeErrorInfo(recoverableError.stack);
    if (__DEV__) {
      runWithFiberInDEV(
        recoverableError.source,
        onRecoverableError,
        recoverableError.value,
        errorInfo,
      );
    } else {
      onRecoverableError(recoverableError.value, errorInfo);
    }
  }
}

function countNestedUpdate(root: FiberRoot, kind: 1 | 2): void {
  if (enableProfilerTimer && enableProfilerNestedUpdatePhase) {
    markNestedUpdateScheduled();
  }
  if (root === rootWithNestedUpdates) {
    nestedUpdateCount++;
  } else {
    nestedUpdateCount = 0;
    rootWithNestedUpdates = root;
  }
  nestedUpdateKind = kind;
}

// The end of the commit proper: reports what it has to report and schedules, or flushes,
// the work that the commit left or spawned. Only passive effects may remain after it.
function flushSpawnedWork(): void {
  if (
    commitStage !== PENDING_SPAWNED_WORK &&
    // Without a view transition the after-mutation phase is skipped.
    commitStage !== PENDING_AFTER_MUTATION_PHASE
  ) {
    return;
  }
  if (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    commitStage === PENDING_SPAWNED_WORK
  ) {
    logViewTransitionStart();
  }
  commitStage = NO_PENDING_EFFECTS;

  const committedViewTransition = pendingViewTransition;
  pendingViewTransition = null;

  // Tell Scheduler to yield at the end of the frame, so that the browser can paint.
  requestPaint();

  const root = committingRoot;
  const finishedWork = committingWork;
  const lanes = committingLanes;
  const recoverableErrors = committingRecoverableErrors;
  const didIncludeRenderPhaseUpdate = committingDidIncludeRenderPhaseUpdate;

  const hasPassiveEffects = rootHasPassiveEffects(finishedWork, lanes);
  if (hasPassiveEffects) {
    commitStage = PENDING_PASSIVE_PHASE;
  } else {
    // The commit is over. With passive effects, this is done after flushing them.
    committingRoot = null as any;
    committingWork = null as any;
    releaseRootPooledCache(root, root.pendingLanes);
    if (__DEV__) {
      nestedPassiveUpdateCount = 0;
      rootWithPassiveNestedUpdates = null;
    }
  }

  if (root.pendingLanes === NoLanes) {
    // Nothing is left to do: error boundaries that failed may be tried again.
    legacyErrorBoundariesThatAlreadyFailed = null;
  }

  if (__DEV__ && !hasPassiveEffects) {
    commitDoubleInvokeEffectsInDEV(root);
  }

  onCommitRootDevTools(finishedWork.stateNode, lanesToEventPriority(lanes));
  if (enableUpdaterTracking && isDevToolsPresent) {
    root.memoizedUpdaters.clear();
  }
  if (__DEV__) {
    onCommitRootTestSelector();
  }

  if (recoverableErrors !== null) {
    runWithPriority(DiscreteEventPriority, () =>
      reportRecoverableErrors(root, recoverableErrors),
    );
  }

  if (enableViewTransition) {
    dispatchViewTransitionEvents(committedViewTransition);
  }

  // The passive effects of a discrete update are flushed synchronously with it, so that
  // their result is there before the next event.
  if (includesSyncLane(committingLanes)) {
    flushPendingEffects();
  }

  ensureRootIsScheduled(root);

  // A commit of an update that leaves synchronous work behind is a nested update.
  if (
    includesSomeLane(lanes, UpdateLanes) &&
    includesSomeLane(root.pendingLanes, SyncUpdateLanes)
  ) {
    countNestedUpdate(root, NESTED_UPDATE_SYNC_LANE);
  } else if (
    enableInfiniteRenderLoopDetection &&
    (didIncludeRenderPhaseUpdate || didIncludeCommitPhaseUpdate)
  ) {
    countNestedUpdate(root, NESTED_UPDATE_PHASE_SPAWN);
  } else {
    nestedUpdateCount = 0;
    rootWithNestedUpdates = null;
    nestedUpdateKind = NO_NESTED_UPDATE;
  }

  if (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    !hasPassiveEffects
  ) {
    finalizeRender(lanes, commitEndTime);
  }

  if (supportsHydration) {
    flushHydrationEvents();
  }
  // Layout effects may have scheduled synchronous work: do it before returning.
  flushSyncWorkOnAllRoots();

  if (enableSchedulingProfiler) {
    markCommitStopped();
  }

  if (enableTransitionTracing) {
    // The tracing callbacks need the time of the paint and are called in an idle task:
    // from here if they are known by then, and else from the passive effects.
    const rootTransitionCallbacks = root.transitionCallbacks;
    if (rootTransitionCallbacks !== null) {
      schedulePostPaintCallback(endTime => {
        const pendingCallbacks = currentPendingTransitionCallbacks;
        if (pendingCallbacks === null) {
          currentEndTime = endTime;
        } else {
          currentPendingTransitionCallbacks = null;
          scheduleCallback(IdleSchedulerPriority, () => {
            processTransitionCallbacks(
              pendingCallbacks,
              endTime,
              rootTransitionCallbacks,
            );
          });
        }
      });
    }
  }
}

// Shows the committing tree as the preview of the root's gesture: clones of the changed
// content are put beside the current tree, and a gesture transition animates between
// the two along the gesture's timeline.
function applyGestureOnRoot(
  root: FiberRoot,
  finishedWork: Fiber,
  suspendedState: null | SuspendedState,
): void {
  const gesture = root.pendingGestures;
  if (gesture === null) {
    // The gesture was cancelled meanwhile.
    ensureRootIsScheduled(root);
    return;
  }
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    startAnimating(committingLanes);
  }

  pendingViewTransitionEvents = null;
  runInCommitContext(() => insertDestinationClones(root, finishedWork));

  pendingTransitionTypes = gesture.types;
  commitStage = PENDING_GESTURE_MUTATION_PHASE;
  pendingViewTransition = gesture.running = startGestureTransition(
    suspendedState,
    root.containerInfo,
    gesture.provider,
    gesture.rangeStart,
    gesture.rangeEnd,
    pendingTransitionTypes,
    flushGestureMutations,
    flushGestureAnimations,
    reportViewTransitionError,
    enableProfilerTimer
      ? // Called after the gesture is applied, hence with the lanes bound.
        finishedViewTransition.bind(null, committingLanes)
      : (null as any),
  );
}

function flushGestureMutations(): void {
  if (
    !enableGestureTransition ||
    commitStage !== PENDING_GESTURE_MUTATION_PHASE
  ) {
    return;
  }
  commitStage = NO_PENDING_EFFECTS;
  const root = committingRoot;
  const finishedWork = committingWork;
  runInCommitContext(() => applyDepartureTransitions(root, finishedWork));

  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    recordCommitEndTime();
    logApplyGesturePhase(committingRenderEndTime, commitEndTime, animatingTask);
  }
  commitStage = PENDING_GESTURE_ANIMATION_PHASE;
}

function flushGestureAnimations(): void {
  if (!enableGestureTransition) {
    return;
  }
  // The mutations may not have been flushed if the transition was skipped.
  flushGestureMutations();
  if (commitStage !== PENDING_GESTURE_ANIMATION_PHASE) {
    return;
  }
  const lanes = committingLanes;
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    logViewTransitionStart();
  }
  commitStage = NO_PENDING_EFFECTS;
  const root = committingRoot;
  const finishedWork = committingWork;
  committingRoot = null as any;
  committingWork = null as any;
  committingLanes = NoLanes;
  pendingViewTransition = null;

  runInCommitContext(() => startGestureAnimations(root, finishedWork));

  if (enableViewTransition) {
    const gesture = root.pendingGestures;
    dispatchViewTransitionEvents(gesture !== null ? gesture.running : null);
  }

  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    finalizeRender(lanes, commitEndTime);
  }
  ensureRootIsScheduled(root);
}

function makeErrorInfo(componentStack: ?string) {
  const errorInfo = {componentStack};
  if (__DEV__) {
    Object.defineProperty(errorInfo as any, 'digest', {
      get() {
        console.error(
          'You are accessing "digest" from the errorInfo object passed to onRecoverableError.' +
            ' This property is no longer provided as part of errorInfo but can be accessed as a property' +
            ' of the Error instance itself.',
        );
      },
    });
  }
  return errorInfo;
}

// The root's pooled cache is kept only as long as work is pending in the lanes that it
// was created for.
function releaseRootPooledCache(root: FiberRoot, remainingLanes: Lanes) {
  const pooledCacheLanes = (root.pooledCacheLanes &= remainingLanes);
  if (pooledCacheLanes === NoLanes) {
    const pooledCache = root.pooledCache;
    if (pooledCache != null) {
      root.pooledCache = null;
      releaseCache(pooledCache);
    }
  }
}

let didWarnAboutInterruptedViewTransitions = false;

// For a task that was scheduled to flush the effects, as opposed to something that
// needs them flushed right now.
export function flushPendingEffectsDelayed(): boolean {
  if (delayedCommitReason === IMMEDIATE_COMMIT) {
    delayedCommitReason = DELAYED_PASSIVE_COMMIT;
  }
  return flushPendingEffects();
}

// Finishes the commit that is in progress, whatever stage it is at, passive effects
// included. Returns whether passive effects were flushed.
export function flushPendingEffects(): boolean {
  if (enableViewTransition && pendingViewTransition !== null) {
    // The view transition has not started yet and something cannot wait for it.
    stopViewTransition(pendingViewTransition);
    if (__DEV__) {
      if (!didWarnAboutInterruptedViewTransitions) {
        didWarnAboutInterruptedViewTransitions = true;
        console.warn(
          'A flushSync update cancelled a View Transition because it was called ' +
            'while the View Transition was still preparing. To preserve the synchronous ' +
            'semantics, React had to skip the View Transition. If you can, try to avoid ' +
            "flushSync() in a scenario that's likely to interfere.",
        );
      }
    }
    pendingViewTransition = null;
    delayedCommitReason = ABORTED_VIEW_TRANSITION_COMMIT;
  }
  flushGestureMutations();
  flushGestureAnimations();
  flushMutationEffects();
  flushLayoutEffects();
  // The after-mutation phase is only for view transitions, which this one no longer is.
  flushSpawnedWork();
  return flushPassiveEffects();
}

function flushPassiveEffects(): boolean {
  if (commitStage !== PENDING_PASSIVE_PHASE) {
    return false;
  }
  // The cache is released against the lanes as they were when the commit began, whatever
  // has been scheduled since.
  const root = committingRoot;
  const remainingLanes = committingRemainingLanes;
  committingRemainingLanes = NoLanes;

  // Passive effects run at the priority of the render, but never above default.
  const priority = lowerEventPriority(
    DefaultEventPriority,
    lanesToEventPriority(committingLanes),
  );
  try {
    return runWithPriority(priority, flushPassiveEffectsImpl);
  } finally {
    releaseRootPooledCache(root, remainingLanes);
  }
}

function flushPassiveEffectsImpl() {
  const transitions = pendingPassiveTransitions;
  pendingPassiveTransitions = null;
  const root = committingRoot;
  const lanes = committingLanes;
  commitStage = NO_PENDING_EFFECTS;
  committingRoot = null as any;
  committingWork = null as any;
  committingLanes = NoLanes;
  if (enableYieldingBeforePassive) {
    // The root's task was kept for these effects (see commitRoot).
    root.callbackNode = null;
    root.callbackPriority = NoLane;
  }

  if (isWorking()) {
    throw new Error('Cannot flush passive effects while already rendering.');
  }

  if (__DEV__) {
    isFlushingPassiveEffects = true;
    didScheduleUpdateDuringPassiveEffects = false;
  }

  let passiveEffectStartTime = 0;
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    setCurrentTrackFromLanes(lanes);
    resetCommitErrors();
    passiveEffectStartTime = now();
    if (delayedCommitReason === ANIMATION_STARTED_COMMIT) {
      logAnimatingPhase(commitEndTime, passiveEffectStartTime, animatingTask);
    } else {
      logPaintYieldPhase(
        commitEndTime,
        passiveEffectStartTime,
        delayedCommitReason === DELAYED_PASSIVE_COMMIT,
        wipUpdateTask,
      );
    }
  }

  if (enableSchedulingProfiler) {
    markPassiveEffectsStarted(lanes);
  }

  const prevExecutionContext = executionContext;
  executionContext |= CommitContext;

  commitPassiveUnmountEffects(root.current);
  commitPassiveMountEffects(
    root,
    root.current,
    lanes,
    transitions,
    committingRenderEndTime,
  );

  if (enableSchedulingProfiler) {
    markPassiveEffectsStopped();
  }
  if (__DEV__) {
    commitDoubleInvokeEffectsInDEV(root);
  }

  executionContext = prevExecutionContext;

  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    const passiveEffectsEndTime = now();
    logPassiveCommitPhase(
      passiveEffectStartTime,
      passiveEffectsEndTime,
      commitErrors,
      wipUpdateTask,
    );
    finalizeRender(lanes, passiveEffectsEndTime);
  }

  flushSyncWorkOnAllRoots();

  if (enableTransitionTracing) {
    // See flushSpawnedWork: the paint came first, so the callbacks are processed from here.
    const pendingCallbacks = currentPendingTransitionCallbacks;
    const rootTransitionCallbacks = root.transitionCallbacks;
    const endTime = currentEndTime;
    if (
      pendingCallbacks !== null &&
      rootTransitionCallbacks !== null &&
      endTime !== null
    ) {
      currentPendingTransitionCallbacks = null;
      currentEndTime = null;
      scheduleCallback(IdleSchedulerPriority, () => {
        processTransitionCallbacks(
          pendingCallbacks,
          endTime,
          rootTransitionCallbacks,
        );
      });
    }
  }

  if (__DEV__) {
    // Passive effects that schedule updates commit after commit are counted for the
    // warning in throwIfInfiniteUpdateLoopDetected.
    if (!didScheduleUpdateDuringPassiveEffects) {
      nestedPassiveUpdateCount = 0;
    } else if (root === rootWithPassiveNestedUpdates) {
      nestedPassiveUpdateCount++;
    } else {
      nestedPassiveUpdateCount = 0;
      rootWithPassiveNestedUpdates = root;
    }
    isFlushingPassiveEffects = false;
    didScheduleUpdateDuringPassiveEffects = false;
  }

  if (enableYieldingBeforePassive) {
    // The root's task was this one; whatever else is pending needs a new one.
    ensureRootIsScheduled(root);
  }

  onPostCommitRootDevTools(root);

  if (enableProfilerTimer && enableProfilerCommitHooks) {
    const stateNode = root.current.stateNode;
    stateNode.effectDuration = 0;
    stateNode.passiveEffectDuration = 0;
  }

  return true;
}

export function isAlreadyFailedLegacyErrorBoundary(instance: mixed): boolean {
  return (
    legacyErrorBoundariesThatAlreadyFailed !== null &&
    legacyErrorBoundariesThatAlreadyFailed.has(instance)
  );
}

export function markLegacyErrorBoundaryAsFailed(instance: mixed) {
  if (legacyErrorBoundariesThatAlreadyFailed === null) {
    legacyErrorBoundariesThatAlreadyFailed = new Set([instance]);
  } else {
    legacyErrorBoundariesThatAlreadyFailed.add(instance);
  }
}

// Hands an error thrown in the commit phase to the nearest error boundary above the fiber
// it came from, or to the root, as a synchronous update.
export function captureCommitPhaseError(
  sourceFiber: Fiber,
  nearestMountedAncestor: Fiber | null,
  error: mixed,
) {
  if (__DEV__) {
    setIsRunningInsertionEffect(false);
  }

  let boundary = sourceFiber.tag === HostRoot ? sourceFiber : nearestMountedAncestor;
  for (; boundary !== null; boundary = boundary.return) {
    const isRoot = boundary.tag === HostRoot;
    if (!isRoot) {
      if (boundary.tag !== ClassComponent) {
        continue;
      }
      const instance = boundary.stateNode;
      if (
        typeof boundary.type.getDerivedStateFromError !== 'function' &&
        (typeof instance.componentDidCatch !== 'function' ||
          isAlreadyFailedLegacyErrorBoundary(instance))
      ) {
        continue;
      }
    }
    const errorInfo = createCapturedValueAtFiber(error, sourceFiber);
    if (enableProfilerTimer && enableComponentPerformanceTrack) {
      recordEffectError(errorInfo);
    }
    const update = isRoot
      ? createRootErrorUpdate(boundary.stateNode, errorInfo, SyncLane as Lane)
      : createClassErrorUpdate(SyncLane as Lane);
    const root = enqueueUpdate(boundary, update, SyncLane as Lane);
    if (root !== null) {
      if (!isRoot) {
        initializeClassErrorUpdate(update, root, boundary, errorInfo);
      }
      markRootUpdated(root, SyncLane);
      ensureRootIsScheduled(root);
    }
    return;
  }

  if (__DEV__) {
    console.error(
      'Internal React error: Attempted to capture a commit phase error ' +
        'inside a detached tree. This indicates a bug in React. Potential ' +
        'causes include deleting the same fiber more than once, committing an ' +
        'already-finished tree, or an inconsistent return pointer.\n\n' +
        'Error message:\n\n%s',
      error,
    );
  }
}

// Has the root rendered again at these lanes when the wakeable settles. One listener
// serves all the renders that suspend on the same wakeable at the same lanes.
export function attachPingListener(
  root: FiberRoot,
  wakeable: Wakeable,
  lanes: Lanes,
) {
  let pingCache = root.pingCache;
  if (pingCache === null) {
    pingCache = root.pingCache = new PossiblyWeakMap();
  }
  let threadIDs = pingCache.get(wakeable);
  if (threadIDs === undefined) {
    threadIDs = new Set<mixed>();
    pingCache.set(wakeable, threadIDs);
  }
  if (!threadIDs.has(lanes)) {
    wipDidAttachPingListener = true;
    threadIDs.add(lanes);
    const ping = pingSuspendedRoot.bind(null, root, wakeable, lanes);
    if (enableUpdaterTracking && isDevToolsPresent) {
      // The fibers that scheduled this render also caused its retry.
      restorePendingUpdaters(root, lanes);
    }
    attachContextPreservingListener(wakeable, ping);
  }
}

// Calls the listener when the wakeable settles, in the async context of the caller and not
// that of whoever settles the wakeable: a custom thenable calls its listeners from
// wherever the data arrives, while a reaction of a native promise keeps the context in
// which `then` was called.
export function attachContextPreservingListener(
  wakeable: Wakeable,
  listener: () => void,
): void {
  if (
    typeof Promise !== 'function' ||
    (__DEV__ &&
      (ReactSharedInternals.actQueue !== null || isConcurrentActEnvironment()))
  ) {
    // No native promises, or a test using act, which expects the listener to run
    // synchronously in the act scope that settles the wakeable. actQueue is checked first
    // because isConcurrentActEnvironment warns inside an act scope when misconfigured.
    wakeable.then(listener, listener);
    return;
  }
  let resolve: () => void = noop;
  const nativePromise = new Promise<void>(r => {
    resolve = r;
  });
  nativePromise.then(listener);
  // Without the value: the native promise would adopt one that is a thenable.
  const settle = () => resolve();
  wakeable.then(settle, settle);
}

function pingSuspendedRoot(
  root: FiberRoot,
  wakeable: Wakeable,
  pingedLanes: Lanes,
) {
  const pingCache = root.pingCache;
  if (pingCache !== null) {
    pingCache.delete(wakeable);
  }

  markRootPinged(root, pingedLanes);
  if (enableProfilerTimer && enableComponentPerformanceTrack) {
    startPingTimerByLanes(pingedLanes);
  }
  warnIfSuspenseResolutionNotWrappedWithActDEV(root);

  if (wipRoot === root && isSubsetOfLanes(wipLanes, pingedLanes)) {
    // The ping is for the render in progress. If that render was going to wait anyway,
    // or to commit a fallback that is still being throttled, and it is not on the stack
    // right now, start it over with the new data. Otherwise only note the ping, so that
    // the lanes are not marked suspended when the render ends.
    if (
      (wipExitStatus === RootSuspendedWithDelay ||
        (wipExitStatus === RootSuspended &&
          includesOnlyRetries(wipLanes) &&
          now() - globalMostRecentFallbackTime < FALLBACK_THROTTLE_MS)) &&
      (executionContext & RenderContext) === NoContext
    ) {
      prepareFreshStack(root, NoLanes);
    } else {
      wipPingedLanes = mergeLanes(wipPingedLanes, pingedLanes);
    }
    if (wipSuspendedRetryLanes === wipLanes) {
      // The retry that this render would have spawned is the render itself.
      wipSuspendedRetryLanes = NoLanes;
    }
  }
  ensureRootIsScheduled(root);
}

export function pingGestureRoot(root: FiberRoot): void {
  if (root.pendingGestures !== null) {
    markRootPinged(root, GestureLane);
    ensureRootIsScheduled(root);
  }
}

// Has the gesture lane of the root rendered again, dropping a gesture render that is in
// progress (unless it is on the stack) or one whose commit is pending.
export function restartGestureRoot(root: FiberRoot): void {
  if (wipRoot === root && isGestureRender(wipLanes)) {
    if ((executionContext & RenderContext) === NoContext) {
      prepareFreshStack(root, NoLanes);
    }
  } else if (isGestureRender(committingLanes)) {
    const cancelPendingCommit = root.cancelPendingCommit;
    if (cancelPendingCommit !== null) {
      root.cancelPendingCommit = null;
      cancelPendingCommit();
    }
  }
  if (root.pendingGestures !== null) {
    markRootPinged(root, GestureLane);
  }
  ensureRootIsScheduled(root);
}

function retryTimedOutBoundary(boundaryFiber: Fiber, retryLane: Lane) {
  if (retryLane === NoLane) {
    retryLane = claimNextRetryLane();
  }
  const root = enqueueConcurrentRenderForLane(boundaryFiber, retryLane);
  if (root !== null) {
    markRootUpdated(root, retryLane);
    ensureRootIsScheduled(root);
  }
}

export function retryDehydratedSuspenseBoundary(boundaryFiber: Fiber) {
  const suspenseState: null | SuspenseState = boundaryFiber.memoizedState;
  retryTimedOutBoundary(
    boundaryFiber,
    suspenseState !== null ? suspenseState.retryLane : NoLane,
  );
}

// A wakeable that a committed boundary waits for has settled: renders the boundary again.
export function resolveRetryWakeable(boundaryFiber: Fiber, wakeable: Wakeable) {
  let retryLane: Lane = NoLane;
  let retryCache: WeakSet<Wakeable> | Set<Wakeable> | null;
  switch (boundaryFiber.tag) {
    case ActivityComponent:
    case SuspenseComponent: {
      retryCache = boundaryFiber.stateNode;
      const state: null | SuspenseState | ActivityState =
        boundaryFiber.memoizedState;
      if (state !== null) {
        retryLane = state.retryLane;
      }
      break;
    }
    case SuspenseListComponent:
      retryCache = boundaryFiber.stateNode;
      break;
    case OffscreenComponent: {
      const instance: OffscreenInstance | null = boundaryFiber.stateNode;
      if (instance === null) {
        // The boundary was never committed.
        return;
      }
      retryCache = instance._retryCache;
      break;
    }
    default:
      throw new Error(
        'Pinged unknown suspense boundary type. ' +
          'This is probably a bug in React.',
      );
  }
  if (retryCache !== null) {
    retryCache.delete(wakeable);
  }
  retryTimedOutBoundary(boundaryFiber, retryLane);
}

// With enableInfiniteRenderLoopDetection, a loop of updates that come from the render
// phase is only warned about, unless enableInfiniteRenderLoopDetectionForceThrow is on;
// the error then also keeps the root from retrying the lanes.
function reportInfiniteRenderLoop(): void {
  if (enableInfiniteRenderLoopDetectionForceThrow) {
    if (wipRoot !== null) {
      wipRoot.errorRecoveryDisabledLanes = mergeLanes(
        wipRoot.errorRecoveryDisabledLanes,
        wipLanes,
      );
    }
    throw new Error(
      'Maximum update depth exceeded. This could be an infinite loop. This can happen when a component ' +
        'repeatedly calls setState during render phase or inside useLayoutEffect, ' +
        'causing infinite render loop. React limits the number of nested updates to ' +
        'prevent infinite loops.',
    );
  }
  if (__DEV__) {
    console.error(
      'Maximum update depth exceeded. This could be an infinite loop. This can happen when a component ' +
        'repeatedly calls setState during render phase or inside useLayoutEffect, ' +
        'causing infinite render loop. React limits the number of nested updates to ' +
        'prevent infinite loops.',
    );
  }
}

// Throws when more than NESTED_UPDATE_LIMIT commits in a row each left synchronous work.
export function throwIfInfiniteUpdateLoopDetected(
  isFromInfiniteRenderLoopDetectionInstrumentation: boolean,
) {
  if (nestedUpdateCount > NESTED_UPDATE_LIMIT) {
    nestedUpdateCount = 0;
    nestedPassiveUpdateCount = 0;
    rootWithNestedUpdates = null;
    rootWithPassiveNestedUpdates = null;
    const updateKind = nestedUpdateKind;
    nestedUpdateKind = NO_NESTED_UPDATE;

    const isFromRenderPhase =
      enableInfiniteRenderLoopDetection &&
      (updateKind !== NESTED_UPDATE_SYNC_LANE ||
        isFromInfiniteRenderLoopDetectionInstrumentation ||
        (executionContext & RenderContext) !== NoContext);
    if (!isFromRenderPhase) {
      throw new Error(
        'Maximum update depth exceeded. This can happen when a component ' +
          'repeatedly calls setState inside componentWillUpdate or ' +
          'componentDidUpdate. React limits the number of nested updates to ' +
          'prevent infinite loops.',
      );
    }
    if (updateKind !== NO_NESTED_UPDATE) {
      reportInfiniteRenderLoop();
    }
  }

  if (__DEV__) {
    if (nestedPassiveUpdateCount > NESTED_PASSIVE_UPDATE_LIMIT) {
      nestedPassiveUpdateCount = 0;
      rootWithPassiveNestedUpdates = null;
      console.error(
        'Maximum update depth exceeded. This can happen when a component ' +
          "calls setState inside useEffect, but useEffect either doesn't " +
          'have a dependency array, or one of the dependencies changes on ' +
          'every render.',
      );
    }
  }
}

function flushRenderPhaseStrictModeWarningsInDEV() {
  if (__DEV__) {
    ReactStrictModeWarnings.flushLegacyContextWarning();
    ReactStrictModeWarnings.flushPendingUnsafeLifecycleWarnings();
  }
}

// DEV only. Below parentFiber, runs the effects a second time of the strict-mode subtrees
// that just mounted, and of those that just became visible again.
function recursivelyTraverseAndDoubleInvokeEffectsInDEV(
  root: FiberRoot,
  parentFiber: Fiber,
  isInStrictMode: boolean,
) {
  if ((parentFiber.subtreeFlags & (PlacementDEV | Visibility)) === NoFlags) {
    return;
  }
  for (let child = parentFiber.child; child !== null; child = child.sibling) {
    doubleInvokeEffectsInDEVIfNecessary(root, child, isInStrictMode);
  }
}

// Unmounts and mounts again the layout and passive effects of the fiber's subtree.
function doubleInvokeEffectsOnFiber(root: FiberRoot, fiber: Fiber) {
  setIsStrictModeForDevtools(true);
  try {
    disappearLayoutEffectsForDEVValidation(fiber);
    disconnectPassiveEffect(fiber);
    reappearLayoutEffectsForDEVValidation(root, fiber.alternate, fiber);
    reconnectPassiveEffects(root, fiber, NoLanes, null, false, 0);
  } finally {
    setIsStrictModeForDevtools(false);
  }
}

function doubleInvokeEffectsInDEVIfNecessary(
  root: FiberRoot,
  fiber: Fiber,
  parentIsInStrictMode: boolean,
) {
  const isInStrictMode =
    parentIsInStrictMode || fiber.type === REACT_STRICT_MODE_TYPE;

  if (fiber.tag !== OffscreenComponent) {
    if (!(fiber.flags & PlacementDEV)) {
      recursivelyTraverseAndDoubleInvokeEffectsInDEV(root, fiber, isInStrictMode);
    } else if (isInStrictMode) {
      runWithFiberInDEV(fiber, doubleInvokeEffectsOnFiber, root, fiber);
    }
    return;
  }

  // Only a visible Offscreen has effects that are mounted.
  if (fiber.memoizedState === null) {
    if (isInStrictMode && fiber.flags & (Visibility | PlacementDEV)) {
      runWithFiberInDEV(fiber, doubleInvokeEffectsOnFiber, root, fiber);
    } else if (fiber.subtreeFlags & PlacementDEV) {
      runWithFiberInDEV(
        fiber,
        recursivelyTraverseAndDoubleInvokeEffectsInDEV,
        root,
        fiber,
        isInStrictMode,
      );
    }
  }
}

function commitDoubleInvokeEffectsInDEV(root: FiberRoot) {
  if (__DEV__) {
    recursivelyTraverseAndDoubleInvokeEffectsInDEV(
      root,
      root.current,
      (root.current.mode & (StrictLegacyMode | StrictEffectsMode)) !== NoMode,
    );
  }
}

let didWarnStateUpdateForNotYetMountedComponent: Set<string> | null = null;
export function warnAboutUpdateOnNotYetMountedFiberInDEV(fiber: Fiber) {
  if (__DEV__) {
    if ((executionContext & RenderContext) !== NoContext) {
      // Updates in the render phase have a warning of their own.
      return;
    }
    const tag = fiber.tag;
    if (
      tag !== HostRoot &&
      tag !== ClassComponent &&
      tag !== FunctionComponent &&
      tag !== ForwardRef &&
      tag !== MemoComponent &&
      tag !== SimpleMemoComponent
    ) {
      return;
    }

    const componentName = getComponentNameFromFiber(fiber) || 'ReactComponent';
    if (didWarnStateUpdateForNotYetMountedComponent === null) {
      didWarnStateUpdateForNotYetMountedComponent = new Set([componentName]);
    } else if (didWarnStateUpdateForNotYetMountedComponent.has(componentName)) {
      return;
    } else {
      didWarnStateUpdateForNotYetMountedComponent.add(componentName);
    }

    runWithFiberInDEV(fiber, () => {
      console.error(
        "Can't perform a React state update on a component that hasn't mounted yet. " +
          'This indicates that you have a side-effect in your render function that ' +
          'asynchronously tries to update the component. Move this work to ' +
          'useEffect instead.',
      );
    });
  }
}

let didWarnAboutUpdateInRender = false;
let didWarnAboutUpdateInRenderForAnotherComponent;
if (__DEV__) {
  didWarnAboutUpdateInRenderForAnotherComponent = new Set<string>();
}

function warnAboutRenderPhaseUpdatesInDEV(fiber: Fiber) {
  if (__DEV__) {
    if (ReactCurrentDebugFiberIsRenderingInDEV) {
      const tag = fiber.tag;
      if (
        tag === FunctionComponent ||
        tag === ForwardRef ||
        tag === SimpleMemoComponent
      ) {
        const renderingComponentName =
          (workInProgress && getComponentNameFromFiber(workInProgress)) ||
          'Unknown';
        if (
          !didWarnAboutUpdateInRenderForAnotherComponent.has(renderingComponentName)
        ) {
          didWarnAboutUpdateInRenderForAnotherComponent.add(renderingComponentName);
          console.error(
            'Cannot update a component (`%s`) while rendering a ' +
              'different component (`%s`). To locate the bad setState() call inside `%s`, ' +
              'follow the stack trace as described in https://react.dev/link/setstate-in-render',
            getComponentNameFromFiber(fiber) || 'Unknown',
            renderingComponentName,
            renderingComponentName,
          );
        }
      } else if (tag === ClassComponent && !didWarnAboutUpdateInRender) {
        console.error(
          'Cannot update during an existing state transition (such as ' +
            'within `render`). Render methods should be a pure ' +
            'function of props and state.',
        );
        didWarnAboutUpdateInRender = true;
      }
    }
  }
}

// Updater tracking: the fibers that scheduled the render in progress are put back as
// pending for the given lanes, for the render that will do their work instead.
export function restorePendingUpdaters(root: FiberRoot, lanes: Lanes): void {
  if (enableUpdaterTracking && isDevToolsPresent) {
    root.memoizedUpdaters.forEach(schedulingFiber => {
      addFiberToLanesMap(root, schedulingFiber, lanes);
    });
  }
}

const fakeActCallbackNode = {};
// Inside act() (DEV only) tasks go to the act queue instead of the Scheduler.
function scheduleCallback(priorityLevel: any, callback) {
  if (__DEV__) {
    const actQueue = ReactSharedInternals.actQueue;
    if (actQueue !== null) {
      actQueue.push(callback);
      return fakeActCallbackNode;
    }
  }
  return Scheduler_scheduleCallback(priorityLevel, callback);
}

function shouldForceFlushFallbacksInDEV() {
  return __DEV__ && ReactSharedInternals.actQueue !== null;
}

function warnIfUpdatesNotWrappedWithActDEV(fiber: Fiber): void {
  if (__DEV__) {
    if (
      isConcurrentActEnvironment() &&
      ReactSharedInternals.actQueue === null
    ) {
      runWithFiberInDEV(fiber, () => {
        console.error(
          'An update to %s inside a test was not wrapped in act(...).\n\n' +
            'When testing, code that causes React state updates should be ' +
            'wrapped into act(...):\n\n' +
            'act(() => {\n' +
            '  /* fire events that update state */\n' +
            '});\n' +
            '/* assert on the output */\n\n' +
            "This ensures that you're testing the behavior the user would see " +
            'in the browser.' +
            ' Learn more at https://react.dev/link/wrap-tests-with-act',
          getComponentNameFromFiber(fiber),
        );
      });
    }
  }
}

function warnIfSuspenseResolutionNotWrappedWithActDEV(root: FiberRoot): void {
  if (__DEV__) {
    if (
      isConcurrentActEnvironment() &&
      ReactSharedInternals.actQueue === null
    ) {
      console.error(
        'A suspended resource finished loading inside a test, but the event ' +
          'was not wrapped in act(...).\n\n' +
          'When testing, code that resolves suspended data should be wrapped ' +
          'into act(...):\n\n' +
          'act(() => {\n' +
          '  /* finish loading suspended data */\n' +
          '});\n' +
          '/* assert on the output */\n\n' +
          "This ensures that you're testing the behavior the user would see " +
          'in the browser.' +
          ' Learn more at https://react.dev/link/wrap-tests-with-act',
      );
    }
  }
}

export function setIsRunningInsertionEffect(isRunning: boolean): void {
  if (__DEV__) {
    isRunningInsertionEffect = isRunning;
  }
}
