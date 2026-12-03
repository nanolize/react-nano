import ReactVersion from 'shared/ReactVersion';
import {
  REACT_FRAGMENT_TYPE,
  REACT_PROFILER_TYPE,
  REACT_STRICT_MODE_TYPE,
  REACT_SUSPENSE_TYPE,
  REACT_SUSPENSE_LIST_TYPE,
  REACT_LEGACY_HIDDEN_TYPE,
  REACT_ACTIVITY_TYPE,
  REACT_SCOPE_TYPE,
  REACT_TRACING_MARKER_TYPE,
  REACT_VIEW_TRANSITION_TYPE,
  REACT_OPTIMISTIC_KEY,
} from 'shared/ReactSymbols';

import {forEach, map, count, toArray, only} from './ReactChildren';
import ReactSharedInternals from './ReactSharedInternalsClient';
import * as ReactCompilerRuntime from './ReactCompilerRuntime';

export const Children = {map, forEach, count, toArray, only};
export {Component, PureComponent} from './ReactBaseClasses';
export {createRef} from './ReactCreateRef';
export {createElement, cloneElement, isValidElement} from './jsx/ReactJSXElement';
export {createContext} from './ReactContext';
export {lazy} from './ReactLazy';
export {forwardRef} from './ReactForwardRef';
export {memo} from './ReactMemo';
export {cache, cacheSignal} from './ReactCacheClient';
export {
  getCacheForType as unstable_getCacheForType,
  useCacheRefresh as unstable_useCacheRefresh,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useDebugValue,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  useReducer,
  useRef,
  useState,
  useTransition,
  useDeferredValue,
  useId,
  use,
  useOptimistic,
  useActionState,
} from './ReactHooks';
export {
  startTransition,
  startGestureTransition as unstable_startGestureTransition, // enableGestureTransition
} from './ReactStartTransition';
export {addTransitionType} from './ReactTransitionType';
// DEV only.
export {act} from './ReactAct';
export {captureOwnerStack} from './ReactOwnerStack';
export {
  REACT_FRAGMENT_TYPE as Fragment,
  REACT_PROFILER_TYPE as Profiler,
  REACT_STRICT_MODE_TYPE as StrictMode,
  REACT_SUSPENSE_TYPE as Suspense,
  REACT_SUSPENSE_LIST_TYPE as unstable_SuspenseList,
  REACT_LEGACY_HIDDEN_TYPE as unstable_LegacyHidden,
  REACT_ACTIVITY_TYPE as Activity,
  REACT_SCOPE_TYPE as unstable_Scope, // enableScopeAPI
  REACT_TRACING_MARKER_TYPE as unstable_TracingMarker, // enableTransitionTracing
  REACT_VIEW_TRANSITION_TYPE as ViewTransition, // enableViewTransition
  REACT_OPTIMISTIC_KEY as optimisticKey, // enableOptimisticKey
  ReactVersion as version,
  ReactSharedInternals as __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE,
  ReactCompilerRuntime as __COMPILER_RUNTIME,
};
