/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {
  HostRoot,
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
  HostPortal,
  DehydratedFragment,
} from './ReactWorkTags';
import {ContentReset, Placement} from './ReactFiberFlags';
import {
  supportsMutation,
  supportsResources,
  supportsSingletons,
  commitMount,
  commitUpdate,
  resetTextContent,
  commitTextUpdate,
  appendChild,
  appendChildToContainer,
  insertBefore,
  insertInContainerBefore,
  replaceContainerChildren,
  hideDehydratedBoundary,
  hideInstance,
  hideTextInstance,
  unhideDehydratedBoundary,
  unhideInstance,
  unhideTextInstance,
  commitHydratedInstance,
  commitHydratedContainer,
  commitHydratedActivityInstance,
  commitHydratedSuspenseInstance,
  removeChildFromContainer,
  removeChild,
  acquireSingletonInstance,
  releaseSingletonInstance,
  isSingletonScope,
} from './ReactFiberConfig';
import {captureCommitPhaseError} from './ReactFiberWorkLoop';
import {trackHostMutation} from './ReactFiberMutationTracking';
import {runWithFiberInDEV} from './ReactCurrentFiber';
import {
  commitNewChildToFragmentInstances,
  getParentFragmentInstances,
} from './ReactFiberFragmentInstance';

function callFor(fiber, fn, ...args) {
  if (__DEV__) {
    runWithFiberInDEV(fiber, fn, ...args);
  } else {
    fn(...args);
  }
}

// Calls fn(...args) on behalf of `fiber`. What it throws is captured by the nearest error
// boundary from `nearestMountedAncestor` up; `mutates` records a host mutation on success.
function commitHostCall(fiber, nearestMountedAncestor, mutates, fn, ...args) {
  try {
    callFor(fiber, fn, ...args);
    if (mutates) {
      trackHostMutation();
    }
  } catch (error) {
    captureCommitPhaseError(fiber, nearestMountedAncestor, error);
  }
}

export function commitHostMount(finishedWork) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    false,
    commitMount,
    finishedWork.stateNode,
    finishedWork.type,
    finishedWork.memoizedProps,
    finishedWork,
  );
}

export function commitHostHydratedInstance(finishedWork) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    false,
    commitHydratedInstance,
    finishedWork.stateNode,
    finishedWork.type,
    finishedWork.memoizedProps,
    finishedWork,
  );
}

export function commitHostUpdate(finishedWork, newProps, oldProps) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    false,
    commitUpdate,
    finishedWork.stateNode,
    finishedWork.type,
    oldProps,
    newProps,
    finishedWork,
  );
}

export function commitHostTextUpdate(finishedWork, newText, oldText) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    true,
    commitTextUpdate,
    finishedWork.stateNode,
    oldText,
    newText,
  );
}

export function commitHostResetTextContent(finishedWork) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    true,
    resetTextContent,
    finishedWork.stateNode,
  );
}

export function commitShowHideSuspenseBoundary(node, isHidden) {
  commitHostCall(
    node,
    node.return,
    false,
    isHidden ? hideDehydratedBoundary : unhideDehydratedBoundary,
    node.stateNode,
  );
}

function commitShowHide(node, isHidden, mutates, hide, unhide) {
  if (isHidden) {
    commitHostCall(node, node.return, mutates, hide, node.stateNode);
  } else {
    commitHostCall(
      node,
      node.return,
      mutates,
      unhide,
      node.stateNode,
      node.memoizedProps,
    );
  }
}

export function commitShowHideHostInstance(node, isHidden) {
  commitShowHide(node, isHidden, false, hideInstance, unhideInstance);
}

export function commitShowHideHostTextInstance(node, isHidden) {
  commitShowHide(node, isHidden, true, hideTextInstance, unhideTextInstance);
}

const isSingletonScopeFiber = fiber =>
  supportsSingletons &&
  fiber.tag === HostSingleton &&
  isSingletonScope(fiber.type);

function isHostParent(fiber) {
  const tag = fiber.tag;
  return (
    tag === HostComponent ||
    tag === HostRoot ||
    tag === HostPortal ||
    (supportsResources && tag === HostHoistable) ||
    isSingletonScopeFiber(fiber)
  );
}

// The host node the placed fiber goes in front of: the first one after it, in document order
// below the same host parent, that is itself already in place. Null means append.
function getHostSibling(fiber) {
  let node = fiber;
  for (;;) {
    while (node.sibling === null) {
      const parent = node.return;
      if (parent === null || isHostParent(parent)) {
        return null;
      }
      node = parent;
    }
    node.sibling.return = node.return;
    node = node.sibling;

    // Look for this sibling's first host node; a subtree that is itself being placed, that is
    // a portal or a singleton scope, or that is empty holds none we can use.
    let found = true;
    while (
      node.tag !== HostComponent &&
      node.tag !== HostText &&
      node.tag !== DehydratedFragment
    ) {
      if (
        isSingletonScopeFiber(node) ||
        node.flags & Placement ||
        node.child === null ||
        node.tag === HostPortal
      ) {
        found = false;
        break;
      }
      node.child.return = node;
      node = node.child;
    }
    if (found && !(node.flags & Placement)) {
      return node.stateNode;
    }
  }
}

// Inserts every host node at the top of `node`'s subtree into `parent`, which is a container
// when `intoContainer` is set and an instance otherwise.
function insertPlacementNode(
  node,
  before,
  parent,
  intoContainer,
  parentFragmentInstances,
) {
  const tag = node.tag;
  if (tag === HostComponent || tag === HostText) {
    const stateNode = node.stateNode;
    if (intoContainer) {
      if (before) {
        insertInContainerBefore(parent, stateNode, before);
      } else {
        appendChildToContainer(parent, stateNode);
      }
    } else if (before) {
      insertBefore(parent, stateNode, before);
    } else {
      appendChild(parent, stateNode);
    }
    commitNewChildToFragmentInstances(node, parentFragmentInstances);
    trackHostMutation();
    return;
  }
  if (tag === HostPortal) {
    // The portal's children are placed in the portal's own container.
    return;
  }

  if (supportsSingletons && tag === HostSingleton) {
    // The singleton itself is not inserted, and its children become its own.
    commitNewChildToFragmentInstances(node, parentFragmentInstances);
    parentFragmentInstances = null;
    if (isSingletonScope(node.type)) {
      parent = node.stateNode;
      if (intoContainer) {
        before = null;
      }
    }
  }

  for (let child = node.child; child !== null; child = child.sibling) {
    insertPlacementNode(
      child,
      before,
      parent,
      intoContainer,
      parentFragmentInstances,
    );
  }
}

// Without mutation the host tree is rebuilt elsewhere; only fragment instances learn of the new children.
function commitImmutablePlacementNodeToFragmentInstances(
  finishedWork,
  parentFragmentInstances,
) {
  const tag = finishedWork.tag;
  if (tag === HostComponent || (supportsSingletons && tag === HostSingleton)) {
    commitNewChildToFragmentInstances(finishedWork, parentFragmentInstances);
  } else if (tag !== HostPortal) {
    for (let child = finishedWork.child; child !== null; child = child.sibling) {
      commitImmutablePlacementNodeToFragmentInstances(
        child,
        parentFragmentInstances,
      );
    }
  }
}

function commitPlacement(finishedWork) {
  let hostParent = finishedWork.return;
  while (hostParent !== null && !isHostParent(hostParent)) {
    hostParent = hostParent.return;
  }
  const parentFragmentInstances = getParentFragmentInstances(finishedWork);

  if (!supportsMutation) {
    commitImmutablePlacementNodeToFragmentInstances(
      finishedWork,
      parentFragmentInstances,
    );
    return;
  }

  if (hostParent === null) {
    throw new Error(
      'Expected to find a host parent. This error is likely caused by a bug ' +
        'in React. Please file an issue.',
    );
  }

  const tag = hostParent.tag;
  const intoContainer = tag === HostRoot || tag === HostPortal;
  let parent;
  if (intoContainer) {
    parent = hostParent.stateNode.containerInfo;
  } else if (tag === HostComponent || tag === HostSingleton) {
    parent = hostParent.stateNode;
    if (
      !(supportsSingletons && tag === HostSingleton) &&
      hostParent.flags & ContentReset
    ) {
      // The parent's text content goes before anything is inserted into it.
      resetTextContent(parent);
      hostParent.flags &= ~ContentReset;
    }
  } else {
    throw new Error(
      'Invalid host parent fiber. This error is likely caused by a bug ' +
        'in React. Please file an issue.',
    );
  }
  insertPlacementNode(
    finishedWork,
    getHostSibling(finishedWork),
    parent,
    intoContainer,
    parentFragmentInstances,
  );
}

export function commitHostPlacement(finishedWork) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    false,
    commitPlacement,
    finishedWork,
  );
}

export function commitHostRemoveChildFromContainer(
  deletedFiber,
  nearestMountedAncestor,
  parentContainer,
  hostInstance,
) {
  commitHostCall(
    deletedFiber,
    nearestMountedAncestor,
    true,
    removeChildFromContainer,
    parentContainer,
    hostInstance,
  );
}

export function commitHostRemoveChild(
  deletedFiber,
  nearestMountedAncestor,
  parentInstance,
  hostInstance,
) {
  commitHostCall(
    deletedFiber,
    nearestMountedAncestor,
    true,
    removeChild,
    parentInstance,
    hostInstance,
  );
}

export function commitHostRootContainerChildren(root, finishedWork) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    true,
    replaceContainerChildren,
    root.containerInfo,
    root.pendingChildren,
  );
}

export function commitHostPortalContainerChildren(
  portal,
  finishedWork,
  pendingChildren,
) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    false,
    replaceContainerChildren,
    portal.containerInfo,
    pendingChildren,
  );
}

export function commitHostHydratedContainer(root, finishedWork) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    false,
    commitHydratedContainer,
    root.containerInfo,
  );
}

export function commitHostHydratedActivity(activityInstance, finishedWork) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    false,
    commitHydratedActivityInstance,
    activityInstance,
  );
}

export function commitHostHydratedSuspense(suspenseInstance, finishedWork) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    false,
    commitHydratedSuspenseInstance,
    suspenseInstance,
  );
}

export function commitHostSingletonAcquisition(finishedWork) {
  commitHostCall(
    finishedWork,
    finishedWork.return,
    false,
    acquireSingletonInstance,
    finishedWork.type,
    finishedWork.memoizedProps,
    finishedWork.stateNode,
    finishedWork,
  );
}

// Unlike the other host calls, an error here is not captured.
export function commitHostSingletonRelease(releasingWork) {
  callFor(
    releasingWork,
    releaseSingletonInstance,
    releasingWork.stateNode,
    releasingWork.type,
    releasingWork.memoizedProps,
  );
}
