/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from 'react-reconciler/src/ReactInternalTypes';
import type {Instance} from './ReactFiberConfig';

import {
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
} from 'react-reconciler/src/ReactWorkTags';
import getComponentNameFromType from 'shared/getComponentNameFromType';
import {
  findFiberRoot,
  getBoundingRect,
  getInstanceFromNode,
  getTextContent,
  isHiddenSubtree,
  matchAccessibilityRole,
  setFocusIfFocusable,
  setupIntersectionObserver,
  supportsTestSelectors,
} from './ReactFiberConfig';

type Type = symbol | number;

const hasSymbolFor = typeof Symbol === 'function' && Symbol.for;
const selectorType = (name: string, fallback: number): Type =>
  hasSymbolFor ? Symbol.for('selector.' + name) : fallback;

const COMPONENT_TYPE = selectorType('component', 0);
const HAS_PSEUDO_CLASS_TYPE = selectorType('has_pseudo_class', 1);
const ROLE_TYPE = selectorType('role', 2);
const TEST_NAME_TYPE = selectorType('test_id', 3);
const TEXT_TYPE = selectorType('text', 4);

type ComponentSelector = {$$typeof: Type, value: component()};
type HasPseudoClassSelector = {$$typeof: Type, value: Array<Selector>};
type StringSelector = {$$typeof: Type, value: string};
type RoleSelector = StringSelector;
type TextSelector = StringSelector;
type TestNameSelector = StringSelector;

type Selector =
  | ComponentSelector
  | HasPseudoClassSelector
  | RoleSelector
  | TextSelector
  | TestNameSelector;

export type BoundingRect = {
  x: number,
  y: number,
  width: number,
  height: number,
};

export type IntersectionObserverOptions = Object;

export type ObserveVisibleRectsCallback = (
  intersections: Array<{ratio: number, rect: BoundingRect}>,
) => void;

export function createComponentSelector(
  component: component(),
): ComponentSelector {
  return {$$typeof: COMPONENT_TYPE, value: component};
}

export function createHasPseudoClassSelector(
  selectors: Array<Selector>,
): HasPseudoClassSelector {
  return {$$typeof: HAS_PSEUDO_CLASS_TYPE, value: selectors};
}

export function createRoleSelector(role: string): RoleSelector {
  return {$$typeof: ROLE_TYPE, value: role};
}

export function createTextSelector(text: string): TextSelector {
  return {$$typeof: TEXT_TYPE, value: text};
}

export function createTestNameSelector(id: string): TestNameSelector {
  return {$$typeof: TEST_NAME_TYPE, value: id};
}

function assertSupported() {
  if (!supportsTestSelectors) {
    throw new Error('Test selector API is not supported by this renderer.');
  }
}

// The fiber to search from: the root fiber of a container, or the fiber of a host node that
// has a data-testname.
function findFiberRootForHostRoot(hostRoot: Instance): Fiber {
  const fiber = getInstanceFromNode(hostRoot as any);
  if (fiber != null) {
    if (typeof fiber.memoizedProps['data-testname'] !== 'string') {
      throw new Error(
        'Invalid host root specified. Should be either a React container or a node with a testname attribute.',
      );
    }
    return fiber as any;
  }
  const fiberRoot = findFiberRoot(hostRoot);
  if (fiberRoot === null) {
    throw new Error(
      'Could not find React container within specified host subtree.',
    );
  }
  return (fiberRoot as any).stateNode.current;
}

const isHostElement = (fiber: Fiber): boolean =>
  fiber.tag === HostComponent ||
  fiber.tag === HostHoistable ||
  fiber.tag === HostSingleton;

function pushChildren(queue: Array<any>, fiber: Fiber, extra?: number): void {
  for (let child = fiber.child; child !== null; child = child.sibling) {
    if (extra === undefined) {
      queue.push(child);
    } else {
      queue.push(child, extra);
    }
  }
}

function matchSelector(fiber: Fiber, selector: Selector): boolean {
  const type = selector.$$typeof;
  const value: any = selector.value;
  switch (type) {
    case COMPONENT_TYPE:
      return fiber.type === value;
    case HAS_PSEUDO_CLASS_TYPE:
      return findPaths(fiber, value, true).length > 0;
    case ROLE_TYPE:
      return (
        isHostElement(fiber) && !!matchAccessibilityRole(fiber.stateNode, value)
      );
    case TEXT_TYPE: {
      if (isHostElement(fiber) || fiber.tag === HostText) {
        const text = getTextContent(fiber);
        return text !== null && text.indexOf(value) >= 0;
      }
      return false;
    }
    case TEST_NAME_TYPE: {
      if (isHostElement(fiber)) {
        const testName = fiber.memoizedProps['data-testname'];
        return (
          typeof testName === 'string' &&
          testName.toLowerCase() === value.toLowerCase()
        );
      }
      return false;
    }
    default:
      throw new Error('Invalid selector type specified.');
  }
}

function selectorToString(selector: Selector): string | null {
  const type = selector.$$typeof;
  const value: any = selector.value;
  switch (type) {
    case COMPONENT_TYPE:
      return `<${getComponentNameFromType(value) || 'Unknown'}>`;
    case HAS_PSEUDO_CLASS_TYPE:
      // Describes the selector itself and not its value, as the original does, so this
      // never returns: it overflows the stack.
      return `:has(${selectorToString(selector) || ''})`;
    case ROLE_TYPE:
      return `[role="${value}"]`;
    case TEXT_TYPE:
      return `"${value}"`;
    case TEST_NAME_TYPE:
      return `[data-testname="${value}"]`;
    default:
      throw new Error('Invalid selector type specified.');
  }
}

// The topmost fibers at or below root, in breadth-first order, at which a chain of fibers
// from root down has matched all selectors in order (one fiber may match several in a row).
// Hidden host subtrees are left out. With firstOnly, stops at the first one.
function findPaths(
  root: Fiber,
  selectors: Array<Selector>,
  firstOnly?: boolean,
): Array<Fiber> {
  const found: Array<Fiber> = [];
  // Pairs of a fiber and the number of selectors matched above it.
  const queue: Array<any> = [root, 0];
  for (let i = 0; i < queue.length; i += 2) {
    const fiber: Fiber = queue[i];
    let matched: number = queue[i + 1];
    if (isHostElement(fiber) && isHiddenSubtree(fiber)) {
      continue;
    }
    while (
      selectors[matched] != null &&
      matchSelector(fiber, selectors[matched])
    ) {
      matched++;
    }
    if (matched !== selectors.length) {
      pushChildren(queue, fiber, matched);
    } else if (firstOnly) {
      return [fiber];
    } else {
      found.push(fiber);
    }
  }
  return found;
}

export function findAllNodes(
  hostRoot: Instance,
  selectors: Array<Selector>,
): Array<Instance> {
  assertSupported();
  const queue = findPaths(findFiberRootForHostRoot(hostRoot), selectors);
  const instances: Array<Instance> = [];
  for (let i = 0; i < queue.length; i++) {
    const fiber = queue[i];
    if (!isHostElement(fiber)) {
      pushChildren(queue, fiber);
    } else if (!isHiddenSubtree(fiber)) {
      instances.push(fiber.stateNode);
    }
  }
  return instances;
}

export function getFindAllNodesFailureDescription(
  hostRoot: Instance,
  selectors: Array<Selector>,
): string | null {
  assertSupported();
  const root = findFiberRootForHostRoot(hostRoot);

  let maxMatched: number = 0;
  const matchedNames = [];
  // Unlike findPaths, a fiber here matches at most one selector.
  const queue: Array<any> = [root, 0];
  for (let i = 0; i < queue.length; i += 2) {
    const fiber: Fiber = queue[i];
    let matched: number = queue[i + 1];
    const selector = selectors[matched];
    if (isHostElement(fiber) && isHiddenSubtree(fiber)) {
      continue;
    }
    if (matchSelector(fiber, selector)) {
      matchedNames.push(selectorToString(selector));
      matched++;
      if (matched > maxMatched) {
        maxMatched = matched;
      }
    }
    if (matched < selectors.length) {
      pushChildren(queue, fiber, matched);
    }
  }

  if (maxMatched >= selectors.length) {
    return null;
  }
  const unmatchedNames = selectors.slice(maxMatched).map(selectorToString);
  return (
    'findAllNodes was able to match part of the selector:\n' +
    `  ${matchedNames.join(' > ')}\n\n` +
    'No matching component was found for:\n' +
    `  ${unmatchedNames.join(' > ')}`
  );
}

// Whether both rects have the same extent on the cross axis and touch or overlap along the
// main axis (`pos` with its `size`). If so, `other` is grown along it to take in `target`.
function mergeAligned(
  target: any,
  other: any,
  pos: 'x' | 'y',
  size: 'width' | 'height',
  crossPos: 'x' | 'y',
  crossSize: 'width' | 'height',
): boolean {
  const targetStart = target[pos];
  const targetEnd = targetStart + target[size];
  const otherStart = other[pos];
  const otherEnd = otherStart + other[size];
  if (
    target[crossPos] !== other[crossPos] ||
    target[crossSize] !== other[crossSize] ||
    otherEnd < targetStart ||
    otherStart > targetEnd
  ) {
    return false;
  }
  if (otherStart > targetStart) {
    other[size] += otherStart - targetStart;
    other[pos] = targetStart;
  }
  if (otherEnd < targetEnd) {
    other[size] = targetEnd - otherStart;
  }
  return true;
}

export function findBoundingRects(
  hostRoot: Instance,
  selectors: Array<Selector>,
): Array<BoundingRect> {
  assertSupported();
  const rects: Array<BoundingRect> = findAllNodes(hostRoot, selectors).map(
    instance => getBoundingRect(instance),
  );

  // From the last rect back, drop each one that an earlier rect contains or can be grown
  // to cover.
  for (let i = rects.length - 1; i > 0; i--) {
    const target = rects[i];
    for (let j = i - 1; j >= 0; j--) {
      const other = rects[j];
      const isContained =
        target.x >= other.x &&
        target.y >= other.y &&
        target.x + target.width <= other.x + other.width &&
        target.y + target.height <= other.y + other.height;
      if (
        isContained ||
        mergeAligned(target, other, 'y', 'height', 'x', 'width') ||
        mergeAligned(target, other, 'x', 'width', 'y', 'height')
      ) {
        rects.splice(i, 1);
        break;
      }
    }
  }
  return rects;
}

export function focusWithin(
  hostRoot: Instance,
  selectors: Array<Selector>,
): boolean {
  assertSupported();
  const queue = findPaths(findFiberRootForHostRoot(hostRoot), selectors);
  for (let i = 0; i < queue.length; i++) {
    const fiber = queue[i];
    if (isHiddenSubtree(fiber)) {
      continue;
    }
    if (isHostElement(fiber) && setFocusIfFocusable(fiber.stateNode)) {
      return true;
    }
    pushChildren(queue, fiber);
  }
  return false;
}

const commitHooks: Array<Function> = [];

export function onCommitRoot(): void {
  if (supportsTestSelectors) {
    commitHooks.forEach(commitHook => commitHook());
  }
}

// Observes the nodes that match now, and after every commit the ones that match then.
export function observeVisibleRects(
  hostRoot: Instance,
  selectors: Array<Selector>,
  callback: (intersections: Array<{ratio: number, rect: BoundingRect}>) => void,
  options?: IntersectionObserverOptions,
): {disconnect: () => void} {
  assertSupported();
  const initialNodes = findAllNodes(hostRoot, selectors);
  const {disconnect, observe, unobserve} = setupIntersectionObserver(
    initialNodes,
    callback,
    options,
  );

  // Always compares with the nodes that matched at first, not at the commit before.
  const commitHook = () => {
    const nextNodes = findAllNodes(hostRoot, selectors);
    initialNodes.forEach(node => {
      if (nextNodes.indexOf(node) < 0) {
        unobserve(node);
      }
    });
    nextNodes.forEach(node => {
      if (initialNodes.indexOf(node) < 0) {
        observe(node);
      }
    });
  };
  commitHooks.push(commitHook);

  return {
    disconnect: () => {
      const index = commitHooks.indexOf(commitHook);
      if (index >= 0) {
        commitHooks.splice(index, 1);
      }
      disconnect();
    },
  };
}
