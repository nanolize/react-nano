/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {ReactContext} from 'shared/ReactTypes';
import type {
  Fiber,
  ContextDependency,
  Dependencies,
} from './ReactInternalTypes';
import type {StackCursor} from './ReactFiberStack';
import type {Lanes} from './ReactFiberLane';

import {isPrimaryRenderer, HostTransitionContext} from './ReactFiberConfig';
import {createCursor, push, pop} from './ReactFiberStack';
import {ContextProvider, DehydratedFragment} from './ReactWorkTags';
import {NoLanes, mergeLanes} from './ReactFiberLane';
import {
  NoFlags,
  DidPropagateContext,
  NeedsPropagation,
} from './ReactFiberFlags';

import is from 'shared/objectIs';
import {getHostTransitionProvider} from './ReactFiberHostContext';
import {isFiberSuspenseAndTimedOut} from './ReactFiberTreeReflection';

const valueCursor: StackCursor<mixed> = createCursor(null);
const rendererCursorDEV: StackCursor<Object | null> = createCursor(null);
const rendererSigil = {};

let currentlyRenderingFiber: Fiber | null = null;
let lastContextDependency: ContextDependency<mixed> | null = null;
let isDisallowedContextReadInDEV: boolean = false;

// Called before React yields, so that readContext fails outside the render phase.
export function resetContextDependencies(): void {
  currentlyRenderingFiber = null;
  lastContextDependency = null;
  exitDisallowedContextReadInDEV();
}

export function enterDisallowedContextReadInDEV(): void {
  if (__DEV__) {
    isDisallowedContextReadInDEV = true;
  }
}

export function exitDisallowedContextReadInDEV(): void {
  if (__DEV__) {
    isDisallowedContextReadInDEV = false;
  }
}

// A context keeps its value, and in DEV the renderer that set it, in one pair of
// fields for the primary renderer and in another for a secondary one.
function getValueField(): string {
  return isPrimaryRenderer ? '_currentValue' : '_currentValue2';
}

function getRendererFieldDEV(): string {
  return isPrimaryRenderer ? '_currentRenderer' : '_currentRenderer2';
}

export function pushProvider<T>(
  providerFiber: Fiber,
  context: ReactContext<T>,
  nextValue: T,
): void {
  const fields: any = context;
  const valueField = getValueField();
  push(valueCursor, fields[valueField], providerFiber);
  fields[valueField] = nextValue;
  if (__DEV__) {
    const rendererField = getRendererFieldDEV();
    const renderer = fields[rendererField];
    push(rendererCursorDEV, renderer, providerFiber);
    if (renderer != null && renderer !== rendererSigil) {
      console.error(
        'Detected multiple renderers concurrently rendering the ' +
          'same context provider. This is currently unsupported.',
      );
    }
    fields[rendererField] = rendererSigil;
  }
}

export function popProvider(
  context: ReactContext<any>,
  providerFiber: Fiber,
): void {
  const fields: any = context;
  fields[getValueField()] = valueCursor.current;
  if (__DEV__) {
    fields[getRendererFieldDEV()] = rendererCursorDEV.current;
    pop(rendererCursorDEV, providerFiber);
  }
  pop(valueCursor, providerFiber);
}

// Adds the lanes to childLanes from `parent` up to propagationRoot, on both
// alternates. It never stops early: inside offscreen and fallback trees an
// ancestor's childLanes can lack what a descendant's already has.
export function scheduleContextWorkOnParentPath(
  parent: Fiber | null,
  renderLanes: Lanes,
  propagationRoot: Fiber,
) {
  let node = parent;
  while (node !== null) {
    node.childLanes = mergeLanes(node.childLanes, renderLanes);
    const alternate = node.alternate;
    if (alternate !== null) {
      alternate.childLanes = mergeLanes(alternate.childLanes, renderLanes);
    }
    if (node === propagationRoot) {
      break;
    }
    node = node.return;
  }
  if (__DEV__) {
    if (node !== propagationRoot) {
      console.error(
        'Expected to find the propagation root when scheduling context work. ' +
          'This error is likely caused by a bug in React. Please file an issue.',
      );
    }
  }
}

function scheduleContextWork(
  fiber: Fiber,
  pathStart: Fiber | null,
  renderLanes: Lanes,
  propagationRoot: Fiber,
): void {
  fiber.lanes = mergeLanes(fiber.lanes, renderLanes);
  const alternate = fiber.alternate;
  if (alternate !== null) {
    alternate.lanes = mergeLanes(alternate.lanes, renderLanes);
  }
  scheduleContextWorkOnParentPath(pathStart, renderLanes, propagationRoot);
}

export function propagateContextChange<T>(
  workInProgress: Fiber,
  context: ReactContext<T>,
  renderLanes: Lanes,
): void {
  propagateContextChanges(workInProgress, [context], renderLanes, true);
}

// Schedules work on the fibers below workInProgress that depend on one of the
// contexts. A consumer does not record that it is dirty: it compares the values
// itself when it renders. Unless forcePropagateEntireTree, the subtree of a
// matching consumer is left for the render, which visits it anyway.
function propagateContextChanges(
  workInProgress: Fiber,
  contexts: Array<any>,
  renderLanes: Lanes,
  forcePropagateEntireTree: boolean,
): void {
  let fiber = workInProgress.child;
  if (fiber !== null) {
    fiber.return = workInProgress;
  }
  while (fiber !== null) {
    let next = fiber.child;
    const dependencies = fiber.dependencies;
    if (dependencies !== null) {
      let dependency = dependencies.firstContext;
      while (dependency !== null && !contexts.includes(dependency.context)) {
        dependency = dependency.next;
      }
      if (dependency !== null) {
        scheduleContextWork(fiber, fiber.return, renderLanes, workInProgress);
        if (!forcePropagateEntireTree) {
          next = null;
        }
      }
    } else if (fiber.tag === DehydratedFragment) {
      // Whether a dehydrated boundary holds consumers is unknown, so its Suspense
      // parent is marked, and that parent's childLanes say that a context changed.
      const boundary = fiber.return;
      if (boundary === null) {
        throw new Error(
          'We just came from a parent so we must have had a parent. This is a bug in React.',
        );
      }
      scheduleContextWork(boundary, boundary, renderLanes, workInProgress);
      next = null;
    } else if (isFiberSuspenseAndTimedOut(fiber)) {
      // The primary children of a boundary that shows its fallback may have no
      // fibers (a suspended mount discards them), so the boundary itself is
      // scheduled, and the walk goes on in the fallback, which is on screen.
      scheduleContextWork(fiber, fiber.return, renderLanes, workInProgress);
      next = next !== null ? next.sibling : null;
    }

    if (next !== null) {
      next.return = fiber;
    } else {
      let node: Fiber | null = fiber;
      while (node !== null && node !== workInProgress) {
        const sibling = node.sibling;
        if (sibling !== null) {
          sibling.return = node.return;
          next = sibling;
          break;
        }
        node = node.return;
      }
    }
    fiber = next;
  }
}

export function lazilyPropagateParentContextChanges(
  current: Fiber,
  workInProgress: Fiber,
  renderLanes: Lanes,
): boolean {
  return propagateParentContextChanges(
    current,
    workInProgress,
    renderLanes,
    false,
  );
}

// A deferred tree (Suspense, Offscreen) is revisited only after this render, when
// it is no longer known which providers changed: so its whole subtree is marked.
export function propagateParentContextChangesToDeferredTree(
  current: Fiber,
  workInProgress: Fiber,
  renderLanes: Lanes,
) {
  propagateParentContextChanges(current, workInProgress, renderLanes, true);
}

function getCurrentOf(fiber: Fiber): Fiber {
  const current = fiber.alternate;
  if (current === null) {
    throw new Error('Should have a current fiber. This is a bug in React.');
  }
  return current;
}

function propagateParentContextChanges(
  current: Fiber,
  workInProgress: Fiber,
  renderLanes: Lanes,
  forcePropagateEntireTree: boolean,
): boolean {
  let contexts = null;
  // DidPropagateContext on an ancestor says that the providers above it were
  // propagated already, which holds only outside a tree whose propagation was
  // deferred (NeedsPropagation).
  let isInsideDeferredPropagation = false;
  for (
    let parent: null | Fiber = workInProgress;
    parent !== null;
    parent = parent.return
  ) {
    if (!isInsideDeferredPropagation) {
      if ((parent.flags & NeedsPropagation) !== NoFlags) {
        isInsideDeferredPropagation = true;
      } else if ((parent.flags & DidPropagateContext) !== NoFlags) {
        break;
      }
    }

    let changedContext = null;
    if (parent.tag === ContextProvider) {
      const oldProps = getCurrentOf(parent).memoizedProps;
      if (oldProps !== null && !is(parent.pendingProps.value, oldProps.value)) {
        changedContext = parent.type;
      }
    } else if (parent === getHostTransitionProvider()) {
      // The host component of a host transition (a <form> in React DOM) provides
      // the transition status, which is the state of its first hook.
      const oldStatus = getCurrentOf(parent).memoizedState.memoizedState;
      if (oldStatus !== parent.memoizedState.memoizedState) {
        changedContext = HostTransitionContext;
      }
    }
    if (changedContext !== null) {
      if (contexts === null) {
        contexts = [];
      }
      contexts.push(changedContext);
    }
  }

  if (contexts !== null) {
    propagateContextChanges(
      workInProgress,
      contexts,
      renderLanes,
      forcePropagateEntireTree,
    );
  }
  workInProgress.flags |= DidPropagateContext;
  return contexts !== null;
}

export function checkIfContextChanged(
  currentDependencies: Dependencies,
): boolean {
  for (
    let dependency = currentDependencies.firstContext;
    dependency !== null;
    dependency = dependency.next
  ) {
    const context = dependency.context;
    const value = isPrimaryRenderer
      ? context._currentValue
      : context._currentValue2;
    if (!is(value, dependency.memoizedValue)) {
      return true;
    }
  }
  return false;
}

export function prepareToReadContext(
  workInProgress: Fiber,
  renderLanes: Lanes,
): void {
  currentlyRenderingFiber = workInProgress;
  lastContextDependency = null;
  const dependencies = workInProgress.dependencies;
  if (dependencies !== null) {
    dependencies.firstContext = null;
  }
}

export function readContext<T>(context: ReactContext<T>): T {
  if (__DEV__) {
    if (isDisallowedContextReadInDEV) {
      console.error(
        'Context can only be read while React is rendering. ' +
          'In classes, you can read it in the render method or getDerivedStateFromProps. ' +
          'In function components, you can read it directly in the function body, but not ' +
          'inside Hooks like useReducer() or useMemo().',
      );
    }
  }
  return readContextForConsumer(currentlyRenderingFiber, context);
}

export function readContextDuringReconciliation<T>(
  consumer: Fiber,
  context: ReactContext<T>,
  renderLanes: Lanes,
): T {
  if (currentlyRenderingFiber === null) {
    prepareToReadContext(consumer, renderLanes);
  }
  return readContextForConsumer(consumer, context);
}

function readContextForConsumer<T>(
  consumer: Fiber | null,
  context: ReactContext<T>,
): T {
  const value = isPrimaryRenderer
    ? context._currentValue
    : context._currentValue2;
  const dependency: any = {context, memoizedValue: value, next: null};

  if (lastContextDependency !== null) {
    lastContextDependency.next = dependency;
  } else {
    if (consumer === null) {
      throw new Error(
        'Context can only be read while React is rendering. ' +
          'In classes, you can read it in the render method or getDerivedStateFromProps. ' +
          'In function components, you can read it directly in the function body, but not ' +
          'inside Hooks like useReducer() or useMemo().',
      );
    }
    const dependencies: any = {lanes: NoLanes, firstContext: dependency};
    if (__DEV__) {
      dependencies._debugThenableState = null;
    }
    consumer.dependencies = dependencies;
    consumer.flags |= NeedsPropagation;
  }
  lastContextDependency = dependency;
  return value;
}
