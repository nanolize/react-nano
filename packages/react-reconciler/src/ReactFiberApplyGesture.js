/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {ViewTransitionProps} from 'shared/ReactTypes';
import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {Instance} from './ReactFiberConfig';
import type {ViewTransitionState} from './ReactFiberViewTransitionComponent';

import {
  cloneMutableInstance,
  cloneMutableTextInstance,
  cloneRootViewTransitionContainer,
  removeRootViewTransitionClone,
  cancelRootViewTransitionName,
  restoreRootViewTransitionName,
  cancelViewTransitionName,
  applyViewTransitionName,
  appendChild,
  commitUpdate,
  commitTextUpdate,
  resetTextContent,
  supportsResources,
  supportsSingletons,
  unhideInstance,
  unhideTextInstance,
} from './ReactFiberConfig';
import {
  popMutationContext,
  pushMutationContext,
  viewTransitionMutationContext,
  trackHostMutation,
} from './ReactFiberMutationTracking';
import {
  MutationMask,
  Placement,
  Update,
  ContentReset,
  NoFlags,
  Visibility,
  ViewTransitionNamedStatic,
  ViewTransitionStatic,
  AffectedParentLayout,
} from './ReactFiberFlags';
import {
  HasEffect as HookHasEffect,
  Insertion as HookInsertion,
} from './ReactHookEffectTags';
import {
  FunctionComponent,
  ForwardRef,
  MemoComponent,
  SimpleMemoComponent,
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
  HostPortal,
  OffscreenComponent,
  ViewTransitionComponent,
} from './ReactWorkTags';
import {
  restoreEnterOrExitViewTransitions,
  restoreNestedViewTransitions,
  restoreUpdateViewTransitionForGesture,
  appearingViewTransitions,
  commitEnterViewTransitions,
  commitParentExitViewTransitions,
  measureNestedViewTransitions,
  measureUpdateViewTransition,
  viewTransitionCancelableChildren,
  pushViewTransitionCancelableScope,
  popViewTransitionCancelableScope,
} from './ReactFiberCommitViewTransitions';
import {
  commitHookEffectListMount,
  commitHookEffectListUnmount,
} from './ReactFiberCommitEffects';
import {
  getViewTransitionName,
  getViewTransitionClassName,
} from './ReactFiberViewTransitionComponent';

import {
  enableProfilerTimer,
  enableComponentPerformanceTrack,
  enableViewTransitionParentEnterExit,
} from 'shared/ReactFeatureFlags';
import {trackAnimatingTask} from './ReactProfilerTimer';
import {scheduleGestureTransitionEvent} from './ReactFiberWorkLoop';

// A gesture transition runs in reverse. The finished tree is rendered into a clone of the
// root's container, which gives the snapshot of the "old" side; the mounted tree is the
// "new" side. So what the render inserts exits, and what it deletes enters.

// Whether a boundary below changed in a way that may have relaid out its parent boundary.
let viewTransitionContextChanged: boolean = false;

// What is known about the tree that is being cloned or inserted.
// Mutations in this subtree, or its layout may be affected.
const CLONE_UPDATE = 0;
// In an offscreen tree that reappears, above its first ViewTransition or HostComponent.
const CLONE_EXIT = 1;
// In an offscreen tree that reappears, above its first HostComponent.
const CLONE_UNHIDE = 2;
// As CLONE_UNHIDE, below the first HostComponent: only pairs are looked for.
const CLONE_APPEARING_PAIR = 3;
// Nothing changed here; walked only for the clones.
const CLONE_UNCHANGED = 4;
// In a newly mounted tree, above its first ViewTransition or HostComponent.
const INSERT_EXIT = 5;
// In a newly mounted tree, above its first HostComponent.
const INSERT_APPEND = 6;
// In a newly mounted tree, below the first HostComponent: only pairs are looked for.
const INSERT_APPEARING_PAIR = 7;

function isUnhiding(phase) {
  return phase === CLONE_EXIT || phase === CLONE_UNHIDE;
}

function hasMutations(parentFiber) {
  return (
    parentFiber.alternate === null ||
    (parentFiber.subtreeFlags & MutationMask) !== NoFlags
  );
}

function getTextInstance(fiber) {
  const textInstance = fiber.stateNode;
  if (textInstance === null) {
    throw new Error(
      'This should have a text node initialized. This error is likely ' +
        'caused by a bug in React. Please file an issue.',
    );
  }
  return textInstance;
}

function addClone(boundary, clone) {
  if (boundary !== null) {
    if (boundary.clones === null) {
      boundary.clones = [clone];
    } else {
      boundary.clones.push(clone);
    }
  }
}

function applyViewTransitionToClones(name, className, clones, fiber) {
  for (let i = 0; i < clones.length; i++) {
    applyViewTransitionName(
      clones[i],
      i === 0 ? name : name + '_' + i,
      className,
    );
  }
  if (
    enableProfilerTimer &&
    enableComponentPerformanceTrack &&
    fiber._debugTask != null
  ) {
    trackAnimatingTask(fiber._debugTask);
  }
}

// Pairs the mounted boundary `fiber`, which is going away, with the inserted boundary of
// the same name. The clones of that one are null until it was visited; it names them then.
function pairWithAppearing(appearing, fiber, name, className) {
  const state: ViewTransitionState = fiber.stateNode;
  appearing.paired = state;
  state.paired = appearing;
  const clones = appearing.clones;
  if (clones !== null) {
    applyViewTransitionToClones(name, className, clones, fiber);
  }
}

function trackDeletedPairViewTransitions(deletion) {
  const pairs = appearingViewTransitions;
  if (
    pairs === null ||
    pairs.size === 0 ||
    (deletion.subtreeFlags & ViewTransitionNamedStatic) === NoFlags
  ) {
    return;
  }
  let child = deletion.child;
  while (child !== null) {
    // A tree that was hidden already is skipped.
    if (child.tag !== OffscreenComponent || child.memoizedState === null) {
      if (
        child.tag === ViewTransitionComponent &&
        (child.flags & ViewTransitionNamedStatic) !== NoFlags
      ) {
        const props: ViewTransitionProps = child.memoizedProps;
        const name = props.name;
        const pair =
          name != null && name !== 'auto' ? pairs.get(name) : undefined;
        if (pair !== undefined) {
          pairs.delete(name);
          const className = getViewTransitionClassName(
            props.default,
            props.share,
          );
          if (className !== 'none') {
            pairWithAppearing(pair, child, name as any, className);
          }
          if (pairs.size === 0) {
            break;
          }
        }
      }
      trackDeletedPairViewTransitions(child);
    }
    child = child.sibling;
  }
}

function trackEnterViewTransitions(deletion) {
  if (deletion.tag === ViewTransitionComponent) {
    const props: ViewTransitionProps = deletion.memoizedProps;
    const name = getViewTransitionName(props, deletion.stateNode);
    const pairs = appearingViewTransitions;
    const pair = pairs !== null ? pairs.get(name) : undefined;
    const className = getViewTransitionClassName(
      props.default,
      pair !== undefined ? props.share : props.enter,
    );
    if (className !== 'none' && pair !== undefined) {
      pairs.delete(name);
      pairWithAppearing(pair, deletion, name, className);
    }
    trackDeletedPairViewTransitions(deletion);
  } else if ((deletion.subtreeFlags & ViewTransitionStatic) !== NoFlags) {
    let child = deletion.child;
    while (child !== null) {
      trackEnterViewTransitions(child);
      child = child.sibling;
    }
  } else {
    trackDeletedPairViewTransitions(deletion);
  }
}

// The apply functions below take a ViewTransition fiber whose clones were collected already.

function applyAppearingPairViewTransition(child) {
  if ((child.flags & ViewTransitionNamedStatic) === NoFlags) {
    return;
  }
  const state: ViewTransitionState = child.stateNode;
  // Without a pair so far: if the deletion side still turns up, it names the clones then.
  if (!state.paired) {
    return;
  }
  const props: ViewTransitionProps = child.memoizedProps;
  const name = props.name;
  if (name == null || name === 'auto') {
    throw new Error('Found a pair with an auto name. This is a bug in React.');
  }
  const className = getViewTransitionClassName(props.default, props.share);
  if (className !== 'none') {
    if (state.clones !== null) {
      applyViewTransitionToClones(name, className, state.clones, child);
    }
    scheduleGestureTransitionEvent(child, props.onGestureShare);
  }
}

function applyExitViewTransition(placement) {
  const state: ViewTransitionState = placement.stateNode;
  const props: ViewTransitionProps = placement.memoizedProps;
  const name = getViewTransitionName(props, state);
  const className = getViewTransitionClassName(
    props.default,
    state.paired ? props.share : props.exit,
  );
  if (className !== 'none') {
    if (state.clones !== null) {
      applyViewTransitionToClones(name, className, state.clones, placement);
    }
    if (state.paired) {
      scheduleGestureTransitionEvent(placement, props.onGestureShare);
    } else {
      scheduleGestureTransitionEvent(placement, props.onGestureExit);
      if (enableViewTransitionParentEnterExit) {
        commitParentExitViewTransitions(placement, true);
      }
    }
  }
}

// `classProps` has the class: for a boundary that rendered, the props of its current
// fiber, whose class is the one that wins in the normal direction.
function applyUpdateViewTransition(fiber, classProps) {
  const state: ViewTransitionState = fiber.stateNode;
  const name = getViewTransitionName(fiber.memoizedProps, state);
  const className = getViewTransitionClassName(
    classProps.default,
    classProps.update,
  );
  if (className !== 'none' && state.clones !== null) {
    applyViewTransitionToClones(name, className, state.clones, fiber);
  }
}

function applyViewTransitionForPhase(fiber, phase, updateClassProps) {
  if (phase === CLONE_EXIT || phase === INSERT_EXIT) {
    applyExitViewTransition(fiber);
  } else if (phase === CLONE_UPDATE) {
    applyUpdateViewTransition(fiber, updateClassProps);
  } else if (phase !== CLONE_UNCHANGED) {
    applyAppearingPairViewTransition(fiber);
  }
}

// New host instances are inserted as they are, not cloned.
function insertNewChildren(parentFiber, parentClone, boundary, phase) {
  if (
    phase === INSERT_APPEARING_PAIR &&
    boundary === null &&
    (parentFiber.subtreeFlags & (ViewTransitionNamedStatic | Placement)) ===
      NoFlags
  ) {
    return;
  }
  let child = parentFiber.child;
  while (child !== null) {
    insertNewFiber(child, parentClone, boundary, phase);
    child = child.sibling;
  }
}

function insertNewFiber(finishedWork, parentClone, boundary, phase) {
  switch (finishedWork.tag) {
    case HostHoistable:
      if (supportsResources) {
        insertNewChildren(finishedWork, parentClone, boundary, phase);
        break;
      }
    // Falls through: without resources, a hoistable is a singleton or a plain host component.
    case HostSingleton:
      if (supportsSingletons) {
        insertNewChildren(finishedWork, parentClone, boundary, phase);
        if (__DEV__ && finishedWork.flags & Update) {
          console.error(
            'startGestureTransition() caused something to render a new <%s>. ' +
              'This is not possible in the current implementation. ' +
              "Make sure that the swipe doesn't mount any new <%s> elements.",
            finishedWork.type,
            finishedWork.type,
          );
        }
        break;
      }
    // Falls through
    case HostComponent: {
      const instance: Instance = finishedWork.stateNode;
      if (phase !== INSERT_APPEARING_PAIR) {
        appendChild(parentClone, instance);
        trackHostMutation();
      }
      insertNewChildren(finishedWork, instance, null, INSERT_APPEARING_PAIR);
      addClone(boundary, instance);
      break;
    }
    case HostText: {
      const textInstance = getTextInstance(finishedWork);
      if (phase !== INSERT_APPEARING_PAIR) {
        appendChild(parentClone, textInstance);
        trackHostMutation();
      }
      break;
    }
    case HostPortal:
      // TODO: portals are left out.
      break;
    case OffscreenComponent:
      // Hidden content is not inserted.
      if (finishedWork.memoizedState === null) {
        insertNewChildren(finishedWork, parentClone, boundary, phase);
      }
      break;
    case ViewTransitionComponent: {
      const prevMutation = pushMutationContext();
      const state: ViewTransitionState = finishedWork.stateNode;
      state.clones = null;
      insertNewChildren(
        finishedWork,
        parentClone,
        state,
        phase === INSERT_EXIT ? INSERT_APPEND : phase,
      );
      applyViewTransitionForPhase(finishedWork, phase, finishedWork.memoizedProps);
      popMutationContext(prevMutation);
      break;
    }
    default:
      insertNewChildren(finishedWork, parentClone, boundary, phase);
      switch (finishedWork.tag) {
        case FunctionComponent:
        case ForwardRef:
        case MemoComponent:
        case SimpleMemoComponent:
          if (finishedWork.flags & Update) {
            // Insertion effects are mounted for the snapshot only; see unmountNewInsertionEffects.
            // Those of the previous tree stay: its DOM stays mounted beside the clone.
            commitHookEffectListMount(
              HookInsertion | HookHasEffect,
              finishedWork,
            );
          }
      }
  }
}

// Inserts clones of the host instances of a subtree in which nothing mutated.
function cloneUnchangedChildren(parentFiber, parentClone, boundary, phase) {
  let child = parentFiber.child;
  while (child !== null) {
    switch (child.tag) {
      case HostComponent: {
        // Only named pairs in a tree that reappears need a handle on their clones: a shallow
        // clone, and on with the walk. Anything else is one deep clone.
        const hasPairsBelow =
          (isUnhiding(phase) || phase === CLONE_APPEARING_PAIR) &&
          (child.subtreeFlags & ViewTransitionNamedStatic) !== NoFlags;
        const clone = cloneMutableInstance(child.stateNode, !hasPairsBelow);
        if (hasPairsBelow) {
          cloneUnchangedChildren(child, clone, null, CLONE_APPEARING_PAIR);
        }
        appendChild(parentClone, clone);
        addClone(boundary, clone);
        if (isUnhiding(phase)) {
          unhideInstance(clone, child.memoizedProps);
          trackHostMutation();
        }
        break;
      }
      case HostText: {
        const clone = cloneMutableTextInstance(getTextInstance(child));
        appendChild(parentClone, clone);
        if (isUnhiding(phase)) {
          unhideTextInstance(clone, child.memoizedProps);
          trackHostMutation();
        }
        break;
      }
      case HostPortal:
        break;
      case OffscreenComponent:
        // Hidden content is not cloned.
        if (child.memoizedState === null) {
          cloneUnchangedChildren(child, parentClone, boundary, phase);
        }
        break;
      case ViewTransitionComponent: {
        const prevMutation = pushMutationContext();
        const state: ViewTransitionState = child.stateNode;
        state.clones = null;
        // This is a current fiber, which was not rendered again, so its Update flag was not
        // cleared; the commit uses the flag to track layout changes and needs it clear.
        child.flags &= ~Update;
        cloneUnchangedChildren(
          child,
          parentClone,
          state,
          phase === CLONE_EXIT
            ? CLONE_UNHIDE
            : phase === CLONE_UPDATE
              ? CLONE_UNCHANGED
              : phase,
        );
        applyViewTransitionForPhase(child, phase, child.memoizedProps);
        popMutationContext(prevMutation);
        break;
      }
      default:
        cloneUnchangedChildren(child, parentClone, boundary, phase);
    }
    child = child.sibling;
  }
}

function insertChildClones(parentFiber, parentClone, boundary, phase) {
  const deletions = parentFiber.deletions;
  if (deletions !== null) {
    for (let i = 0; i < deletions.length; i++) {
      trackEnterViewTransitions(deletions[i]);
      trackHostMutation();
    }
  }

  if (hasMutations(parentFiber)) {
    let child = parentFiber.child;
    while (child !== null) {
      insertClonesOfFiber(child, parentClone, boundary, phase);
      child = child.sibling;
    }
  } else {
    cloneUnchangedChildren(parentFiber, parentClone, boundary, phase);
  }
}

function insertClonesOfFiber(finishedWork, parentClone, boundary, phase) {
  const current = finishedWork.alternate;
  if (current === null) {
    insertNewFiber(finishedWork, parentClone, boundary, INSERT_EXIT);
    return;
  }

  const flags = finishedWork.flags;
  switch (finishedWork.tag) {
    case HostHoistable:
      if (supportsResources) {
        insertChildClones(finishedWork, parentClone, boundary, phase);
        break;
      }
    // Falls through
    case HostSingleton:
      if (supportsSingletons) {
        insertChildClones(finishedWork, parentClone, boundary, phase);
        if (__DEV__ && flags & Update) {
          // A singleton cannot be cloned, so it must not change. Update may be a false positive:
          // the new props are applied to see whether anything mutates, and reverted.
          const newProps = finishedWork.memoizedProps;
          const oldProps = current.memoizedProps;
          const instance = finishedWork.stateNode;
          const type = finishedWork.type;
          const prevMutation = pushMutationContext();
          try {
            commitUpdate(instance, type, oldProps, newProps, finishedWork);
            if (viewTransitionMutationContext) {
              console.error(
                'startGestureTransition() caused something to mutate <%s>. ' +
                  'This is not possible in the current implementation. ' +
                  "Make sure that the swipe doesn't update any state which " +
                  'causes <%s> to change.',
                type,
                type,
              );
            }
            commitUpdate(instance, type, newProps, oldProps, finishedWork);
          } finally {
            popMutationContext(prevMutation);
          }
        }
        break;
      }
    // Falls through
    case HostComponent: {
      // A node without child fibers is cloned deeply for what else it holds: text content,
      // innerHTML, nodes that the user inserted.
      const isTerminal = finishedWork.child === null;
      const clone = cloneMutableInstance(finishedWork.stateNode, isTerminal);
      if (isTerminal && flags & ContentReset) {
        resetTextContent(clone);
        trackHostMutation();
      }
      if (flags & Update) {
        commitUpdate(
          clone,
          finishedWork.type,
          current.memoizedProps,
          finishedWork.memoizedProps,
          finishedWork,
        );
      }
      appendChild(parentClone, clone);
      if (isUnhiding(phase)) {
        unhideInstance(clone, finishedWork.memoizedProps);
        insertChildClones(finishedWork, clone, null, CLONE_APPEARING_PAIR);
        trackHostMutation();
      } else {
        insertChildClones(finishedWork, clone, null, phase);
      }
      addClone(boundary, clone);
      break;
    }
    case HostText: {
      const clone = cloneMutableTextInstance(getTextInstance(finishedWork));
      if (flags & Update) {
        commitTextUpdate(
          clone,
          finishedWork.memoizedProps,
          current.memoizedProps,
        );
        trackHostMutation();
      }
      appendChild(parentClone, clone);
      if (isUnhiding(phase)) {
        unhideTextInstance(clone, finishedWork.memoizedProps);
        trackHostMutation();
      }
      break;
    }
    case HostPortal:
      break;
    case OffscreenComponent:
      if (finishedWork.memoizedState === null) {
        // Visible. If it was hidden before, this is the root of an appearing tree.
        insertChildClones(
          finishedWork,
          parentClone,
          boundary,
          phase === CLONE_UPDATE && (flags & Visibility) !== NoFlags
            ? CLONE_EXIT
            : phase,
        );
      } else if (current.memoizedState === null) {
        // It was visible and is hidden now.
        trackEnterViewTransitions(current);
        trackHostMutation();
      }
      break;
    case ViewTransitionComponent: {
      const prevMutation = pushMutationContext();
      const state: ViewTransitionState = finishedWork.stateNode;
      state.clones = null;
      insertChildClones(
        finishedWork,
        parentClone,
        state,
        phase === CLONE_EXIT ? CLONE_UNHIDE : phase,
      );
      if (viewTransitionMutationContext) {
        // A mutation inside the boundary animates it, whether or not it resized.
        finishedWork.flags |= Update;
      }
      applyViewTransitionForPhase(finishedWork, phase, current.memoizedProps);
      popMutationContext(prevMutation);
      break;
    }
    default:
      insertChildClones(finishedWork, parentClone, boundary, phase);
  }
}

// Renders the finished tree into a clone of the root's container.
export function insertDestinationClones(
  root: FiberRoot,
  finishedWork: Fiber,
): void {
  // TODO: skip the clone when nothing mutates.
  const rootClone = cloneRootViewTransitionContainer(root.containerInfo);
  root.gestureClone = rootClone;
  insertChildClones(finishedWork, rootClone, null, CLONE_UPDATE);
}

// Unmounts the insertion effects that insertNewFiber mounted for the snapshot.
function unmountNewInsertionEffects(finishedWork, nearestMountedAncestor) {
  // Only a new component with an Update has such an effect.
  if (((Placement | Update) & finishedWork.subtreeFlags) !== NoFlags) {
    let child = finishedWork.child;
    while (child !== null) {
      unmountNewInsertionEffects(child, nearestMountedAncestor);
      child = child.sibling;
    }
  }
  switch (finishedWork.tag) {
    case FunctionComponent:
    case ForwardRef:
    case MemoComponent:
    case SimpleMemoComponent:
      if (finishedWork.alternate === null && finishedWork.flags & Update) {
        commitHookEffectListUnmount(
          HookInsertion | HookHasEffect,
          finishedWork,
          nearestMountedAncestor,
        );
      }
  }
}

// TODO: the exits of an inserted or reappearing tree are not measured yet.
function applyChildViewTransitions(parentFiber) {
  const deletions = parentFiber.deletions;
  if (deletions !== null) {
    for (let i = 0; i < deletions.length; i++) {
      commitEnterViewTransitions(deletions[i], true);
    }
  }

  if (hasMutations(parentFiber)) {
    let child = parentFiber.child;
    while (child !== null) {
      const current = child.alternate;
      if (current === null) {
        unmountNewInsertionEffects(child, parentFiber);
      } else {
        applyViewTransitionsOnFiber(child, current);
      }
      child = child.sibling;
    }
  } else {
    // Unchanged below, but the parent may have moved or resized it: measure old and new.
    measureNestedViewTransitions(parentFiber, true);
  }
}

function applyViewTransitionsOnFiber(finishedWork, current) {
  switch (finishedWork.tag) {
    case HostPortal:
      break;
    case OffscreenComponent: {
      const wasHidden = current.memoizedState !== null;
      if (finishedWork.memoizedState !== null) {
        if (!wasHidden) {
          commitEnterViewTransitions(current, true);
        }
      } else if (wasHidden) {
        unmountNewInsertionEffects(finishedWork, finishedWork);
      } else {
        applyChildViewTransitions(finishedWork);
      }
      break;
    }
    case ViewTransitionComponent: {
      const prevContextChanged = viewTransitionContextChanged;
      const prevCancelableChildren = pushViewTransitionCancelableScope();
      viewTransitionContextChanged = false;
      applyChildViewTransitions(finishedWork);

      if (viewTransitionContextChanged) {
        finishedWork.flags |= Update;
      }
      const inViewport = measureUpdateViewTransition(
        current,
        finishedWork,
        true,
      );
      if ((finishedWork.flags & Update) === NoFlags || !inViewport) {
        // Not updated, or outside the viewport before and after: its children may be canceled,
        // which is decided further up. They join the parent's set, or go up as they are.
        if (prevCancelableChildren !== null) {
          prevCancelableChildren.push.apply(
            prevCancelableChildren,
            viewTransitionCancelableChildren,
          );
          popViewTransitionCancelableScope(prevCancelableChildren);
        }
      } else {
        const props: ViewTransitionProps = finishedWork.memoizedProps;
        scheduleGestureTransitionEvent(finishedWork, props.onGestureUpdate);
        // The boundary updated, so its children cannot be canceled: their set is dropped.
        popViewTransitionCancelableScope(prevCancelableChildren);
      }

      viewTransitionContextChanged =
        (finishedWork.flags & AffectedParentLayout) !== NoFlags ||
        prevContextChanged;

      const state: ViewTransitionState = finishedWork.stateNode;
      state.clones = null;
      break;
    }
    default:
      applyChildViewTransitions(finishedWork);
  }
}

// Names the boundaries of the mounted ("new") tree, then removes the clone.
export function applyDepartureTransitions(
  root: FiberRoot,
  finishedWork: Fiber,
): void {
  viewTransitionContextChanged = false;
  pushViewTransitionCancelableScope();

  applyChildViewTransitions(finishedWork);

  const rootClone = root.gestureClone;
  if (rootClone !== null) {
    root.gestureClone = null;
    removeRootViewTransitionClone(root.containerInfo, rootClone);
  }

  if (!viewTransitionContextChanged) {
    // No resize got out to the root: it does not transition, and what is left to cancel is
    // canceled. The set holds three entries for each child.
    const cancelableChildren: any = viewTransitionCancelableChildren;
    if (cancelableChildren !== null) {
      for (let i = 0; i < cancelableChildren.length; i += 3) {
        cancelViewTransitionName(
          cancelableChildren[i],
          cancelableChildren[i + 1],
          cancelableChildren[i + 2],
        );
      }
    }
    // The root's name goes back onto the documentElement before it is canceled.
    restoreRootViewTransitionName(root.containerInfo);
    cancelRootViewTransitionName(root.containerInfo);
  }
  popViewTransitionCancelableScope(null);
}

function restoreChildViewTransitions(parentFiber) {
  const deletions = parentFiber.deletions;
  if (deletions !== null) {
    for (let i = 0; i < deletions.length; i++) {
      restoreEnterOrExitViewTransitions(deletions[i]);
    }
  }

  if (hasMutations(parentFiber)) {
    let child = parentFiber.child;
    while (child !== null) {
      restoreViewTransitionsOnFiber(child);
      child = child.sibling;
    }
  } else {
    restoreNestedViewTransitions(parentFiber);
  }
}

function restoreViewTransitionsOnFiber(finishedWork) {
  const current = finishedWork.alternate;
  if (current === null) {
    restoreEnterOrExitViewTransitions(finishedWork);
    return;
  }
  switch (finishedWork.tag) {
    case HostPortal:
      break;
    case OffscreenComponent:
      if (finishedWork.flags & Visibility) {
        if (finishedWork.memoizedState === null) {
          restoreEnterOrExitViewTransitions(finishedWork);
        } else if (current.memoizedState === null) {
          restoreEnterOrExitViewTransitions(current);
        }
      }
      break;
    case ViewTransitionComponent:
      restoreUpdateViewTransitionForGesture(current, finishedWork);
      restoreChildViewTransitions(finishedWork);
      break;
    default:
      restoreChildViewTransitions(finishedWork);
  }
}

// Takes the transition names off again, once the View Transition has started.
export function startGestureAnimations(
  root: FiberRoot,
  finishedWork: Fiber,
): void {
  restoreViewTransitionsOnFiber(finishedWork);
  restoreRootViewTransitionName(root.containerInfo);
}
