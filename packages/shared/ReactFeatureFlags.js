// @flow
// Renderers and builds fork this file (see ./forks); the test @gate pragma reads flags by name.

// The didTimeout argument has to go from Scheduler before this can land.
export const disableSchedulerTimeoutInWorkLoop = false;

// Experiments that never shipped but still have internal callers.
export const enableSuspenseCallback = false;
export const enableScopeAPI = false;
export const enableCreateEventHandleAPI = false;
export const enableLegacyFBSupport = false;

// Ongoing experiments.
export const enableYieldingBeforePassive = false;
export const enableThrottledScheduling = false;
export const enableViewTransition = true;
export const enableViewTransitionForPersistenceMode = false;
export const enableSuspenseyImages = false;
export const enableObjectFiber = false;
export const enableTransitionTracing = false;
export const enableLegacyHidden = false;
export const enableSuspenseAvoidThisFallback = false;
export const enableNoCloningMemoCache = false;
export const alwaysThrottleRetries = true;
export const passChildrenWhenCloningPersistedNodes = false;
export const enableRetryLaneExpiration = false;
export const retryLaneExpirationMs = 5000,
  syncLaneExpirationMs = 250,
  transitionLaneExpirationMs = 5000;
export const enableInfiniteRenderLoopDetection = false;
export const enableInfiniteRenderLoopDetectionForceThrow = false;
export const enableConditionalUseWarning = true;
export const enableInternalInstanceMap = false;

// On in the experimental release channel only.
export const enableLegacyCache = __EXPERIMENTAL__,
  enableAsyncIterableChildren = __EXPERIMENTAL__,
  enableFlightWeakThenables = __EXPERIMENTAL__,
  enableFlightObjectReferences = __EXPERIMENTAL__,
  enableFlightLedgers = __EXPERIMENTAL__,
  enableTaint = __EXPERIMENTAL__,
  enableViewTransitionParentEnterExit = __EXPERIMENTAL__,
  enableGestureTransition = __EXPERIMENTAL__,
  enableScrollEndPolyfill = __EXPERIMENTAL__,
  enableFizzBlockingRender = __EXPERIMENTAL__,
  enableSrcObject = __EXPERIMENTAL__,
  enableHydrationChangeEvent = __EXPERIMENTAL__,
  enableDefaultTransitionIndicator = __EXPERIMENTAL__,
  enableOptimisticKey = __EXPERIMENTAL__,
  enableCPUSuspense = __EXPERIMENTAL__,
  enableFizzExternalRuntime = __EXPERIMENTAL__;

// Ready for the next major.
export const disableLegacyContext = true;
export const disableLegacyContextForFunctionComponents = true;
export const enableMoveBefore = false;
export const disableClientCache = true;
export const enableReactTestRendererWarning = true;

// React DOM.
export const disableCommentsAsDOMContainers = true;
export const disableInputAttributeSyncing = false;
export const disableTextareaChildren = false;

// Debugging and DevTools. Everything about component tracks is also gated on enableProfilerTimer.
export const enableProfilerTimer = __PROFILE__,
  enableProfilerCommitHooks = __PROFILE__,
  enableProfilerNestedUpdatePhase = __PROFILE__,
  enableUpdaterTracking = __PROFILE__;
export const enableComponentPerformanceTrack = true;
export const enablePerformanceIssueReporting = false;
export const enableSchedulingProfiler = !enableComponentPerformanceTrack && __PROFILE__;
export const ownerStackLimit = 1e4;

// eslint-plugin-react-hooks.
export const eprh_enableUseKeyedStateCompilerLint = false;
export const eprh_enableVerboseNoSetStateInEffectCompilerLint = false;
export const eprh_enableExhaustiveEffectDependenciesCompilerLint:
  | 'off'
  | 'all'
  | 'extra-only'
  | 'missing-only' = 'off';
