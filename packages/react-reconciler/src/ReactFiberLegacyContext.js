/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';
import type {StackCursor} from './ReactFiberStack';

import {disableLegacyContext} from 'shared/ReactFeatureFlags';
import {ClassComponent, HostRoot} from './ReactWorkTags';
import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';

import {createCursor, push, pop} from './ReactFiberStack';

const warnedAboutMissingGetChildContext: {[string]: boolean} = {};

export const emptyContextObject: {} = {};
if (__DEV__) {
  Object.freeze(emptyContextObject);
}

const contextCursor: StackCursor<Object> = createCursor(emptyContextObject);
const didChangeCursor: StackCursor<boolean> = createCursor(false);
// The context below the provider pushed last: what that provider itself reads and merges into.
let parentContext: Object = emptyContextObject;

export function getUnmaskedContext(
  workInProgress: Fiber,
  Component: Function,
  didPushOwnContextIfProvider: boolean,
): Object {
  if (disableLegacyContext) {
    return emptyContextObject;
  }
  return didPushOwnContextIfProvider && isContextProvider(Component)
    ? parentContext
    : contextCursor.current;
}

export function cacheContext(
  workInProgress: Fiber,
  unmaskedContext: Object,
  maskedContext: Object,
): void {
  if (!disableLegacyContext) {
    const instance = workInProgress.stateNode;
    instance.__reactInternalMemoizedUnmaskedChildContext = unmaskedContext;
    instance.__reactInternalMemoizedMaskedChildContext = maskedContext;
  }
}

export function getMaskedContext(workInProgress: Fiber, unmaskedContext: Object): Object {
  if (disableLegacyContext) {
    return emptyContextObject;
  }
  const contextTypes = workInProgress.type.contextTypes;
  if (!contextTypes) {
    return emptyContextObject;
  }
  // The same masked object for the same unmasked one, or componentWillReceiveProps fires
  // for nothing.
  const instance = workInProgress.stateNode;
  if (
    instance &&
    instance.__reactInternalMemoizedUnmaskedChildContext === unmaskedContext
  ) {
    return instance.__reactInternalMemoizedMaskedChildContext;
  }
  const context: {[string]: any} = {};
  for (const key in contextTypes) {
    context[key] = unmaskedContext[key];
  }
  if (instance) {
    cacheContext(workInProgress, unmaskedContext, context);
  }
  return context;
}

export function hasContextChanged(): boolean {
  return !disableLegacyContext && didChangeCursor.current;
}

export function isContextProvider(type: Function): boolean {
  return !disableLegacyContext && type.childContextTypes != null;
}

export function popContext(fiber: Fiber): void {
  if (!disableLegacyContext) {
    pop(didChangeCursor, fiber);
    pop(contextCursor, fiber);
  }
}

export {popContext as popTopLevelContextObject};

export function pushTopLevelContextObject(fiber: Fiber, context: Object, didChange: boolean): void {
  if (disableLegacyContext) {
    return;
  }
  if (contextCursor.current !== emptyContextObject) {
    throw new Error(
      'Unexpected context found on stack. ' +
        'This error is likely caused by a bug in React. Please file an issue.',
    );
  }
  push(contextCursor, context, fiber);
  push(didChangeCursor, didChange, fiber);
}

export function processChildContext(fiber: Fiber, type: any, parent: Object): Object {
  if (disableLegacyContext) {
    return parent;
  }
  const instance = fiber.stateNode;
  if (typeof instance.getChildContext !== 'function') {
    if (__DEV__) {
      const name = getComponentNameFromFiber(fiber) || 'Unknown';
      if (!warnedAboutMissingGetChildContext[name]) {
        warnedAboutMissingGetChildContext[name] = true;
        console.error(
          '%s.childContextTypes is specified but there is no getChildContext() method ' +
            'on the instance. You can either define getChildContext() on %s or remove ' +
            'childContextTypes from it.',
          name,
          name,
        );
      }
    }
    return parent;
  }
  const childContext = instance.getChildContext();
  for (const key in childContext) {
    if (!(key in type.childContextTypes)) {
      throw new Error(
        `${
          getComponentNameFromFiber(fiber) || 'Unknown'
        }.getChildContext(): key "${key}" is not defined in childContextTypes.`,
      );
    }
  }
  return {...parent, ...childContext};
}

export function pushContextProvider(workInProgress: Fiber): boolean {
  if (disableLegacyContext) {
    return false;
  }
  // Pushed before the instance exists, to keep the stack balanced: invalidateContextProvider
  // replaces the entry once the merged context is known.
  const instance = workInProgress.stateNode;
  parentContext = contextCursor.current;
  push(
    contextCursor,
    (instance && instance.__reactInternalMemoizedMergedChildContext) ||
      emptyContextObject,
    workInProgress,
  );
  push(didChangeCursor, didChangeCursor.current, workInProgress);
  return true;
}

export function invalidateContextProvider(
  workInProgress: Fiber,
  type: any,
  didChange: boolean,
): void {
  if (disableLegacyContext) {
    return;
  }
  const instance = workInProgress.stateNode;
  if (!instance) {
    throw new Error(
      'Expected to have an instance by this point. ' +
        'This error is likely caused by a bug in React. Please file an issue.',
    );
  }
  if (didChange) {
    // May throw: nothing is popped before it.
    const merged = processChildContext(workInProgress, type, parentContext);
    instance.__reactInternalMemoizedMergedChildContext = merged;
    pop(didChangeCursor, workInProgress);
    pop(contextCursor, workInProgress);
    push(contextCursor, merged, workInProgress);
  } else {
    pop(didChangeCursor, workInProgress);
  }
  push(didChangeCursor, didChange, workInProgress);
}

export function findCurrentUnmaskedContext(fiber: Fiber): Object {
  if (disableLegacyContext) {
    return emptyContextObject;
  }
  for (let node: Fiber | null = fiber; node !== null; node = node.return) {
    if (node.tag === HostRoot) {
      return node.stateNode.context;
    }
    if (node.tag === ClassComponent && isContextProvider(node.type)) {
      return node.stateNode.__reactInternalMemoizedMergedChildContext;
    }
  }
  throw new Error(
    'Found unexpected detached subtree parent. ' +
      'This error is likely caused by a bug in React. Please file an issue.',
  );
}
