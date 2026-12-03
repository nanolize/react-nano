/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {
  ReactDebugInfo,
  SuspenseListRevealOrder,
  ReactOptimisticKey,
} from 'shared/ReactTypes';
import type {Fiber} from './ReactInternalTypes';
import type {Lanes} from './ReactFiberLane';
import type {ThenableState} from './ReactFiberThenable';

import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import {
  Placement,
  ChildDeletion,
  Forked,
  PlacementDEV,
} from './ReactFiberFlags';
import {
  getIteratorFn,
  ASYNC_ITERATOR,
  REACT_ELEMENT_TYPE,
  REACT_FRAGMENT_TYPE,
  REACT_PORTAL_TYPE,
  REACT_LAZY_TYPE,
  REACT_CONTEXT_TYPE,
  REACT_LEGACY_ELEMENT_TYPE,
  REACT_OPTIMISTIC_KEY,
} from 'shared/ReactSymbols';
import {
  HostRoot,
  HostText,
  HostPortal,
  Fragment,
  FunctionComponent,
} from './ReactWorkTags';
import isArray from 'shared/isArray';
import {
  enableAsyncIterableChildren,
  enableOptimisticKey,
} from 'shared/ReactFeatureFlags';

import {
  createWorkInProgress,
  resetWorkInProgress,
  createFiberFromElement,
  createFiberFromFragment,
  createFiberFromText,
  createFiberFromPortal,
  createFiberFromThrow,
} from './ReactFiber';
import {isCompatibleFamilyForHotReloading} from './ReactFiberHotReloading';
import {getIsHydrating} from './ReactFiberHydrationContext';
import {pushTreeFork} from './ReactFiberTreeContext';
import {
  SuspenseException,
  SuspenseActionException,
  createThenableState,
  trackUsedThenable,
  resolveLazy,
} from './ReactFiberThenable';
import {readContextDuringReconciliation} from './ReactFiberNewContext';

import {runWithFiberInDEV} from './ReactCurrentFiber';

type ChildReconciler = (
  returnFiber: Fiber,
  currentFirstChild: Fiber | null,
  newChild: any,
  lanes: Lanes,
) => Fiber | null;

// The thenables that were unwrapped while the children of one fiber are reconciled.
let thenableState: ThenableState | null = null;
let thenableIndexCounter: number = 0;

// DEV: the debug info of the Server Components that the child being reconciled came through.
let currentDebugInfo: null | ReactDebugInfo = null;

function pushDebugInfo(debugInfo) {
  if (__DEV__ && debugInfo != null) {
    currentDebugInfo =
      currentDebugInfo === null
        ? debugInfo
        : currentDebugInfo.concat(debugInfo);
  }
}

function getCurrentDebugTask() {
  if (__DEV__ && currentDebugInfo != null) {
    for (let i = currentDebugInfo.length - 1; i >= 0; i--) {
      const info: any = currentDebugInfo[i];
      if (info.name != null && info.debugTask != null) {
        return info.debugTask;
      }
    }
  }
  return null;
}

// Calls report(returnFiber, child) inside the console task of that Server Component, if any.
function runInDebugTask(report, returnFiber, child) {
  const debugTask = getCurrentDebugTask();
  if (__DEV__ && debugTask !== null) {
    debugTask.run(report.bind(null, returnFiber, child));
  } else {
    report(returnFiber, child);
  }
}

let didWarnAboutMaps = false;
let didWarnAboutGenerators = false;
const ownerHasKeyUseWarning: {[name: string]: boolean} = {};
const ownerHasFunctionTypeWarning: {[name: string]: boolean} = {};
const ownerHasSymbolTypeWarning: {[name: string]: boolean} = {};

// DEV: once for each parent component.
function warnForMissingKey(returnFiber, workInProgress, child) {
  const store = child._store;
  if (
    !store ||
    ((store.validated || child.key != null) && store.validated !== 2)
  ) {
    return;
  }
  if (typeof store !== 'object') {
    throw new Error(
      'React Component in warnForMissingKey should have a _store. ' +
        'This error is likely caused by a bug in React. Please file an issue.',
    );
  }
  store.validated = 1;

  const componentName = getComponentNameFromFiber(returnFiber);
  const componentKey = componentName || 'null';
  if (ownerHasKeyUseWarning[componentKey]) {
    return;
  }
  ownerHasKeyUseWarning[componentKey] = true;

  const childOwner = child._owner;
  const parentOwner: any = returnFiber._debugOwner;

  let parentInfo = '';
  if (parentOwner && typeof parentOwner.tag === 'number') {
    const name = getComponentNameFromFiber(parentOwner);
    if (name) {
      parentInfo = '\n\nCheck the render method of `' + name + '`.';
    }
  }
  if (!parentInfo && componentName) {
    parentInfo = `\n\nCheck the top-level render call using <${componentName}>.`;
  }

  let childOwnerInfo = '';
  if (childOwner != null && parentOwner !== childOwner) {
    const ownerName =
      typeof childOwner.tag === 'number'
        ? getComponentNameFromFiber(childOwner)
        : typeof childOwner.name === 'string'
          ? childOwner.name
          : null;
    if (ownerName) {
      childOwnerInfo = ` It was passed a child from ${ownerName}.`;
    }
  }

  runWithFiberInDEV(workInProgress, () => {
    console.error(
      'Each child in a list should have a unique "key" prop.' +
        '%s%s See https://react.dev/link/warning-keys for more information.',
      parentInfo,
      childOwnerInfo,
    );
  });
}

// DEV. Returns the keys seen so far.
function warnOnInvalidKey(returnFiber, workInProgress, child, knownKeys) {
  if (typeof child !== 'object' || child === null) {
    return knownKeys;
  }
  switch (child.$$typeof) {
    case REACT_ELEMENT_TYPE:
    case REACT_PORTAL_TYPE: {
      warnForMissingKey(returnFiber, workInProgress, child);
      const key = child.key;
      if (typeof key !== 'string') {
        break;
      }
      if (knownKeys === null) {
        knownKeys = new Set();
      } else if (knownKeys.has(key)) {
        runWithFiberInDEV(workInProgress, () => {
          console.error(
            'Encountered two children with the same key, `%s`. ' +
              'Keys should be unique so that components maintain their identity ' +
              'across updates. Non-unique keys may cause children to be ' +
              'duplicated and/or omitted — the behavior is unsupported and ' +
              'could change in a future version.',
            key,
          );
        });
        break;
      }
      knownKeys.add(key);
      break;
    }
    case REACT_LAZY_TYPE:
      // A set that this call has to make for the lazy child's key is not kept.
      warnOnInvalidKey(
        returnFiber,
        workInProgress,
        resolveLazy(child),
        knownKeys,
      );
  }
  return knownKeys;
}

// DEV. `fiber` is null for an unkeyed fragment at the top, which gets no fiber.
function validateFragmentProps(element, fiber, returnFiber) {
  if (__DEV__) {
    const invalidProp = Object.keys(element.props).find(
      name => name !== 'children' && name !== 'key' && name !== 'ref',
    );
    if (invalidProp !== undefined) {
      if (fiber === null) {
        // Only there to give the warning its stack.
        fiber = createFiberFromElement(element, returnFiber.mode, 0);
        fiber._debugInfo = currentDebugInfo;
        fiber.return = returnFiber;
      }
      runWithFiberInDEV(
        fiber,
        erroredKey => {
          console.error(
            'Invalid prop `%s` supplied to `React.Fragment`. ' +
              'React.Fragment can only have `key`, `ref`, and `children` props.',
            erroredKey,
          );
        },
        invalidProp,
      );
    }
  }
}

function unwrapThenable(thenable) {
  if (thenableState === null) {
    thenableState = createThenableState();
  }
  return trackUsedThenable(
    thenableState,
    thenable,
    thenableIndexCounter++,
    null,
  );
}

function coerceRef(workInProgress, element) {
  const ref = element.props.ref;
  workInProgress.ref = ref !== undefined ? ref : null;
}

function throwOnInvalidObjectType(returnFiber, newChild) {
  if (newChild.$$typeof === REACT_LEGACY_ELEMENT_TYPE) {
    throw new Error(
      'A React Element from an older version of React was rendered. ' +
        'This is not supported. It can happen if:\n' +
        '- Multiple copies of the "react" package is used.\n' +
        '- A library pre-bundled an old copy of "react" or "react/jsx-runtime".\n' +
        '- A compiler tries to "inline" JSX instead of using the runtime.',
    );
  }
  const childString = Object.prototype.toString.call(newChild);
  throw new Error(
    `Objects are not valid as a React child (found: ${
      childString === '[object Object]'
        ? 'object with keys {' + Object.keys(newChild).join(', ') + '}'
        : childString
    }). If you meant to render a collection of children, use an array instead.`,
  );
}

function warnOnFunctionType(returnFiber, invalidChild) {
  if (__DEV__) {
    const parentName = getComponentNameFromFiber(returnFiber) || 'Component';
    if (ownerHasFunctionTypeWarning[parentName]) {
      return;
    }
    ownerHasFunctionTypeWarning[parentName] = true;

    const name = invalidChild.displayName || invalidChild.name || 'Component';
    if (returnFiber.tag === HostRoot) {
      console.error(
        'Functions are not valid as a React child. This may happen if ' +
          'you return %s instead of <%s /> from render. ' +
          'Or maybe you meant to call this function rather than return it.\n' +
          '  root.render(%s)',
        name,
        name,
        name,
      );
    } else {
      console.error(
        'Functions are not valid as a React child. This may happen if ' +
          'you return %s instead of <%s /> from render. ' +
          'Or maybe you meant to call this function rather than return it.\n' +
          '  <%s>{%s}</%s>',
        name,
        name,
        parentName,
        name,
        parentName,
      );
    }
  }
}

function warnOnSymbolType(returnFiber, invalidChild) {
  if (__DEV__) {
    const parentName = getComponentNameFromFiber(returnFiber) || 'Component';
    if (ownerHasSymbolTypeWarning[parentName]) {
      return;
    }
    ownerHasSymbolTypeWarning[parentName] = true;

    const name = String(invalidChild);
    if (returnFiber.tag === HostRoot) {
      console.error(
        'Symbols are not valid as a React child.\n' + '  root.render(%s)',
        name,
      );
    } else {
      console.error(
        'Symbols are not valid as a React child.\n' + '  <%s>%s</%s>',
        parentName,
        name,
        parentName,
      );
    }
  }
}

// DEV: the generator that a generator function component returned may be consumed,
// because rendering the component again makes a new one.
function isOwnGenerator(returnFiber, iterator, kind) {
  const tagOf = Object.prototype.toString;
  return (
    returnFiber.tag === FunctionComponent &&
    tagOf.call(returnFiber.type) === '[object ' + kind + 'Function]' &&
    tagOf.call(iterator) === '[object ' + kind + ']'
  );
}

// An async iterable is read like a sync one: each step is unwrapped as a thenable child is.
function getChildrenIterator(returnFiber, iterable) {
  const iteratorFn = getIteratorFn(iterable);
  let iterator;
  if (typeof iteratorFn === 'function') {
    iterator = iteratorFn.call(iterable);
    if (__DEV__) {
      if (iterator === iterable) {
        if (!isOwnGenerator(returnFiber, iterator, 'Generator')) {
          if (!didWarnAboutGenerators) {
            console.error(
              'Using Iterators as children is unsupported and will likely yield ' +
                'unexpected results because enumerating a generator mutates it. ' +
                'You may convert it to an array with `Array.from()` or the ' +
                '`[...spread]` operator before rendering. You can also use an ' +
                'Iterable that can iterate multiple times over the same items.',
            );
          }
          didWarnAboutGenerators = true;
        }
      } else if (iterable.entries === iteratorFn && !didWarnAboutMaps) {
        console.error(
          'Using Maps as children is not supported. ' +
            'Use an array of keyed ReactElements instead.',
        );
        didWarnAboutMaps = true;
      }
    }
  } else if (
    enableAsyncIterableChildren &&
    typeof iterable[ASYNC_ITERATOR] === 'function'
  ) {
    const asyncIterator = iterable[ASYNC_ITERATOR]();
    if (
      __DEV__ &&
      asyncIterator === iterable &&
      !isOwnGenerator(returnFiber, asyncIterator, 'AsyncGenerator')
    ) {
      if (!didWarnAboutGenerators) {
        console.error(
          'Using AsyncIterators as children is unsupported and will likely yield ' +
            'unexpected results because enumerating a generator mutates it. ' +
            'You can use an AsyncIterable that can iterate multiple times over ' +
            'the same items.',
        );
      }
      didWarnAboutGenerators = true;
    }
    if (asyncIterator != null) {
      iterator = {next: () => unwrapThenable(asyncIterator.next())} as any;
    }
  } else {
    throw new Error(
      'An object is not an iterable. This error is likely caused by a bug in ' +
        'React. Please file an issue.',
    );
  }
  if (iterator == null) {
    throw new Error('An iterable object provided no iterator.');
  }
  return iterator;
}

// By key; an unkeyed child by its index, one with an optimistic key by -index - 1.
function mapRemainingChildren(currentFirstChild) {
  const existingChildren: Map<string | number | ReactOptimisticKey, Fiber> =
    new Map();
  for (let child = currentFirstChild; child !== null; child = child.sibling) {
    const key = child.key;
    existingChildren.set(
      key === null
        ? child.index
        : enableOptimisticKey && key === REACT_OPTIMISTIC_KEY
          ? -child.index - 1
          : key,
      child,
    );
  }
  return existingChildren;
}

// How a child is reconciled, and what `old` holds then.
// The only child: `old` is the first old child.
const SINGLE = 0;
// A list item when no old child is left: `old` is unused.
const INSERT = 1;
// A list item: `old` is the old child at the item's position, or null.
const SLOT = 2;
// A list item: `old` is the Map of the old children that are left.
const KEYED = 3;

// The old fiber that a list item may take over: null when there is none, undefined when the
// item does not belong where it stands, which is when its key is not the one of its slot.
// A `keyed` item (an element, a portal) also takes an optimistically keyed fiber at its index.
function findOld(mode, old, newIdx, key, keyed) {
  if (mode === SLOT) {
    return (old !== null ? old.key : null) === key ? old : undefined;
  }
  if (mode === KEYED) {
    return (
      old.get(key === null ? newIdx : key) ||
      (keyed && enableOptimisticKey && old.get(-newIdx - 1)) ||
      null
    );
  }
  return null;
}

// In DEV the fiber also gets the current debug info and, when no element stands for it
// (text, an array), its parent as owner.
function attach(returnFiber, fiber, parentIsOwner) {
  fiber.return = returnFiber;
  if (__DEV__) {
    if (parentIsOwner) {
      fiber._debugOwner = returnFiber;
      fiber._debugTask = returnFiber._debugTask;
    }
    fiber._debugInfo = currentDebugInfo;
  }
  return fiber;
}

// Callers that keep the fiber in a list set its index and sibling.
function useFiber(fiber, pendingProps) {
  const clone = createWorkInProgress(fiber, pendingProps);
  clone.index = 0;
  clone.sibling = null;
  return clone;
}

function updateTextNode(returnFiber, current, textContent, lanes) {
  return current === null || current.tag !== HostText
    ? attach(
        returnFiber,
        createFiberFromText(textContent, returnFiber.mode, lanes),
        true,
      )
    : attach(returnFiber, useFiber(current, textContent), false);
}

function updateFragment(returnFiber, current, fragment, lanes, key) {
  if (current === null || current.tag !== Fragment) {
    return attach(
      returnFiber,
      createFiberFromFragment(fragment, returnFiber.mode, lanes, key),
      true,
    );
  }
  const existing = useFiber(current, fragment);
  if (enableOptimisticKey) {
    existing.key = key;
  }
  return attach(returnFiber, existing, false);
}

function isSamePortal(fiber, portal) {
  return (
    fiber.tag === HostPortal &&
    fiber.stateNode.containerInfo === portal.containerInfo &&
    fiber.stateNode.implementation === portal.implementation
  );
}

function updatePortal(returnFiber, current, portal, lanes) {
  if (current === null || !isSamePortal(current, portal)) {
    return attach(
      returnFiber,
      createFiberFromPortal(portal, returnFiber.mode, lanes),
      false,
    );
  }
  const existing = useFiber(current, portal.children || []);
  if (enableOptimisticKey) {
    existing.key = portal.key;
  }
  return attach(returnFiber, existing, false);
}

function canReuseForElement(fiber, element) {
  const elementType = element.type;
  return (
    fiber.elementType === elementType ||
    // Inline, so that it only runs when the types differ.
    (__DEV__ ? isCompatibleFamilyForHotReloading(fiber, element) : false) ||
    // A lazy type matches by what it resolved to. Checked after hot reloading, which must
    // not get to suspend.
    (typeof elementType === 'object' &&
      elementType !== null &&
      elementType.$$typeof === REACT_LAZY_TYPE &&
      resolveLazy(elementType) === fiber.type)
  );
}

function reuseForElement(returnFiber, current, element, pendingProps) {
  const existing = useFiber(current, pendingProps);
  coerceRef(existing, element);
  existing.return = returnFiber;
  if (__DEV__) {
    existing._debugOwner = element._owner;
    existing._debugInfo = currentDebugInfo;
  }
  return existing;
}

function insertElement(returnFiber, element, lanes) {
  const created = createFiberFromElement(element, returnFiber.mode, lanes);
  coerceRef(created, element);
  return attach(returnFiber, created, false);
}

function updateElement(returnFiber, current, element, lanes) {
  if (element.type === REACT_FRAGMENT_TYPE) {
    const updated = updateFragment(
      returnFiber,
      current,
      element.props.children,
      lanes,
      element.key,
    );
    coerceRef(updated, element);
    validateFragmentProps(element, updated, returnFiber);
    return updated;
  }
  return current !== null && canReuseForElement(current, element)
    ? reuseForElement(returnFiber, current, element, element.props)
    : insertElement(returnFiber, element, lanes);
}

function createChildReconciler(shouldTrackSideEffects) {
  function deleteChild(returnFiber, childToDelete) {
    if (!shouldTrackSideEffects) {
      return;
    }
    const deletions = returnFiber.deletions;
    if (deletions === null) {
      returnFiber.deletions = [childToDelete];
      returnFiber.flags |= ChildDeletion;
    } else {
      deletions.push(childToDelete);
    }
  }

  function deleteRemainingChildren(returnFiber, currentFirstChild) {
    if (shouldTrackSideEffects) {
      let child = currentFirstChild;
      while (child !== null) {
        deleteChild(returnFiber, child);
        child = child.sibling;
      }
    }
    return null;
  }

  function placeChild(newFiber, lastPlacedIndex, newIndex) {
    newFiber.index = newIndex;
    if (!shouldTrackSideEffects) {
      // While hydrating, useId has to know which fibers are items of a list.
      newFiber.flags |= Forked;
      return lastPlacedIndex;
    }
    const current = newFiber.alternate;
    if (current === null) {
      newFiber.flags |= Placement | PlacementDEV;
    } else if (current.index < lastPlacedIndex) {
      // A move, not a mount: PlacementDEV would make StrictMode rerun the subtree's effects.
      newFiber.flags |= Placement;
    } else {
      return current.index;
    }
    return lastPlacedIndex;
  }

  function placeSingleChild(newFiber) {
    if (shouldTrackSideEffects && newFiber.alternate === null) {
      newFiber.flags |= Placement | PlacementDEV;
    }
    return newFiber;
  }

  function reconcileSingleTextNode(
    returnFiber,
    currentFirstChild,
    textContent,
    lanes,
  ) {
    if (currentFirstChild !== null && currentFirstChild.tag === HostText) {
      deleteRemainingChildren(returnFiber, currentFirstChild.sibling);
      const existing = useFiber(currentFirstChild, textContent);
      existing.return = returnFiber;
      return existing;
    }
    deleteRemainingChildren(returnFiber, currentFirstChild);
    return attach(
      returnFiber,
      createFiberFromText(textContent, returnFiber.mode, lanes),
      true,
    );
  }

  function reconcileSingleElement(
    returnFiber,
    currentFirstChild,
    element,
    lanes,
  ) {
    const key = element.key;
    const isFragment = element.type === REACT_FRAGMENT_TYPE;
    let child = currentFirstChild;
    while (child !== null) {
      if (
        child.key === key ||
        (enableOptimisticKey && child.key === REACT_OPTIMISTIC_KEY)
      ) {
        if (
          isFragment
            ? child.tag === Fragment
            : canReuseForElement(child, element)
        ) {
          deleteRemainingChildren(returnFiber, child.sibling);
          const existing = reuseForElement(
            returnFiber,
            child,
            element,
            isFragment ? element.props.children : element.props,
          );
          if (enableOptimisticKey) {
            existing.key = key;
          }
          if (isFragment) {
            validateFragmentProps(element, existing, returnFiber);
          }
          return existing;
        }
        deleteRemainingChildren(returnFiber, child);
        break;
      }
      deleteChild(returnFiber, child);
      child = child.sibling;
    }
    return updateElement(returnFiber, null, element, lanes);
  }

  function reconcileSinglePortal(returnFiber, currentFirstChild, portal, lanes) {
    const key = portal.key;
    let child = currentFirstChild;
    while (child !== null) {
      if (
        child.key === key ||
        (enableOptimisticKey && child.key === REACT_OPTIMISTIC_KEY)
      ) {
        if (isSamePortal(child, portal)) {
          deleteRemainingChildren(returnFiber, child.sibling);
          const existing = useFiber(child, portal.children || []);
          if (enableOptimisticKey) {
            existing.key = key;
          }
          existing.return = returnFiber;
          return existing;
        }
        deleteRemainingChildren(returnFiber, child);
        break;
      }
      deleteChild(returnFiber, child);
      child = child.sibling;
    }
    const created = createFiberFromPortal(portal, returnFiber.mode, lanes);
    created.return = returnFiber;
    return created;
  }

  // Matches each item with the old child at its position for as long as that fits; fibers
  // have no back pointers to search from the end. From the first misfit on, the old children
  // that are left are looked up by key in a Map, which finds the moves.
  function reconcileChildrenList(
    returnFiber,
    currentFirstChild,
    newChildren,
    lanes,
  ) {
    const array: null | Array<any> = isArray(newChildren) ? newChildren : null;
    const iterator =
      array === null ? getChildrenIterator(returnFiber, newChildren) : null;

    let knownKeys: Set<string> | null = null;
    let firstNewFiber: Fiber | null = null;
    let previousNewFiber: Fiber | null = null;
    // The first old child that no item has been matched with yet.
    let oldFiber = currentFirstChild;
    // Non-null from the first item on that did not fit its slot.
    let existingChildren: any = null;
    let lastPlacedIndex = 0;
    let newIdx = 0;
    for (; ; newIdx++) {
      let newChild;
      if (array !== null) {
        if (newIdx === array.length) {
          break;
        }
        newChild = array[newIdx];
      } else {
        const step = (iterator as any).next();
        if (step.done) {
          break;
        }
        newChild = step.value;
      }

      let newFiber: any = null;
      let slotFiber = null;
      if (existingChildren === null && oldFiber !== null) {
        // An old child from further down the list leaves this slot without an old fiber.
        slotFiber = oldFiber.index > newIdx ? null : oldFiber;
        newFiber = reconcileChild(
          returnFiber,
          SLOT,
          slotFiber,
          newIdx,
          newChild,
          lanes,
        );
        if (newFiber === null) {
          existingChildren = mapRemainingChildren(oldFiber);
        } else if (slotFiber !== null) {
          oldFiber = oldFiber.sibling;
        }
      }
      const fitsSlot = newFiber !== null;
      if (!fitsSlot) {
        newFiber = reconcileChild(
          returnFiber,
          existingChildren !== null ? KEYED : INSERT,
          existingChildren,
          newIdx,
          newChild,
          lanes,
        );
        if (newFiber === null) {
          continue;
        }
      }

      if (__DEV__) {
        knownKeys = warnOnInvalidKey(
          returnFiber,
          newFiber,
          newChild,
          knownKeys,
        );
      }
      if (shouldTrackSideEffects) {
        const current = newFiber.alternate;
        if (fitsSlot) {
          if (slotFiber !== null && current === null) {
            deleteChild(returnFiber, slotFiber);
          }
        } else if (current !== null) {
          // The fiber is reused, so it is not among the ones to delete below.
          const key = current.key;
          existingChildren.delete(
            key === null
              ? newIdx
              : enableOptimisticKey && key === REACT_OPTIMISTIC_KEY
                ? -newIdx - 1
                : key,
          );
        }
      }
      lastPlacedIndex = placeChild(newFiber, lastPlacedIndex, newIdx);
      if (previousNewFiber === null) {
        firstNewFiber = newFiber;
      } else {
        previousNewFiber.sibling = newFiber;
      }
      previousNewFiber = newFiber;
    }

    if (existingChildren === null) {
      deleteRemainingChildren(returnFiber, oldFiber);
    } else if (shouldTrackSideEffects) {
      existingChildren.forEach(child => deleteChild(returnFiber, child));
    }

    if (getIsHydrating()) {
      pushTreeFork(returnFiber, newIdx);
    }
    return firstNewFiber;
  }

  // Returns the child's fiber, or null for an empty child and for a list item that does not
  // fit its slot; see SINGLE for `mode` and `old`. Lazy elements, thenables and contexts are
  // unwrapped, however deep, and reconciled as what they hold.
  function reconcileChild(returnFiber, mode, old, newIdx, newChild, lanes) {
    if (
      mode === SINGLE &&
      typeof newChild === 'object' &&
      newChild !== null &&
      newChild.type === REACT_FRAGMENT_TYPE &&
      newChild.key === null &&
      newChild.props.ref === undefined
    ) {
      // An unkeyed fragment without a ref at the top stands for its children. A fragment
      // inside it does not, hence no recursion.
      validateFragmentProps(newChild, null, returnFiber);
      newChild = newChild.props.children;
    }

    if (
      (typeof newChild === 'string' && newChild !== '') ||
      typeof newChild === 'number' ||
      typeof newChild === 'bigint'
    ) {
      const text = '' + newChild;
      if (mode === SINGLE) {
        return placeSingleChild(
          reconcileSingleTextNode(returnFiber, old, text, lanes),
        );
      }
      const match = findOld(mode, old, newIdx, null, false);
      return match === undefined
        ? null
        : updateTextNode(returnFiber, match, text, lanes);
    }

    if (typeof newChild === 'object' && newChild !== null) {
      // A throw leaves the debug info as it is, for the fiber reconcileChildFibers makes of it.
      const prevDebugInfo = currentDebugInfo;
      let result = null;
      const kind = newChild.$$typeof;
      if (kind === REACT_ELEMENT_TYPE) {
        if (mode === SINGLE) {
          pushDebugInfo(newChild._debugInfo);
          result = placeSingleChild(
            reconcileSingleElement(returnFiber, old, newChild, lanes),
          );
        } else {
          const match = findOld(mode, old, newIdx, newChild.key, true);
          if (match === undefined) {
            return null;
          }
          pushDebugInfo(newChild._debugInfo);
          // An inserted Fragment element is not validated and keeps the element's owner.
          result =
            mode === INSERT
              ? insertElement(returnFiber, newChild, lanes)
              : updateElement(returnFiber, match, newChild, lanes);
        }
      } else if (kind === REACT_PORTAL_TYPE) {
        if (mode === SINGLE) {
          result = placeSingleChild(
            reconcileSinglePortal(returnFiber, old, newChild, lanes),
          );
        } else {
          const match = findOld(mode, old, newIdx, newChild.key, true);
          if (match === undefined) {
            return null;
          }
          result = updatePortal(returnFiber, match, newChild, lanes);
        }
      } else if (kind === REACT_LAZY_TYPE) {
        pushDebugInfo(newChild._debugInfo);
        result = reconcileChild(
          returnFiber,
          mode,
          old,
          newIdx,
          resolveLazy(newChild),
          lanes,
        );
      } else if (
        isArray(newChild) ||
        getIteratorFn(newChild) ||
        (enableAsyncIterableChildren &&
          typeof newChild[ASYNC_ITERATOR] === 'function')
      ) {
        if (mode === SINGLE) {
          // The debug info of the list is on the Fragment fiber that was made for it.
          result = reconcileChildrenList(returnFiber, old, newChild, lanes);
        } else {
          const match = findOld(mode, old, newIdx, null, false);
          if (match === undefined) {
            return null;
          }
          pushDebugInfo(newChild._debugInfo);
          result = updateFragment(returnFiber, match, newChild, lanes, null);
        }
      } else if (typeof newChild.then === 'function') {
        pushDebugInfo(newChild._debugInfo);
        result = reconcileChild(
          returnFiber,
          mode,
          old,
          newIdx,
          unwrapThenable(newChild),
          lanes,
        );
      } else if (kind === REACT_CONTEXT_TYPE) {
        result = reconcileChild(
          returnFiber,
          mode,
          old,
          newIdx,
          readContextDuringReconciliation(returnFiber, newChild, lanes),
          lanes,
        );
      } else {
        runInDebugTask(throwOnInvalidObjectType, returnFiber, newChild);
      }
      currentDebugInfo = prevDebugInfo;
      return result;
    }

    if (__DEV__) {
      if (typeof newChild === 'function') {
        runInDebugTask(warnOnFunctionType, returnFiber, newChild);
      }
      if (typeof newChild === 'symbol') {
        runInDebugTask(warnOnSymbolType, returnFiber, newChild);
      }
    }
    return mode === SINGLE ? deleteRemainingChildren(returnFiber, old) : null;
  }

  return function reconcileChildFibers(
    returnFiber,
    currentFirstChild,
    newChild,
    lanes,
  ) {
    const prevDebugInfo = currentDebugInfo;
    currentDebugInfo = null;
    try {
      thenableIndexCounter = 0;
      const firstChildFiber = reconcileChild(
        returnFiber,
        SINGLE,
        currentFirstChild,
        0,
        newChild,
        lanes,
      );
      thenableState = null;
      return firstChildFiber;
    } catch (x) {
      if (x === SuspenseException || x === SuspenseActionException) {
        // The work loop has to read the suspended state and replay.
        throw x;
      }
      // An error of a child, not of the component being rendered: as a child that throws when
      // it begins, that component can still handle it.
      const throwFiber = createFiberFromThrow(x, returnFiber.mode, lanes);
      throwFiber.return = returnFiber;
      if (__DEV__) {
        const debugInfo = (throwFiber._debugInfo = currentDebugInfo);
        // Who made the error is unknown: the nearest Server Component with a stack stands in,
        // else the parent's owner.
        throwFiber._debugOwner = returnFiber._debugOwner;
        throwFiber._debugTask = returnFiber._debugTask;
        if (debugInfo != null) {
          for (let i = debugInfo.length - 1; i >= 0; i--) {
            const info: any = debugInfo[i];
            if (typeof info.stack === 'string') {
              throwFiber._debugOwner = info;
              throwFiber._debugTask = info.debugTask;
              break;
            }
          }
        }
      }
      return throwFiber;
    } finally {
      currentDebugInfo = prevDebugInfo;
    }
  };
}

export const reconcileChildFibers: ChildReconciler =
  createChildReconciler(true);
export const mountChildFibers: ChildReconciler = createChildReconciler(false);

export function resetChildReconcilerOnUnwind(): void {
  thenableState = null;
  thenableIndexCounter = 0;
}

export function cloneChildFibers(
  current: Fiber | null,
  workInProgress: Fiber,
): void {
  if (current !== null && workInProgress.child !== current.child) {
    throw new Error('Resuming work not yet implemented.');
  }
  let previousClone = null;
  let child = workInProgress.child;
  while (child !== null) {
    // The clone of the last child takes over that child's sibling, which is null.
    const clone = createWorkInProgress(child, child.pendingProps);
    clone.return = workInProgress;
    if (previousClone === null) {
      workInProgress.child = clone;
    } else {
      previousClone.sibling = clone;
    }
    previousClone = clone;
    child = child.sibling;
  }
}

export function resetChildFibers(workInProgress: Fiber, lanes: Lanes): void {
  let child = workInProgress.child;
  while (child !== null) {
    resetWorkInProgress(child, lanes);
    child = child.sibling;
  }
}

function isGeneratorFunction(type) {
  const tag = Object.prototype.toString.call(type);
  return (
    tag === '[object GeneratorFunction]' ||
    tag === '[object AsyncGeneratorFunction]'
  );
}

function validateSuspenseListNestedChild(childSlot, index) {
  if (__DEV__) {
    const isAnArray = isArray(childSlot);
    const isAsyncIterable =
      enableAsyncIterableChildren &&
      typeof childSlot === 'object' &&
      childSlot !== null &&
      typeof childSlot[ASYNC_ITERATOR] === 'function';
    if (
      isAnArray ||
      isAsyncIterable ||
      typeof getIteratorFn(childSlot) === 'function'
    ) {
      const type = isAnArray
        ? 'array'
        : isAsyncIterable
          ? 'async iterable'
          : 'iterable';
      console.error(
        'A nested %s was passed to row #%s in <SuspenseList />. Wrap it in ' +
          'an additional SuspenseList to configure its revealOrder: ' +
          '<SuspenseList revealOrder=...> ... ' +
          '<SuspenseList revealOrder=...>{%s}</SuspenseList> ... ' +
          '</SuspenseList>',
        type,
        index,
        type,
      );
      return false;
    }
  }
  return true;
}

export function validateSuspenseListChildren(
  children: any,
  revealOrder: SuspenseListRevealOrder,
) {
  if (__DEV__) {
    if (
      (revealOrder != null &&
        revealOrder !== 'forwards' &&
        revealOrder !== 'backwards' &&
        revealOrder !== 'unstable_legacy-backwards') ||
      children === undefined ||
      children === null ||
      children === false
    ) {
      return;
    }
    const iteratorFn = getIteratorFn(children);
    if (typeof iteratorFn === 'function') {
      const rows = iteratorFn.call(children);
      if (rows) {
        let index = 0;
        for (let step = rows.next(); !step.done; step = rows.next()) {
          if (!validateSuspenseListNestedChild(step.value, index++)) {
            return;
          }
        }
      }
    } else if (
      enableAsyncIterableChildren &&
      typeof children[ASYNC_ITERATOR] === 'function'
    ) {
      // TODO: a nested array inside an async iterable gets no warning.
    } else if (
      enableAsyncIterableChildren &&
      children.$$typeof === REACT_ELEMENT_TYPE &&
      typeof children.type === 'function' &&
      isGeneratorFunction(children.type)
    ) {
      console.error(
        'A generator Component was passed to a <SuspenseList revealOrder="%s" />. ' +
          'This is not supported as a way to generate lists. Instead, pass an ' +
          'iterable as the children.',
        revealOrder,
      );
    } else {
      console.error(
        'A single row was passed to a <SuspenseList revealOrder="%s" />. ' +
          'This is not useful since it needs multiple rows. ' +
          'Did you mean to pass multiple children or an array?',
        revealOrder,
      );
    }
  }
}
