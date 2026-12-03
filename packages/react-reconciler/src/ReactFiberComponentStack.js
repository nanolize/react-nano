/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {enableViewTransition} from 'shared/ReactFeatureFlags';
import type {Fiber} from './ReactInternalTypes';
import type {ReactComponentInfo} from 'shared/ReactTypes';

import {
  HostComponent,
  HostHoistable,
  HostSingleton,
  LazyComponent,
  SuspenseComponent,
  SuspenseListComponent,
  FunctionComponent,
  ForwardRef,
  SimpleMemoComponent,
  ClassComponent,
  HostText,
  ViewTransitionComponent,
  ActivityComponent,
} from './ReactWorkTags';
import {
  describeBuiltInComponentFrame,
  describeFunctionComponentFrame,
  describeClassComponentFrame,
  describeDebugInfoFrame,
} from 'shared/ReactComponentStackFrame';
import {formatOwnerStack} from 'shared/ReactOwnerStackFrames';

// The name a built-in has in a stack, or null for a fiber that is described by its function.
function builtInFrameName(fiber: Fiber): null | string {
  switch (fiber.tag) {
    case HostHoistable:
    case HostSingleton:
    case HostComponent:
      return fiber.type;
    case SuspenseComponent:
      return 'Suspense';
    case SuspenseListComponent:
      return 'SuspenseList';
    case ActivityComponent:
      return 'Activity';
    case ViewTransitionComponent:
      return enableViewTransition ? 'ViewTransition' : null;
    default:
      return null;
  }
}

// `cameFrom` is the child the walk came up through, null at the fiber the stack starts at.
function frameOf(fiber: Fiber, cameFrom: null | Fiber): string {
  switch (fiber.tag) {
    case LazyComponent:
      return describeBuiltInComponentFrame('Lazy');
    case SuspenseComponent:
      return describeBuiltInComponentFrame(
        cameFrom !== null && fiber.child !== cameFrom
          ? 'Suspense Fallback'
          : 'Suspense',
      );
    case FunctionComponent:
    case SimpleMemoComponent:
      return describeFunctionComponentFrame(fiber.type);
    case ForwardRef:
      return describeFunctionComponentFrame(fiber.type.render);
    case ClassComponent:
      return describeClassComponentFrame(fiber.type);
  }
  const name = builtInFrameName(fiber);
  return name === null ? '' : describeBuiltInComponentFrame(name);
}

function describeFailure(error: any): string {
  return '\nError generating stack: ' + error.message + '\n' + error.stack;
}

export function getStackByFiberInDevAndProd(workInProgress: Fiber): string {
  try {
    let stack = '';
    let fiber: Fiber = workInProgress;
    let cameFrom: null | Fiber = null;
    do {
      stack += frameOf(fiber, cameFrom);
      if (__DEV__) {
        // Server Components that rendered this fiber, innermost first.
        const debugInfo = fiber._debugInfo;
        if (debugInfo) {
          for (let i = debugInfo.length - 1; i >= 0; i--) {
            const entry = debugInfo[i];
            if (typeof entry.name === 'string') {
              stack += describeDebugInfoFrame(
                entry.name,
                entry.env,
                entry.debugLocation,
              );
            }
          }
        }
      }
      cameFrom = fiber;
      fiber = fiber.return as any;
    } while (fiber);
    return stack;
  } catch (x) {
    return describeFailure(x);
  }
}

function nameOnlyFrame(fn: Function): string {
  const name = fn ? fn.displayName || fn.name : '';
  return name ? describeBuiltInComponentFrame(name) : '';
}

export function getOwnerStackByFiberInDev(workInProgress: Fiber): string {
  if (!__DEV__) {
    return '';
  }
  try {
    let start = workInProgress;
    if (start.tag === HostText) {
      // Text is not created by JSX and has no owner; its host parent stands in for it.
      start = start.return as any;
    }

    // A built-in has no frame of its own on the native stack, so it is named here. A component
    // is named only when it has no owner, since nothing else would say what is executing.
    let stack = '';
    const builtIn = builtInFrameName(start);
    if (builtIn !== null) {
      stack = describeBuiltInComponentFrame(builtIn);
    } else if (!start._debugOwner) {
      switch (start.tag) {
        case FunctionComponent:
        case SimpleMemoComponent:
        case ClassComponent:
          stack = nameOnlyFrame(start.type);
          break;
        case ForwardRef:
          stack = nameOnlyFrame(start.type.render);
          break;
      }
    }

    let owner: void | null | Fiber | ReactComponentInfo = start;
    while (owner) {
      let createdAt: ?Error;
      if (typeof owner.tag === 'number') {
        const fiber: Fiber = owner as any;
        owner = fiber._debugOwner;
        createdAt = fiber._debugStack;
        // The stack of an element without owner is bootstrapping code, which is left out.
        if (owner && createdAt) {
          const formatted = formatOwnerStack(createdAt);
          if (formatted !== '') {
            stack += '\n' + formatted;
          }
        }
      } else if (owner.debugStack != null) {
        createdAt = owner.debugStack;
        owner = owner.owner;
        if (owner && createdAt) {
          stack += '\n' + formatOwnerStack(createdAt);
        }
      } else {
        break;
      }
    }
    return stack;
  } catch (x) {
    return describeFailure(x);
  }
}
