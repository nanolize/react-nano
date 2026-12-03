/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';
import type {
  Container,
  Instance,
  TextInstance,
  ActivityInstance,
  SuspenseInstance,
} from './ReactFiberConfig';

import {
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostRoot,
  HostPortal,
  HostText,
  ActivityComponent,
  SuspenseComponent,
  OffscreenComponent,
  Fragment,
} from './ReactWorkTags';
import {NoFlags, Placement, Hydrating} from './ReactFiberFlags';

function throwUnmounted(): empty {
  throw new Error('Unable to find node on an unmounted component.');
}

function isInstanceOrText(fiber: Fiber): boolean {
  const tag = fiber.tag;
  return tag === HostComponent || tag === HostSingleton || tag === HostText;
}

function isInstanceOrContainer(fiber: Fiber): boolean {
  const tag = fiber.tag;
  return tag === HostComponent || tag === HostSingleton || tag === HostRoot;
}

function isHiddenOffscreen(fiber: Fiber): boolean {
  return fiber.tag === OffscreenComponent && fiber.memoizedState !== null;
}

// Null when the fiber's tree is unmounted; an ancestor when the fiber is part of
// a subtree that is not inserted yet.
export function getNearestMountedFiber(fiber: Fiber): null | Fiber {
  let nearestMounted: null | Fiber = fiber;
  let node = fiber;
  if (!fiber.alternate) {
    // Without an alternate the fiber may be new: then it, or an ancestor that is
    // new as well, is being inserted or hydrated, and the parent of that one is
    // the nearest fiber that can be mounted.
    let next: null | Fiber = fiber;
    do {
      node = next as any;
      if ((node.flags & (Placement | Hydrating)) !== NoFlags) {
        nearestMounted = node.return;
      }
      next = node.return;
    } while (next && !next.alternate);
  }
  while (node.return) {
    node = node.return;
  }
  return node.tag === HostRoot ? nearestMounted : null;
}

function getDehydratedInstance(fiber: Fiber, boundaryTag: number): any {
  if (fiber.tag !== boundaryTag) {
    return null;
  }
  let state = fiber.memoizedState;
  if (state === null && fiber.alternate !== null) {
    state = fiber.alternate.memoizedState;
  }
  return state === null ? null : state.dehydrated;
}

export function getSuspenseInstanceFromFiber(
  fiber: Fiber,
): null | SuspenseInstance {
  return getDehydratedInstance(fiber, SuspenseComponent);
}

export function getActivityInstanceFromFiber(
  fiber: Fiber,
): null | ActivityInstance {
  return getDehydratedInstance(fiber, ActivityComponent);
}

export function getContainerFromFiber(fiber: Fiber): null | Container {
  return fiber.tag === HostRoot ? fiber.stateNode.containerInfo : null;
}

function firstChildAmong(parent: Fiber, a: Fiber, b: Fiber): null | Fiber {
  for (let child = parent.child; child; child = child.sibling) {
    if (child === a || child === b) {
      return child;
    }
  }
  return null;
}

// Of the fiber and its alternate, returns the one that is in the current tree;
// null for a fiber inside a subtree that is not inserted yet; throws when unmounted.
export function findCurrentFiberUsingSlowPath(fiber: Fiber): Fiber | null {
  const alternate = fiber.alternate;
  if (!alternate) {
    const nearestMounted = getNearestMountedFiber(fiber);
    if (nearestMounted === null) {
      throwUnmounted();
    }
    return nearestMounted === fiber ? fiber : null;
  }
  // Climb both trees in parallel, a from the fiber and b from its alternate, until
  // something tells which of the two the root holds as current.
  let a: Fiber = fiber;
  let b: Fiber = alternate;
  for (let parentA = a.return; parentA !== null; parentA = a.return) {
    const parentB = parentA.alternate;
    if (parentB === null) {
      // Only the fragment between a hidden Suspense boundary and its children has
      // no alternate: step over it.
      const grandparent = parentA.return;
      if (grandparent === null) {
        break;
      }
      a = b = grandparent;
      continue;
    }

    if (parentA.child === parentB.child) {
      // Both parents share one child set, as after a bailout, so that set is the
      // current one and whichever of a and b is in it is current.
      const current = firstChildAmong(parentA, a, b);
      if (current === null || getNearestMountedFiber(parentA) !== parentA) {
        throwUnmounted();
      }
      return current === a ? fiber : alternate;
    }

    let aBelongsToParentA = true;
    if (a.return === b.return) {
      // Both point to the same parent, so look up which parent's child set holds
      // which of them.
      let found = firstChildAmong(parentA, a, b);
      if (found !== null) {
        aBelongsToParentA = found === a;
      } else {
        found = firstChildAmong(parentB, a, b);
        if (found === null) {
          throw new Error(
            'Child was not found in either parent set. This indicates a bug ' +
              'in React related to the return pointer. Please file an issue.',
          );
        }
        aBelongsToParentA = found === b;
      }
    }
    a = aBelongsToParentA ? parentA : parentB;
    b = aBelongsToParentA ? parentB : parentA;

    if (a.alternate !== b) {
      throw new Error(
        "Return fibers should always be each others' alternates. " +
          'This error is likely caused by a bug in React. Please file an issue.',
      );
    }
  }

  if (a.tag !== HostRoot) {
    throwUnmounted();
  }
  return a.stateNode.current === a ? fiber : alternate;
}

function findFirstHostFiber(node: Fiber, skipPortals: boolean): Fiber | null {
  if (node.tag === HostHoistable || isInstanceOrText(node)) {
    return node;
  }
  for (let child = node.child; child !== null; child = child.sibling) {
    if (!skipPortals || child.tag !== HostPortal) {
      const match = findFirstHostFiber(child, skipPortals);
      if (match !== null) {
        return match;
      }
    }
  }
  return null;
}

export function findCurrentHostFiber(parent: Fiber): Fiber | null {
  const currentParent = findCurrentFiberUsingSlowPath(parent);
  return currentParent && findFirstHostFiber(currentParent, false);
}

export function findCurrentHostFiberWithNoPortals(parent: Fiber): Fiber | null {
  const currentParent = findCurrentFiberUsingSlowPath(parent);
  return currentParent && findFirstHostFiber(currentParent, true);
}

export function isFiberSuspenseAndTimedOut(fiber: Fiber): boolean {
  const state = fiber.memoizedState;
  return (
    fiber.tag === SuspenseComponent &&
    state !== null &&
    state.dehydrated === null
  );
}

export function doesFiberContain(
  parentFiber: Fiber,
  childFiber: Fiber,
): boolean {
  const parentAlternate = parentFiber.alternate;
  for (let node: null | Fiber = childFiber; node !== null; node = node.return) {
    if (node === parentFiber || node === parentAlternate) {
      return true;
    }
  }
  return false;
}

// Calls fn on the host instances and texts of `child` and its siblings, in document
// order, without entering hidden Offscreen trees, and below host instances only
// when `deep`. Stops, returning true, when fn returns true.
function traverseVisibleHosts<A, B, C>(
  child: Fiber | null,
  deep: boolean,
  fn: (Fiber, A, B, C) => boolean,
  a: A,
  b: B,
  c: C,
): boolean {
  for (; child !== null; child = child.sibling) {
    const isHost = isInstanceOrText(child);
    if (isHost && fn(child, a, b, c)) {
      return true;
    }
    if (
      !isHiddenOffscreen(child) &&
      (deep || !isHost) &&
      traverseVisibleHosts(child.child, deep, fn, a, b, c)
    ) {
      return true;
    }
  }
  return false;
}

export function traverseFragmentInstancesAndTextInstances<A, B, C>(
  fragmentFiber: Fiber,
  fn: (Fiber, A, B, C) => boolean,
  a: A,
  b: B,
  c: C,
): void {
  traverseVisibleHosts(fragmentFiber.child, false, fn, a, b, c);
}

export function traverseFragmentInstancesAndTextInstancesDeeply<A, B, C>(
  fragmentFiber: Fiber,
  fn: (Fiber, A, B, C) => boolean,
  a: A,
  b: B,
  c: C,
): void {
  traverseVisibleHosts(fragmentFiber.child, true, fn, a, b, c);
}

export function getFragmentParentInstanceOrContainerFiber(
  fiber: Fiber,
): null | Fiber {
  let parent = fiber.return;
  while (parent !== null && !isInstanceOrContainer(parent)) {
    parent = parent.return;
  }
  return parent;
}

export function getFragmentRootContainerInfo(fiber: Fiber): null | Container {
  for (let parent = fiber.return; parent !== null; parent = parent.return) {
    if (parent.tag === HostRoot) {
      return parent.stateNode.containerInfo;
    }
  }
  return null;
}

function findEnclosingPortal(fiber: Fiber): null | Fiber {
  for (
    let parent = fiber.return;
    parent !== null && !isInstanceOrContainer(parent);
    parent = parent.return
  ) {
    if (parent.tag === HostPortal) {
      return parent;
    }
  }
  return null;
}

export function fiberIsPortaledIntoHost(fiber: Fiber): boolean {
  return findEnclosingPortal(fiber) !== null;
}

export function getFragmentPortalContainerInfo(fiber: Fiber): null | Container {
  const portal = findEnclosingPortal(fiber);
  return portal === null ? null : portal.stateNode.containerInfo;
}

// [previous, next]: the host instances or texts right before and right after the
// fiber among the visible children of its host parent.
export function getFragmentInstanceOrTextInstanceSiblings(
  fiber: Fiber,
): [Fiber | null, Fiber | null] {
  const result: [Fiber | null, Fiber | null] = [null, null];
  let passedSelf = false;
  function scan(child: null | Fiber): boolean {
    for (; child !== null; child = child.sibling) {
      if (child === fiber) {
        passedSelf = true;
      } else if (isInstanceOrText(child)) {
        if (passedSelf) {
          result[1] = child;
          return true;
        }
        result[0] = child;
      } else if (!isHiddenOffscreen(child) && scan(child.child)) {
        return true;
      }
    }
    return false;
  }
  const hostParent = getFragmentParentInstanceOrContainerFiber(fiber);
  if (hostParent !== null) {
    scan(hostParent.child);
  }
  return result;
}

export function getInstanceFromHostFiber<
  I: Instance | TextInstance | Container,
>(fiber: Fiber): I {
  if (isInstanceOrText(fiber)) {
    return fiber.stateNode;
  }
  if (fiber.tag === HostRoot) {
    return fiber.stateNode.containerInfo;
  }
  throw new Error('Expected to find a host node. This is a bug in React.');
}

// Results of the traversal callbacks below, which are module functions so that a
// search allocates nothing.
let foundFiber: null | Fiber = null;
let passedBoundary: boolean = false;

function takeFoundFiber(): null | Fiber {
  const found = foundFiber;
  foundFiber = null;
  passedBoundary = false;
  return found;
}

function findFirst(child: Fiber): boolean {
  foundFiber = child;
  return true;
}

function findTargetBeforeBoundary(
  child: Fiber,
  target: Fiber,
  boundary: Fiber,
): boolean {
  if (child !== boundary && child === target) {
    foundFiber = child;
  }
  return child === target || child === boundary;
}

function findTargetAfterBoundary(
  child: Fiber,
  target: Fiber,
  boundary: Fiber,
): boolean {
  if (child === boundary) {
    passedBoundary = true;
    return false;
  }
  if (child === target && passedBoundary) {
    foundFiber = child;
  }
  return child === target;
}

export function getNextSiblingInstanceOrTextInstanceFiber(
  fiber: Fiber,
): null | Fiber {
  traverseVisibleHosts(fiber.sibling, false, findFirst);
  return takeFoundFiber();
}

function getHostParent(fiber: Fiber | null): Fiber | null {
  return fiber === null
    ? null
    : getFragmentParentInstanceOrContainerFiber(fiber);
}

function searchFromCommonAncestor(
  fiber: Fiber,
  otherFiber: Fiber,
  check: (Fiber, Fiber, Fiber) => boolean,
): boolean {
  const ancestor = getLowestCommonAncestor(fiber, otherFiber, getHostParent);
  if (ancestor === null) {
    return false;
  }
  traverseVisibleHosts(ancestor, true, check, otherFiber, fiber);
  return takeFoundFiber() !== null;
}

// Whether otherFiber comes before fiber in document order.
export function isFiberPreceding(fiber: Fiber, otherFiber: Fiber): boolean {
  return searchFromCommonAncestor(fiber, otherFiber, findTargetBeforeBoundary);
}

// Whether otherFiber comes after fiber in document order.
export function isFiberFollowing(fiber: Fiber, otherFiber: Fiber): boolean {
  return searchFromCommonAncestor(fiber, otherFiber, findTargetAfterBoundary);
}

export function isFiberContainedByFragment(
  fiber: Fiber,
  fragmentFiber: Fiber,
): boolean {
  for (let node: Fiber | null = fiber; node !== null; node = node.return) {
    if (
      node.tag === Fragment &&
      (node === fragmentFiber || node.alternate === fragmentFiber)
    ) {
      return true;
    }
  }
  return false;
}

export function isFragmentContainedByFiber(
  fragmentFiber: Fiber,
  otherFiber: Fiber,
): boolean {
  const hostParent = getFragmentParentInstanceOrContainerFiber(fragmentFiber);
  for (let node: Fiber | null = fragmentFiber; node !== null; ) {
    if (
      isInstanceOrContainer(node) &&
      (node === hostParent || node.alternate === hostParent)
    ) {
      return true;
    }
    node = node.return;
  }
  return false;
}

// Null when the two are in different trees. A fiber and its alternate count as
// the same node.
export function getLowestCommonAncestor(
  instA: Fiber,
  instB: Fiber,
  getParent: (inst: Fiber | null) => Fiber | null,
): Fiber | null {
  const depthOf = (node: null | Fiber) => {
    let depth = 0;
    for (; node; node = getParent(node)) {
      depth++;
    }
    return depth;
  };
  let nodeA: null | Fiber = instA;
  let nodeB: null | Fiber = instB;
  let depthA = depthOf(nodeA);
  let depthB = depthOf(nodeB);
  for (; depthA > depthB; depthA--) {
    nodeA = getParent(nodeA);
  }
  for (; depthB > depthA; depthB--) {
    nodeB = getParent(nodeB);
  }
  for (; depthA > 0; depthA--) {
    if (nodeA === nodeB || (nodeB !== null && nodeA === nodeB.alternate)) {
      return nodeA;
    }
    nodeA = getParent(nodeA);
    nodeB = getParent(nodeB);
  }
  return null;
}
