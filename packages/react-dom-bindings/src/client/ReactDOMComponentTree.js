import {
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
  HostRoot,
  SuspenseComponent,
  ActivityComponent,
} from 'react-reconciler/src/ReactWorkTags';

import {getParentHydrationBoundary} from './ReactFiberConfigDOM';

import {enableScopeAPI, enableInternalInstanceMap} from 'shared/ReactFeatureFlags';

// React's bookkeeping lives in expando properties of the DOM nodes. The suffix keeps two
// copies of React on a page apart; the prefixes are what DevTools and testing tools look for.
const randomKey = Math.random().toString(36).slice(2);
const fiberKey = '__reactFiber$' + randomKey;
const propsKey = '__reactProps$' + randomKey;
const containerKey = '__reactContainer$' + randomKey;
const listenedEventsKey = '__reactEvents$' + randomKey;
const handleListenersKey = '__reactListeners$' + randomKey;
const handlesKey = '__reactHandles$' + randomKey;
const resourcesKey = '__reactResources$' + randomKey;
const hoistableKey = '__reactMarker$' + randomKey;
const scrollTimerKey = '__reactScroll$' + randomKey;
const pendingLoadKey = '__reactLoad$' + randomKey;

// With enableInternalInstanceMap, fibers and props are kept in these instead of on the nodes.
const PossiblyWeakMap = typeof WeakMap === 'function' ? WeakMap : Map;
const fibers = new PossiblyWeakMap();
const propsOfNodes = new PossiblyWeakMap();

function getFiber(node) {
  return enableInternalInstanceMap ? fibers.get(node) : node[fiberKey];
}

export function detachDeletedInstance(node) {
  // The set of listened events stays: the native listeners stay on the node too, and it
  // keeps a reused node from getting them twice.
  if (enableInternalInstanceMap) {
    fibers.delete(node);
    propsOfNodes.delete(node);
    delete node[resourcesKey];
    if (__DEV__) {
      delete node[fiberKey];
    }
  } else {
    delete node[fiberKey];
    delete node[propsKey];
  }
  delete node[handleListenersKey];
  delete node[handlesKey];
}

export function precacheFiberNode(hostInst, node) {
  if (enableInternalInstanceMap) {
    fibers.set(node, hostInst);
  }
  if (__DEV__ || !enableInternalInstanceMap) {
    node[fiberKey] = hostInst;
  }
}

export function markContainerAsRoot(hostRoot, node) {
  node[containerKey] = hostRoot;
}

export function unmarkContainerAsRoot(node) {
  node[containerKey] = null;
}

export function isContainerMarkedAsRoot(node) {
  return !!node[containerKey];
}

// The fiber of the closest host component or text at or above the node. For a node inside a
// part of the tree that isn't hydrated yet this is the Suspense or Activity fiber of the
// outermost known dehydrated boundary around it, or the HostRoot. A container counts as the
// parent of its root fiber, so the container node itself resolves to what is above it.
export function getClosestInstanceFromNode(targetNode) {
  let targetInst = getFiber(targetNode);
  if (targetInst) {
    return targetInst;
  }
  for (let parent = targetNode.parentNode; parent; parent = targetNode.parentNode) {
    // The container check comes first: inside a dehydrated container, that inner root has
    // to be found before any instance further up.
    targetInst = parent[containerKey] || getFiber(parent);
    if (targetInst) {
      // The nodes skipped on the way up are either foreign or dehydrated. Only a fiber with
      // children can hold a dehydrated boundary (a root may have them on its alternate only).
      const alternate = targetInst.alternate;
      if (targetInst.child !== null || (alternate !== null && alternate.child !== null)) {
        for (
          let boundary = getParentHydrationBoundary(targetNode);
          boundary !== null;
          boundary = getParentHydrationBoundary(boundary)
        ) {
          // A boundary comment without a fiber hasn't been reached by hydration yet.
          const boundaryFiber = getFiber(boundary);
          if (boundaryFiber) {
            return boundaryFiber;
          }
        }
      }
      return targetInst;
    }
    targetNode = parent;
  }
  return null;
}

const instanceTags = new Set([
  HostComponent,
  HostText,
  SuspenseComponent,
  ActivityComponent,
  HostHoistable,
  HostSingleton,
  HostRoot,
]);

// The fiber of a node that this React rendered or renders into, else null.
export function getInstanceFromNode(node) {
  const inst = getFiber(node) || node[containerKey];
  return inst && instanceTags.has(inst.tag) ? inst : null;
}

export function getNodeFromInstance(inst) {
  const tag = inst.tag;
  if (
    tag === HostComponent ||
    tag === HostHoistable ||
    tag === HostSingleton ||
    tag === HostText
  ) {
    return inst.stateNode;
  }
  throw new Error('getNodeFromInstance: Invalid argument.');
}

export function getFiberCurrentPropsFromNode(node) {
  return (enableInternalInstanceMap ? propsOfNodes.get(node) : node[propsKey]) || null;
}

export function updateFiberProps(node, props) {
  if (enableInternalInstanceMap) {
    propsOfNodes.set(node, props);
  } else {
    node[propsKey] = props;
  }
}

function getOrCreateSet(node, key) {
  let set = node[key];
  if (set === undefined) {
    set = node[key] = new Set();
  }
  return set;
}

export function getEventListenerSet(node) {
  return getOrCreateSet(node, listenedEventsKey);
}

export function getFiberFromScopeInstance(scope) {
  return (enableScopeAPI && getFiber(scope)) || null;
}

export function setEventHandlerListeners(scope, listeners) {
  scope[handleListenersKey] = listeners;
}

export function getEventHandlerListeners(scope) {
  return scope[handleListenersKey] || null;
}

export function addEventHandleToTarget(target, eventHandle) {
  getOrCreateSet(target, handlesKey).add(eventHandle);
}

export function doesTargetHaveEventHandle(target, eventHandle) {
  const eventHandles = target[handlesKey];
  return eventHandles !== undefined && eventHandles.has(eventHandle);
}

export function getResourcesFromRoot(root) {
  let resources = root[resourcesKey];
  if (!resources) {
    resources = root[resourcesKey] = {hoistableStyles: new Map(), hoistableScripts: new Map()};
  }
  return resources;
}

export function isMarkedHoistable(node) {
  return !!node[hoistableKey];
}

export function markNodeAsHoistable(node) {
  node[hoistableKey] = true;
}

export function getScrollEndTimer(node) {
  return node[scrollTimerKey];
}

export function setScrollEndTimer(node, timer) {
  node[scrollTimerKey] = timer;
}

export function clearScrollEndTimer(node) {
  node[scrollTimerKey] = undefined;
}

export function markNodeAsPendingLoad(node) {
  node[pendingLoadKey] = true;
}

export function clearPendingLoadOnNode(node) {
  node[pendingLoadKey] = undefined;
}

export function isNodePendingLoad(node) {
  return node[pendingLoadKey] === true;
}

export function isOwnedInstance(node) {
  return !!(node[hoistableKey] || (enableInternalInstanceMap ? fibers.has(node) : node[fiberKey]));
}
