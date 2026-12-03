/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Lane, Lanes} from './ReactFiberLane';
import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {ReactNodeList, Wakeable} from 'shared/ReactTypes';
import type {EventPriority} from './ReactEventPriorities';

import {DidCapture} from './ReactFiberFlags';
import {
  enableProfilerTimer,
  enableSchedulingProfiler,
} from 'shared/ReactFeatureFlags';
// An event priority is a lane. ReactEventPriorities is not imported for its names of them:
// ReactFiberLane imports this module, and must not lead to that one (see there).
import {SyncLane, InputContinuousLane, IdleLane} from './ReactFiberLane';
import {
  ImmediatePriority as ImmediateSchedulerPriority,
  UserBlockingPriority as UserBlockingSchedulerPriority,
  NormalPriority as NormalSchedulerPriority,
  IdlePriority as IdleSchedulerPriority,
  log,
  unstable_setDisableYieldValue,
} from './Scheduler';

// DevTools is typed against the DOM renderer only, so its hooks are untyped here.
type DevToolsProfilingHooks = any;

declare const __REACT_DEVTOOLS_GLOBAL_HOOK__: Object | void;

let rendererID = null;
let injectedHook = null;
let injectedProfilingHooks: DevToolsProfilingHooks | null = null;
let hasLoggedError = false;

export const isDevToolsPresent =
  typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ !== 'undefined';

// True when a hook is installed that is DevTools itself (not the Fast Refresh runtime's) or
// that opted out with isDisabled.
export function injectInternals(internals: Object): boolean {
  if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ === 'undefined') {
    return false;
  }
  const hook = __REACT_DEVTOOLS_GLOBAL_HOOK__;
  if (hook.isDisabled) {
    return true;
  }
  if (!hook.supportsFiber) {
    if (__DEV__) {
      console.error(
        'The installed version of React DevTools is too old and will not work ' +
          'with the current version of React. Please update React DevTools. ' +
          'https://react.dev/link/react-devtools',
      );
    }
    return true;
  }
  try {
    rendererID = hook.inject(internals);
    injectedHook = hook;
  } catch (err) {
    if (__DEV__) {
      console.error('React instrumentation encountered an error: %o.', err);
    }
  }
  return !!hook.checkDCE;
}

// Calls a method of the injected hook with the renderer's id first. What it throws is logged
// once in DEV and never reaches React.
function callHook(method: string, ...args: Array<mixed>): void {
  if (injectedHook && typeof injectedHook[method] === 'function') {
    try {
      injectedHook[method](rendererID, ...args);
    } catch (err) {
      if (__DEV__ && !hasLoggedError) {
        hasLoggedError = true;
        console.error('React instrumentation encountered an error: %o', err);
      }
    }
  }
}

export function onScheduleRoot(root: FiberRoot, children: ReactNodeList) {
  if (__DEV__) {
    callHook('onScheduleFiberRoot', root, children);
  }
}

export function onCommitRoot(root: FiberRoot, eventPriority: EventPriority) {
  let schedulerPriority;
  if (enableProfilerTimer) {
    const lane: Lane = eventPriority as any;
    schedulerPriority =
      lane === SyncLane
        ? ImmediateSchedulerPriority
        : lane === InputContinuousLane
          ? UserBlockingSchedulerPriority
          : lane === IdleLane
            ? IdleSchedulerPriority
            : NormalSchedulerPriority;
  }
  callHook(
    'onCommitFiberRoot',
    root,
    schedulerPriority,
    (root.current.flags & DidCapture) === DidCapture,
  );
}

export function onPostCommitRoot(root: FiberRoot) {
  callHook('onPostCommitFiberRoot', root);
}

export function onCommitUnmount(fiber: Fiber) {
  callHook('onCommitFiberUnmount', fiber);
}

export function setIsStrictModeForDevtools(newIsStrictMode: boolean) {
  if (typeof log === 'function') {
    // Only the mock Scheduler has log: tests do not record the yields of the second render.
    unstable_setDisableYieldValue(newIsStrictMode);
  }
  callHook('setStrictMode', newIsStrictMode);
}

export function injectProfilingHooks(
  profilingHooks: DevToolsProfilingHooks,
): void {
  injectedProfilingHooks = profilingHooks;
}

function profile(method: string, ...args: Array<mixed>): void {
  if (
    enableSchedulingProfiler &&
    injectedProfilingHooks !== null &&
    typeof injectedProfilingHooks[method] === 'function'
  ) {
    injectedProfilingHooks[method](...args);
  }
}

export function markCommitStarted(lanes: Lanes): void {
  profile('markCommitStarted', lanes);
}

export function markCommitStopped(): void {
  profile('markCommitStopped');
}

export function markComponentRenderStarted(fiber: Fiber): void {
  profile('markComponentRenderStarted', fiber);
}

export function markComponentRenderStopped(): void {
  profile('markComponentRenderStopped');
}

export function markComponentPassiveEffectMountStarted(fiber: Fiber): void {
  profile('markComponentPassiveEffectMountStarted', fiber);
}

export function markComponentPassiveEffectMountStopped(): void {
  profile('markComponentPassiveEffectMountStopped');
}

export function markComponentPassiveEffectUnmountStarted(fiber: Fiber): void {
  profile('markComponentPassiveEffectUnmountStarted', fiber);
}

export function markComponentPassiveEffectUnmountStopped(): void {
  profile('markComponentPassiveEffectUnmountStopped');
}

export function markComponentLayoutEffectMountStarted(fiber: Fiber): void {
  profile('markComponentLayoutEffectMountStarted', fiber);
}

export function markComponentLayoutEffectMountStopped(): void {
  profile('markComponentLayoutEffectMountStopped');
}

export function markComponentLayoutEffectUnmountStarted(fiber: Fiber): void {
  profile('markComponentLayoutEffectUnmountStarted', fiber);
}

export function markComponentLayoutEffectUnmountStopped(): void {
  profile('markComponentLayoutEffectUnmountStopped');
}

export function markComponentErrored(
  fiber: Fiber,
  thrownValue: mixed,
  lanes: Lanes,
): void {
  profile('markComponentErrored', fiber, thrownValue, lanes);
}

export function markComponentSuspended(
  fiber: Fiber,
  wakeable: Wakeable,
  lanes: Lanes,
): void {
  profile('markComponentSuspended', fiber, wakeable, lanes);
}

export function markLayoutEffectsStarted(lanes: Lanes): void {
  profile('markLayoutEffectsStarted', lanes);
}

export function markLayoutEffectsStopped(): void {
  profile('markLayoutEffectsStopped');
}

export function markPassiveEffectsStarted(lanes: Lanes): void {
  profile('markPassiveEffectsStarted', lanes);
}

export function markPassiveEffectsStopped(): void {
  profile('markPassiveEffectsStopped');
}

export function markRenderStarted(lanes: Lanes): void {
  profile('markRenderStarted', lanes);
}

export function markRenderYielded(): void {
  profile('markRenderYielded');
}

export function markRenderStopped(): void {
  profile('markRenderStopped');
}

export function markRenderScheduled(lane: Lane): void {
  profile('markRenderScheduled', lane);
}

export function markForceUpdateScheduled(fiber: Fiber, lane: Lane): void {
  profile('markForceUpdateScheduled', fiber, lane);
}

export function markStateUpdateScheduled(fiber: Fiber, lane: Lane): void {
  profile('markStateUpdateScheduled', fiber, lane);
}
