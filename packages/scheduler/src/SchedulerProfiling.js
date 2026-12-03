import {enableProfiling} from './SchedulerFeatureFlags';

// Events are logged as an event id followed by its fields; times are in microseconds.

const INITIAL_EVENT_LOG_SIZE = 131072;
const MAX_EVENT_LOG_SIZE = 524288; // 2 megabytes at 4 bytes per element

const TaskStartEvent = 1;
const TaskCompleteEvent = 2;
const TaskErrorEvent = 3;
const TaskCancelEvent = 4;
const TaskRunEvent = 5;
const TaskYieldEvent = 6;
const SchedulerSuspendEvent = 7;
const SchedulerResumeEvent = 8;

let runIdCounter = 0;
let mainThreadIdCounter = 0;

let eventLogSize = 0;
let eventLogBuffer = null;
let eventLog = null;
let eventLogIndex = 0;

const isLogging = () => enableProfiling && eventLog !== null;

function logEvent(entries) {
  const offset = eventLogIndex;
  eventLogIndex += entries.length;
  if (eventLogIndex + 1 > eventLogSize) {
    eventLogSize *= 2;
    if (eventLogSize > MAX_EVENT_LOG_SIZE) {
      // Written this way to keep Babel and ESLint off it.
      console['error'](
        "Scheduler Profiling: Event log exceeded maximum size. Don't " +
          'forget to call `stopLoggingProfilingEvents()`.',
      );
      stopLoggingProfilingEvents();
      return;
    }
    const newEventLog = new Int32Array(eventLogSize * 4);
    newEventLog.set(eventLog);
    eventLogBuffer = newEventLog.buffer;
    eventLog = newEventLog;
  }
  eventLog.set(entries, offset);
}

export function startLoggingProfilingEvents() {
  eventLogSize = INITIAL_EVENT_LOG_SIZE;
  eventLogBuffer = new ArrayBuffer(eventLogSize * 4);
  eventLog = new Int32Array(eventLogBuffer);
  eventLogIndex = 0;
}

export function stopLoggingProfilingEvents() {
  const buffer = eventLogBuffer;
  eventLogSize = 0;
  eventLogBuffer = null;
  eventLog = null;
  eventLogIndex = 0;
  return buffer;
}

export function markTaskStart(task, ms) {
  if (isLogging()) {
    logEvent([TaskStartEvent, ms * 1000, task.id, task.priorityLevel]);
  }
}

export function markTaskCompleted(task, ms) {
  if (isLogging()) {
    logEvent([TaskCompleteEvent, ms * 1000, task.id]);
  }
}

export function markTaskCanceled(task, ms) {
  if (isLogging()) {
    logEvent([TaskCancelEvent, ms * 1000, task.id]);
  }
}

export function markTaskErrored(task, ms) {
  if (isLogging()) {
    logEvent([TaskErrorEvent, ms * 1000, task.id]);
  }
}

export function markTaskRun(task, ms) {
  if (enableProfiling) {
    runIdCounter++;
    if (eventLog !== null) {
      logEvent([TaskRunEvent, ms * 1000, task.id, runIdCounter]);
    }
  }
}

export function markTaskYield(task, ms) {
  if (isLogging()) {
    logEvent([TaskYieldEvent, ms * 1000, task.id, runIdCounter]);
  }
}

export function markSchedulerSuspended(ms) {
  if (enableProfiling) {
    mainThreadIdCounter++;
    if (eventLog !== null) {
      logEvent([SchedulerSuspendEvent, ms * 1000, mainThreadIdCounter]);
    }
  }
}

export function markSchedulerUnsuspended(ms) {
  if (isLogging()) {
    logEvent([SchedulerResumeEvent, ms * 1000, mainThreadIdCounter]);
  }
}
