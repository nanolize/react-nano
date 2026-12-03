/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {
  HostComponent,
  OffscreenComponent,
  ViewTransitionComponent,
} from './ReactWorkTags';
import {
  Update,
  ViewTransitionStatic,
  ViewTransitionStaticParent,
  AffectedParentLayout,
  ViewTransitionNamedStatic,
} from './ReactFiberFlags';
import {
  supportsMutation,
  applyViewTransitionName,
  restoreViewTransitionName,
  measureInstance,
  measureClonedInstance,
  hasInstanceChanged,
  hasInstanceAffectedParent,
  wasInstanceInViewport,
} from './ReactFiberConfig';
import {
  scheduleViewTransitionEvent,
  scheduleGestureTransitionEvent,
} from './ReactFiberWorkLoop';
import {
  getViewTransitionName,
  getViewTransitionClassName,
} from './ReactFiberViewTransitionComponent';
import {trackAnimatingTask} from './ReactProfilerTimer';
import {
  enableComponentPerformanceTrack,
  enableProfilerTimer,
  enableViewTransitionForPersistenceMode,
  enableViewTransitionParentEnterExit,
} from 'shared/ReactFeatureFlags';

export let shouldStartViewTransition = false;

export function resetShouldStartViewTransition() {
  shouldStartViewTransition = false;
}

// Named ViewTransitions that appear in this commit, by name, waiting for a deleted one to pair with.
export let appearingViewTransitions = null;

export function resetAppearingViewTransitions() {
  appearingViewTransitions = null;
}

export function trackAppearingViewTransition(name, state) {
  if (appearingViewTransitions === null) {
    appearingViewTransitions = new Map();
  }
  appearingViewTransitions.set(name, state);
}

export function trackEnterViewTransitions(placement) {
  if (
    placement.tag === ViewTransitionComponent ||
    placement.subtreeFlags & ViewTransitionStatic
  ) {
    shouldStartViewTransition = true;
  }
}

// Flat list of triples: instance, old transition name, props.
export let viewTransitionCancelableChildren = null;

export function pushViewTransitionCancelableScope() {
  const outer = viewTransitionCancelableChildren;
  viewTransitionCancelableChildren = null;
  return outer;
}

export function popViewTransitionCancelableScope(prevChildren) {
  viewTransitionCancelableChildren = prevChildren;
}

// Position, among the host instances of the boundary being walked, of the next one.
let hostInstanceIndex = 0;

// Only the first host instance of a boundary gets the plain name.
const indexedName = name =>
  hostInstanceIndex === 0 ? name : name + '_' + hostInstanceIndex;

const isHiddenTree = fiber =>
  fiber.tag === OffscreenComponent && fiber.memoizedState !== null;

function scheduleEvent(fiber, gesture, handler) {
  if (gesture) {
    scheduleGestureTransitionEvent(fiber, handler);
  } else {
    scheduleViewTransitionEvent(fiber, handler);
  }
}

// Names the boundary's host instances, skipping hidden trees. Returns whether any of them was
// in the viewport; measurements are appended to `collectMeasurements` when it is an array.
function applyViewTransitionToHostInstances(
  fiber,
  name,
  className,
  collectMeasurements,
  stopAtNestedViewTransitions,
) {
  hostInstanceIndex = 0;
  const inViewport = applyNamesBelow(
    fiber.child,
    name,
    className,
    collectMeasurements,
    stopAtNestedViewTransitions,
  );
  if (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    inViewport &&
    fiber._debugTask != null
  ) {
    trackAnimatingTask(fiber._debugTask);
  }
  return inViewport;
}

function applyNamesBelow(
  child,
  name,
  className,
  collectMeasurements,
  stopAtNestedViewTransitions,
) {
  if (!supportsMutation && !enableViewTransitionForPersistenceMode) {
    return false;
  }
  // A persistent host cannot measure, so there everything counts as visible.
  let inViewport = !supportsMutation;
  for (; child !== null; child = child.sibling) {
    if (child.tag === HostComponent) {
      const instance = child.stateNode;
      if (supportsMutation) {
        if (collectMeasurements !== null) {
          const measurement = measureInstance(instance);
          collectMeasurements.push(measurement);
          if (wasInstanceInViewport(measurement)) {
            inViewport = true;
          }
        } else if (
          !inViewport &&
          wasInstanceInViewport(measureInstance(instance))
        ) {
          inViewport = true;
        }
      }
      shouldStartViewTransition = true;
      applyViewTransitionName(instance, indexedName(name), className);
      hostInstanceIndex++;
    } else if (
      !isHiddenTree(child) &&
      !(child.tag === ViewTransitionComponent && stopAtNestedViewTransitions) &&
      applyNamesBelow(
        child.child,
        name,
        className,
        collectMeasurements,
        stopAtNestedViewTransitions,
      )
    ) {
      inViewport = true;
    }
  }
  return inViewport;
}

function restoreViewTransitionOnHostInstances(
  child,
  stopAtNestedViewTransitions,
) {
  if (!supportsMutation) {
    return;
  }
  for (; child !== null; child = child.sibling) {
    if (child.tag === HostComponent) {
      restoreViewTransitionName(child.stateNode, child.memoizedProps);
    } else if (
      !isHiddenTree(child) &&
      !(child.tag === ViewTransitionComponent && stopAtNestedViewTransitions)
    ) {
      restoreViewTransitionOnHostInstances(
        child.child,
        stopAtNestedViewTransitions,
      );
    }
  }
}

// Applies the name and, when nothing of the boundary was in the viewport, takes it back.
function applyOrRestore(fiber, name, className) {
  const inViewport = applyViewTransitionToHostInstances(
    fiber,
    name,
    className,
    null,
    false,
  );
  if (!inViewport) {
    restoreViewTransitionOnHostInstances(fiber.child, false);
  }
  return inViewport;
}

const isNamedViewTransition = fiber =>
  fiber.tag === ViewTransitionComponent &&
  (fiber.flags & ViewTransitionNamedStatic) !== 0;

// Inside an inserted tree: the named boundaries that a deleted boundary already paired with.
function commitAppearingPairViewTransitions(placement) {
  if (!(placement.subtreeFlags & ViewTransitionNamedStatic)) {
    return;
  }
  for (let child = placement.child; child !== null; child = child.sibling) {
    if (isHiddenTree(child)) {
      continue;
    }
    commitAppearingPairViewTransitions(child);
    if (isNamedViewTransition(child) && child.stateNode.paired) {
      const props = child.memoizedProps;
      const name = props.name;
      if (name == null || name === 'auto') {
        throw new Error(
          'Found a pair with an auto name. This is a bug in React.',
        );
      }
      const className = getViewTransitionClassName(props.default, props.share);
      if (className !== 'none') {
        applyOrRestore(child, name, className);
      }
    }
  }
}

// `classProp` is 'parentEnter' or 'parentExit', `handlerProp` the matching event prop.
// A boundary relays to the boundaries below it only when it takes part itself.
function commitParentViewTransitions(parent, gesture, classProp, handlerProp) {
  for (let child = parent.child; child !== null; child = child.sibling) {
    if (isHiddenTree(child)) {
      continue;
    }
    if (child.tag !== ViewTransitionComponent) {
      if (child.subtreeFlags & ViewTransitionStaticParent) {
        commitParentViewTransitions(child, gesture, classProp, handlerProp);
      }
      continue;
    }
    const props = child.memoizedProps;
    const hasParentClass = props[classProp] !== undefined;
    const handler = props[handlerProp];
    if (!hasParentClass && handler == null) {
      continue;
    }
    if (hasParentClass) {
      const name = getViewTransitionName(props, child.stateNode);
      const className = getViewTransitionClassName(
        props.default,
        props[classProp],
      );
      if (className === 'none') {
        continue;
      }
      applyViewTransitionToHostInstances(child, name, className, null, false);
    }
    if (handler != null) {
      scheduleEvent(child, gesture, handler);
    }
    commitParentViewTransitions(child, gesture, classProp, handlerProp);
  }
}

export function commitParentEnterViewTransitions(parent, gesture) {
  commitParentViewTransitions(
    parent,
    gesture,
    'parentEnter',
    gesture ? 'onGestureParentEnter' : 'onParentEnter',
  );
}

export function commitParentExitViewTransitions(parent, gesture) {
  commitParentViewTransitions(
    parent,
    gesture,
    'parentExit',
    gesture ? 'onGestureParentExit' : 'onParentExit',
  );
}

function restoreParentEnterOrExitViewTransitions(parent) {
  for (let child = parent.child; child !== null; child = child.sibling) {
    if (isHiddenTree(child)) {
      continue;
    }
    if (child.tag !== ViewTransitionComponent) {
      if (child.subtreeFlags & ViewTransitionStaticParent) {
        restoreParentEnterOrExitViewTransitions(child);
      }
      continue;
    }
    const props = child.memoizedProps;
    const hasParentClass =
      props.parentEnter !== undefined || props.parentExit !== undefined;
    if (hasParentClass) {
      restoreViewTransitionOnHostInstances(child.child, false);
    }
    if (
      hasParentClass ||
      props.onParentEnter != null ||
      props.onParentExit != null ||
      props.onGestureParentEnter != null ||
      props.onGestureParentExit != null
    ) {
      restoreParentEnterOrExitViewTransitions(child);
    }
  }
}

export function commitEnterViewTransitions(placement, gesture) {
  if (placement.tag !== ViewTransitionComponent) {
    if (placement.subtreeFlags & ViewTransitionStatic) {
      for (let child = placement.child; child !== null; child = child.sibling) {
        commitEnterViewTransitions(child, gesture);
      }
    } else {
      commitAppearingPairViewTransitions(placement);
    }
    return;
  }
  const state = placement.stateNode;
  const props = placement.memoizedProps;
  const name = getViewTransitionName(props, state);
  const className = getViewTransitionClassName(
    props.default,
    state.paired ? props.share : props.enter,
  );
  if (className === 'none') {
    commitAppearingPairViewTransitions(placement);
  } else if (applyOrRestore(placement, name, className)) {
    commitAppearingPairViewTransitions(placement);
    // A paired boundary animates as a share, whose event the deleted side scheduled.
    if (!state.paired) {
      scheduleEvent(
        placement,
        gesture,
        gesture ? props.onGestureEnter : props.onEnter,
      );
      if (enableViewTransitionParentEnterExit) {
        commitParentEnterViewTransitions(placement, gesture);
      }
    }
  }
}

function pairViewTransitions(oldFiber, newState, onShare) {
  const oldState = oldFiber.stateNode;
  newState.paired = oldState;
  oldState.paired = newState;
  scheduleViewTransitionEvent(oldFiber, onShare);
}

// Inside a deleted tree: named boundaries whose name appears elsewhere in this commit.
function commitDeletedPairViewTransitions(deletion) {
  const pairs = appearingViewTransitions;
  if (
    pairs === null ||
    pairs.size === 0 ||
    !(deletion.subtreeFlags & ViewTransitionNamedStatic)
  ) {
    return;
  }
  for (let child = deletion.child; child !== null; child = child.sibling) {
    if (isHiddenTree(child)) {
      continue;
    }
    if (isNamedViewTransition(child)) {
      const props = child.memoizedProps;
      const name = props.name;
      const pair = name != null && name !== 'auto' ? pairs.get(name) : undefined;
      if (pair !== undefined) {
        const className = getViewTransitionClassName(
          props.default,
          props.share,
        );
        if (className !== 'none' && applyOrRestore(child, name, className)) {
          pairViewTransitions(child, pair, props.onShare);
        }
        pairs.delete(name);
        if (pairs.size === 0) {
          break;
        }
      }
    }
    commitDeletedPairViewTransitions(child);
  }
}

export function commitExitViewTransitions(deletion) {
  if (deletion.tag !== ViewTransitionComponent) {
    if (deletion.subtreeFlags & ViewTransitionStatic) {
      for (let child = deletion.child; child !== null; child = child.sibling) {
        commitExitViewTransitions(child);
      }
    } else if (appearingViewTransitions !== null) {
      commitDeletedPairViewTransitions(deletion);
    }
    return;
  }
  const props = deletion.memoizedProps;
  const name = getViewTransitionName(props, deletion.stateNode);
  const pair =
    appearingViewTransitions !== null
      ? appearingViewTransitions.get(name)
      : undefined;
  const className = getViewTransitionClassName(
    props.default,
    pair !== undefined ? props.share : props.exit,
  );
  if (className !== 'none' && applyOrRestore(deletion, name, className)) {
    if (pair !== undefined) {
      appearingViewTransitions.delete(name);
      pairViewTransitions(deletion, pair, props.onShare);
    } else {
      scheduleViewTransitionEvent(deletion, props.onExit);
      if (enableViewTransitionParentEnterExit) {
        commitParentExitViewTransitions(deletion, false);
      }
    }
  }
  if (appearingViewTransitions !== null) {
    commitDeletedPairViewTransitions(deletion);
  }
}

// The old measurements are kept on current.memoizedState for measureUpdateViewTransition.
export function commitBeforeUpdateViewTransition(current, finishedWork) {
  const oldName = getViewTransitionName(
    current.memoizedProps,
    current.stateNode,
  );
  const newProps = finishedWork.memoizedProps;
  const className = getViewTransitionClassName(
    newProps.default,
    newProps.update,
  );
  if (className !== 'none') {
    applyViewTransitionToHostInstances(
      current,
      oldName,
      className,
      (current.memoizedState = []),
      true,
    );
  }
}

export function commitNestedViewTransitions(changedParent) {
  for (let child = changedParent.child; child !== null; child = child.sibling) {
    if (child.tag === ViewTransitionComponent) {
      const props = child.memoizedProps;
      const name = getViewTransitionName(props, child.stateNode);
      const className = getViewTransitionClassName(props.default, props.update);
      // Update is set again by the measure pass if the boundary turns out to have moved.
      child.flags &= ~Update;
      if (className !== 'none') {
        applyViewTransitionToHostInstances(
          child,
          name,
          className,
          (child.memoizedState = []),
          false,
        );
      }
    } else if (child.subtreeFlags & ViewTransitionStatic) {
      commitNestedViewTransitions(child);
    }
  }
}

function restorePairedViewTransitions(parent) {
  if (!(parent.subtreeFlags & ViewTransitionNamedStatic)) {
    return;
  }
  for (let child = parent.child; child !== null; child = child.sibling) {
    if (isHiddenTree(child)) {
      continue;
    }
    if (isNamedViewTransition(child)) {
      const state = child.stateNode;
      if (state.paired !== null) {
        state.paired = null;
        restoreViewTransitionOnHostInstances(child.child, false);
      }
    }
    restorePairedViewTransitions(child);
  }
}

export function restoreEnterOrExitViewTransitions(fiber) {
  if (fiber.tag === ViewTransitionComponent) {
    fiber.stateNode.paired = null;
    restoreViewTransitionOnHostInstances(fiber.child, false);
    if (enableViewTransitionParentEnterExit) {
      restoreParentEnterOrExitViewTransitions(fiber);
    }
    restorePairedViewTransitions(fiber);
  } else if (fiber.subtreeFlags & ViewTransitionStatic) {
    for (let child = fiber.child; child !== null; child = child.sibling) {
      restoreEnterOrExitViewTransitions(child);
    }
  } else {
    restorePairedViewTransitions(fiber);
  }
}

export function restoreUpdateViewTransition(current, finishedWork) {
  restoreViewTransitionOnHostInstances(current.child, true);
  restoreViewTransitionOnHostInstances(finishedWork.child, true);
}

export function restoreUpdateViewTransitionForGesture(current, finishedWork) {
  restoreViewTransitionOnHostInstances(current.child, true);
}

export function restoreNestedViewTransitions(changedParent) {
  for (let child = changedParent.child; child !== null; child = child.sibling) {
    if (child.tag === ViewTransitionComponent) {
      restoreViewTransitionOnHostInstances(child.child, false);
    } else if (child.subtreeFlags & ViewTransitionStatic) {
      restoreNestedViewTransitions(child);
    }
  }
}

// Compares the boundary's host instances with `previousMeasurements` (in order) and sets Update
// and AffectedParentLayout on `parentViewTransition`; once it has Update the instances get
// `newName`. Instances that need no animation are queued as cancelable. Returns whether any
// instance was or is in the viewport.
export function measureViewTransitionHostInstances(
  parentViewTransition,
  child,
  newName,
  oldName,
  className,
  previousMeasurements,
  stopAtNestedViewTransitions,
) {
  hostInstanceIndex = 0;
  return measureBelow(
    parentViewTransition,
    child,
    newName,
    oldName,
    className,
    previousMeasurements,
    stopAtNestedViewTransitions,
  );
}

function measureBelow(
  parentViewTransition,
  child,
  newName,
  oldName,
  className,
  previousMeasurements,
  stopAtNestedViewTransitions,
) {
  if (!supportsMutation && !enableViewTransitionForPersistenceMode) {
    return false;
  }
  let inViewport = !supportsMutation;
  for (; child !== null; child = child.sibling) {
    if (child.tag === HostComponent) {
      const instance = child.stateNode;
      if (
        previousMeasurements == null ||
        hostInstanceIndex >= previousMeasurements.length
      ) {
        // No old counterpart: the number of instances changed.
        parentViewTransition.flags |= AffectedParentLayout;
      } else if (supportsMutation) {
        const before = previousMeasurements[hostInstanceIndex];
        const after = measureInstance(instance);
        if (wasInstanceInViewport(before) || wasInstanceInViewport(after)) {
          inViewport = true;
        }
        if (
          !(parentViewTransition.flags & Update) &&
          hasInstanceChanged(before, after)
        ) {
          parentViewTransition.flags |= Update;
        }
        if (hasInstanceAffectedParent(before, after)) {
          parentViewTransition.flags |= AffectedParentLayout;
        }
      }
      const animates = (parentViewTransition.flags & Update) !== 0;
      if (animates) {
        applyViewTransitionName(instance, indexedName(newName), className);
      }
      if (supportsMutation && (!inViewport || !animates)) {
        if (viewTransitionCancelableChildren === null) {
          viewTransitionCancelableChildren = [];
        }
        viewTransitionCancelableChildren.push(
          instance,
          indexedName(oldName),
          child.memoizedProps,
        );
      }
      hostInstanceIndex++;
    } else if (isHiddenTree(child)) {
      continue;
    } else if (
      child.tag === ViewTransitionComponent &&
      stopAtNestedViewTransitions
    ) {
      // The nested boundary measured itself; only its effect on our layout carries over.
      parentViewTransition.flags |= child.flags & AffectedParentLayout;
    } else if (
      measureBelow(
        parentViewTransition,
        child.child,
        newName,
        oldName,
        className,
        previousMeasurements,
        stopAtNestedViewTransitions,
      )
    ) {
      inViewport = true;
    }
  }
  return inViewport;
}

// A gesture measures the clones; otherwise the measurements taken before the mutation are
// consumed from `oldFiber`.
function takePreviousMeasurements(state, oldFiber, gesture) {
  if (gesture) {
    const clones = state.clones;
    return clones === null ? null : clones.map(measureClonedInstance);
  }
  const measurements = oldFiber.memoizedState;
  oldFiber.memoizedState = null;
  return measurements;
}

export function measureUpdateViewTransition(current, finishedWork, gesture) {
  // A gesture goes from the new tree back to the current one.
  const oldFiber = gesture ? finishedWork : current;
  const newFiber = gesture ? current : finishedWork;
  const props = newFiber.memoizedProps;
  const state = newFiber.stateNode;
  const newName = getViewTransitionName(props, state);
  const oldName = getViewTransitionName(oldFiber.memoizedProps, state);
  const className = getViewTransitionClassName(props.default, props.update);
  if (className === 'none') {
    return false;
  }
  const previousMeasurements = takePreviousMeasurements(state, oldFiber, gesture);
  const inViewport = measureViewTransitionHostInstances(
    finishedWork,
    newFiber.child,
    newName,
    oldName,
    className,
    previousMeasurements,
    true,
  );
  const previousCount =
    previousMeasurements === null ? 0 : previousMeasurements.length;
  if (hostInstanceIndex !== previousCount) {
    finishedWork.flags |= AffectedParentLayout;
  }
  return inViewport;
}

export function measureNestedViewTransitions(changedParent, gesture) {
  for (let child = changedParent.child; child !== null; child = child.sibling) {
    if (child.tag === ViewTransitionComponent) {
      const props = child.memoizedProps;
      const state = child.stateNode;
      const name = getViewTransitionName(props, state);
      const className = getViewTransitionClassName(props.default, props.update);
      const inViewport = measureViewTransitionHostInstances(
        child,
        child.child,
        name,
        name,
        className,
        takePreviousMeasurements(state, child, gesture),
        false,
      );
      if (child.flags & Update && inViewport) {
        scheduleEvent(
          child,
          gesture,
          gesture ? props.onGestureUpdate : props.onUpdate,
        );
      }
    } else if (child.subtreeFlags & ViewTransitionStatic) {
      measureNestedViewTransitions(child, gesture);
    }
  }
}
