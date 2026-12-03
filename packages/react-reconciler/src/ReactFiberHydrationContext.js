/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

/* eslint-disable react-internal/prod-error-codes */

import type {Fiber} from './ReactInternalTypes';
import type {HydratableInstance, ActivityInstance, SuspenseInstance, HostContext} from './ReactFiberConfig';
import type {TreeContext} from './ReactFiberTreeContext';
import type {CapturedValue} from './ReactCapturedValue';
import type {HydrationDiffNode} from './ReactFiberHydrationDiffs';

import {HostComponent, HostSingleton, HostRoot, SuspenseComponent, ActivityComponent} from './ReactWorkTags';

import {createCapturedValueAtFiber} from './ReactCapturedValue';

import {createFiberFromDehydratedFragment} from './ReactFiber';
import {shouldSetTextContent, supportsHydration, supportsSingletons, getNextHydratableSibling, getNextHydratableSiblingAfterSingleton, getFirstHydratableChild, getFirstHydratableChildWithinContainer, getFirstHydratableChildWithinActivityInstance, getFirstHydratableChildWithinSuspenseInstance, getFirstHydratableChildWithinSingleton, hydrateInstance, diffHydratedPropsForDevWarnings, describeHydratableInstanceForDevWarnings, hydrateTextInstance, diffHydratedTextForDevWarnings, hydrateActivityInstance, hydrateSuspenseInstance, getNextHydratableInstanceAfterActivityInstance, getNextHydratableInstanceAfterSuspenseInstance, shouldDeleteUnhydratedTailInstances, resolveSingletonInstance, canHydrateInstance, canHydrateTextInstance, canHydrateActivityInstance, canHydrateSuspenseInstance, canHydrateFormStateMarker, isFormStateMarkerMatching, validateHydratableInstance, validateHydratableTextInstance} from './ReactFiberConfig';
import {OffscreenLane} from './ReactFiberLane';
import {getSuspendedTreeContext, restoreSuspendedTreeContext} from './ReactFiberTreeContext';
import {queueRecoverableErrors} from './ReactFiberWorkLoop';
import {getRootHostContainer, getHostContext} from './ReactFiberHostContext';
import {describeDiff} from './ReactFiberHydrationDiffs';
import {runWithFiberInDEV} from './ReactCurrentFiber';

// The deepest fiber on the stack that hydrated or was inserted, and the server node
// that the next host fiber below it may claim.
let hydrationParentFiber: null | Fiber = null;
let nextHydratableInstance: null | HydratableInstance = null;
let isHydrating: boolean = false;

// After a suspension or an error, mismatches are expected and not reported.
let didSuspendOrErrorDEV: boolean = false;

// Differences found and not reported yet.
let hydrationDiffRootDEV: null | HydrationDiffNode = null;

// Errors thrown while hydrating the current boundary.
let hydrationErrors: Array<CapturedValue<mixed>> | null = null;

// Whether the claimable nodes are children of the root container or of a singleton.
let rootOrSingletonContext = false;

const mismatchCauses =
  ' This can happen if a SSR-ed Client Component used:\n' +
  '\n' +
  "- A server/client branch `if (typeof window !== 'undefined')`.\n" +
  "- Variable input such as `Date.now()` or `Math.random()` which changes each time it's called.\n" +
  "- Date formatting in a user's locale which doesn't match the server.\n" +
  '- External changing data without sending a snapshot of it along with the HTML.\n' +
  '- Invalid HTML tag nesting.\n' +
  '\n' +
  'It can also happen if the client has a browser extension installed which messes with the HTML before React loaded.\n' +
  '\n';
const mismatchLink = 'https://react.dev/link/hydration-mismatch';
const reactBug =
  'This error is likely caused by a bug in React. Please file an issue.';

// The diff node of `fiber`, created with its ancestors up to the root where missing.
function buildHydrationDiffNode(fiber: Fiber, distanceFromLeaf: number): HydrationDiffNode {
  const siblings =
    fiber.return === null
      ? null
      : buildHydrationDiffNode(fiber.return, distanceFromLeaf + 1).children;
  // Rendering is depth first, so a fiber that has its node already was the last one added.
  const existing =
    siblings === null
      ? hydrationDiffRootDEV
      : siblings.length > 0
        ? siblings[siblings.length - 1]
        : null;
  if (existing !== null && existing.fiber === fiber) {
    if (existing.distanceFromLeaf > distanceFromLeaf) {
      existing.distanceFromLeaf = distanceFromLeaf;
    }
    return existing;
  }
  if (siblings === null && existing !== null) {
    throw new Error(
      'Saw multiple hydration diff roots in a pass. This is a bug in React.',
    );
  }
  const node: HydrationDiffNode = {
    fiber,
    children: [],
    serverProps: undefined,
    serverTail: [],
    distanceFromLeaf,
  };
  if (siblings === null) {
    hydrationDiffRootDEV = node;
  } else {
    siblings.push(node);
  }
  return node;
}

function recordServerProps(fiber: Fiber, serverProps: any) {
  if (serverProps !== null) {
    buildHydrationDiffNode(fiber, 0).serverProps = serverProps;
  }
}

export function warnIfHydrating() {
  if (__DEV__ && isHydrating) {
    console.error(
      'We should not be hydrating here. This is a bug in React. Please file a bug.',
    );
  }
}

export function markDidThrowWhileHydratingDEV() {
  if (__DEV__) {
    didSuspendOrErrorDEV = true;
  }
}

function startHydrating(
  fiber: Fiber,
  firstInstance: null | HydratableInstance,
  isRoot: boolean,
  treeContext: TreeContext | null,
): boolean {
  nextHydratableInstance = firstInstance;
  hydrationParentFiber = fiber;
  isHydrating = true;
  hydrationErrors = null;
  didSuspendOrErrorDEV = false;
  hydrationDiffRootDEV = null;
  rootOrSingletonContext = isRoot;
  if (treeContext !== null) {
    restoreSuspendedTreeContext(fiber, treeContext);
  }
  return true;
}

export function enterHydrationState(fiber: Fiber): boolean {
  return (
    supportsHydration &&
    startHydrating(
      fiber,
      getFirstHydratableChildWithinContainer(fiber.stateNode.containerInfo),
      true,
      null,
    )
  );
}

export function reenterHydrationStateFromDehydratedActivityInstance(
  fiber: Fiber,
  activityInstance: ActivityInstance,
  treeContext: TreeContext | null,
): boolean {
  return (
    supportsHydration &&
    startHydrating(
      fiber,
      getFirstHydratableChildWithinActivityInstance(activityInstance),
      false,
      treeContext,
    )
  );
}

export function reenterHydrationStateFromDehydratedSuspenseInstance(
  fiber: Fiber,
  suspenseInstance: SuspenseInstance,
  treeContext: TreeContext | null,
): boolean {
  return (
    supportsHydration &&
    startHydrating(
      fiber,
      getFirstHydratableChildWithinSuspenseInstance(suspenseInstance),
      false,
      treeContext,
    )
  );
}

// Records that no server node matched `fiber`, and the node that was turned down.
function warnNonHydratedInstance(fiber: Fiber, rejectedCandidate: null | HydratableInstance) {
  // Next to something that suspended, a mismatch is likely due to the missing data.
  if (__DEV__ && !didSuspendOrErrorDEV) {
    const diffNode = buildHydrationDiffNode(fiber, 0);
    diffNode.serverProps = null;
    if (rejectedCandidate !== null) {
      diffNode.serverTail.push(
        describeHydratableInstanceForDevWarnings(rejectedCandidate),
      );
    }
  }
}

export const HydrationMismatchException: mixed = new Error(
  'Hydration Mismatch Exception: This is not a real error, and should not leak into ' +
    "userspace. If you're seeing this, it's likely a bug in React.",
);

// Queues the error that is reported and throws HydrationMismatchException.
function throwOnHydrationMismatch(fiber: Fiber, fromText: boolean = false) {
  let diff = '';
  const diffRoot = hydrationDiffRootDEV;
  if (__DEV__ && diffRoot !== null) {
    // This error takes the diff: later ones collect their own.
    hydrationDiffRootDEV = null;
    diff = describeDiff(diffRoot);
  }
  const error = new Error(
    `Hydration failed because the server rendered ${fromText ? 'text' : 'HTML'} didn't match the client. As a result this tree will be regenerated on the client.` +
      mismatchCauses +
      mismatchLink +
      diff,
  );
  queueHydrationError(createCapturedValueAtFiber(error, fiber));
  throw HydrationMismatchException;
}

export function claimHydratableSingleton(fiber: Fiber): void {
  if (!supportsSingletons || !isHydrating) {
    return;
  }
  const container = getRootHostContainer();
  const hostContext = getHostContext();
  const instance = (fiber.stateNode = resolveSingletonInstance(
    fiber.type,
    fiber.pendingProps,
    container,
    hostContext,
    false,
  ));
  if (__DEV__ && !didSuspendOrErrorDEV) {
    recordServerProps(
      fiber,
      diffHydratedPropsForDevWarnings(
        instance,
        fiber.type,
        fiber.pendingProps,
        hostContext,
      ),
    );
  }
  hydrationParentFiber = fiber;
  rootOrSingletonContext = true;
  nextHydratableInstance = getFirstHydratableChildWithinSingleton(
    fiber.type,
    instance,
    nextHydratableInstance,
  );
}

export function tryToClaimNextHydratableInstance(fiber: Fiber): void {
  if (!isHydrating) {
    return;
  }
  // Validated before any mismatch: whether this may render here at all.
  const hostContext = getHostContext();
  const shouldKeepWarning = validateHydratableInstance(
    fiber.type,
    fiber.pendingProps,
    hostContext,
  );
  const nextInstance = nextHydratableInstance;
  const instance = nextInstance
    ? canHydrateInstance(
        nextInstance,
        fiber.type,
        fiber.pendingProps,
        rootOrSingletonContext,
      )
    : null;
  if (instance === null) {
    if (shouldKeepWarning) {
      warnNonHydratedInstance(fiber, nextInstance);
    }
    throwOnHydrationMismatch(fiber);
  }
  fiber.stateNode = instance;
  if (__DEV__ && !didSuspendOrErrorDEV) {
    recordServerProps(
      fiber,
      diffHydratedPropsForDevWarnings(
        instance as any,
        fiber.type,
        fiber.pendingProps,
        hostContext,
      ),
    );
  }
  hydrationParentFiber = fiber;
  nextHydratableInstance = getFirstHydratableChild(instance as any);
  rootOrSingletonContext = false;
}

export function tryToClaimNextHydratableTextInstance(fiber: Fiber): void {
  if (!isHydrating) {
    return;
  }
  const text = fiber.pendingProps;
  const shouldKeepWarning = validateHydratableTextInstance(
    text,
    getHostContext(),
  );
  const nextInstance = nextHydratableInstance;
  const textInstance = nextInstance
    ? canHydrateTextInstance(nextInstance, text, rootOrSingletonContext)
    : null;
  if (textInstance === null) {
    if (shouldKeepWarning) {
      warnNonHydratedInstance(fiber, nextInstance);
    }
    throwOnHydrationMismatch(fiber);
  }
  fiber.stateNode = textInstance;
  hydrationParentFiber = fiber;
  nextHydratableInstance = null;
}

// The boundary stays dehydrated in this pass: its content is entered later, and its
// server nodes hang off a child fiber, so that host siblings and deletions find them.
function claimDehydratedBoundary<I>(
  fiber: Fiber,
  canHydrate: (HydratableInstance, boolean) => null | I,
): I {
  const nextInstance = nextHydratableInstance;
  const instance = nextInstance
    ? canHydrate(nextInstance, rootOrSingletonContext)
    : null;
  if (instance === null) {
    warnNonHydratedInstance(fiber, nextInstance);
    throwOnHydrationMismatch(fiber);
  }
  fiber.memoizedState = {
    dehydrated: instance,
    treeContext: getSuspendedTreeContext(),
    retryLane: OffscreenLane,
    hydrationErrors: null,
  };
  const dehydratedFragment = createFiberFromDehydratedFragment(instance as any);
  dehydratedFragment.return = fiber;
  fiber.child = dehydratedFragment;
  hydrationParentFiber = fiber;
  nextHydratableInstance = null;
  return instance as any;
}

export function claimNextHydratableActivityInstance(fiber: Fiber): ActivityInstance {
  return claimDehydratedBoundary(fiber, canHydrateActivityInstance);
}

export function claimNextHydratableSuspenseInstance(fiber: Fiber): SuspenseInstance {
  return claimDehydratedBoundary(fiber, canHydrateSuspenseInstance);
}

// Whether the form state given to hydrateRoot belongs to this useActionState.
export function tryToClaimNextHydratableFormMarkerInstance(fiber: Fiber): boolean {
  if (!isHydrating) {
    return false;
  }
  const markerInstance =
    nextHydratableInstance &&
    canHydrateFormStateMarker(nextHydratableInstance, rootOrSingletonContext);
  if (!markerInstance) {
    throwOnHydrationMismatch(fiber);
    return false;
  }
  nextHydratableInstance = getNextHydratableSibling(markerInstance);
  return isFormStateMarkerMatching(markerInstance);
}

function assertSupportsHydration(caller: string) {
  if (!supportsHydration) {
    throw new Error(`Expected ${caller}() to never be called. ` + reactBug);
  }
}

function getDehydratedInstance(fiber: Fiber, kind: string): any {
  const state = fiber.memoizedState;
  const instance = state !== null ? state.dehydrated : null;
  if (!instance) {
    throw new Error(`Expected to have a hydrated ${kind} instance. ` + reactBug);
  }
  return instance;
}

export function prepareToHydrateHostInstance(fiber: Fiber, hostContext: HostContext): void {
  assertSupportsHydration('prepareToHydrateHostInstance');
  if (
    !hydrateInstance(
      fiber.stateNode,
      fiber.type,
      fiber.memoizedProps,
      hostContext,
      fiber,
    )
  ) {
    throwOnHydrationMismatch(fiber, true);
  }
}

export function prepareToHydrateHostTextInstance(fiber: Fiber): void {
  assertSupportsHydration('prepareToHydrateHostTextInstance');
  const textInstance = fiber.stateNode;
  const textContent: string = fiber.memoizedProps;
  let parentProps = null;
  // The hydration parent is taken to be the host parent of the text.
  const parent = hydrationParentFiber;
  if (parent !== null) {
    const isHostParent =
      parent.tag === HostSingleton || parent.tag === HostComponent;
    if (isHostParent) {
      parentProps = parent.memoizedProps;
    }
    if (
      __DEV__ &&
      !didSuspendOrErrorDEV &&
      (isHostParent || parent.tag === HostRoot)
    ) {
      recordServerProps(
        fiber,
        diffHydratedTextForDevWarnings(textInstance, textContent, parentProps),
      );
    }
  }
  if (!hydrateTextInstance(textInstance, textContent, fiber, parentProps)) {
    throwOnHydrationMismatch(fiber, true);
  }
}

export function prepareToHydrateHostActivityInstance(fiber: Fiber): void {
  assertSupportsHydration('prepareToHydrateHostActivityInstance');
  hydrateActivityInstance(getDehydratedInstance(fiber, 'activity'), fiber);
}

export function prepareToHydrateHostSuspenseInstance(fiber: Fiber): void {
  assertSupportsHydration('prepareToHydrateHostSuspenseInstance');
  hydrateSuspenseInstance(getDehydratedInstance(fiber, 'suspense'), fiber);
}

function popToNextHostParent(fiber: Fiber): void {
  for (let parent = fiber.return; parent; parent = parent.return) {
    switch (parent.tag) {
      case HostComponent:
      case ActivityComponent:
      case SuspenseComponent:
        hydrationParentFiber = parent;
        rootOrSingletonContext = false;
        return;
      case HostSingleton:
      case HostRoot:
        hydrationParentFiber = parent;
        rootOrSingletonContext = true;
        return;
    }
  }
  hydrationParentFiber = null;
}

// True when `fiber` hydrated, false when it is, or is inside of, an inserted tree.
export function popHydrationState(fiber: Fiber): boolean {
  if (!supportsHydration || fiber !== hydrationParentFiber) {
    return false;
  }
  if (!isHydrating) {
    // The end of an insertion: its siblings hydrate again.
    popToNextHostParent(fiber);
    isHydrating = true;
    return false;
  }

  const tag = fiber.tag;
  // Server nodes left over are a mismatch, except in the root container and in singletons,
  // which hold nodes of others, and in elements that the renderer exempts or that hold text only.
  if (
    tag !== HostRoot &&
    !(supportsSingletons && tag === HostSingleton) &&
    (tag !== HostComponent ||
      (shouldDeleteUnhydratedTailInstances(fiber.type) &&
        !shouldSetTextContent(fiber.type, fiber.memoizedProps))) &&
    nextHydratableInstance
  ) {
    warnIfUnhydratedTailNodes(fiber);
    throwOnHydrationMismatch(fiber);
  }
  popToNextHostParent(fiber);
  if (tag === SuspenseComponent) {
    nextHydratableInstance = getNextHydratableInstanceAfterSuspenseInstance(
      getDehydratedInstance(fiber, 'suspense'),
    );
  } else if (tag === ActivityComponent) {
    nextHydratableInstance = getNextHydratableInstanceAfterActivityInstance(
      getDehydratedInstance(fiber, 'suspense'),
    );
  } else if (supportsSingletons && tag === HostSingleton) {
    nextHydratableInstance = getNextHydratableSiblingAfterSingleton(
      fiber.type,
      nextHydratableInstance,
    );
  } else {
    nextHydratableInstance = hydrationParentFiber
      ? getNextHydratableSibling(fiber.stateNode)
      : null;
  }
  return true;
}

function warnIfUnhydratedTailNodes(fiber: Fiber) {
  if (__DEV__) {
    let nextInstance = nextHydratableInstance;
    while (nextInstance) {
      const diffNode = buildHydrationDiffNode(fiber, 0);
      const description =
        describeHydratableInstanceForDevWarnings(nextInstance);
      diffNode.serverTail.push(description);
      nextInstance =
        description.type === 'Suspense'
          ? getNextHydratableInstanceAfterSuspenseInstance(nextInstance as any)
          : getNextHydratableSibling(nextInstance);
    }
  }
}

export function resetHydrationState(): void {
  if (supportsHydration) {
    hydrationParentFiber = null;
    nextHydratableInstance = null;
    isHydrating = false;
    didSuspendOrErrorDEV = false;
  }
}

// popHydrationState for a fiber that is unwound, not completed: nothing is checked, and
// a host component gives its server node back, for the next attempt to claim it again.
export function popHydrationStateOnInterruptedWork(fiber: Fiber): void {
  if (!supportsHydration || fiber !== hydrationParentFiber) {
    return;
  }
  popToNextHostParent(fiber);
  if (!isHydrating) {
    isHydrating = true;
  } else if (fiber.tag === HostComponent && fiber.stateNode != null) {
    nextHydratableInstance = fiber.stateNode;
  }
}

// A forced client render recovered from these errors: they are logged at commit.
export function upgradeHydrationErrorsToRecoverable(): Array<CapturedValue<mixed>> | null {
  const queuedErrors = hydrationErrors;
  if (queuedErrors !== null) {
    queueRecoverableErrors(queuedErrors);
    hydrationErrors = null;
  }
  return queuedErrors;
}

export function getIsHydrating(): boolean {
  return isHydrating;
}

export function queueHydrationError(error: CapturedValue<mixed>): void {
  if (hydrationErrors === null) {
    hydrationErrors = [error];
  } else {
    hydrationErrors.push(error);
  }
}

// Differences that did not make hydration fail are logged once hydration is through.
export function emitPendingHydrationWarnings() {
  const diffRoot = hydrationDiffRootDEV;
  if (__DEV__ && diffRoot !== null) {
    hydrationDiffRootDEV = null;
    const diff = describeDiff(diffRoot);
    // Blamed on the first leaf, which will do: there is rarely more than one difference.
    let diffOwner: HydrationDiffNode = diffRoot;
    while (diffOwner.children.length > 0) {
      diffOwner = diffOwner.children[0];
    }
    runWithFiberInDEV(diffOwner.fiber, () => {
      console.error(
        "A tree hydrated but some attributes of the server rendered HTML didn't match the client properties. This won't be patched up." +
          mismatchCauses +
          '%s%s',
        mismatchLink,
        diff,
      );
    });
  }
}
