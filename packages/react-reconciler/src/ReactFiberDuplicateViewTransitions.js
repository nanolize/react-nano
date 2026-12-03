/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';
import type {ViewTransitionProps} from 'shared/ReactTypes';
import {runWithFiberInDEV} from './ReactCurrentFiber';

// DEV only. One map for all documents, so equal names in two documents warn as well.
const mountedByName: Map<string, Fiber> = __DEV__ ? new Map() : (null as any);
const warnedNames: Set<string> = __DEV__ ? new Set() : (null as any);

function explicitName(fiber: Fiber): ?string {
  const name = (fiber.memoizedProps as ViewTransitionProps).name;
  return name != null && name !== 'auto' ? name : null;
}

function isSameBoundary(mounted: Fiber, fiber: Fiber): boolean {
  return mounted === fiber || mounted === fiber.alternate;
}

export function trackNamedViewTransition(fiber: Fiber): void {
  if (__DEV__) {
    const name = explicitName(fiber);
    if (name == null) {
      return;
    }
    const mounted = mountedByName.get(name);
    if (mounted === undefined) {
      mountedByName.set(name, fiber);
    } else if (!isSameBoundary(mounted, fiber) && !warnedNames.has(name)) {
      warnedNames.add(name);
      const quoted = JSON.stringify(name);
      runWithFiberInDEV(fiber, () => {
        console.error(
          'There are two <ViewTransition name=%s> components with the same name mounted ' +
            'at the same time. This is not supported and will cause View Transitions ' +
            'to error. Try to use a more unique name e.g. by using a namespace prefix ' +
            'and adding the id of an item to the name.',
          quoted,
        );
      });
      runWithFiberInDEV(mounted, () => {
        console.error(
          'The existing <ViewTransition name=%s> duplicate has this stack trace.',
          quoted,
        );
      });
    }
  }
}

export function untrackNamedViewTransition(fiber: Fiber): void {
  if (__DEV__) {
    const name = explicitName(fiber);
    if (name != null) {
      const mounted = mountedByName.get(name);
      if (mounted !== undefined && isSameBoundary(mounted, fiber)) {
        mountedByName.delete(name);
      }
    }
  }
}
