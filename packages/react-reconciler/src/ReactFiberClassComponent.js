/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {
  LayoutStatic,
  Update,
  Snapshot,
  MountLayoutDev,
} from './ReactFiberFlags';
import {
  disableLegacyContext,
  enableSchedulingProfiler,
} from 'shared/ReactFeatureFlags';
import ReactStrictModeWarnings from './ReactStrictModeWarnings';
import {get as getInstance, set as setInstance} from 'shared/ReactInstanceMap';
import shallowEqual from 'shared/shallowEqual';
import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import getComponentNameFromType from 'shared/getComponentNameFromType';
import assign from 'shared/assign';
import isArray from 'shared/isArray';
import {REACT_CONTEXT_TYPE, REACT_CONSUMER_TYPE} from 'shared/ReactSymbols';
import {NoMode, StrictLegacyMode, StrictEffectsMode} from './ReactTypeOfMode';
import {
  enqueueUpdate,
  entangleTransitions,
  processUpdateQueue,
  checkHasForceUpdateAfterProcessing,
  resetHasForceUpdateBeforeProcessing,
  createUpdate,
  ReplaceState,
  ForceUpdate,
  initializeUpdateQueue,
  cloneUpdateQueue,
  suspendIfUpdateReadFromEntangledAsyncAction,
} from './ReactFiberClassUpdateQueue';
import {NoLanes} from './ReactFiberLane';
import {
  cacheContext,
  getMaskedContext,
  getUnmaskedContext,
  hasContextChanged,
  emptyContextObject,
} from './ReactFiberLegacyContext';
import {readContext, checkIfContextChanged} from './ReactFiberNewContext';
import {requestUpdateLane, scheduleUpdateOnFiber} from './ReactFiberWorkLoop';
import {
  markForceUpdateScheduled,
  markStateUpdateScheduled,
  setIsStrictModeForDevtools,
} from './ReactFiberDevToolsHook';
import {startUpdateTimerByLane} from './ReactProfilerTimer';

const fakeInternalInstance = {};

// DEV warn-once registries. Keys are component names, except where noted.
const warnedStateAssignment = new Set();
const warnedUninitializedState = new Set();
const warnedSnapshotWithoutDidUpdate = new Set(); // constructors
const warnedLegacyLifecycles = new Set();
const warnedUndefinedDerivedState = new Set();
const warnedPropsAsState = new Set();
const warnedContextTypeAndContextTypes = new Set(); // constructors
const warnedContextTypes = new Set(); // constructors
const warnedChildContextTypes = new Set(); // constructors
const warnedInvalidContextType = new Set(); // constructors
const warnedInvalidCallback = new Set(); // String(callback)

if (__DEV__) {
  Object.freeze(fakeInternalInstance);
}

const isFn = value => typeof value === 'function';
const nameOf = ctor => getComponentNameFromType(ctor) || 'Component';

// True the first time `key` is seen in `registry`.
function firstTime(registry, key) {
  if (registry.has(key)) {
    return false;
  }
  registry.add(key);
  return true;
}

// DEV: in StrictLegacyMode, runs `fn` a second time with DevTools told to mute logs, and
// returns the second result.
function doubleInvokeInStrictMode(workInProgress, firstResult, fn) {
  if (__DEV__ && workInProgress.mode & StrictLegacyMode) {
    setIsStrictModeForDevtools(true);
    try {
      return fn();
    } finally {
      setIsStrictModeForDevtools(false);
    }
  }
  return firstResult;
}

function applyDerivedStateFromProps(
  workInProgress,
  ctor,
  getDerivedStateFromProps,
  nextProps,
) {
  const prevState = workInProgress.memoizedState;
  const derive = () => getDerivedStateFromProps(nextProps, prevState);
  const partialState = doubleInvokeInStrictMode(workInProgress, derive(), derive);
  if (__DEV__ && partialState === undefined) {
    const componentName = nameOf(ctor);
    if (firstTime(warnedUndefinedDerivedState, componentName)) {
      console.error(
        '%s.getDerivedStateFromProps(): A valid state object (or null) must be returned. You have returned undefined.',
        componentName,
      );
    }
  }
  const memoizedState =
    partialState == null ? prevState : assign({}, prevState, partialState);
  workInProgress.memoizedState = memoizedState;

  // With an empty queue the derived state is also the base state.
  if (workInProgress.lanes === NoLanes) {
    workInProgress.updateQueue.baseState = memoizedState;
  }
}

function scheduleClassUpdate(inst, tag, payload, callback, method) {
  const fiber = getInstance(inst);
  const lane = requestUpdateLane(fiber);

  const update = createUpdate(lane);
  if (tag !== null) {
    update.tag = tag;
  }
  if (tag !== ForceUpdate) {
    update.payload = payload;
  }
  if (callback !== undefined && callback !== null) {
    if (
      __DEV__ &&
      !isFn(callback) &&
      firstTime(warnedInvalidCallback, String(callback))
    ) {
      console.error(
        'Expected the last optional `callback` argument to be a function. Instead received: %s.',
        callback,
      );
    }
    update.callback = callback;
  }

  const root = enqueueUpdate(fiber, update, lane);
  if (root !== null) {
    startUpdateTimerByLane(lane, method, fiber);
    scheduleUpdateOnFiber(root, fiber, lane);
    entangleTransitions(root, fiber, lane);
  }

  if (enableSchedulingProfiler) {
    if (tag === ForceUpdate) {
      markForceUpdateScheduled(fiber, lane);
    } else {
      markStateUpdateScheduled(fiber, lane);
    }
  }
}

const classComponentUpdater = {
  enqueueSetState(inst, payload, callback) {
    scheduleClassUpdate(inst, null, payload, callback, 'this.setState()');
  },
  enqueueReplaceState(inst, payload, callback) {
    scheduleClassUpdate(
      inst,
      ReplaceState,
      payload,
      callback,
      'this.replaceState()',
    );
  },
  enqueueForceUpdate(inst, callback) {
    scheduleClassUpdate(inst, ForceUpdate, null, callback, 'this.forceUpdate()');
  },
};

function checkShouldComponentUpdate(
  workInProgress,
  ctor,
  oldProps,
  newProps,
  oldState,
  newState,
  nextContext,
) {
  const instance = workInProgress.stateNode;
  if (isFn(instance.shouldComponentUpdate)) {
    const ask = () =>
      instance.shouldComponentUpdate(newProps, newState, nextContext);
    const shouldUpdate = doubleInvokeInStrictMode(workInProgress, ask(), ask);
    if (__DEV__ && shouldUpdate === undefined) {
      console.error(
        '%s.shouldComponentUpdate(): Returned undefined instead of a boolean value. Make sure to return true or false.',
        nameOf(ctor),
      );
    }
    return shouldUpdate;
  }
  if (ctor.prototype && ctor.prototype.isPureReactComponent) {
    return !shallowEqual(oldProps, newProps) || !shallowEqual(oldState, newState);
  }
  return true;
}

// DEV only: reports mistakes in how the class and its instance are defined.
function checkClassInstance(workInProgress, ctor, newProps) {
  const instance = workInProgress.stateNode;
  const name = nameOf(ctor);
  const proto = ctor.prototype;

  if (!instance.render) {
    console.error(
      proto && isFn(proto.render)
        ? 'No `render` method found on the %s instance: did you accidentally return an object from the constructor?'
        : 'No `render` method found on the %s instance: you may have forgotten to define `render`.',
      name,
    );
  }
  if (
    instance.getInitialState &&
    !instance.getInitialState.isReactClassApproved &&
    !instance.state
  ) {
    console.error(
      'getInitialState was defined on %s, a plain JavaScript class. This is only supported for classes created using React.createClass. Did you mean to define a state property instead?',
      name,
    );
  }
  if (instance.getDefaultProps && !instance.getDefaultProps.isReactClassApproved) {
    console.error(
      'getDefaultProps was defined on %s, a plain JavaScript class. This is only supported for classes created using React.createClass. Use a static property to define defaultProps instead.',
      name,
    );
  }
  if (instance.contextType) {
    console.error(
      'contextType was defined as an instance property on %s. Use a static property to define contextType instead.',
      name,
    );
  }

  if (!disableLegacyContext) {
    if (instance.contextTypes) {
      console.error(
        'contextTypes was defined as an instance property on %s. Use a static property to define contextTypes instead.',
        name,
      );
    }
    if (
      ctor.contextType &&
      ctor.contextTypes &&
      firstTime(warnedContextTypeAndContextTypes, ctor)
    ) {
      console.error(
        '%s declares both contextTypes and contextType static properties. The legacy contextTypes property will be ignored.',
        name,
      );
    }
  }
  const removal = disableLegacyContext
    ? 'was removed in React 19'
    : 'will soon be removed';
  if (ctor.childContextTypes && firstTime(warnedChildContextTypes, ctor)) {
    console.error(
      `%s uses the legacy childContextTypes API which ${removal}. Use React.createContext() instead. (https://react.dev/link/legacy-context)`,
      name,
    );
  }
  if (ctor.contextTypes && firstTime(warnedContextTypes, ctor)) {
    console.error(
      `%s uses the legacy contextTypes API which ${removal}. Use React.createContext() with static contextType instead. (https://react.dev/link/legacy-context)`,
      name,
    );
  }

  if (isFn(instance.componentShouldUpdate)) {
    console.error(
      '%s has a method called componentShouldUpdate(). Did you mean shouldComponentUpdate()? The name is phrased as a question because the function is expected to return a value.',
      name,
    );
  }
  if (
    proto &&
    proto.isPureReactComponent &&
    typeof instance.shouldComponentUpdate !== 'undefined'
  ) {
    console.error(
      '%s has a method called shouldComponentUpdate(). shouldComponentUpdate should not be used when extending React.PureComponent. Please extend React.Component if shouldComponentUpdate is used.',
      getComponentNameFromType(ctor) || 'A pure component',
    );
  }
  if (isFn(instance.componentDidUnmount)) {
    console.error(
      '%s has a method called componentDidUnmount(). But there is no such lifecycle method. Did you mean componentWillUnmount()?',
      name,
    );
  }
  if (isFn(instance.componentDidReceiveProps)) {
    console.error(
      '%s has a method called componentDidReceiveProps(). But there is no such lifecycle method. ' +
        'If you meant to update the state in response to changing props, use componentWillReceiveProps(). ' +
        'If you meant to fetch data or run side-effects or mutations after React has updated the UI, use componentDidUpdate().',
      name,
    );
  }
  if (isFn(instance.componentWillRecieveProps)) {
    console.error(
      '%s has a method called componentWillRecieveProps(). Did you mean componentWillReceiveProps()?',
      name,
    );
  }
  if (isFn(instance.UNSAFE_componentWillRecieveProps)) {
    console.error(
      '%s has a method called UNSAFE_componentWillRecieveProps(). Did you mean UNSAFE_componentWillReceiveProps()?',
      name,
    );
  }
  if (instance.props !== undefined && instance.props !== newProps) {
    console.error(
      "When calling super() in `%s`, make sure to pass up the same props that your component's constructor was passed.",
      name,
    );
  }
  if (instance.defaultProps) {
    console.error(
      'Setting defaultProps as an instance property on %s is not supported and will be ignored. Instead, define defaultProps as a static property on %s.',
      name,
      name,
    );
  }
  if (
    isFn(instance.getSnapshotBeforeUpdate) &&
    !isFn(instance.componentDidUpdate) &&
    firstTime(warnedSnapshotWithoutDidUpdate, ctor)
  ) {
    console.error(
      '%s: getSnapshotBeforeUpdate() should be used with componentDidUpdate(). This component defines getSnapshotBeforeUpdate() only.',
      getComponentNameFromType(ctor),
    );
  }
  if (isFn(instance.getDerivedStateFromProps)) {
    console.error(
      '%s: getDerivedStateFromProps() is defined as an instance method and will be ignored. Instead, declare it as a static method.',
      name,
    );
  }
  if (isFn(instance.getDerivedStateFromError)) {
    console.error(
      '%s: getDerivedStateFromError() is defined as an instance method and will be ignored. Instead, declare it as a static method.',
      name,
    );
  }
  if (isFn(ctor.getSnapshotBeforeUpdate)) {
    console.error(
      '%s: getSnapshotBeforeUpdate() is defined as a static method and will be ignored. Instead, declare it as an instance method.',
      name,
    );
  }
  const state = instance.state;
  if (state && (typeof state !== 'object' || isArray(state))) {
    console.error('%s.state: must be set to an object or null', name);
  }
  if (
    isFn(instance.getChildContext) &&
    typeof ctor.childContextTypes !== 'object'
  ) {
    console.error(
      '%s.getChildContext(): childContextTypes must be defined in order to use getChildContext().',
      name,
    );
  }
}

function warnAboutInvalidContextType(ctor) {
  const contextType = ctor.contextType;
  const valid =
    contextType === null ||
    (contextType !== undefined && contextType.$$typeof === REACT_CONTEXT_TYPE);
  if (valid || !firstTime(warnedInvalidContextType, ctor)) {
    return;
  }
  let addendum;
  if (contextType === undefined) {
    addendum =
      ' However, it is set to undefined. This can be caused by a typo or by mixing up named and default imports. ' +
      'This can also happen due to a circular dependency, so try moving the createContext() call to a separate file.';
  } else if (typeof contextType !== 'object') {
    addendum = ` However, it is set to a ${typeof contextType}.`;
  } else if (contextType.$$typeof === REACT_CONSUMER_TYPE) {
    addendum = ' Did you accidentally pass the Context.Consumer instead?';
  } else {
    addendum = ` However, it is set to an object with keys {${Object.keys(contextType).join(', ')}}.`;
  }
  console.error(
    '%s defines an invalid contextType. contextType should point to the Context object returned by React.createContext().%s',
    nameOf(ctor),
    addendum,
  );
}

// Name of the legacy lifecycle the instance defines: the unprefixed one unless it is marked
// as a suppressed polyfill, else the UNSAFE_ one, else null.
function legacyLifecycleName(instance, name) {
  const method = instance[name];
  if (isFn(method) && method.__suppressDeprecationWarning !== true) {
    return name;
  }
  return isFn(instance['UNSAFE_' + name]) ? 'UNSAFE_' + name : null;
}

function warnAboutNewInstance(ctor, instance, state) {
  const hasDerivedState = isFn(ctor.getDerivedStateFromProps);
  const componentName = nameOf(ctor);
  if (
    hasDerivedState &&
    state === null &&
    firstTime(warnedUninitializedState, componentName)
  ) {
    console.error(
      '`%s` uses `getDerivedStateFromProps` but its initial state is %s. This is not recommended. ' +
        'Instead, define the initial state by assigning an object to `this.state` in the constructor of `%s`. ' +
        'This ensures that `getDerivedStateFromProps` arguments have a consistent shape.',
      componentName,
      instance.state === null ? 'null' : 'undefined',
      componentName,
    );
  }

  if (!hasDerivedState && !isFn(instance.getSnapshotBeforeUpdate)) {
    return;
  }
  const found = [
    legacyLifecycleName(instance, 'componentWillMount'),
    legacyLifecycleName(instance, 'componentWillReceiveProps'),
    legacyLifecycleName(instance, 'componentWillUpdate'),
  ].map(name => (name === null ? '' : `\n  ${name}`));
  if (
    found.join('') !== '' &&
    firstTime(warnedLegacyLifecycles, componentName)
  ) {
    console.error(
      'Unsafe legacy lifecycles will not be called for components using new component APIs.\n\n' +
        '%s uses %s but also contains the following legacy lifecycles:%s%s%s\n\n' +
        'The above lifecycles should be removed. Learn more about this warning here:\n' +
        'https://react.dev/link/unsafe-component-lifecycles',
      componentName,
      hasDerivedState ? 'getDerivedStateFromProps()' : 'getSnapshotBeforeUpdate()',
      ...found,
    );
  }
}

function constructClassInstance(workInProgress, ctor, props) {
  let isLegacyContextConsumer = false;
  let unmaskedContext = emptyContextObject;
  let context = emptyContextObject;
  const contextType = ctor.contextType;

  if (__DEV__ && 'contextType' in ctor) {
    warnAboutInvalidContextType(ctor);
  }

  if (typeof contextType === 'object' && contextType !== null) {
    context = readContext(contextType);
  } else if (!disableLegacyContext) {
    unmaskedContext = getUnmaskedContext(workInProgress, ctor, true);
    isLegacyContextConsumer = ctor.contextTypes != null;
    if (isLegacyContextConsumer) {
      context = getMaskedContext(workInProgress, unmaskedContext);
    }
  }

  const construct = () => new ctor(props, context);
  const instance = doubleInvokeInStrictMode(workInProgress, construct(), construct);

  const state = (workInProgress.memoizedState =
    instance.state == null ? null : instance.state);
  instance.updater = classComponentUpdater;
  workInProgress.stateNode = instance;
  setInstance(instance, workInProgress);
  if (__DEV__) {
    instance._reactInternalInstance = fakeInternalInstance;
    warnAboutNewInstance(ctor, instance, state);
  }

  if (isLegacyContextConsumer) {
    cacheContext(workInProgress, unmaskedContext, context);
  }
  return instance;
}

// Calls the legacy lifecycle under both of its names, in the order unprefixed, UNSAFE_.
function callLegacyLifecycle(instance, name, ...args) {
  if (isFn(instance[name])) {
    instance[name](...args);
  }
  name = 'UNSAFE_' + name;
  if (isFn(instance[name])) {
    instance[name](...args);
  }
}

const definesLegacy = (instance, name) =>
  isFn(instance['UNSAFE_' + name]) || isFn(instance[name]);

function callComponentWillMount(workInProgress, instance) {
  const oldState = instance.state;
  callLegacyLifecycle(instance, 'componentWillMount');
  if (oldState !== instance.state) {
    if (__DEV__) {
      console.error(
        "%s.componentWillMount(): Assigning directly to this.state is deprecated (except inside a component's constructor). Use setState instead.",
        getComponentNameFromFiber(workInProgress) || 'Component',
      );
    }
    classComponentUpdater.enqueueReplaceState(instance, instance.state, null);
  }
}

function callComponentWillReceiveProps(
  workInProgress,
  instance,
  newProps,
  nextContext,
) {
  const oldState = instance.state;
  callLegacyLifecycle(
    instance,
    'componentWillReceiveProps',
    newProps,
    nextContext,
  );
  if (instance.state !== oldState) {
    if (__DEV__) {
      const componentName =
        getComponentNameFromFiber(workInProgress) || 'Component';
      if (firstTime(warnedStateAssignment, componentName)) {
        console.error(
          "%s.componentWillReceiveProps(): Assigning directly to this.state is deprecated (except inside a component's constructor). Use setState instead.",
          componentName,
        );
      }
    }
    classComponentUpdater.enqueueReplaceState(instance, instance.state, null);
  }
}

// The context an instance receives: its contextType's value, else the masked legacy context.
function resolveInstanceContext(workInProgress, ctor) {
  const contextType = ctor.contextType;
  if (typeof contextType === 'object' && contextType !== null) {
    return readContext(contextType);
  }
  return disableLegacyContext
    ? emptyContextObject
    : getMaskedContext(
        workInProgress,
        getUnmaskedContext(workInProgress, ctor, true),
      );
}

function markDidMount(workInProgress, instance) {
  if (isFn(instance.componentDidMount)) {
    workInProgress.flags |= Update | LayoutStatic;
  }
  if (__DEV__ && (workInProgress.mode & StrictEffectsMode) !== NoMode) {
    workInProgress.flags |= MountLayoutDev;
  }
}

function mountClassInstance(workInProgress, ctor, newProps, renderLanes) {
  if (__DEV__) {
    checkClassInstance(workInProgress, ctor, newProps);
  }

  const instance = workInProgress.stateNode;
  instance.props = newProps;
  instance.state = workInProgress.memoizedState;
  instance.refs = {};

  initializeUpdateQueue(workInProgress);
  instance.context = resolveInstanceContext(workInProgress, ctor);

  if (__DEV__) {
    if (instance.state === newProps) {
      const componentName = nameOf(ctor);
      if (firstTime(warnedPropsAsState, componentName)) {
        console.error(
          "%s: It is not recommended to assign props directly to state because updates to props won't be reflected in state. " +
            'In most cases, it is better to use props directly.',
          componentName,
        );
      }
    }
    if (workInProgress.mode & StrictLegacyMode) {
      ReactStrictModeWarnings.recordLegacyContextWarning(
        workInProgress,
        instance,
      );
    }
    ReactStrictModeWarnings.recordUnsafeLifecycleWarnings(
      workInProgress,
      instance,
    );
  }

  instance.state = workInProgress.memoizedState;

  const getDerivedStateFromProps = ctor.getDerivedStateFromProps;
  if (isFn(getDerivedStateFromProps)) {
    applyDerivedStateFromProps(
      workInProgress,
      ctor,
      getDerivedStateFromProps,
      newProps,
    );
    instance.state = workInProgress.memoizedState;
  } else if (
    !isFn(instance.getSnapshotBeforeUpdate) &&
    definesLegacy(instance, 'componentWillMount')
  ) {
    // componentWillMount may call setState: fold those updates in before rendering.
    callComponentWillMount(workInProgress, instance);
    processUpdateQueue(workInProgress, newProps, instance, renderLanes);
    suspendIfUpdateReadFromEntangledAsyncAction();
    instance.state = workInProgress.memoizedState;
  }

  markDidMount(workInProgress, instance);
}

// Shared by a resumed mount (current === null) and an update. Returns whether to re-render.
function reconcileClassInstance(
  current,
  workInProgress,
  ctor,
  newProps,
  renderLanes,
) {
  const instance = workInProgress.stateNode;
  const isUpdate = current !== null;
  if (isUpdate) {
    cloneUpdateQueue(current, workInProgress);
  }

  const unresolvedOldProps = workInProgress.memoizedProps;
  const oldProps = resolveClassComponentProps(ctor, unresolvedOldProps);
  instance.props = oldProps;
  const propsChanged = workInProgress.pendingProps !== unresolvedOldProps;

  const oldContext = instance.context;
  const nextContext = resolveInstanceContext(workInProgress, ctor);

  const getDerivedStateFromProps = ctor.getDerivedStateFromProps;
  const hasNewLifecycles =
    isFn(getDerivedStateFromProps) || isFn(instance.getSnapshotBeforeUpdate);

  // The legacy lifecycles run only for components without the new ones. Props are compared
  // unresolved, so that default props alone do not count as a change.
  if (
    !hasNewLifecycles &&
    definesLegacy(instance, 'componentWillReceiveProps') &&
    (propsChanged || oldContext !== nextContext)
  ) {
    callComponentWillReceiveProps(workInProgress, instance, newProps, nextContext);
  }

  resetHasForceUpdateBeforeProcessing();

  const oldState = workInProgress.memoizedState;
  instance.state = oldState;
  processUpdateQueue(workInProgress, newProps, instance, renderLanes);
  suspendIfUpdateReadFromEntangledAsyncAction();
  let newState = workInProgress.memoizedState;

  const contextDependencyChanged = () =>
    isUpdate &&
    current.dependencies !== null &&
    checkIfContextChanged(current.dependencies);

  // On an update that does not re-render, the commit effects are still needed when this
  // work-in-progress was rebased from different props or state than the committed ones.
  const markEffects = rerender => {
    if (!isUpdate) {
      markDidMount(workInProgress, instance);
      return;
    }
    if (
      rerender ||
      unresolvedOldProps !== current.memoizedProps ||
      oldState !== current.memoizedState
    ) {
      if (isFn(instance.componentDidUpdate)) {
        workInProgress.flags |= Update;
      }
      if (isFn(instance.getSnapshotBeforeUpdate)) {
        workInProgress.flags |= Snapshot;
      }
    }
  };

  if (
    !propsChanged &&
    oldState === newState &&
    !hasContextChanged() &&
    !checkHasForceUpdateAfterProcessing() &&
    !contextDependencyChanged()
  ) {
    markEffects(false);
    return false;
  }

  if (isFn(getDerivedStateFromProps)) {
    applyDerivedStateFromProps(
      workInProgress,
      ctor,
      getDerivedStateFromProps,
      newProps,
    );
    newState = workInProgress.memoizedState;
  }

  const shouldUpdate =
    checkHasForceUpdateAfterProcessing() ||
    checkShouldComponentUpdate(
      workInProgress,
      ctor,
      oldProps,
      newProps,
      oldState,
      newState,
      nextContext,
    ) ||
    contextDependencyChanged();

  if (shouldUpdate) {
    const legacyName = isUpdate ? 'componentWillUpdate' : 'componentWillMount';
    if (!hasNewLifecycles && definesLegacy(instance, legacyName)) {
      if (isUpdate) {
        callLegacyLifecycle(instance, legacyName, newProps, newState, nextContext);
      } else {
        callLegacyLifecycle(instance, legacyName);
      }
    }
  } else {
    // Render is skipped, so the inputs are memoized here instead.
    workInProgress.memoizedProps = newProps;
    workInProgress.memoizedState = newState;
  }
  markEffects(shouldUpdate);

  // The instance is updated even when shouldComponentUpdate returned false.
  instance.props = newProps;
  instance.state = newState;
  instance.context = nextContext;

  return shouldUpdate;
}

function resumeMountClassInstance(workInProgress, ctor, newProps, renderLanes) {
  return reconcileClassInstance(null, workInProgress, ctor, newProps, renderLanes);
}

function updateClassInstance(
  current,
  workInProgress,
  ctor,
  newProps,
  renderLanes,
) {
  return reconcileClassInstance(
    current,
    workInProgress,
    ctor,
    newProps,
    renderLanes,
  );
}

// Props as a class instance sees them: without `ref`, with defaultProps filled in.
export function resolveClassComponentProps(Component, baseProps) {
  let newProps = baseProps;
  if ('ref' in baseProps) {
    newProps = {};
    for (const propName in baseProps) {
      if (propName !== 'ref') {
        newProps[propName] = baseProps[propName];
      }
    }
  }

  const defaultProps = Component.defaultProps;
  if (defaultProps) {
    if (newProps === baseProps) {
      newProps = assign({}, newProps);
    }
    for (const propName in defaultProps) {
      if (newProps[propName] === undefined) {
        newProps[propName] = defaultProps[propName];
      }
    }
  }
  return newProps;
}

export {
  constructClassInstance,
  mountClassInstance,
  resumeMountClassInstance,
  updateClassInstance,
};
