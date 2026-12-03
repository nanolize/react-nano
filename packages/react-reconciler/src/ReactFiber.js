/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {ReactElement} from 'shared/ReactElementType';
import type {
  ReactFragment,
  ReactPortal,
  ReactComponentInfo,
  ViewTransitionProps,
  ActivityProps,
  ReactKey,
} from 'shared/ReactTypes';
import type {Fiber} from './ReactInternalTypes';
import type {WorkTag} from './ReactWorkTags';
import type {TypeOfMode} from './ReactTypeOfMode';
import type {Lanes} from './ReactFiberLane';
import type {ActivityInstance, SuspenseInstance} from './ReactFiberConfig';
import type {
  LegacyHiddenProps,
  OffscreenProps,
} from './ReactFiberOffscreenComponent';

import {
  supportsResources,
  supportsSingletons,
  isHostHoistableType,
  isHostSingletonType,
} from './ReactFiberConfig';
import {
  enableProfilerTimer,
  enableScopeAPI,
  enableLegacyHidden,
  enableTransitionTracing,
  enableObjectFiber,
  enableViewTransition,
  enableSuspenseyImages,
  enableOptimisticKey,
} from 'shared/ReactFeatureFlags';
import {NoFlags, Placement, StaticMask} from './ReactFiberFlags';
import {
  ClassComponent,
  HostRoot,
  HostComponent,
  HostText,
  HostPortal,
  HostHoistable,
  HostSingleton,
  ForwardRef,
  Fragment,
  Mode,
  ContextProvider,
  ContextConsumer,
  Profiler,
  SuspenseComponent,
  SuspenseListComponent,
  DehydratedFragment,
  FunctionComponent,
  MemoComponent,
  SimpleMemoComponent,
  LazyComponent,
  ScopeComponent,
  OffscreenComponent,
  LegacyHiddenComponent,
  TracingMarkerComponent,
  Throw,
  ViewTransitionComponent,
  ActivityComponent,
} from './ReactWorkTags';
import {getComponentNameFromOwner} from 'react-reconciler/src/getComponentNameFromFiber';
import {isDevToolsPresent} from './ReactFiberDevToolsHook';
import {resolveTypeForHotReloading} from './ReactFiberHotReloading';
import {NoLanes} from './ReactFiberLane';
import {
  NoMode,
  ConcurrentMode,
  ProfileMode,
  StrictLegacyMode,
  StrictEffectsMode,
  SuspenseyImagesMode,
} from './ReactTypeOfMode';
import {
  REACT_FORWARD_REF_TYPE,
  REACT_STRICT_MODE_TYPE,
  REACT_FRAGMENT_TYPE,
  REACT_PROFILER_TYPE,
  REACT_CONTEXT_TYPE,
  REACT_CONSUMER_TYPE,
  REACT_SUSPENSE_TYPE,
  REACT_SUSPENSE_LIST_TYPE,
  REACT_MEMO_TYPE,
  REACT_LAZY_TYPE,
  REACT_SCOPE_TYPE,
  REACT_LEGACY_HIDDEN_TYPE,
  REACT_TRACING_MARKER_TYPE,
  REACT_ELEMENT_TYPE,
  REACT_VIEW_TRANSITION_TYPE,
  REACT_ACTIVITY_TYPE,
} from 'shared/ReactSymbols';
import {TransitionTracingMarker} from './ReactFiberTracingMarkerComponent';
import {getHostContext} from './ReactFiberHostContext';
import isArray from 'shared/isArray';
import getComponentNameFromType from 'shared/getComponentNameFromType';

export type {Fiber};

// A Map or Set polyfill that cannot hold non-extensible keys: fibers then stay extensible in DEV.
let hasBadMapPolyfill = false;
if (__DEV__) {
  try {
    const nonExtensible = Object.preventExtensions({});
    new Map([[nonExtensible, null]]);
    new Set([nonExtensible]);
  } catch (e) {
    hasBadMapPolyfill = true;
  }
}

function initDebugFields(fiber) {
  fiber._debugInfo = null;
  fiber._debugOwner = null;
  fiber._debugStack = null;
  fiber._debugTask = null;
  fiber._debugNeedsRemount = false;
  fiber._debugHookTypes = null;
  if (!hasBadMapPolyfill && typeof Object.preventExtensions === 'function') {
    Object.preventExtensions(fiber);
  }
}

// A plain record of data: no methods, and no code may test `instanceof` on it.
function FiberNode(tag, pendingProps, key, mode) {
  this.tag = tag;
  this.key = key;
  this.elementType = this.type = this.stateNode = null;

  this.return = this.child = this.sibling = null;
  this.index = 0;
  this.ref = this.refCleanup = null;

  this.pendingProps = pendingProps;
  this.memoizedProps = this.updateQueue = null;
  this.memoizedState = this.dependencies = null;
  this.mode = mode;

  this.flags = this.subtreeFlags = NoFlags;
  this.deletions = null;
  this.lanes = this.childLanes = NoLanes;
  this.alternate = null;

  if (enableProfilerTimer) {
    // Doubles from the start: a field that goes from a small integer to a double later
    // splits the fibers into several V8 shapes, which made React unusably slow.
    this.actualDuration = this.selfBaseDuration = this.treeBaseDuration = -0;
    this.actualStartTime = -1.1;
  }
  if (__DEV__) {
    initDebugFields(this);
  }
}

function createFiberImplClass(tag, pendingProps, key, mode) {
  return new FiberNode(tag, pendingProps, key, mode);
}

function createFiberImplObject(tag, pendingProps, key, mode) {
  const fiber: Fiber = {
    elementType: null,
    type: null,
    stateNode: null,
    return: null,
    child: null,
    sibling: null,
    index: 0,
    ref: null,
    refCleanup: null,
    memoizedProps: null,
    updateQueue: null,
    memoizedState: null,
    dependencies: null,
    flags: NoFlags,
    subtreeFlags: NoFlags,
    deletions: null,
    lanes: NoLanes,
    childLanes: NoLanes,
    alternate: null,
    // The parameters go last: Hermes makes better bytecode of that.
    tag,
    key,
    pendingProps,
    mode,
  };
  if (enableProfilerTimer) {
    fiber.actualDuration = fiber.selfBaseDuration = fiber.treeBaseDuration = -0;
    fiber.actualStartTime = -1.1;
  }
  if (__DEV__) {
    initDebugFields(fiber);
  }
  return fiber;
}

const createFiber = enableObjectFiber
  ? createFiberImplObject
  : createFiberImplClass;

function shouldConstruct(Component) {
  const prototype = Component.prototype;
  return !!(prototype && prototype.isReactComponent);
}

export function isSimpleFunctionComponent(type: any): boolean {
  return (
    typeof type === 'function' &&
    !shouldConstruct(type) &&
    type.defaultProps === undefined
  );
}

export function isFunctionClassComponent(
  type: (...args: Array<any>) => mixed,
): boolean {
  return shouldConstruct(type);
}

// The dependencies are copied because a render mutates them.
function copyCommittedState(workInProgress, current) {
  workInProgress.childLanes = current.childLanes;
  workInProgress.lanes = current.lanes;
  workInProgress.child = current.child;
  workInProgress.memoizedProps = current.memoizedProps;
  workInProgress.memoizedState = current.memoizedState;
  workInProgress.updateQueue = current.updateQueue;

  const dependencies = current.dependencies;
  workInProgress.dependencies =
    dependencies === null
      ? null
      : __DEV__
        ? {
            lanes: dependencies.lanes,
            firstContext: dependencies.firstContext,
            _debugThenableState: dependencies._debugThenableState,
          }
        : {
            lanes: dependencies.lanes,
            firstContext: dependencies.firstContext,
          };

  if (enableProfilerTimer) {
    workInProgress.selfBaseDuration = current.selfBaseDuration;
    workInProgress.treeBaseDuration = current.treeBaseDuration;
  }
}

// A tree has at most two versions: the alternate is made on the first update and reused.
export function createWorkInProgress(current: Fiber, pendingProps: any): Fiber {
  let workInProgress = current.alternate;
  if (workInProgress === null) {
    workInProgress = createFiber(
      current.tag,
      pendingProps,
      current.key,
      current.mode,
    );
    workInProgress.elementType = current.elementType;
    workInProgress.type = current.type;
    workInProgress.stateNode = current.stateNode;
    if (__DEV__) {
      workInProgress._debugOwner = current._debugOwner;
      workInProgress._debugStack = current._debugStack;
      workInProgress._debugTask = current._debugTask;
      workInProgress._debugHookTypes = current._debugHookTypes;
    }
    workInProgress.alternate = current;
    current.alternate = workInProgress;
  } else {
    workInProgress.pendingProps = pendingProps;
    workInProgress.type = current.type;
    workInProgress.subtreeFlags = NoFlags;
    workInProgress.deletions = null;
    if (enableOptimisticKey) {
      workInProgress.key = current.key;
    }
    if (enableProfilerTimer) {
      // Reset, not copied, so that time does not add up over commits.
      workInProgress.actualDuration = -0;
      workInProgress.actualStartTime = -1.1;
    }
  }

  workInProgress.flags = current.flags & StaticMask;
  copyCommittedState(workInProgress, current);

  // The parent's reconciliation overrides these.
  workInProgress.sibling = current.sibling;
  workInProgress.index = current.index;
  workInProgress.ref = current.ref;
  workInProgress.refCleanup = current.refCleanup;

  if (__DEV__) {
    workInProgress._debugInfo = current._debugInfo;
    workInProgress._debugNeedsRemount = current._debugNeedsRemount;
    switch (workInProgress.tag) {
      case FunctionComponent:
      case SimpleMemoComponent:
      case MemoComponent:
      case ClassComponent:
      case ForwardRef:
        workInProgress.type = resolveTypeForHotReloading(current.type);
    }
  }
  return workInProgress;
}

// For a second pass. pendingProps, index, key, ref and return are taken to be untouched;
// Placement stays, because the parent's reconciliation set it.
export function resetWorkInProgress(
  workInProgress: Fiber,
  renderLanes: Lanes,
): Fiber {
  workInProgress.flags &= StaticMask | Placement;
  workInProgress.subtreeFlags = NoFlags;

  const current = workInProgress.alternate;
  if (current === null) {
    workInProgress.childLanes = NoLanes;
    workInProgress.lanes = renderLanes;
    workInProgress.child = null;
    workInProgress.memoizedProps = null;
    workInProgress.memoizedState = null;
    workInProgress.updateQueue = null;
    workInProgress.dependencies = null;
    workInProgress.stateNode = null;
    if (enableProfilerTimer) {
      workInProgress.selfBaseDuration = 0;
      workInProgress.treeBaseDuration = 0;
    }
  } else {
    copyCommittedState(workInProgress, current);
    workInProgress.deletions = null;
    workInProgress.type = current.type;
    if (enableOptimisticKey) {
      workInProgress.key = current.key;
    }
  }
  return workInProgress;
}

export function createHostRootFiber(isStrictMode: boolean): Fiber {
  let mode: number = ConcurrentMode;
  if (isStrictMode === true) {
    mode |= StrictLegacyMode | StrictEffectsMode;
  }
  if (__DEV__ || (enableProfilerTimer && isDevToolsPresent)) {
    mode |= ProfileMode;
  }
  return createFiber(HostRoot, null, null, mode);
}

function createFiberWithLanes(tag, elementType, pendingProps, mode, lanes, key) {
  const fiber = createFiber(tag, pendingProps, key, mode);
  fiber.elementType = elementType;
  fiber.lanes = lanes;
  return fiber;
}

export function createFiberFromTypeAndProps(
  type: any,
  key: ReactKey,
  pendingProps: any,
  owner: null | ReactComponentInfo | Fiber,
  mode: TypeOfMode,
  lanes: Lanes,
): Fiber {
  let fiberTag: WorkTag = FunctionComponent;
  // Null while the final type is not known, which is the case of a lazy type.
  let resolvedType = __DEV__ ? resolveTypeForHotReloading(type) : type;
  if (typeof resolvedType === 'function') {
    if (shouldConstruct(resolvedType)) {
      fiberTag = ClassComponent;
    }
  } else if (typeof resolvedType === 'string') {
    fiberTag =
      supportsResources &&
      isHostHoistableType(type, pendingProps, getHostContext())
        ? HostHoistable
        : supportsSingletons && isHostSingletonType(type)
          ? HostSingleton
          : HostComponent;
  } else {
    getTag: switch (resolvedType) {
      case REACT_ACTIVITY_TYPE:
        return createFiberFromActivity(pendingProps, mode, lanes, key);
      case REACT_FRAGMENT_TYPE:
        return createFiberFromFragment(pendingProps.children, mode, lanes, key);
      case REACT_STRICT_MODE_TYPE:
        fiberTag = Mode;
        mode |= StrictLegacyMode | StrictEffectsMode;
        break;
      case REACT_PROFILER_TYPE:
        return createFiberFromProfiler(pendingProps, mode, lanes, key);
      case REACT_SUSPENSE_TYPE:
        return createFiberFromSuspense(pendingProps, mode, lanes, key);
      case REACT_SUSPENSE_LIST_TYPE:
        return createFiberFromSuspenseList(pendingProps, mode, lanes, key);
      // While its flag is off, each of the next four falls through to the cases below it.
      case REACT_LEGACY_HIDDEN_TYPE:
        if (enableLegacyHidden) {
          return createFiberFromLegacyHidden(pendingProps, mode, lanes, key);
        }
      // Falls through
      case REACT_VIEW_TRANSITION_TYPE:
        if (enableViewTransition) {
          return createFiberFromViewTransition(pendingProps, mode, lanes, key);
        }
      // Falls through
      case REACT_SCOPE_TYPE:
        if (enableScopeAPI) {
          return createFiberFromScope(type, pendingProps, mode, lanes, key);
        }
      // Falls through
      case REACT_TRACING_MARKER_TYPE:
        if (enableTransitionTracing) {
          return createFiberFromTracingMarker(pendingProps, mode, lanes, key);
        }
      // Falls through
      default: {
        if (typeof resolvedType === 'object' && resolvedType !== null) {
          switch (resolvedType.$$typeof) {
            case REACT_CONTEXT_TYPE:
              fiberTag = ContextProvider;
              break getTag;
            case REACT_CONSUMER_TYPE:
              fiberTag = ContextConsumer;
              break getTag;
            case REACT_FORWARD_REF_TYPE:
              fiberTag = ForwardRef;
              break getTag;
            case REACT_MEMO_TYPE:
              fiberTag = MemoComponent;
              break getTag;
            case REACT_LAZY_TYPE:
              fiberTag = LazyComponent;
              resolvedType = null;
              break getTag;
          }
        }

        let typeString = type === null ? 'null' : typeof type;
        let info = '';
        if (__DEV__) {
          if (
            type === undefined ||
            (typeString === 'object' && Object.keys(type).length === 0)
          ) {
            info =
              ' You likely forgot to export your component from the file ' +
              "it's defined in, or you might have mixed up default and named imports.";
          }
          if (isArray(type)) {
            typeString = 'array';
          } else if (type != null && type.$$typeof === REACT_ELEMENT_TYPE) {
            typeString = `<${getComponentNameFromType(type.type) || 'Unknown'} />`;
            info =
              ' Did you accidentally export a JSX literal instead of a component?';
          }
          const ownerName = owner ? getComponentNameFromOwner(owner) : null;
          if (ownerName) {
            info += '\n\nCheck the render method of `' + ownerName + '`.';
          }
        }

        // An error of this child, not of the component rendering it: a fiber that throws when it
        // begins, with the element's owner and stack.
        fiberTag = Throw;
        pendingProps = new Error(
          `Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: ${typeString}.${info}`,
        );
        resolvedType = null;
      }
    }
  }

  const fiber = createFiberWithLanes(
    fiberTag,
    type,
    pendingProps,
    mode,
    lanes,
    key,
  );
  fiber.type = resolvedType;
  if (__DEV__) {
    fiber._debugOwner = owner;
  }
  return fiber;
}

export function createFiberFromElement(
  element: ReactElement,
  mode: TypeOfMode,
  lanes: Lanes,
): Fiber {
  const fiber = createFiberFromTypeAndProps(
    element.type,
    element.key,
    element.props,
    __DEV__ ? element._owner : null,
    mode,
    lanes,
  );
  if (__DEV__) {
    fiber._debugOwner = element._owner;
    fiber._debugStack = element._debugStack;
    fiber._debugTask = element._debugTask;
  }
  return fiber;
}

export function createFiberFromFragment(
  elements: ReactFragment,
  mode: TypeOfMode,
  lanes: Lanes,
  key: ReactKey,
): Fiber {
  return createFiberWithLanes(Fragment, null, elements, mode, lanes, key);
}

function createFiberFromScope(scope, pendingProps, mode, lanes, key) {
  const fiber = createFiberWithLanes(
    ScopeComponent,
    scope,
    pendingProps,
    mode,
    lanes,
    key,
  );
  fiber.type = scope;
  return fiber;
}

function createFiberFromProfiler(pendingProps, mode, lanes, key) {
  if (__DEV__ && typeof pendingProps.id !== 'string') {
    console.error(
      'Profiler must specify an "id" of type `string` as a prop. Received the type `%s` instead.',
      typeof pendingProps.id,
    );
  }
  const fiber = createFiberWithLanes(
    Profiler,
    REACT_PROFILER_TYPE,
    pendingProps,
    mode | ProfileMode,
    lanes,
    key,
  );
  if (enableProfilerTimer) {
    fiber.stateNode = {effectDuration: 0, passiveEffectDuration: 0};
  }
  return fiber;
}

export function createFiberFromSuspense(
  pendingProps: any,
  mode: TypeOfMode,
  lanes: Lanes,
  key: ReactKey,
): Fiber {
  return createFiberWithLanes(
    SuspenseComponent,
    REACT_SUSPENSE_TYPE,
    pendingProps,
    mode,
    lanes,
    key,
  );
}

export function createFiberFromSuspenseList(
  pendingProps: any,
  mode: TypeOfMode,
  lanes: Lanes,
  key: ReactKey,
): Fiber {
  return createFiberWithLanes(
    SuspenseListComponent,
    REACT_SUSPENSE_LIST_TYPE,
    pendingProps,
    mode,
    lanes,
    key,
  );
}

export function createFiberFromOffscreen(
  pendingProps: OffscreenProps,
  mode: TypeOfMode,
  lanes: Lanes,
  key: ReactKey,
): Fiber {
  return createFiberWithLanes(
    OffscreenComponent,
    null,
    pendingProps,
    mode,
    lanes,
    key,
  );
}

export function createFiberFromActivity(
  pendingProps: ActivityProps,
  mode: TypeOfMode,
  lanes: Lanes,
  key: ReactKey,
): Fiber {
  return createFiberWithLanes(
    ActivityComponent,
    REACT_ACTIVITY_TYPE,
    pendingProps,
    mode,
    lanes,
    key,
  );
}

export function createFiberFromViewTransition(
  pendingProps: ViewTransitionProps,
  mode: TypeOfMode,
  lanes: Lanes,
  key: ReactKey,
): Fiber {
  const fiber = createFiberWithLanes(
    ViewTransitionComponent,
    REACT_VIEW_TRANSITION_TYPE,
    pendingProps,
    // A ViewTransition makes the images below it Suspensey, also while that flag is off.
    enableSuspenseyImages ? mode : mode | SuspenseyImagesMode,
    lanes,
    key,
  );
  fiber.stateNode = {autoName: null, paired: null, clones: null, ref: null};
  return fiber;
}

export function createFiberFromLegacyHidden(
  pendingProps: LegacyHiddenProps,
  mode: TypeOfMode,
  lanes: Lanes,
  key: ReactKey,
): Fiber {
  return createFiberWithLanes(
    LegacyHiddenComponent,
    REACT_LEGACY_HIDDEN_TYPE,
    pendingProps,
    mode,
    lanes,
    key,
  );
}

export function createFiberFromTracingMarker(
  pendingProps: any,
  mode: TypeOfMode,
  lanes: Lanes,
  key: ReactKey,
): Fiber {
  const fiber = createFiberWithLanes(
    TracingMarkerComponent,
    REACT_TRACING_MARKER_TYPE,
    pendingProps,
    mode,
    lanes,
    key,
  );
  fiber.stateNode = {
    tag: TransitionTracingMarker,
    transitions: null,
    pendingBoundaries: null,
    aborts: null,
    name: pendingProps.name,
  };
  return fiber;
}

export function createFiberFromText(
  content: string,
  mode: TypeOfMode,
  lanes: Lanes,
): Fiber {
  return createFiberWithLanes(HostText, null, content, mode, lanes, null);
}

export function createFiberFromDehydratedFragment(
  dehydratedNode: SuspenseInstance | ActivityInstance,
): Fiber {
  const fiber = createFiber(DehydratedFragment, null, null, NoMode);
  fiber.stateNode = dehydratedNode;
  return fiber;
}

export function createFiberFromPortal(
  portal: ReactPortal,
  mode: TypeOfMode,
  lanes: Lanes,
): Fiber {
  const fiber = createFiberWithLanes(
    HostPortal,
    null,
    portal.children !== null ? portal.children : [],
    mode,
    lanes,
    portal.key,
  );
  fiber.stateNode = {
    containerInfo: portal.containerInfo,
    // Used by persistent updates.
    pendingChildren: null,
    implementation: portal.implementation,
  };
  return fiber;
}

export function createFiberFromThrow(
  error: mixed,
  mode: TypeOfMode,
  lanes: Lanes,
): Fiber {
  return createFiberWithLanes(Throw, null, error, mode, lanes, null);
}
