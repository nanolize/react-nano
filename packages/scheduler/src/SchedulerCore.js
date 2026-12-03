// @flow
import type {PriorityLevel} from './SchedulerPriorities';

import {enableProfiling} from './SchedulerFeatureFlags';
import {push, pop, peek} from './SchedulerMinHeap';
import {
  ImmediatePriority,
  UserBlockingPriority,
  NormalPriority,
  LowPriority,
  IdlePriority,
} from './SchedulerPriorities';
import {
  markTaskRun,
  markTaskYield,
  markTaskCompleted,
  markTaskCanceled,
  markTaskErrored,
  markSchedulerSuspended,
  markSchedulerUnsuspended,
  markTaskStart,
  stopLoggingProfilingEvents,
  startLoggingProfilingEvents,
} from './SchedulerProfiling';

// Called with whether the task has expired; may return a continuation to run in its place.
export type Callback = boolean => ?Callback;

export opaque type Task = {
  id: number,
  callback: Callback | null, // null once run or canceled
  priorityLevel: PriorityLevel,
  startTime: number,
  expirationTime: number,
  sortIndex: number, // startTime while delayed, expirationTime once queued
  isQueued?: boolean, // profiling only
};

// What an environment provides to the task queue. Times are in milliseconds.
type Host = {
  getCurrentTime: () => number,
  // Asks for flushWork to be called.
  requestHostCallback: () => void,
  requestHostTimeout: (callback: (currentTime: number) => void, ms: number) => void,
  cancelHostTimeout: () => void,
  // Whether to stop before a task that has not expired, given flushWork's second argument.
  shouldYieldToHost: (hasTimeRemaining: boolean) => boolean,
  // Whether to stop once a task returned a continuation.
  shouldYieldAfterContinuation: () => boolean,
  // Run one task per flush, plus the expired ones, without asking shouldYieldToHost.
  alwaysYield: boolean,
  userBlockingTimeout: number,
  normalTimeout: number,
  lowTimeout: number,
};

// The largest 31 bit integer, the most V8 keeps as a small integer on 32 bit systems.
const maxSigned31BitInt = 1073741823;

const PRIORITY_LEVELS = [
  ImmediatePriority,
  UserBlockingPriority,
  NormalPriority,
  LowPriority,
  IdlePriority,
];

export function createScheduler(host: Host) {
  const getCurrentTime = host.getCurrentTime;

  // Min heaps: tasks that can run, by expiration time, and delayed ones, by start time.
  const taskQueue: Array<Task> = [];
  const timerQueue: Array<Task> = [];

  // Ids keep the insertion order among tasks with the same sort index.
  let taskIdCounter = 1;

  let currentTask = null;
  let currentPriorityLevel: PriorityLevel = NormalPriority;

  // Set while tasks run, to prevent re-entrance.
  let isPerformingWork = false;

  let isHostCallbackScheduled = false;
  let isHostTimeoutScheduled = false;

  function advanceTimers(currentTime: number) {
    let timer = peek(timerQueue);
    while (timer !== null) {
      if (timer.callback !== null) {
        if (timer.startTime > currentTime) {
          return;
        }
        pop(timerQueue);
        timer.sortIndex = timer.expirationTime;
        push(taskQueue, timer);
        if (enableProfiling) {
          markTaskStart(timer, currentTime);
          timer.isQueued = true;
        }
      } else {
        pop(timerQueue);
      }
      timer = peek(timerQueue);
    }
  }

  function requestTimeoutForFirstTimer(currentTime: number) {
    const firstTimer = peek(timerQueue);
    if (firstTimer !== null) {
      host.requestHostTimeout(handleTimeout, firstTimer.startTime - currentTime);
    }
  }

  function handleTimeout(currentTime: number) {
    isHostTimeoutScheduled = false;
    advanceTimers(currentTime);
    if (!isHostCallbackScheduled) {
      if (peek(taskQueue) !== null) {
        isHostCallbackScheduled = true;
        host.requestHostCallback();
      } else {
        requestTimeoutForFirstTimer(currentTime);
      }
    }
  }

  // Runs tasks until the host wants control back; returns whether tasks remain.
  function workLoop(initialTime: number, hasTimeRemaining: boolean): boolean {
    let currentTime = initialTime;
    advanceTimers(currentTime);
    currentTask = peek(taskQueue);
    while (currentTask !== null) {
      const task = currentTask;
      if (
        !host.alwaysYield &&
        task.expirationTime > currentTime &&
        host.shouldYieldToHost(hasTimeRemaining)
      ) {
        break;
      }
      const callback = task.callback;
      if (typeof callback === 'function') {
        task.callback = null;
        currentPriorityLevel = task.priorityLevel;
        if (enableProfiling) {
          markTaskRun(task, currentTime);
        }
        const continuationCallback = callback(task.expirationTime <= currentTime);
        currentTime = getCurrentTime();
        if (typeof continuationCallback === 'function') {
          task.callback = continuationCallback;
          if (enableProfiling) {
            markTaskYield(task, currentTime);
          }
          advanceTimers(currentTime);
          if (host.shouldYieldAfterContinuation()) {
            return true;
          }
        } else {
          if (enableProfiling) {
            markTaskCompleted(task, currentTime);
            task.isQueued = false;
          }
          // The callback may have scheduled a task that now comes first.
          if (task === peek(taskQueue)) {
            pop(taskQueue);
          }
          advanceTimers(currentTime);
        }
      } else {
        pop(taskQueue);
      }
      currentTask = peek(taskQueue);
      if (host.alwaysYield && (currentTask === null || currentTask.expirationTime > currentTime)) {
        break;
      }
    }
    if (currentTask !== null) {
      return true;
    }
    requestTimeoutForFirstTimer(currentTime);
    return false;
  }

  function flushWork(initialTime: number, hasTimeRemaining: boolean): boolean {
    if (enableProfiling) {
      markSchedulerUnsuspended(initialTime);
    }
    isHostCallbackScheduled = false;
    if (isHostTimeoutScheduled) {
      isHostTimeoutScheduled = false;
      host.cancelHostTimeout();
    }
    isPerformingWork = true;
    const previousPriorityLevel = currentPriorityLevel;
    try {
      if (enableProfiling) {
        try {
          return workLoop(initialTime, hasTimeRemaining);
        } catch (error) {
          if (currentTask !== null) {
            markTaskErrored(currentTask, getCurrentTime());
            currentTask.isQueued = false;
          }
          throw error;
        }
      } else {
        // Without profiling nothing catches, so that debuggers see the error as uncaught.
        return workLoop(initialTime, hasTimeRemaining);
      }
    } finally {
      currentTask = null;
      currentPriorityLevel = previousPriorityLevel;
      isPerformingWork = false;
      if (enableProfiling) {
        markSchedulerSuspended(getCurrentTime());
      }
    }
  }

  function runAtPriority<T>(priorityLevel: PriorityLevel, eventHandler: () => T): T {
    const previousPriorityLevel = currentPriorityLevel;
    currentPriorityLevel = priorityLevel;
    try {
      return eventHandler();
    } finally {
      currentPriorityLevel = previousPriorityLevel;
    }
  }

  function unstable_runWithPriority<T>(priorityLevel: PriorityLevel, eventHandler: () => T): T {
    return runAtPriority(
      PRIORITY_LEVELS.includes(priorityLevel) ? priorityLevel : NormalPriority,
      eventHandler,
    );
  }

  // Runs at normal priority, or at the current one when that is lower.
  function unstable_next<T>(eventHandler: () => T): T {
    const isAboveNormal =
      currentPriorityLevel === ImmediatePriority || currentPriorityLevel === UserBlockingPriority;
    return runAtPriority(isAboveNormal ? NormalPriority : currentPriorityLevel, eventHandler);
  }

  function unstable_wrapCallback<T: (...Array<mixed>) => mixed>(callback: T): T {
    const parentPriorityLevel = currentPriorityLevel;
    // $FlowFixMe[incompatible-return]
    return function () {
      const previousPriorityLevel = currentPriorityLevel;
      currentPriorityLevel = parentPriorityLevel;
      try {
        return callback.apply(this, arguments);
      } finally {
        currentPriorityLevel = previousPriorityLevel;
      }
    };
  }

  function timeoutForPriority(priorityLevel: PriorityLevel): number {
    switch (priorityLevel) {
      case ImmediatePriority:
        return -1;
      case UserBlockingPriority:
        return host.userBlockingTimeout;
      case IdlePriority:
        return maxSigned31BitInt;
      case LowPriority:
        return host.lowTimeout;
      default:
        return host.normalTimeout;
    }
  }

  function unstable_scheduleCallback(
    priorityLevel: PriorityLevel,
    callback: Callback,
    options?: {delay: number},
  ): Task {
    const currentTime = getCurrentTime();
    let startTime = currentTime;
    if (typeof options === 'object' && options !== null) {
      const delay = options.delay;
      if (typeof delay === 'number' && delay > 0) {
        startTime += delay;
      }
    }
    const expirationTime = startTime + timeoutForPriority(priorityLevel);
    const newTask: Task = {
      id: taskIdCounter++,
      callback,
      priorityLevel,
      startTime,
      expirationTime,
      sortIndex: -1,
    };
    if (enableProfiling) {
      newTask.isQueued = false;
    }
    if (startTime > currentTime) {
      newTask.sortIndex = startTime;
      push(timerQueue, newTask);
      if (peek(taskQueue) === null && newTask === peek(timerQueue)) {
        // Nothing can run yet and this is the earliest timer: wake up for it.
        if (isHostTimeoutScheduled) {
          host.cancelHostTimeout();
        } else {
          isHostTimeoutScheduled = true;
        }
        host.requestHostTimeout(handleTimeout, startTime - currentTime);
      }
    } else {
      newTask.sortIndex = expirationTime;
      push(taskQueue, newTask);
      if (enableProfiling) {
        markTaskStart(newTask, currentTime);
        newTask.isQueued = true;
      }
      // While performing work, the work loop picks the task up by itself.
      if (!isHostCallbackScheduled && !isPerformingWork) {
        isHostCallbackScheduled = true;
        host.requestHostCallback();
      }
    }
    return newTask;
  }

  function unstable_cancelCallback(task: Task) {
    if (enableProfiling && task.isQueued) {
      markTaskCanceled(task, getCurrentTime());
      task.isQueued = false;
    }
    // Only the first node of a heap can be removed: a canceled task stays queued, without callback.
    task.callback = null;
  }

  function unstable_getCurrentPriorityLevel(): PriorityLevel {
    return currentPriorityLevel;
  }

  const unstable_Profiling: {
    startLoggingProfilingEvents(): void,
    stopLoggingProfilingEvents(): ArrayBuffer | null,
  } | null = enableProfiling ? {startLoggingProfilingEvents, stopLoggingProfilingEvents} : null;

  return {
    flushWork,
    unstable_Profiling,
    unstable_runWithPriority,
    unstable_next,
    unstable_wrapCallback,
    unstable_scheduleCallback,
    unstable_cancelCallback,
    unstable_getCurrentPriorityLevel,
  };
}
