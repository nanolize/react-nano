// @flow
import {
  frameYieldMs,
  userBlockingPriorityTimeout,
  lowPriorityTimeout,
  normalPriorityTimeout,
  enableRequestPaint,
  enableAlwaysYieldScheduler,
} from '../SchedulerFeatureFlags';
import {createScheduler} from '../SchedulerCore';

export type {Callback, Task} from '../SchedulerCore';

// Native APIs are read once, in case a polyfill overrides them later.
const localSetTimeout = typeof setTimeout === 'function' ? setTimeout : null;
const localClearTimeout = typeof clearTimeout === 'function' ? clearTimeout : null;
const localSetImmediate = typeof setImmediate !== 'undefined' ? setImmediate : null; // IE, Node.js and jsdom

const clock: any =
  typeof performance === 'object' && typeof performance.now === 'function' ? performance : Date;
const initialTime = clock === Date ? Date.now() : 0;

function getCurrentTime(): number {
  return clock.now() - initialTime;
}

let isMessageLoopRunning = false;
let taskTimeoutID: any = -1;
let needsPaint = false;

// The scheduler yields to the main thread every interval, without aligning with frames.
let frameInterval = frameYieldMs;
// When the current stretch of work started.
let startTime = -1;

function shouldYieldToHost(): boolean {
  if (!enableAlwaysYieldScheduler && enableRequestPaint && needsPaint) {
    return true;
  }
  return getCurrentTime() - startTime >= frameInterval;
}

function requestPaint() {
  if (enableRequestPaint) {
    needsPaint = true;
  }
}

function forceFrameRate(fps: number) {
  if (fps < 0 || fps > 125) {
    // Written this way to keep Babel and ESLint off it.
    console['error'](
      'forceFrameRate takes a positive int between 0 and 125, ' +
        'forcing frame rates higher than 125 fps is not supported',
    );
    return;
  }
  frameInterval = fps > 0 ? Math.floor(1000 / fps) : frameYieldMs;
}

const performWorkUntilDeadline = () => {
  if (enableRequestPaint) {
    needsPaint = false;
  }
  if (!isMessageLoopRunning) {
    return;
  }
  const currentTime = getCurrentTime();
  startTime = currentTime;
  // Stays true when a task throws: nothing catches, and the next browser task continues the work.
  let hasMoreWork = true;
  try {
    hasMoreWork = scheduler.flushWork(currentTime, true);
  } finally {
    if (hasMoreWork) {
      schedulePerformWorkUntilDeadline();
    } else {
      isMessageLoopRunning = false;
    }
  }
};

let schedulePerformWorkUntilDeadline;
if (typeof localSetImmediate === 'function') {
  // Node.js and old IE. Unlike a MessageChannel, setImmediate doesn't keep Node.js from exiting.
  schedulePerformWorkUntilDeadline = () => {
    localSetImmediate(performWorkUntilDeadline);
  };
} else if (typeof MessageChannel !== 'undefined') {
  // DOM and Worker environments, where setTimeout would be clamped to 4ms.
  const channel = new MessageChannel();
  const port = channel.port2;
  channel.port1.onmessage = performWorkUntilDeadline;
  schedulePerformWorkUntilDeadline = () => {
    port.postMessage(null);
  };
} else {
  // Only in environments that are no browser.
  schedulePerformWorkUntilDeadline = () => {
    // $FlowFixMe[not-a-function] nullable value
    localSetTimeout(performWorkUntilDeadline, 0);
  };
}

const scheduler = createScheduler({
  getCurrentTime,
  requestHostCallback() {
    if (!isMessageLoopRunning) {
      isMessageLoopRunning = true;
      schedulePerformWorkUntilDeadline();
    }
  },
  requestHostTimeout(callback, ms) {
    // $FlowFixMe[not-a-function] nullable value
    taskTimeoutID = localSetTimeout(() => {
      callback(getCurrentTime());
    }, ms);
  },
  cancelHostTimeout() {
    // $FlowFixMe[not-a-function] nullable value
    localClearTimeout(taskTimeoutID);
    taskTimeoutID = -1;
  },
  shouldYieldToHost,
  shouldYieldAfterContinuation: () => true,
  alwaysYield: enableAlwaysYieldScheduler,
  userBlockingTimeout: userBlockingPriorityTimeout,
  normalTimeout: normalPriorityTimeout,
  lowTimeout: lowPriorityTimeout,
});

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
};
