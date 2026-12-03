/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {
  TransitionTracingCallbacks,
  Fiber,
  FiberRoot,
} from './ReactInternalTypes';
import type {Transition} from 'react/src/ReactStartTransition';
import type {OffscreenInstance} from './ReactFiberOffscreenComponent';
import type {StackCursor} from './ReactFiberStack';

import {enableTransitionTracing} from 'shared/ReactFeatureFlags';
import {createCursor, push, pop} from './ReactFiberStack';
import {getWorkInProgressTransitions} from './ReactFiberWorkLoop';

export type SuspenseInfo = {name: string | null};

export type PendingBoundaries = Map<OffscreenInstance, SuspenseInfo>;

export type TransitionAbort = {
  reason: 'error' | 'unknown' | 'marker' | 'suspense',
  name?: string | null,
};

export type PendingTransitionCallbacks = {
  transitionStart: Array<Transition> | null,
  transitionProgress: Map<Transition, PendingBoundaries> | null,
  transitionComplete: Array<Transition> | null,
  markerProgress: Map<
    string,
    {pendingBoundaries: PendingBoundaries, transitions: Set<Transition>},
  > | null,
  markerIncomplete: Map<
    string,
    {aborts: Array<TransitionAbort>, transitions: Set<Transition>},
  > | null,
  markerComplete: Map<string, Set<Transition>> | null,
};

export const TransitionRoot = 0;
export const TransitionTracingMarker = 1;
export type TracingMarkerTag = 0 | 1;

export type TracingMarkerInstance = {
  tag?: TracingMarkerTag,
  transitions: Set<Transition> | null,
  pendingBoundaries: PendingBoundaries | null,
  aborts: Array<TransitionAbort> | null,
  name: string | null,
};

// Transitions without a name are not reported.
function forEachNamed(
  transitions: Array<Transition> | Set<Transition>,
  report: (name: string, transition: Transition) => void,
): void {
  transitions.forEach(transition => {
    if (transition.name != null) {
      report(transition.name, transition);
    }
  });
}

export function processTransitionCallbacks(
  pendingTransitions: PendingTransitionCallbacks,
  endTime: number,
  callbacks: TransitionTracingCallbacks,
): void {
  if (!enableTransitionTracing || pendingTransitions === null) {
    return;
  }
  const {
    transitionStart,
    markerProgress,
    markerComplete,
    markerIncomplete,
    transitionProgress,
    transitionComplete,
  } = pendingTransitions;
  const {
    onTransitionStart,
    onMarkerProgress,
    onMarkerComplete,
    onMarkerIncomplete,
    onTransitionProgress,
    onTransitionComplete,
  } = callbacks;

  if (transitionStart !== null && onTransitionStart != null) {
    forEachNamed(transitionStart, (name, transition) =>
      onTransitionStart(name, transition.startTime),
    );
  }

  if (markerProgress !== null && onMarkerProgress != null) {
    markerProgress.forEach((marker, markerName) => {
      if (marker.transitions !== null) {
        const pending =
          marker.pendingBoundaries !== null
            ? Array.from(marker.pendingBoundaries.values())
            : [];
        forEachNamed(marker.transitions, (name, transition) =>
          onMarkerProgress(
            name,
            markerName,
            transition.startTime,
            endTime,
            pending,
          ),
        );
      }
    });
  }

  if (markerComplete !== null && onMarkerComplete != null) {
    markerComplete.forEach((transitions, markerName) =>
      forEachNamed(transitions, (name, transition) =>
        onMarkerComplete(name, markerName, transition.startTime, endTime),
      ),
    );
  }

  if (markerIncomplete !== null && onMarkerIncomplete != null) {
    markerIncomplete.forEach(({transitions, aborts}, markerName) =>
      forEachNamed(transitions, (name, transition) => {
        // Only a deleted marker or Suspense boundary is reported as the cause.
        const reported = aborts
          .filter(
            abort => abort.reason === 'marker' || abort.reason === 'suspense',
          )
          .map(abort => ({type: abort.reason, name: abort.name, endTime}));
        if (reported.length > 0) {
          onMarkerIncomplete(name, markerName, transition.startTime, reported);
        }
      }),
    );
  }

  if (transitionProgress !== null && onTransitionProgress != null) {
    transitionProgress.forEach((pending, transition) => {
      if (transition.name != null) {
        onTransitionProgress(
          transition.name,
          transition.startTime,
          endTime,
          Array.from(pending.values()),
        );
      }
    });
  }

  if (transitionComplete !== null && onTransitionComplete != null) {
    forEachNamed(transitionComplete, (name, transition) =>
      onTransitionComplete(name, transition.startTime, endTime),
    );
  }
}

// The marker instances above the fiber that is rendering: a Suspense boundary
// below them registers with each as pending. Pushed and popped at the markers.
const markerInstanceStack: StackCursor<Array<TracingMarkerInstance> | null> =
  createCursor(null);

// On the root every incomplete transition has a marker instance of its own, which
// is complete once its pending boundaries are all resolved.
export function pushRootMarkerInstance(workInProgress: Fiber): void {
  if (enableTransitionTracing) {
    const root: FiberRoot = workInProgress.stateNode;
    const incomplete = root.incompleteTransitions;
    const transitions = getWorkInProgressTransitions();
    if (transitions !== null) {
      transitions.forEach(transition => {
        if (!incomplete.has(transition)) {
          incomplete.set(transition, {
            tag: TransitionRoot,
            transitions: new Set([transition]),
            pendingBoundaries: null,
            aborts: null,
            name: null,
          });
        }
      });
    }
    push(markerInstanceStack, Array.from(incomplete.values()), workInProgress);
  }
}

export function pushMarkerInstance(
  workInProgress: Fiber,
  markerInstance: TracingMarkerInstance,
): void {
  if (enableTransitionTracing) {
    const outer = markerInstanceStack.current;
    push(
      markerInstanceStack,
      outer === null ? [markerInstance] : outer.concat(markerInstance),
      workInProgress,
    );
  }
}

export function popMarkerInstance(workInProgress: Fiber): void {
  if (enableTransitionTracing) {
    pop(markerInstanceStack, workInProgress);
  }
}

export {popMarkerInstance as popRootMarkerInstance};

export function getMarkerInstances(): Array<TracingMarkerInstance> | null {
  return enableTransitionTracing ? markerInstanceStack.current : null;
}
