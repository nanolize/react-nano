/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {Lane, Lanes} from './ReactFiberLane';
import type {CapturedValue} from './ReactCapturedValue';
import type {Update} from './ReactFiberClassUpdateQueue';
import type {Wakeable} from 'shared/ReactTypes';

import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import {
  ClassComponent,
  HostRoot,
  ActivityComponent,
  SuspenseComponent,
  OffscreenComponent,
  SuspenseListComponent,
} from './ReactWorkTags';
import {
  DidCapture,
  Incomplete,
  NoFlags,
  ShouldCapture,
  ForceClientRender,
  ScheduleRetry,
} from './ReactFiberFlags';
import {enableUpdaterTracking} from 'shared/ReactFeatureFlags';
import {createCapturedValueAtFiber} from './ReactCapturedValue';
import {
  enqueueCapturedUpdate,
  createUpdate,
  CaptureUpdate,
} from './ReactFiberClassUpdateQueue';
import {markFailedErrorBoundaryForHotReloading} from './ReactFiberHotReloading';
import {
  getShellBoundary,
  getSuspenseHandler,
} from './ReactFiberSuspenseContext';
import {
  renderDidError,
  queueConcurrentError,
  renderDidSuspendDelayIfPossible,
  markLegacyErrorBoundaryAsFailed,
  isAlreadyFailedLegacyErrorBoundary,
  attachPingListener,
  restorePendingUpdaters,
  renderDidSuspend,
} from './ReactFiberWorkLoop';
import {propagateParentContextChangesToDeferredTree} from './ReactFiberNewContext';
import {logUncaughtError, logCaughtError} from './ReactFiberErrorLogger';
import {isDevToolsPresent} from './ReactFiberDevToolsHook';
import {
  SyncLane,
  includesSomeLane,
  mergeLanes,
  pickArbitraryLane,
} from './ReactFiberLane';
import {
  getIsHydrating,
  markDidThrowWhileHydratingDEV,
  queueHydrationError,
  HydrationMismatchException,
} from './ReactFiberHydrationContext';
import {noopSuspenseyCommitThenable} from './ReactFiberThenable';
import {runWithFiberInDEV} from './ReactCurrentFiber';
import {callComponentDidCatchInDEV} from './ReactFiberCallUserSpace';

export function createRootErrorUpdate(
  root: FiberRoot,
  errorInfo: CapturedValue<mixed>,
  lane: Lane,
): Update<mixed> {
  const update = createClassErrorUpdate(lane);
  // React DevTools reads the property `element`.
  update.payload = {element: null};
  update.callback = () => {
    if (__DEV__) {
      runWithFiberInDEV(errorInfo.source, logUncaughtError, root, errorInfo);
    } else {
      logUncaughtError(root, errorInfo);
    }
  };
  return update;
}

export function createClassErrorUpdate(lane: Lane): Update<mixed> {
  const update = createUpdate(lane);
  update.tag = CaptureUpdate;
  return update;
}

function reportCaughtError(
  root: FiberRoot,
  boundary: Fiber,
  errorInfo: CapturedValue<mixed>,
): void {
  if (__DEV__) {
    markFailedErrorBoundaryForHotReloading(boundary);
    runWithFiberInDEV(
      errorInfo.source,
      logCaughtError,
      root,
      boundary,
      errorInfo,
    );
  } else {
    logCaughtError(root, boundary, errorInfo);
  }
}

export function initializeClassErrorUpdate(
  update: Update<mixed>,
  root: FiberRoot,
  fiber: Fiber,
  errorInfo: CapturedValue<mixed>,
): void {
  const getDerivedStateFromError = fiber.type.getDerivedStateFromError;
  const derivesState = typeof getDerivedStateFromError === 'function';
  if (derivesState) {
    update.payload = () => getDerivedStateFromError(errorInfo.value);
    update.callback = () => reportCaughtError(root, fiber, errorInfo);
  }

  const instance = fiber.stateNode;
  if (instance !== null && typeof instance.componentDidCatch === 'function') {
    // Called with the class instance as `this`.
    // $FlowFixMe[missing-this-annot]
    update.callback = function () {
      reportCaughtError(root, fiber, errorInfo);
      if (!derivesState) {
        // A boundary with componentDidCatch alone is not retried again within
        // the batch in which it failed.
        markLegacyErrorBoundaryAsFailed(this);
      }
      if (__DEV__) {
        callComponentDidCatchInDEV(this, errorInfo);
      } else {
        const stack = errorInfo.stack;
        this.componentDidCatch(errorInfo.value, {
          componentStack: stack !== null ? stack : '',
        });
      }
      if (__DEV__) {
        // Such a boundary recovers only by calling setState in componentDidCatch.
        if (!derivesState && !includesSomeLane(fiber.lanes, SyncLane as Lane)) {
          console.error(
            '%s: Error boundaries should implement getDerivedStateFromError(). ' +
              'In that method, return a state update to display an error message or fallback UI.',
            getComponentNameFromFiber(fiber) || 'Unknown',
          );
        }
      }
    };
  }
}

// The unwind stops at a fiber with ShouldCapture, which then renders a second
// pass: a fallback, or its error state.
function markSuspenseBoundaryShouldCapture(
  suspenseBoundary: Fiber,
  rootRenderLanes: Lanes,
): void {
  suspenseBoundary.flags |= ShouldCapture;
  suspenseBoundary.lanes = rootRenderLanes;
}

function scheduleErrorCapture(fiber: Fiber, rootRenderLanes: Lanes): Lane {
  fiber.flags |= ShouldCapture;
  const lane = pickArbitraryLane(rootRenderLanes);
  fiber.lanes = mergeLanes(fiber.lanes, lane);
  return lane;
}

function captureErrorAtRoot(
  rootFiber: Fiber,
  errorInfo: CapturedValue<mixed>,
  rootRenderLanes: Lanes,
): void {
  const lane = scheduleErrorCapture(rootFiber, rootRenderLanes);
  enqueueCapturedUpdate(
    rootFiber,
    createRootErrorUpdate(rootFiber.stateNode, errorInfo, lane),
  );
}

function suspendOnWakeable(
  root: FiberRoot,
  sourceFiber: Fiber,
  wakeable: Wakeable,
  rootRenderLanes: Lanes,
): void {
  const currentSourceFiber = sourceFiber.alternate;
  if (currentSourceFiber !== null) {
    // The children of the suspended component were not visited, so a changed
    // context has to reach them now for the retry to render them. (An error needs
    // none of this: it is retried without a commit in between.)
    propagateParentContextChangesToDeferredTree(
      currentSourceFiber,
      sourceFiber,
      rootRenderLanes,
    );
  }
  if (__DEV__) {
    if (getIsHydrating()) {
      markDidThrowWhileHydratingDEV();
    }
  }

  const boundary = getSuspenseHandler();
  if (boundary === null) {
    // Without a boundary the render suspends, without committing, until the ping.
    attachPingListener(root, wakeable, rootRenderLanes);
    renderDidSuspendDelayIfPossible();
    return;
  }

  // A resource that only the commit waits for needs no ping: when its fallback
  // commits, the boundary is retried at once.
  const isSuspenseyResource = wakeable === noopSuspenseyCommitThenable;
  switch (boundary.tag) {
    case ActivityComponent:
    case SuspenseComponent:
    case SuspenseListComponent: {
      if (getShellBoundary() === null) {
        // A fallback in the shell would hide content that is on screen: the work
        // loop should avoid committing this tree.
        renderDidSuspendDelayIfPossible();
      } else if (boundary.alternate === null) {
        // A new fallback appears, which throttles the commit.
        renderDidSuspend();
      }
      boundary.flags &= ~ForceClientRender;
      markSuspenseBoundaryShouldCapture(boundary, rootRenderLanes);
      if (!isSuspenseyResource) {
        const retryQueue: Set<Wakeable> | null = boundary.updateQueue as any;
        if (retryQueue === null) {
          boundary.updateQueue = new Set([wakeable]);
        } else {
          retryQueue.add(wakeable);
        }
      }
      break;
    }
    case OffscreenComponent: {
      boundary.flags |= ShouldCapture;
      if (!isSuspenseyResource) {
        const queue = boundary.updateQueue as any;
        if (queue === null) {
          boundary.updateQueue = {
            transitions: null,
            markerInstances: null,
            retryQueue: new Set([wakeable]),
          };
        } else if (queue.retryQueue === null) {
          queue.retryQueue = new Set([wakeable]);
        } else {
          queue.retryQueue.add(wakeable);
        }
      }
      break;
    }
    default:
      throw new Error(
        `Unexpected Suspense handler tag (${boundary.tag}). This ` +
          'is a bug in React.',
      );
  }
  if (isSuspenseyResource) {
    boundary.flags |= ScheduleRetry;
  } else {
    attachPingListener(root, wakeable, rootRenderLanes);
  }
}

// An error during hydration is recovered from by rendering the nearest boundary,
// or else the whole root, on the client. It is still reported as recoverable.
function recoverFromHydrationError(
  root: FiberRoot,
  sourceFiber: Fiber,
  value: mixed,
  rootRenderLanes: Lanes,
): void {
  markDidThrowWhileHydratingDEV();
  const isMismatch = value === HydrationMismatchException;
  const boundary = getSuspenseHandler();
  if (boundary !== null) {
    if (__DEV__) {
      if (boundary.tag === SuspenseListComponent) {
        console.error(
          'SuspenseList should never catch while hydrating. This is a bug in React.',
        );
      }
    }
    if ((boundary.flags & ShouldCapture) === NoFlags) {
      // Render the content again, not the fallback.
      boundary.flags |= ForceClientRender;
    }
    markSuspenseBoundaryShouldCapture(boundary, rootRenderLanes);
    if (!isMismatch) {
      queueHydrationError(
        createCapturedValueAtFiber(
          new Error(
            'There was an error while hydrating but React was able to recover by ' +
              'instead client rendering from the nearest Suspense boundary.',
            {cause: value},
          ),
          sourceFiber,
        ),
      );
    }
    return;
  }

  if (!isMismatch) {
    queueHydrationError(
      createCapturedValueAtFiber(
        new Error(
          'There was an error while hydrating but React was able to recover by ' +
            'instead client rendering the entire root.',
          {cause: value},
        ),
        sourceFiber,
      ),
    );
  }
  // The root's update would log the error as uncaught, but the recovery keeps it
  // from being processed.
  captureErrorAtRoot(
    (root.current as any).alternate,
    createCapturedValueAtFiber(value, sourceFiber),
    rootRenderLanes,
  );
  renderDidError();
}

function canCaptureError(fiber: Fiber): boolean {
  switch (fiber.tag) {
    case HostRoot:
      return true;
    case ClassComponent: {
      const instance = fiber.stateNode;
      return (
        (fiber.flags & DidCapture) === NoFlags &&
        (typeof fiber.type.getDerivedStateFromError === 'function' ||
          (instance !== null &&
            typeof instance.componentDidCatch === 'function' &&
            !isAlreadyFailedLegacyErrorBoundary(instance)))
      );
    }
    case OffscreenComponent:
      // An error inside a hidden tree must not reach the visible UI: it only
      // aborts this attempt to prerender the tree.
      return fiber.memoizedState !== null;
    default:
      return false;
  }
}

// Prepares the unwind for a value thrown by sourceFiber. Returns true when
// nothing can handle it, which is fatal.
export function throwException(
  root: FiberRoot,
  returnFiber: Fiber | null,
  sourceFiber: Fiber,
  value: mixed,
  rootRenderLanes: Lanes,
): boolean {
  sourceFiber.flags |= Incomplete;

  if (enableUpdaterTracking) {
    if (isDevToolsPresent) {
      restorePendingUpdaters(root, rootRenderLanes);
    }
  }

  if (
    value !== null &&
    typeof value === 'object' &&
    typeof value.then === 'function'
  ) {
    suspendOnWakeable(root, sourceFiber, value as any, rootRenderLanes);
    return false;
  }

  if (getIsHydrating()) {
    recoverFromHydrationError(root, sourceFiber, value, rootRenderLanes);
    return false;
  }

  queueConcurrentError(
    createCapturedValueAtFiber(
      new Error(
        'There was an error during concurrent rendering but React was able to recover by ' +
          'instead synchronously rendering the entire root.',
        {cause: value},
      ),
      sourceFiber,
    ),
  );
  renderDidError();

  if (returnFiber === null) {
    return true;
  }

  const errorInfo = createCapturedValueAtFiber(value, sourceFiber);
  let boundary: Fiber | null = returnFiber;
  while (boundary !== null && !canCaptureError(boundary)) {
    boundary = boundary.return;
  }
  if (boundary === null) {
    return false;
  }
  if (boundary.tag === HostRoot) {
    captureErrorAtRoot(boundary, errorInfo, rootRenderLanes);
  } else if (boundary.tag === ClassComponent) {
    const update = createClassErrorUpdate(
      scheduleErrorCapture(boundary, rootRenderLanes),
    );
    initializeClassErrorUpdate(update, root, boundary, errorInfo);
    enqueueCapturedUpdate(boundary, update);
  } else {
    boundary.flags |= ShouldCapture;
  }
  return false;
}
