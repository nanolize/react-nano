import {useOptimistic} from './src/ReactClient';

export {
  __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, __COMPILER_RUNTIME,
  Activity, Activity as unstable_Activity, Children, Component, Fragment, Profiler,
  PureComponent, StrictMode, Suspense, ViewTransition, addTransitionType, cache, cacheSignal,
  cloneElement, createContext, createElement, createRef, forwardRef, isValidElement, lazy,
  memo, optimisticKey, startTransition, unstable_SuspenseList, unstable_getCacheForType,
  unstable_startGestureTransition, unstable_useCacheRefresh, use, useActionState, useCallback,
  useContext, useDebugValue, useDeferredValue, useEffect, useEffectEvent, useId,
  useImperativeHandle, useInsertionEffect, useLayoutEffect, useMemo, useOptimistic, useReducer,
  useRef, useState, useSyncExternalStore, useTransition, version,
} from './src/ReactClient';

export function experimental_useOptimistic(passthrough, reducer) {
  if (__DEV__) {
    console.error(
      'useOptimistic is now in canary. Remove the experimental_ prefix. ' +
        'The prefixed alias will be removed in an upcoming release.',
    );
  }
  return useOptimistic(passthrough, reducer);
}
