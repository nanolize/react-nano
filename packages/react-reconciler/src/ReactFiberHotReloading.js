/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

/* eslint-disable react-internal/prod-error-codes */

import type {ReactElement} from 'shared/ReactElementType';
import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {ReactNodeList} from 'shared/ReactTypes';

import {flushSyncWork, scheduleUpdateOnFiber, flushPendingEffects} from './ReactFiberWorkLoop';
import {enqueueConcurrentRenderForLane} from './ReactFiberConcurrentUpdates';
import {updateContainerSync} from './ReactFiberReconciler';
import {emptyContextObject} from './ReactFiberLegacyContext';
import {SyncLane} from './ReactFiberLane';
import {ClassComponent, FunctionComponent, ForwardRef, MemoComponent, SimpleMemoComponent} from './ReactWorkTags';
import {REACT_FORWARD_REF_TYPE, REACT_MEMO_TYPE, REACT_LAZY_TYPE} from 'shared/ReactSymbols';

export type Family = {
  current: any,
};

export type RefreshUpdate = {
  staleFamilies: Set<Family>,
  updatedFamilies: Set<Family>,
};

type RefreshHandler = any => Family | void;

// The React Refresh runtime reaches these through the DevTools global hook.
export type SetRefreshHandler = (handler: RefreshHandler | null) => void;
export type ScheduleRefresh = (root: FiberRoot, update: RefreshUpdate) => void;
export type ScheduleRoot = (root: FiberRoot, element: ReactNodeList) => void;

// Null while hot reloading is off. Everything here is DEV-only.
let resolveFamily: RefreshHandler | null = null;
let failedBoundaries: WeakSet<Fiber> | null = null;

export const setRefreshHandler = (handler: RefreshHandler | null): void => {
  if (__DEV__) {
    resolveFamily = handler;
  }
};

export function resolveTypeForHotReloading(type: any): any {
  if (__DEV__ && resolveFamily !== null) {
    const family = resolveFamily(type);
    if (family !== undefined) {
      return family.current;
    }
  }
  return type;
}

// Called for types that are not identical: whether the fiber may still keep its state.
export function isCompatibleFamilyForHotReloading(fiber: Fiber, element: ReactElement): boolean {
  if (!__DEV__ || resolveFamily === null) {
    return false;
  }
  const nextType = element.type;
  const isFunction = typeof nextType === 'function';
  const nextKind =
    typeof nextType === 'object' && nextType !== null
      ? nextType.$$typeof
      : null;
  // A lazy type is taken to stay what it was: its inner type is not known yet.
  const isLazy = nextKind === REACT_LAZY_TYPE;
  let comparable;
  switch (fiber.tag) {
    case ClassComponent:
      comparable = isFunction;
      break;
    case FunctionComponent:
      comparable = isFunction || isLazy;
      break;
    case ForwardRef:
      comparable = isLazy || nextKind === REACT_FORWARD_REF_TYPE;
      break;
    case MemoComponent:
    case SimpleMemoComponent:
      comparable = isLazy || nextKind === REACT_MEMO_TYPE;
      break;
    default:
      return false;
  }
  if (!comparable) {
    return false;
  }
  // Wrappers are compared by their outer type, so memo() and forwardRef() results need
  // to be registered themselves.
  const prevFamily = resolveFamily(fiber.elementType);
  return prevFamily !== undefined && prevFamily === resolveFamily(nextType);
}

export function markFailedErrorBoundaryForHotReloading(fiber: Fiber) {
  if (__DEV__ && resolveFamily !== null && typeof WeakSet === 'function') {
    if (failedBoundaries === null) {
      failedBoundaries = new WeakSet();
    }
    failedBoundaries.add(fiber);
  }
}

export const scheduleRefresh: ScheduleRefresh = (
  root: FiberRoot,
  update: RefreshUpdate,
): void => {
  if (__DEV__ && resolveFamily !== null) {
    flushPendingEffects();
    refreshSiblings(root.current, update);
    flushSyncWork();
  }
};

export const scheduleRoot: ScheduleRoot = (
  root: FiberRoot,
  element: ReactNodeList,
): void => {
  // A root with a legacy subtree context is skipped: its parent component is unknown.
  if (__DEV__ && root.context === emptyContextObject) {
    updateContainerSync(element, root, null, null);
    flushSyncWork();
  }
};

function refreshSiblings(first: Fiber, update: RefreshUpdate): void {
  const {staleFamilies, updatedFamilies} = update;
  let fiber: Fiber | null = first;
  while (fiber !== null) {
    const {alternate, child, sibling, tag, type, elementType} = fiber;
    if (resolveFamily === null) {
      throw new Error('Expected resolveFamily to be set during hot reload.');
    }
    const resolve = resolveFamily;

    // `inner` is the implementation that renders; `outer` the wrapper (memo, forwardRef,
    // lazy), on whose family an edit that changes the kind of the type is recorded.
    let inner = null;
    let outer = null;
    if (tag === FunctionComponent || tag === ClassComponent) {
      inner = type;
    } else if (tag === SimpleMemoComponent) {
      inner = type;
      outer = elementType;
    } else if (tag === MemoComponent) {
      outer = elementType;
    } else if (tag === ForwardRef) {
      inner = type.render;
      outer = elementType;
    }

    let needsRender = false;
    let needsRemount = false;
    const family = inner !== null ? resolve(inner) : undefined;
    if (family !== undefined) {
      if (staleFamilies.has(family)) {
        needsRemount = true;
      } else if (updatedFamilies.has(family)) {
        if (tag === ClassComponent) {
          needsRemount = true;
        } else {
          needsRender = true;
        }
      }
    }
    if (!needsRemount && outer !== null) {
      const outerFamily = resolve(outer);
      if (outerFamily !== undefined && staleFamilies.has(outerFamily)) {
        needsRemount = true;
      } else if (
        typeof outer === 'object' &&
        outer.$$typeof === REACT_LAZY_TYPE
      ) {
        const payload = outer._payload;
        // 1 is the resolved status of a lazy payload.
        if (payload._status === 1) {
          const lazyFamily = resolve(payload._result.default);
          needsRemount =
            lazyFamily !== undefined && staleFamilies.has(lazyFamily);
        }
      }
    }
    if (
      failedBoundaries !== null &&
      (failedBoundaries.has(fiber) ||
        (alternate !== null && failedBoundaries.has(alternate)))
    ) {
      needsRemount = true;
    }

    if (needsRemount) {
      fiber._debugNeedsRemount = true;
    }
    if (needsRemount || needsRender) {
      const root = enqueueConcurrentRenderForLane(fiber, SyncLane);
      if (root !== null) {
        scheduleUpdateOnFiber(root, fiber, SyncLane);
      }
    }
    if (child !== null && !needsRemount) {
      refreshSiblings(child, update);
    }
    fiber = sibling;
  }
}
