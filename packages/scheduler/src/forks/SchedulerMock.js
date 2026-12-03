// @flow
/* eslint-disable react-internal/prod-error-codes */
import {createScheduler} from '../SchedulerCore';

// Time only passes through unstable_advanceTime, and work only runs when a test flushes it.
let currentMockTime = 0;
let isCallbackScheduled = false;
let scheduledTimeout: ((currentTime: number) => void) | null = null;
let timeoutTime = -1;
// The values passed to log() since the log was last cleared.
let yieldedValues: Array<mixed> | null = null;
// What a flush stops at: a number of logged values (-1 for none) or a requested paint.
let expectedNumberOfYields = -1;
let shouldYieldForPaint = false;
let needsPaint = false;
let didStop = false;
let isFlushing = false;
let disableYieldValue = false;

function setDisableYieldValue(newValue: boolean) {
  disableYieldValue = newValue;
}

function shouldYieldToHost(): boolean {
  const didYieldEnough =
    yieldedValues === null
      ? expectedNumberOfYields === 0
      : expectedNumberOfYields !== -1 && yieldedValues.length >= expectedNumberOfYields;
  if (didYieldEnough || (shouldYieldForPaint && needsPaint)) {
    didStop = true;
    return true;
  }
  return false;
}

function getCurrentTime(): number {
  return currentMockTime;
}

function forceFrameRate() {}

function requestPaint() {
  needsPaint = true;
}

const scheduler = createScheduler({
  getCurrentTime,
  requestHostCallback() {
    isCallbackScheduled = true;
  },
  requestHostTimeout(callback, ms) {
    scheduledTimeout = callback;
    timeoutTime = currentMockTime + ms;
  },
  cancelHostTimeout() {
    scheduledTimeout = null;
    timeoutTime = -1;
  },
  shouldYieldToHost: hasTimeRemaining => !hasTimeRemaining || shouldYieldToHost(),
  // Outside of unstable_flushUntilNextPaint, a continuation runs in the same flush.
  shouldYieldAfterContinuation() {
    if (shouldYieldForPaint) {
      needsPaint = true;
    }
    return shouldYieldForPaint;
  },
  alwaysYield: false,
  userBlockingTimeout: 250,
  normalTimeout: 5000,
  lowTimeout: 10000,
});

function reset() {
  if (isFlushing) {
    throw new Error('Cannot reset while already flushing work.');
  }
  currentMockTime = 0;
  isCallbackScheduled = false;
  scheduledTimeout = null;
  timeoutTime = -1;
  yieldedValues = null;
  expectedNumberOfYields = -1;
  didStop = false;
  needsPaint = false;
}

// Runs the scheduled work, repeatedly unless a stop condition is met; false if none was scheduled.
function flushScheduledWork(
  hasTimeRemaining: boolean,
  repeat: boolean,
  numberOfYields: number,
  untilPaint: boolean,
): boolean {
  if (isFlushing) {
    throw new Error('Already flushing work.');
  }
  if (!isCallbackScheduled) {
    return false;
  }
  expectedNumberOfYields = numberOfYields;
  shouldYieldForPaint = untilPaint;
  if (untilPaint) {
    needsPaint = false;
  }
  isFlushing = true;
  try {
    let hasMoreWork;
    do {
      hasMoreWork = scheduler.flushWork(currentMockTime, hasTimeRemaining);
    } while (hasMoreWork && repeat && !didStop);
    if (!hasMoreWork) {
      isCallbackScheduled = false;
    }
    return true;
  } finally {
    expectedNumberOfYields = -1;
    shouldYieldForPaint = false;
    didStop = false;
    isFlushing = false;
  }
}

// Only to be used through an assertion helper that inspects the logged values.
function unstable_flushNumberOfYields(count: number): void {
  flushScheduledWork(true, true, count, false);
}

function unstable_flushUntilNextPaint(): false {
  flushScheduledWork(true, true, -1, true);
  return false;
}

function unstable_hasPendingWork(): boolean {
  return isCallbackScheduled;
}

function unstable_flushExpired() {
  flushScheduledWork(false, false, -1, false);
}

function unstable_flushAllWithoutAsserting(): boolean {
  return flushScheduledWork(true, true, -1, false);
}

function unstable_clearLog(): Array<mixed> {
  const values = yieldedValues;
  yieldedValues = null;
  return values === null ? [] : values;
}

function unstable_flushAll(): void {
  if (yieldedValues !== null) {
    throw new Error(
      'Log is not empty. Assert on the log of yielded values before ' +
        'flushing additional work.',
    );
  }
  unstable_flushAllWithoutAsserting();
  if (yieldedValues !== null) {
    throw new Error(
      'While flushing work, something yielded a value. Use an ' +
        'assertion helper to assert on the log of yielded values, e.g. ' +
        'expect(Scheduler).toFlushAndYield([...])',
    );
  }
}

// A patched console.log means the second pass of a replayed render: nothing is logged or advanced.
function isReplaying(): boolean {
  // eslint-disable-next-line react-internal/no-production-logging
  return console.log.name === 'disabledLog' || disableYieldValue;
}

function log(value: mixed): void {
  if (isReplaying()) {
    return;
  }
  if (yieldedValues === null) {
    yieldedValues = [value];
  } else {
    yieldedValues.push(value);
  }
}

function unstable_advanceTime(ms: number) {
  if (isReplaying()) {
    return;
  }
  currentMockTime += ms;
  if (scheduledTimeout !== null && timeoutTime <= currentMockTime) {
    scheduledTimeout(currentMockTime);
    // Also drops a timeout that the call above requested.
    timeoutTime = -1;
    scheduledTimeout = null;
  }
}

export const {
  unstable_runWithPriority,
  unstable_next,
  unstable_scheduleCallback,
  unstable_cancelCallback,
  unstable_wrapCallback,
  unstable_getCurrentPriorityLevel,
  unstable_Profiling,
} = scheduler;

export {
  ImmediatePriority as unstable_ImmediatePriority,
  UserBlockingPriority as unstable_UserBlockingPriority,
  NormalPriority as unstable_NormalPriority,
  IdlePriority as unstable_IdlePriority,
  LowPriority as unstable_LowPriority,
} from '../SchedulerPriorities';
export {
  shouldYieldToHost as unstable_shouldYield,
  requestPaint as unstable_requestPaint,
  getCurrentTime as unstable_now,
  forceFrameRate as unstable_forceFrameRate,
  unstable_flushAllWithoutAsserting,
  unstable_flushNumberOfYields,
  unstable_flushExpired,
  unstable_clearLog,
  unstable_flushUntilNextPaint,
  unstable_hasPendingWork,
  unstable_flushAll,
  log,
  unstable_advanceTime,
  reset,
  setDisableYieldValue as unstable_setDisableYieldValue,
};
