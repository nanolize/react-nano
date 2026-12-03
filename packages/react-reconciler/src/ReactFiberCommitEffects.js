/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {getViewTransitionName} from './ReactFiberViewTransitionComponent';
import {
  enableProfilerTimer,
  enableProfilerCommitHooks,
  enableProfilerNestedUpdatePhase,
  enableSchedulingProfiler,
  enableViewTransition,
} from 'shared/ReactFeatureFlags';
import {
  ClassComponent,
  Fragment,
  HostComponent,
  HostHoistable,
  HostSingleton,
  ViewTransitionComponent,
} from './ReactWorkTags';
import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import {resolveClassComponentProps} from './ReactFiberClassComponent';
import {
  recordEffectDuration,
  startEffectTimer,
  isCurrentUpdateNested,
} from './ReactProfilerTimer';
import {NoMode, ProfileMode} from './ReactTypeOfMode';
import {
  commitCallbacks,
  commitHiddenCallbacks,
} from './ReactFiberClassUpdateQueue';
import {
  getPublicInstance,
  createViewTransitionInstance,
  createFragmentInstance,
} from './ReactFiberConfig';
import {
  captureCommitPhaseError,
  setIsRunningInsertionEffect,
} from './ReactFiberWorkLoop';
import {
  Layout as HookLayout,
  Insertion as HookInsertion,
  Passive as HookPassive,
} from './ReactHookEffectTags';
import {didWarnAboutReassigningProps} from './ReactFiberBeginWork';
import {
  markComponentPassiveEffectMountStarted,
  markComponentPassiveEffectMountStopped,
  markComponentPassiveEffectUnmountStarted,
  markComponentPassiveEffectUnmountStopped,
  markComponentLayoutEffectMountStarted,
  markComponentLayoutEffectMountStopped,
  markComponentLayoutEffectUnmountStarted,
  markComponentLayoutEffectUnmountStopped,
} from './ReactFiberDevToolsHook';
import {
  callComponentDidMountInDEV,
  callComponentDidUpdateInDEV,
  callComponentWillUnmountInDEV,
  callCreateInDEV,
  callDestroyInDEV,
} from './ReactFiberCallUserSpace';
import {runWithFiberInDEV} from './ReactCurrentFiber';

const shouldProfile = fiber =>
  enableProfilerTimer &&
  enableProfilerCommitHooks &&
  (fiber.mode & ProfileMode) !== NoMode;

// Calls fn(a, b, c, d); on a profiled fiber the time it takes is added to the fiber's effect duration.
function measured(fiber, fn, a, b, c, d) {
  if (!shouldProfile(fiber)) {
    return fn(a, b, c, d);
  }
  try {
    startEffectTimer();
    return fn(a, b, c, d);
  } finally {
    recordEffectDuration(fiber);
  }
}

// Calls fn(a, b, c, d) for `fiber`; what it throws goes to the nearest error boundary.
function guarded(fiber, fn, a, b, c, d) {
  try {
    if (__DEV__) {
      runWithFiberInDEV(fiber, fn, a, b, c, d);
    } else {
      fn(a, b, c, d);
    }
  } catch (error) {
    captureCommitPhaseError(fiber, fiber.return, error);
  }
}

// Scheduling profiler marks exist for passive and layout effects only.
function markEffect(flags, markPassive, markLayout, fiber) {
  if (enableSchedulingProfiler) {
    if (flags & HookPassive) {
      markPassive(fiber);
    } else if (flags & HookLayout) {
      markLayout(fiber);
    }
  }
}

function warnAboutEffectResult(finishedWork, effect, destroy) {
  const hookName =
    effect.tag & HookLayout
      ? 'useLayoutEffect'
      : effect.tag & HookInsertion
        ? 'useInsertionEffect'
        : 'useEffect';
  let addendum;
  if (destroy === null) {
    addendum =
      ' You returned null. If your effect does not require clean up, return undefined (or nothing).';
  } else if (typeof destroy.then === 'function') {
    addendum =
      `\n\nIt looks like you wrote ${hookName}(async () => ...) or returned a Promise. ` +
      'Instead, write the async function inside your effect and call it immediately:\n\n' +
      `${hookName}(() => {\n` +
      '  async function fetchData() {\n' +
      '    // You can await here\n' +
      '    const response = await MyAPI.getData(someId);\n' +
      '    // ...\n' +
      '  }\n' +
      '  fetchData();\n' +
      "}, [someId]); // Or [] if effect doesn't need props or state\n\n" +
      'Learn more about data fetching with Hooks: https://react.dev/link/hooks-data-fetching';
  } else {
    addendum = ' You returned: ' + destroy;
  }
  runWithFiberInDEV(
    finishedWork,
    (name, detail) => {
      console.error(
        '%s must not return anything besides a function, which is used for clean-up.%s',
        name,
        detail,
      );
    },
    hookName,
    addendum,
  );
}

function mountEffect(flags, finishedWork, effect) {
  const isInsertion = (flags & HookInsertion) !== 0;
  markEffect(
    flags,
    markComponentPassiveEffectMountStarted,
    markComponentLayoutEffectMountStarted,
    finishedWork,
  );

  let destroy;
  if (__DEV__) {
    if (isInsertion) {
      setIsRunningInsertionEffect(true);
    }
    destroy = runWithFiberInDEV(finishedWork, callCreateInDEV, effect);
    if (isInsertion) {
      setIsRunningInsertionEffect(false);
    }
  } else {
    const inst = effect.inst;
    destroy = inst.destroy = (0, effect.create)();
  }

  markEffect(
    flags,
    markComponentPassiveEffectMountStopped,
    markComponentLayoutEffectMountStopped,
  );

  if (__DEV__ && destroy !== undefined && typeof destroy !== 'function') {
    warnAboutEffectResult(finishedWork, effect, destroy);
  }
}

// The effects whose tag has all of `flags` fire, in the order of the list. `lastEffect`
// closes a circular list.
export function commitHookEffectListMount(flags, finishedWork) {
  try {
    const queue = finishedWork.updateQueue;
    const last = queue !== null ? queue.lastEffect : null;
    if (last !== null) {
      let effect = last;
      do {
        effect = effect.next;
        if ((effect.tag & flags) === flags) {
          mountEffect(flags, finishedWork, effect);
        }
      } while (effect !== last);
    }
  } catch (error) {
    captureCommitPhaseError(finishedWork, finishedWork.return, error);
  }
}

function unmountEffect(flags, finishedWork, nearestMountedAncestor, destroy) {
  const isInsertion = (flags & HookInsertion) !== 0;
  markEffect(
    flags,
    markComponentPassiveEffectUnmountStarted,
    markComponentLayoutEffectUnmountStarted,
    finishedWork,
  );

  if (__DEV__) {
    if (isInsertion) {
      setIsRunningInsertionEffect(true);
    }
    runWithFiberInDEV(
      finishedWork,
      callDestroyInDEV,
      finishedWork,
      nearestMountedAncestor,
      destroy,
    );
    if (isInsertion) {
      setIsRunningInsertionEffect(false);
    }
  } else {
    try {
      destroy();
    } catch (error) {
      captureCommitPhaseError(finishedWork, nearestMountedAncestor, error);
    }
  }

  markEffect(
    flags,
    markComponentPassiveEffectUnmountStopped,
    markComponentLayoutEffectUnmountStopped,
  );
}

export function commitHookEffectListUnmount(
  flags,
  finishedWork,
  nearestMountedAncestor,
) {
  try {
    const queue = finishedWork.updateQueue;
    const last = queue !== null ? queue.lastEffect : null;
    if (last !== null) {
      let effect = last;
      do {
        effect = effect.next;
        if ((effect.tag & flags) === flags) {
          const inst = effect.inst;
          const destroy = inst.destroy;
          if (destroy !== undefined) {
            inst.destroy = undefined;
            unmountEffect(flags, finishedWork, nearestMountedAncestor, destroy);
          }
        }
      } while (effect !== last);
    }
  } catch (error) {
    captureCommitPhaseError(finishedWork, finishedWork.return, error);
  }
}

function commitHookMountEffects(finishedWork, hookFlags) {
  measured(finishedWork, commitHookEffectListMount, hookFlags, finishedWork);
}

function commitHookUnmountEffects(
  finishedWork,
  nearestMountedAncestor,
  hookFlags,
) {
  measured(
    finishedWork,
    commitHookEffectListUnmount,
    hookFlags,
    finishedWork,
    nearestMountedAncestor,
  );
}

export {
  commitHookMountEffects as commitHookLayoutEffects,
  commitHookMountEffects as commitHookPassiveMountEffects,
  commitHookUnmountEffects as commitHookLayoutUnmountEffects,
  commitHookUnmountEffects as commitHookPassiveUnmountEffects,
};

// DEV: the instance should still hold what was memoized when `phase` begins.
function warnIfInstanceDiverged(finishedWork, phase) {
  if (
    finishedWork.type.defaultProps ||
    'ref' in finishedWork.memoizedProps ||
    didWarnAboutReassigningProps
  ) {
    return;
  }
  const instance = finishedWork.stateNode;
  const check = (field, memoized) => {
    if (instance[field] !== memoized) {
      console.error(
        `Expected %s ${field} to match memoized ${field} before ${phase}. ` +
          'This might either be because of a bug in React, or because ' +
          `a component reassigns its own \`this.${field}\`. Please file an issue.`,
        getComponentNameFromFiber(finishedWork) || 'instance',
      );
    }
  };
  check('props', finishedWork.memoizedProps);
  check('state', finishedWork.memoizedState);
}

function callDidMount(finishedWork, instance) {
  if (__DEV__) {
    runWithFiberInDEV(
      finishedWork,
      callComponentDidMountInDEV,
      finishedWork,
      instance,
    );
  } else {
    try {
      instance.componentDidMount();
    } catch (error) {
      captureCommitPhaseError(finishedWork, finishedWork.return, error);
    }
  }
}

function callDidUpdate(finishedWork, instance, prevProps, prevState) {
  const snapshot = instance.__reactInternalSnapshotBeforeUpdate;
  if (__DEV__) {
    runWithFiberInDEV(
      finishedWork,
      callComponentDidUpdateInDEV,
      finishedWork,
      instance,
      prevProps,
      prevState,
      snapshot,
    );
  } else {
    try {
      instance.componentDidUpdate(prevProps, prevState, snapshot);
    } catch (error) {
      captureCommitPhaseError(finishedWork, finishedWork.return, error);
    }
  }
}

export function commitClassLayoutLifecycles(finishedWork, current) {
  const instance = finishedWork.stateNode;
  if (current === null) {
    if (__DEV__) {
      warnIfInstanceDiverged(finishedWork, 'componentDidMount');
    }
    measured(finishedWork, callDidMount, finishedWork, instance);
  } else {
    const prevProps = resolveClassComponentProps(
      finishedWork.type,
      current.memoizedProps,
    );
    if (__DEV__) {
      warnIfInstanceDiverged(finishedWork, 'componentDidUpdate');
    }
    measured(
      finishedWork,
      callDidUpdate,
      finishedWork,
      instance,
      prevProps,
      current.memoizedState,
    );
  }
}

export function commitClassDidMount(finishedWork) {
  const instance = finishedWork.stateNode;
  if (typeof instance.componentDidMount === 'function') {
    callDidMount(finishedWork, instance);
  }
}

export function commitClassCallbacks(finishedWork) {
  const updateQueue = finishedWork.updateQueue;
  if (updateQueue !== null) {
    if (__DEV__) {
      warnIfInstanceDiverged(finishedWork, 'processing the update queue');
    }
    guarded(finishedWork, commitCallbacks, updateQueue, finishedWork.stateNode);
  }
}

export function commitClassHiddenCallbacks(finishedWork) {
  const updateQueue = finishedWork.updateQueue;
  if (updateQueue !== null) {
    guarded(
      finishedWork,
      commitHiddenCallbacks,
      updateQueue,
      finishedWork.stateNode,
    );
  }
}

export function commitRootCallbacks(finishedWork) {
  const updateQueue = finishedWork.updateQueue;
  if (updateQueue !== null) {
    // The callbacks of root.render() are called with the root's first child instance, if any.
    const child = finishedWork.child;
    let instance = null;
    if (child !== null) {
      const tag = child.tag;
      if (tag === HostSingleton || tag === HostComponent) {
        instance = getPublicInstance(child.stateNode);
      } else if (tag === ClassComponent) {
        instance = child.stateNode;
      }
    }
    guarded(finishedWork, commitCallbacks, updateQueue, instance);
  }
}

const warnedUndefinedSnapshot = new Set();

function callGetSnapshotBeforeUpdates(instance, prevProps, prevState) {
  return instance.getSnapshotBeforeUpdate(prevProps, prevState);
}

export function commitClassSnapshot(finishedWork, current) {
  const prevProps = current.memoizedProps;
  const prevState = current.memoizedState;
  const instance = finishedWork.stateNode;
  if (__DEV__) {
    warnIfInstanceDiverged(finishedWork, 'getSnapshotBeforeUpdate');
  }
  try {
    const resolvedPrevProps = resolveClassComponentProps(
      finishedWork.type,
      prevProps,
    );
    let snapshot;
    if (__DEV__) {
      snapshot = runWithFiberInDEV(
        finishedWork,
        callGetSnapshotBeforeUpdates,
        instance,
        resolvedPrevProps,
        prevState,
      );
      const type = finishedWork.type;
      if (snapshot === undefined && !warnedUndefinedSnapshot.has(type)) {
        warnedUndefinedSnapshot.add(type);
        runWithFiberInDEV(finishedWork, () => {
          console.error(
            '%s.getSnapshotBeforeUpdate(): A snapshot value (or null) must be returned. You have returned undefined.',
            getComponentNameFromFiber(finishedWork),
          );
        });
      }
    } else {
      snapshot = callGetSnapshotBeforeUpdates(
        instance,
        resolvedPrevProps,
        prevState,
      );
    }
    instance.__reactInternalSnapshotBeforeUpdate = snapshot;
  } catch (error) {
    captureCommitPhaseError(finishedWork, finishedWork.return, error);
  }
}

function callWillUnmount(current, nearestMountedAncestor, instance) {
  if (__DEV__) {
    runWithFiberInDEV(
      current,
      callComponentWillUnmountInDEV,
      current,
      nearestMountedAncestor,
      instance,
    );
  } else {
    try {
      instance.componentWillUnmount();
    } catch (error) {
      captureCommitPhaseError(current, nearestMountedAncestor, error);
    }
  }
}

export function safelyCallComponentWillUnmount(
  current,
  nearestMountedAncestor,
  instance,
) {
  instance.props = resolveClassComponentProps(
    current.type,
    current.memoizedProps,
  );
  instance.state = current.memoizedState;
  measured(current, callWillUnmount, current, nearestMountedAncestor, instance);
}

// What a ref to this fiber points at.
function getRefTarget(finishedWork) {
  const stateNode = finishedWork.stateNode;
  switch (finishedWork.tag) {
    case HostHoistable:
    case HostSingleton:
    case HostComponent:
      return getPublicInstance(stateNode);
    case ViewTransitionComponent:
      if (enableViewTransition) {
        // The ref object is replaced whenever the transition name changes.
        const name = getViewTransitionName(finishedWork.memoizedProps, stateNode);
        if (stateNode.ref === null || stateNode.ref.name !== name) {
          stateNode.ref = createViewTransitionInstance(name);
        }
        return stateNode.ref;
      }
      return stateNode;
    case Fragment:
      if (stateNode === null) {
        finishedWork.stateNode = createFragmentInstance(finishedWork);
      }
      return finishedWork.stateNode;
    default:
      return stateNode;
  }
}

function callRefAndKeepCleanup(finishedWork, ref, target) {
  finishedWork.refCleanup = ref(target);
}

function commitAttachRef(finishedWork) {
  const ref = finishedWork.ref;
  if (ref === null) {
    return;
  }
  const target = getRefTarget(finishedWork);
  if (typeof ref === 'function') {
    measured(finishedWork, callRefAndKeepCleanup, finishedWork, ref, target);
    return;
  }
  if (__DEV__) {
    if (typeof ref === 'string') {
      console.error('String refs are no longer supported.');
    } else if (!ref.hasOwnProperty('current')) {
      console.error(
        'Unexpected ref object provided for %s. Use either a ref-setter function or React.createRef().',
        getComponentNameFromFiber(finishedWork),
      );
    }
  }
  ref.current = target;
}

export function safelyAttachRef(current, nearestMountedAncestor) {
  try {
    if (__DEV__) {
      runWithFiberInDEV(current, commitAttachRef, current);
    } else {
      commitAttachRef(current);
    }
  } catch (error) {
    captureCommitPhaseError(current, nearestMountedAncestor, error);
  }
}

function callRefCleanup(current, refCleanup) {
  if (__DEV__) {
    runWithFiberInDEV(current, refCleanup);
  } else {
    refCleanup();
  }
}

function callRefWithNull(current, ref) {
  if (__DEV__) {
    runWithFiberInDEV(current, ref, null);
  } else {
    ref(null);
  }
}

export function safelyDetachRef(current, nearestMountedAncestor) {
  const ref = current.ref;
  if (ref === null) {
    return;
  }
  const refCleanup = current.refCleanup;
  const hasCleanup = typeof refCleanup === 'function';
  if (!hasCleanup && typeof ref !== 'function') {
    ref.current = null;
    return;
  }
  try {
    // A callback ref that returned a cleanup function is not called again with null.
    if (hasCleanup) {
      measured(current, callRefCleanup, current, refCleanup);
    } else {
      measured(current, callRefWithNull, current, ref);
    }
  } catch (error) {
    captureCommitPhaseError(current, nearestMountedAncestor, error);
  } finally {
    if (hasCleanup) {
      current.refCleanup = null;
      const alternate = current.alternate;
      if (alternate != null) {
        alternate.refCleanup = null;
      }
    }
  }
}

function getProfilerPhase(current) {
  if (enableProfilerNestedUpdatePhase && isCurrentUpdateNested()) {
    return 'nested-update';
  }
  return current === null ? 'mount' : 'update';
}

function commitProfiler(finishedWork, current, commitStartTime, effectDuration) {
  const {id, onCommit, onRender} = finishedWork.memoizedProps;
  const phase = getProfilerPhase(current);
  if (typeof onRender === 'function') {
    onRender(
      id,
      phase,
      finishedWork.actualDuration,
      finishedWork.treeBaseDuration,
      finishedWork.actualStartTime,
      commitStartTime,
    );
  }
  if (enableProfilerCommitHooks && typeof onCommit === 'function') {
    onCommit(id, phase, effectDuration, commitStartTime);
  }
}

export function commitProfilerUpdate(
  finishedWork,
  current,
  commitStartTime,
  effectDuration,
) {
  if (enableProfilerTimer) {
    guarded(
      finishedWork,
      commitProfiler,
      finishedWork,
      current,
      commitStartTime,
      effectDuration,
    );
  }
}

function commitProfilerPostCommitImpl(
  finishedWork,
  current,
  commitStartTime,
  passiveEffectDuration,
) {
  const {id, onPostCommit} = finishedWork.memoizedProps;
  const phase = getProfilerPhase(current);
  if (typeof onPostCommit === 'function') {
    onPostCommit(id, phase, passiveEffectDuration, commitStartTime);
  }
}

export function commitProfilerPostCommit(
  finishedWork,
  current,
  commitStartTime,
  passiveEffectDuration,
) {
  guarded(
    finishedWork,
    commitProfilerPostCommitImpl,
    finishedWork,
    current,
    commitStartTime,
    passiveEffectDuration,
  );
}
