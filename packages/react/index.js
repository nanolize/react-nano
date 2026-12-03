// @flow
// The types mirror https://github.com/facebook/flow/blob/main/lib/react.js

export type ElementType = React$ElementType;
export type Element<+C> = React$Element<C>;
export type MixedElement = React$Element<ElementType>;
export type Key = React$Key;
export type Node = React$Node;
// eslint-disable-next-line no-undef
export type Context<T> = React.Context<T>;
export type Portal = React$Portal;
// eslint-disable-next-line no-undef
export type RefSetter<-I> = React.RefSetter<I>;
export type ElementProps<C> = React$ElementConfig<C>;
export type ElementConfig<C> = React$ElementConfig<C>;
// eslint-disable-next-line no-undef
export type ElementRef<C> = React.ElementRef<C>;
export type ChildrenArray<+T> = $ReadOnlyArray<ChildrenArray<T>> | T;

export {
  __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, __COMPILER_RUNTIME,
  Activity, Children, Component, Fragment, Profiler, PureComponent, StrictMode, Suspense,
  ViewTransition, addTransitionType, cache, cacheSignal, cloneElement, createContext,
  createElement, createRef, forwardRef, isValidElement, lazy, memo, startTransition,
  unstable_LegacyHidden, unstable_Scope, unstable_SuspenseList, unstable_TracingMarker,
  unstable_getCacheForType, unstable_useCacheRefresh, use, useActionState, useCallback,
  useContext, useDebugValue, useDeferredValue, useEffect, useEffectEvent, useId,
  useImperativeHandle, useInsertionEffect, useLayoutEffect, useMemo, useOptimistic, useReducer,
  useRef, useState, useSyncExternalStore, useTransition, version,
} from './src/ReactClient';
