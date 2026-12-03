/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {FragmentInstanceType} from './ReactFiberConfig';
import type {Fiber} from './ReactInternalTypes';

import {
  HostRoot,
  HostComponent,
  HostSingleton,
  HostText,
  Fragment,
} from './ReactWorkTags';
import {
  supportsSingletons,
  commitNewChildToFragmentInstance,
  deleteChildFromFragmentInstance,
} from './ReactFiberConfig';

// The instances of the Fragments that have one between `fiber` and its nearest host component,
// singleton or root, nearest first; null when there is none. Portals and hoistables do not end
// the search, though they are host parents for placement.
export function getParentFragmentInstances(
  fiber: Fiber,
): null | Array<FragmentInstanceType> {
  let found: null | Array<FragmentInstanceType> = null;
  for (let parent = fiber.return; parent !== null; parent = parent.return) {
    const tag = parent.tag;
    if (tag === Fragment && parent.stateNode !== null) {
      if (found === null) {
        found = [parent.stateNode];
      } else {
        found.push(parent.stateNode);
      }
    } else if (
      tag === HostComponent ||
      tag === HostRoot ||
      (supportsSingletons && tag === HostSingleton)
    ) {
      break;
    }
  }
  return found;
}

// Only for a host fiber that is inserted for the first time.
export function commitNewChildToFragmentInstances(
  fiber: Fiber,
  parentFragmentInstances: null | Array<FragmentInstanceType>,
): void {
  const tag = fiber.tag;
  if (
    parentFragmentInstances === null ||
    fiber.alternate !== null ||
    (tag !== HostComponent && tag !== HostSingleton && tag !== HostText)
  ) {
    return;
  }
  for (let i = 0; i < parentFragmentInstances.length; i++) {
    commitNewChildToFragmentInstance(
      fiber.stateNode,
      parentFragmentInstances[i],
    );
  }
}

export function commitFragmentInstanceInsertionEffects(fiber: Fiber): void {
  const instances = getParentFragmentInstances(fiber);
  if (instances !== null) {
    for (let i = 0; i < instances.length; i++) {
      commitNewChildToFragmentInstance(fiber.stateNode, instances[i]);
    }
  }
}

export function commitFragmentInstanceDeletionEffects(fiber: Fiber): void {
  const instances = getParentFragmentInstances(fiber);
  if (instances !== null) {
    for (let i = 0; i < instances.length; i++) {
      deleteChildFromFragmentInstance(fiber.stateNode, instances[i]);
    }
  }
}
