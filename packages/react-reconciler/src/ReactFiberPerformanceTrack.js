/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

/* eslint-disable react-internal/no-production-logging */

import type {Fiber} from './ReactInternalTypes';

import type {Lanes} from './ReactFiberLane';

import type {CapturedValue} from './ReactCapturedValue';

import {SuspenseComponent} from './ReactWorkTags';

import getComponentNameFromFiber from './getComponentNameFromFiber';

import {
  getGroupNameOfHighestPriorityLane,
  includesOnlyHydrationLanes,
  includesOnlyOffscreenLanes,
  includesOnlyHydrationOrOffscreenLanes,
  includesSomeLane,
} from './ReactFiberLane';

import {
  addValueToProperties,
  addObjectToProperties,
  addObjectDiffToProperties,
} from 'shared/ReactPerformanceTrackProperties';

import {
  enableProfilerTimer,
  enableGestureTransition,
  enablePerformanceIssueReporting,
} from 'shared/ReactFeatureFlags';

// Entries go to the browser's performance timeline: plain ones through
// console.timeStamp(label, start, end, track, trackGroup, color), ones with
// properties or a tooltip (DEV only, but for the component triggers) through
// performance.measure. Times are in milliseconds.
const supportsUserTiming =
  enableProfilerTimer &&
  typeof console !== 'undefined' &&
  typeof console.timeStamp === 'function' &&
  (!__DEV__ ||
    (typeof performance !== 'undefined' &&
      // $FlowFixMe[method-unbinding]
      typeof performance.measure === 'function'));

const COMPONENTS_TRACK = 'Components ⚛';
const LANES_TRACK_GROUP = 'Scheduler ⚛';

// The track in LANES_TRACK_GROUP that the phase entries are logged to.
let currentTrack: string = 'Blocking';

// DEV: whether an ancestor of the component being logged already got the warning.
let alreadyWarnedForDeepEquality = false;

// One details object and one options object serve all component measures.
const reusableComponentDevToolDetails = {
  color: 'primary',
  properties: null as null | Array<[string, string]>,
  tooltipText: '',
  track: COMPONENTS_TRACK,
};

const reusableComponentOptions: PerformanceMeasureOptions = {
  start: -0,
  end: -0,
  detail: {
    devtools: reusableComponentDevToolDetails,
  },
};

const DEEP_EQUALITY_WARNING =
  'This component received deeply equal props. It might benefit from useMemo or the React Compiler in its owner.';

const reusableChangedPropsEntry = ['Changed Props', ''];
const reusableDeeplyEqualPropsEntry = ['Changed Props', DEEP_EQUALITY_WARNING];

const reusableCascadingUpdateIssue = {
  name: 'React: Cascading Update',
  severity: 'warning',
  description:
    'A cascading update is an update that is triggered during an ongoing render. This can lead to performance issues.',
  learnMoreUrl:
    'https://react.dev/reference/dev-tools/react-performance-tracks#cascading-updates',
};

// In DEV the entry is made inside the console task, if there is one, which gives
// it that task's stack.
function logTimeStamp(
  debugTask: ?ConsoleTask,
  label: string,
  startTime: number,
  endTime: number,
  track: string,
  trackGroup: void | string,
  color: string,
): void {
  if (__DEV__ && debugTask) {
    debugTask.run(
      // $FlowFixMe[method-unbinding]
      console.timeStamp.bind(
        console,
        label,
        startTime,
        endTime,
        track,
        trackGroup,
        color,
      ),
    );
  } else {
    console.timeStamp(label, startTime, endTime, track, trackGroup, color);
  }
}

function logMeasure(
  debugTask: ?ConsoleTask,
  name: string,
  options: PerformanceMeasureOptions,
): void {
  if (__DEV__ && debugTask) {
    debugTask.run(
      // $FlowFixMe[method-unbinding]
      performance.measure.bind(performance, name, options),
    );
  } else {
    performance.measure(name, options);
  }
  performance.clearMeasures(name);
}

function logComponentTimeStamp(
  debugTask: ?ConsoleTask,
  label: string,
  startTime: number,
  endTime: number,
  color: string,
): void {
  logTimeStamp(
    debugTask,
    label,
    startTime,
    endTime,
    COMPONENTS_TRACK,
    undefined,
    color,
  );
}

// An entry on the current lane track; nothing for an empty or negative span.
function logPhase(
  label: string,
  startTime: number,
  endTime: number,
  color: string,
  debugTask: ?ConsoleTask,
): void {
  if (supportsUserTiming && !(endTime <= startTime)) {
    logTimeStamp(
      debugTask,
      label,
      startTime,
      endTime,
      currentTrack,
      LANES_TRACK_GROUP,
      color,
    );
  }
}

function describeErrors(
  errors: Array<CapturedValue<mixed>>,
  label: string,
): Array<[string, string]> {
  return errors.map(({value}) => [
    label,
    typeof value === 'object' &&
    value !== null &&
    typeof value.message === 'string'
      ? // eslint-disable-next-line react-internal/safe-string-coercion
        String(value.message)
      : // eslint-disable-next-line react-internal/safe-string-coercion
        String(value),
  ]);
}

function renderColor(lanes: Lanes): string {
  return includesOnlyHydrationOrOffscreenLanes(lanes)
    ? 'tertiary-dark'
    : 'primary-dark';
}

export function setCurrentTrackFromLanes(lanes: Lanes): void {
  currentTrack = getGroupNameOfHighestPriorityLane(lanes);
}

// Creates the lane tracks in priority order, with an entry at time 0 each: tracks
// are listed in the order of their first entry.
export function markAllLanesInOrder() {
  if (supportsUserTiming) {
    const tracks = enableGestureTransition
      ? ['Blocking', 'Gesture', 'Transition', 'Suspense', 'Idle']
      : ['Blocking', 'Transition', 'Suspense', 'Idle'];
    for (let i = 0; i < tracks.length; i++) {
      console.timeStamp(
        tracks[i] + ' Track',
        0.003,
        0.003,
        tracks[i],
        LANES_TRACK_GROUP,
        'primary-light',
      );
    }
  }
}

function logComponentTrigger(
  fiber: Fiber,
  startTime: number,
  endTime: number,
  trigger: string,
) {
  if (supportsUserTiming) {
    reusableComponentOptions.start = startTime;
    reusableComponentOptions.end = endTime;
    reusableComponentDevToolDetails.color = 'warning';
    reusableComponentDevToolDetails.tooltipText = trigger;
    reusableComponentDevToolDetails.properties = null;
    logMeasure(fiber._debugTask, trigger, reusableComponentOptions);
  }
}

export function logComponentMount(
  fiber: Fiber,
  startTime: number,
  endTime: number,
): void {
  logComponentTrigger(fiber, startTime, endTime, 'Mount');
}

export function logComponentUnmount(
  fiber: Fiber,
  startTime: number,
  endTime: number,
): void {
  logComponentTrigger(fiber, startTime, endTime, 'Unmount');
}

export function logComponentReappeared(
  fiber: Fiber,
  startTime: number,
  endTime: number,
): void {
  logComponentTrigger(fiber, startTime, endTime, 'Reconnect');
}

export function logComponentDisappeared(
  fiber: Fiber,
  startTime: number,
  endTime: number,
): void {
  logComponentTrigger(fiber, startTime, endTime, 'Disconnect');
}

// The flag stays set inside a subtree that warned; popDeepEquality restores the
// value that this returned.
export function pushDeepEquality(): boolean {
  return __DEV__ ? alreadyWarnedForDeepEquality : false;
}

export function popDeepEquality(prev: boolean): void {
  if (__DEV__) {
    alreadyWarnedForDeepEquality = prev;
  }
}

export function logComponentRender(
  fiber: Fiber,
  startTime: number,
  endTime: number,
  wasHydrated: boolean,
  committedLanes: Lanes,
): void {
  const name = getComponentNameFromFiber(fiber);
  if (name === null || !supportsUserTiming) {
    return;
  }
  const alternate = fiber.alternate;
  const actualDuration: number = fiber.actualDuration as any;
  let selfTime = actualDuration;
  if (alternate === null || alternate.child !== fiber.child) {
    for (let child = fiber.child; child !== null; child = child.sibling) {
      selfTime -= child.actualDuration as any;
    }
  }
  const color =
    selfTime >= 100
      ? 'error'
      : (wasHydrated ? 'tertiary' : 'primary') +
        (selfTime < 0.5 ? '-light' : selfTime < 10 ? '' : '-dark');

  if (__DEV__) {
    const props = fiber.memoizedProps;
    if (
      props !== null &&
      alternate !== null &&
      alternate.memoizedProps !== props
    ) {
      const properties: Array<[string, string]> = [reusableChangedPropsEntry];
      const isDeeplyEqual = addObjectDiffToProperties(
        alternate.memoizedProps,
        props,
        properties,
        0,
      );
      if (properties.length > 1) {
        // A diff of deeply equal props has entries only for nested objects that
        // are equal but not identical. The warning goes to the first component
        // of a subtree that rendered for such props alone, and took long.
        if (
          isDeeplyEqual &&
          !alreadyWarnedForDeepEquality &&
          !includesSomeLane(alternate.lanes, committedLanes) &&
          actualDuration > 100
        ) {
          alreadyWarnedForDeepEquality = true;
          properties[0] = reusableDeeplyEqualPropsEntry;
          reusableComponentDevToolDetails.color = 'warning';
          reusableComponentDevToolDetails.tooltipText = DEEP_EQUALITY_WARNING;
        } else {
          reusableComponentDevToolDetails.color = color;
          reusableComponentDevToolDetails.tooltipText = name;
        }
        reusableComponentDevToolDetails.properties = properties;
        reusableComponentOptions.start = startTime;
        reusableComponentOptions.end = endTime;
        logMeasure(fiber._debugTask, '​' + name, reusableComponentOptions);
        return;
      }
    }
  }
  logComponentTimeStamp(fiber._debugTask, name, startTime, endTime, color);
}

function logErroredComponent(
  fiber: Fiber,
  startTime: number,
  endTime: number,
  errors: Array<CapturedValue<mixed>>,
  tooltipText: string,
  debugTask: ?ConsoleTask,
): void {
  const name = getComponentNameFromFiber(fiber);
  if (name === null) {
    return;
  }
  if (__DEV__) {
    const properties = describeErrors(errors, 'Error');
    if (fiber.key !== null) {
      addValueToProperties('key', fiber.key, properties, 0, '');
    }
    if (fiber.memoizedProps !== null) {
      addObjectToProperties(fiber.memoizedProps, properties, 0, '');
    }
    logMeasure(debugTask, '​' + name, {
      start: startTime,
      end: endTime,
      detail: {
        devtools: {
          color: 'error',
          track: COMPONENTS_TRACK,
          tooltipText,
          properties,
        },
      },
    });
  } else {
    logComponentTimeStamp(null, name, startTime, endTime, 'error');
  }
}

export function logComponentErrored(
  fiber: Fiber,
  startTime: number,
  endTime: number,
  errors: Array<CapturedValue<mixed>>,
): void {
  if (supportsUserTiming) {
    // The stack of the component that threw says more than the boundary's, since
    // the tree that failed is not logged.
    let debugTask: ?ConsoleTask = null;
    if (__DEV__) {
      for (let i = 0; i < errors.length && debugTask == null; i++) {
        const source = errors[i].source;
        if (source !== null) {
          debugTask = source._debugTask;
        }
      }
      if (debugTask == null) {
        debugTask = fiber._debugTask;
      }
    }
    logErroredComponent(
      fiber,
      startTime,
      endTime,
      errors,
      fiber.tag === SuspenseComponent
        ? 'Hydration failed'
        : 'Error boundary caught an error',
      debugTask,
    );
  }
}

export function logComponentEffect(
  fiber: Fiber,
  startTime: number,
  endTime: number,
  selfTime: number,
  errors: null | Array<CapturedValue<mixed>>,
): void {
  if (!supportsUserTiming) {
    return;
  }
  if (errors !== null) {
    logErroredComponent(
      fiber,
      startTime,
      endTime,
      errors,
      'A lifecycle or effect errored',
      fiber._debugTask,
    );
    return;
  }
  const name = getComponentNameFromFiber(fiber);
  if (name !== null) {
    const color =
      selfTime < 1
        ? 'secondary-light'
        : selfTime < 100
          ? 'secondary'
          : selfTime < 500
            ? 'secondary-dark'
            : 'error';
    logComponentTimeStamp(fiber._debugTask, name, startTime, endTime, color);
  }
}

// Time for which the main thread was not available to the render. It is logged
// also when nothing commits, where it shows what starves the render.
export function logYieldTime(startTime: number, endTime: number): void {
  if (supportsUserTiming) {
    const yieldDuration = endTime - startTime;
    if (yieldDuration < 3) {
      return;
    }
    const color =
      yieldDuration < 5
        ? 'primary-light'
        : yieldDuration < 10
          ? 'primary'
          : yieldDuration < 100
            ? 'primary-dark'
            : 'error';
    logComponentTimeStamp(null, 'Blocked', startTime, endTime, color);
  }
}

export function logSuspendedYieldTime(
  startTime: number,
  endTime: number,
  suspendedFiber: Fiber,
): void {
  if (supportsUserTiming) {
    logComponentTimeStamp(
      suspendedFiber._debugTask,
      'Suspended',
      startTime,
      endTime,
      'primary-light',
    );
  }
}

export function logActionYieldTime(
  startTime: number,
  endTime: number,
  suspendedFiber: Fiber,
): void {
  if (supportsUserTiming) {
    logComponentTimeStamp(
      suspendedFiber._debugTask,
      'Action',
      startTime,
      endTime,
      'primary-light',
    );
  }
}

// A time that was not recorded (it is not positive), or that lies after the
// limit, becomes the limit.
function clampTime(time: number, limit: number): number {
  return time > 0 && time < limit ? time : limit;
}

// From the event's timestamp to the update (or the start of the transition).
function logEvent(
  eventType: null | string,
  eventIsRepeat: boolean,
  eventTime: number,
  endTime: number,
  debugTask: ?ConsoleTask,
): void {
  if (eventType !== null && endTime > eventTime) {
    logTimeStamp(
      debugTask,
      eventIsRepeat ? 'Consecutive' : 'Event: ' + eventType,
      eventTime,
      endTime,
      currentTrack,
      LANES_TRACK_GROUP,
      eventIsRepeat ? 'secondary-light' : 'warning',
    );
  }
}

// From the update to the start of the render.
function logUpdate(
  label: string,
  updateTime: number,
  renderStartTime: number,
  color: string,
  debugTask: ?ConsoleTask,
  updateMethodName: null | string,
  updateComponentName: null | string,
  performanceIssue: null | Object,
): void {
  if (!(renderStartTime > updateTime)) {
    return;
  }
  if (__DEV__) {
    const properties = [];
    if (updateComponentName != null) {
      properties.push(['Component name', updateComponentName]);
    }
    if (updateMethodName != null) {
      properties.push(['Method name', updateMethodName]);
    }
    const devtools: Object = {
      properties,
      track: currentTrack,
      trackGroup: LANES_TRACK_GROUP,
      color,
    };
    if (performanceIssue !== null) {
      devtools.performanceIssue = performanceIssue;
    }
    logMeasure(debugTask, label, {
      start: updateTime,
      end: renderStartTime,
      detail: {devtools},
    });
  } else {
    logTimeStamp(
      null,
      label,
      updateTime,
      renderStartTime,
      currentTrack,
      LANES_TRACK_GROUP,
      color,
    );
  }
}

// `debugTask` is only given in DEV, here and below.
export function logBlockingStart(
  updateTime: number,
  eventTime: number,
  eventType: null | string,
  eventIsRepeat: boolean,
  isSpawnedUpdate: boolean,
  isPingedUpdate: boolean,
  renderStartTime: number,
  lanes: Lanes,
  debugTask: null | ConsoleTask,
  updateMethodName: null | string,
  updateComponentName: null | string,
): void {
  if (supportsUserTiming) {
    currentTrack = 'Blocking';
    updateTime = clampTime(updateTime, renderStartTime);
    eventTime = clampTime(eventTime, updateTime);
    logEvent(eventType, eventIsRepeat, eventTime, updateTime, debugTask);
    logUpdate(
      isPingedUpdate
        ? 'Promise Resolved'
        : isSpawnedUpdate
          ? 'Cascading Update'
          : renderStartTime - updateTime > 5
            ? 'Update Blocked'
            : 'Update',
      updateTime,
      renderStartTime,
      isSpawnedUpdate
        ? 'error'
        : includesOnlyHydrationOrOffscreenLanes(lanes)
          ? 'tertiary-light'
          : 'primary-light',
      debugTask,
      updateMethodName,
      updateComponentName,
      enablePerformanceIssueReporting && isSpawnedUpdate
        ? reusableCascadingUpdateIssue
        : null,
    );
  }
}

export function logGestureStart(
  updateTime: number,
  eventTime: number,
  eventType: null | string,
  eventIsRepeat: boolean,
  isPingedUpdate: boolean,
  renderStartTime: number,
  debugTask: null | ConsoleTask,
  updateMethodName: null | string,
  updateComponentName: null | string,
): void {
  if (supportsUserTiming) {
    currentTrack = 'Gesture';
    updateTime = clampTime(updateTime, renderStartTime);
    eventTime = clampTime(eventTime, updateTime);
    logEvent(eventType, eventIsRepeat, eventTime, updateTime, debugTask);
    logUpdate(
      isPingedUpdate
        ? 'Promise Resolved'
        : renderStartTime - updateTime > 5
          ? 'Gesture Blocked'
          : 'Gesture',
      updateTime,
      renderStartTime,
      'primary-light',
      debugTask,
      updateMethodName,
      updateComponentName,
      null,
    );
  }
}

export function logTransitionStart(
  startTime: number,
  updateTime: number,
  eventTime: number,
  eventType: null | string,
  eventIsRepeat: boolean,
  isPingedUpdate: boolean,
  renderStartTime: number,
  debugTask: null | ConsoleTask,
  updateMethodName: null | string,
  updateComponentName: null | string,
): void {
  if (supportsUserTiming) {
    currentTrack = 'Transition';
    updateTime = clampTime(updateTime, renderStartTime);
    startTime = clampTime(startTime, updateTime);
    eventTime = clampTime(eventTime, startTime);
    logEvent(eventType, eventIsRepeat, eventTime, startTime, debugTask);
    if (updateTime > startTime) {
      logTimeStamp(
        debugTask,
        'Action',
        startTime,
        updateTime,
        currentTrack,
        LANES_TRACK_GROUP,
        'primary-dark',
      );
    }
    logUpdate(
      isPingedUpdate
        ? 'Promise Resolved'
        : renderStartTime - updateTime > 5
          ? 'Update Blocked'
          : 'Update',
      updateTime,
      renderStartTime,
      'primary-light',
      debugTask,
      updateMethodName,
      updateComponentName,
      null,
    );
  }
}

export function logRenderPhase(
  startTime: number,
  endTime: number,
  lanes: Lanes,
  debugTask: null | ConsoleTask,
): void {
  logPhase(
    includesOnlyOffscreenLanes(lanes)
      ? 'Prepared'
      : includesOnlyHydrationLanes(lanes)
        ? 'Hydrated'
        : 'Render',
    startTime,
    endTime,
    renderColor(lanes),
    debugTask,
  );
}

export function logInterruptedRenderPhase(
  startTime: number,
  endTime: number,
  lanes: Lanes,
  debugTask: null | ConsoleTask,
): void {
  logPhase(
    includesOnlyOffscreenLanes(lanes)
      ? 'Prewarm'
      : includesOnlyHydrationLanes(lanes)
        ? 'Interrupted Hydration'
        : 'Interrupted Render',
    startTime,
    endTime,
    renderColor(lanes),
    debugTask,
  );
}

export function logSuspendedRenderPhase(
  startTime: number,
  endTime: number,
  lanes: Lanes,
  debugTask: null | ConsoleTask,
): void {
  logPhase('Prewarm', startTime, endTime, renderColor(lanes), debugTask);
}

export function logSuspendedWithDelayPhase(
  startTime: number,
  endTime: number,
  lanes: Lanes,
  debugTask: null | ConsoleTask,
): void {
  logPhase('Suspended', startTime, endTime, renderColor(lanes), debugTask);
}

function logPhaseWithErrors(
  label: string,
  startTime: number,
  endTime: number,
  errors: Array<CapturedValue<mixed>>,
  errorLabel: string,
  color: string,
  tooltipText: string,
  debugTask: null | ConsoleTask,
): void {
  if (!supportsUserTiming || endTime <= startTime) {
    return;
  }
  if (__DEV__) {
    logMeasure(debugTask, label, {
      start: startTime,
      end: endTime,
      detail: {
        devtools: {
          color,
          track: currentTrack,
          trackGroup: LANES_TRACK_GROUP,
          tooltipText,
          properties: describeErrors(errors, errorLabel),
        },
      },
    });
  } else {
    logPhase(label, startTime, endTime, 'error', null);
  }
}

export function logRecoveredRenderPhase(
  startTime: number,
  endTime: number,
  lanes: Lanes,
  recoverableErrors: Array<CapturedValue<mixed>>,
  hydrationFailed: boolean,
  debugTask: null | ConsoleTask,
): void {
  logPhaseWithErrors(
    'Recovered',
    startTime,
    endTime,
    recoverableErrors,
    'Recoverable Error',
    'primary-dark',
    hydrationFailed ? 'Hydration Failed' : 'Recovered after Error',
    debugTask,
  );
}

export function logErroredRenderPhase(
  startTime: number,
  endTime: number,
  lanes: Lanes,
  debugTask: null | ConsoleTask,
): void {
  logPhase('Errored', startTime, endTime, 'error', debugTask);
}

export function logInconsistentRender(
  startTime: number,
  endTime: number,
  debugTask: null | ConsoleTask,
): void {
  logPhase('Teared Render', startTime, endTime, 'error', debugTask);
}

// `reason` names what the commit waited for (CSS, images, a View Transition).
export function logSuspendedCommitPhase(
  startTime: number,
  endTime: number,
  reason: string,
  debugTask: null | ConsoleTask,
): void {
  logPhase(reason, startTime, endTime, 'secondary-light', debugTask);
}

export {logSuspendedCommitPhase as logSuspendedViewTransitionPhase};

export function logCommitErrored(
  startTime: number,
  endTime: number,
  errors: Array<CapturedValue<mixed>>,
  passive: boolean,
  debugTask: null | ConsoleTask,
): void {
  logPhaseWithErrors(
    'Errored',
    startTime,
    endTime,
    errors,
    'Error',
    'error',
    passive ? 'Remaining Effects Errored' : 'Commit Errored',
    debugTask,
  );
}

export function logCommitPhase(
  startTime: number,
  endTime: number,
  errors: null | Array<CapturedValue<mixed>>,
  abortedViewTransition: boolean,
  debugTask: null | ConsoleTask,
): void {
  if (errors !== null) {
    logCommitErrored(startTime, endTime, errors, false, debugTask);
    return;
  }
  logPhase(
    abortedViewTransition ? 'Commit Interrupted View Transition' : 'Commit',
    startTime,
    endTime,
    abortedViewTransition ? 'error' : 'secondary-dark',
    debugTask,
  );
}

export function logPaintYieldPhase(
  startTime: number,
  endTime: number,
  delayedUntilPaint: boolean,
  debugTask: null | ConsoleTask,
): void {
  logPhase(
    delayedUntilPaint ? 'Waiting for Paint' : 'Waiting',
    startTime,
    endTime,
    'secondary-light',
    debugTask,
  );
}

export function logApplyGesturePhase(
  startTime: number,
  endTime: number,
  debugTask: null | ConsoleTask,
): void {
  logPhase(
    'Create Ghost Tree',
    startTime,
    endTime,
    'secondary-dark',
    debugTask,
  );
}

export function logStartViewTransitionYieldPhase(
  startTime: number,
  endTime: number,
  abortedViewTransition: boolean,
  debugTask: null | ConsoleTask,
): void {
  // Without a console task the color of an aborted transition has a leading
  // space, as it always had.
  const abortedColor = __DEV__ && debugTask ? 'error' : ' error';
  logPhase(
    abortedViewTransition ? 'Interrupted View Transition' : 'Starting Animation',
    startTime,
    endTime,
    abortedViewTransition ? abortedColor : 'secondary-light',
    debugTask,
  );
}

export function logAnimatingPhase(
  startTime: number,
  endTime: number,
  debugTask: null | ConsoleTask,
): void {
  logPhase('Animating', startTime, endTime, 'secondary-dark', debugTask);
}

export function logPassiveCommitPhase(
  startTime: number,
  endTime: number,
  errors: null | Array<CapturedValue<mixed>>,
  debugTask: null | ConsoleTask,
): void {
  if (errors !== null) {
    logCommitErrored(startTime, endTime, errors, true, debugTask);
    return;
  }
  logPhase(
    'Remaining Effects',
    startTime,
    endTime,
    'secondary-dark',
    debugTask,
  );
}
