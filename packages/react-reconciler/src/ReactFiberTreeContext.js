/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from 'react-reconciler/src/ReactInternalTypes';

import {getIsHydrating} from './ReactFiberHydrationContext';
import {clz32} from './clz32';
import {Forked} from './ReactFiberFlags';

// A tree id (the base of useId during hydration) is a bit sequence that encodes a
// fiber's position: each level that forks into several children, or that
// materializes an id, prepends the 1-based slot of the child, in as many bits as
// the level's child count needs. `id` holds the sequence below a leading 1 bit that
// marks its length. Bits that do not fit into 31 are moved, five at a time, into
// `overflow` as base 32 digits; the id as text is id in base 32 followed by overflow.
export type TreeContext = {
  id: number,
  overflow: string,
};

// Saved (count, provider) pairs and (id, overflow, provider) triples. A fiber can
// be on either stack more than once.
const forkStack: Array<any> = [];
const idStack: Array<any> = [];
let forkProvider: Fiber | null = null;
let forkCount: number = 0;
let idProvider: Fiber | null = null;
let currentId: number = 1;
let currentOverflow: string = '';

function warnIfNotHydrating() {
  if (__DEV__) {
    if (!getIsHydrating()) {
      console.error(
        'Expected to be hydrating. This is a bug in React. Please file ' +
          'an issue.',
      );
    }
  }
}

function bitLength(n: number): number {
  return 32 - clz32(n);
}

export function isForkedChild(workInProgress: Fiber): boolean {
  warnIfNotHydrating();
  return (workInProgress.flags & Forked) !== 0;
}

export function getForksAtLevel(workInProgress: Fiber): number {
  warnIfNotHydrating();
  return forkCount;
}

export function getTreeId(): string {
  const sequence = currentId & ~(1 << (bitLength(currentId) - 1));
  return sequence.toString(32) + currentOverflow;
}

// Called by the parent right after it reconciled a set of children, the only
// moment their number is known; the ids are pushed when each child begins.
export function pushTreeFork(
  workInProgress: Fiber,
  totalChildren: number,
): void {
  warnIfNotHydrating();
  forkStack.push(forkCount, forkProvider);
  forkProvider = workInProgress;
  forkCount = totalChildren;
}

function saveId(provider: Fiber): void {
  idStack.push(currentId, currentOverflow, idProvider);
  idProvider = provider;
}

export function pushTreeId(
  workInProgress: Fiber,
  totalChildren: number,
  index: number,
) {
  warnIfNotHydrating();
  saveId(workInProgress);

  let length = bitLength(currentId) - 1;
  let sequence = currentId & ~(1 << length);
  const slotBits = bitLength(totalChildren);
  if (slotBits + length > 30) {
    // Move the whole base 32 digits of the sequence to the overflow string. Every
    // five bits make one digit, so leading zero digits have to be kept.
    const movedBits = length - (length % 5);
    currentOverflow =
      (sequence & ((1 << movedBits) - 1))
        .toString(32)
        .padStart(movedBits / 5, '0') + currentOverflow;
    sequence >>= movedBits;
    length -= movedBits;
  }
  currentId = (1 << (slotBits + length)) | ((index + 1) << length) | sequence;
}

// A component that materializes an id is a level of its own, with one slot, so
// that its children's ids differ from its own.
export function pushMaterializedTreeId(workInProgress: Fiber) {
  warnIfNotHydrating();
  if (workInProgress.return !== null) {
    pushTreeFork(workInProgress, 1);
    pushTreeId(workInProgress, 1, 0);
  }
}

export function popTreeContext(workInProgress: Fiber) {
  while (workInProgress === forkProvider) {
    forkProvider = forkStack.pop();
    forkCount = forkStack.pop();
  }
  while (workInProgress === idProvider) {
    idProvider = idStack.pop();
    currentOverflow = idStack.pop();
    currentId = idStack.pop();
  }
}

export function getSuspendedTreeContext(): TreeContext | null {
  warnIfNotHydrating();
  return idProvider === null
    ? null
    : {id: currentId, overflow: currentOverflow};
}

export function restoreSuspendedTreeContext(
  workInProgress: Fiber,
  suspendedContext: TreeContext,
) {
  warnIfNotHydrating();
  saveId(workInProgress);
  currentId = suspendedContext.id;
  currentOverflow = suspendedContext.overflow;
}
