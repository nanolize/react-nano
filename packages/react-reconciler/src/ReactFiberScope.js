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
  ReactScopeInstance,
  ReactContext,
  ReactScopeQuery,
} from 'shared/ReactTypes';

import {
  getPublicInstance,
  getInstanceFromNode,
  getInstanceFromScope,
} from './ReactFiberConfig';
import {isFiberSuspenseAndTimedOut} from './ReactFiberTreeReflection';

import {HostComponent, ScopeComponent, ContextProvider} from './ReactWorkTags';
import {enableScopeAPI} from 'shared/ReactFeatureFlags';

const STOP = 1;
const SKIP_CHILDREN = 2;

// Depth-first over `first`, its siblings and what is below them; of a timed-out
// Suspense boundary it takes the fallback, not the hidden content. Returns true
// when a visit returned STOP.
function walk(first: Fiber | null, visit: Fiber => void | number): boolean {
  for (let node = first; node !== null; node = node.sibling) {
    const verdict = visit(node);
    if (verdict === STOP) {
      return true;
    }
    if (verdict !== SKIP_CHILDREN) {
      const child = isFiberSuspenseAndTimedOut(node)
        ? (node.child as any).sibling.child
        : node.child;
      if (walk(child, visit)) {
        return true;
      }
    }
  }
  return false;
}

function scopeChild(scope: ReactScopeInstance): void | Fiber | null {
  const fiber = getInstanceFromScope(scope);
  return fiber === null ? undefined : fiber.child;
}

function DO_NOT_USE_queryAllNodes(
  this: $FlowFixMe,
  fn: ReactScopeQuery,
): null | Array<Object> {
  const child = scopeChild(this);
  const found: Array<any> = [];
  if (enableScopeAPI && child != null) {
    walk(child, node => {
      if (node.tag === HostComponent) {
        const instance = getPublicInstance(node.stateNode);
        if (
          instance !== null &&
          fn(node.type, node.memoizedProps || {}, instance) === true
        ) {
          found.push(instance);
        }
      }
    });
  }
  return found.length > 0 ? found : null;
}

function DO_NOT_USE_queryFirstNode(
  this: $FlowFixMe,
  fn: ReactScopeQuery,
): null | Object {
  const child = scopeChild(this);
  let first = null;
  if (enableScopeAPI && child != null) {
    walk(child, node => {
      if (node.tag === HostComponent) {
        const instance = getPublicInstance(node.stateNode);
        if (
          instance !== null &&
          fn(node.type, node.memoizedProps, instance) === true
        ) {
          first = instance;
          return STOP;
        }
      }
    });
  }
  return first;
}

function containsNode(this: $FlowFixMe, node: Object): boolean {
  for (let fiber = getInstanceFromNode(node); fiber !== null; ) {
    if (fiber.tag === ScopeComponent && fiber.stateNode === this) {
      return true;
    }
    fiber = fiber.return;
  }
  return false;
}

// The values of the nearest providers of `context` below the scope.
function getChildContextValues<T>(
  this: $FlowFixMe,
  context: ReactContext<T>,
): Array<T> {
  const child = scopeChild(this);
  const values: Array<T> = [];
  if (child != null) {
    walk(child, node => {
      if (node.tag === ContextProvider && node.type === context) {
        values.push(node.memoizedProps.value);
        return SKIP_CHILDREN;
      }
    });
  }
  return values;
}

export function createScopeInstance(): ReactScopeInstance {
  return {
    DO_NOT_USE_queryAllNodes,
    DO_NOT_USE_queryFirstNode,
    containsNode,
    getChildContextValues,
  };
}
