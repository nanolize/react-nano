import {REACT_CONSUMER_TYPE} from 'shared/ReactSymbols';
import ReactSharedInternals from 'shared/ReactSharedInternals';

// Each hook forwards to the dispatcher of the renderer that is rendering. Outside of a render
// there is none, and the call fails on null: this is a hot path, so no error of our own.
function resolveDispatcher() {
  const dispatcher = ReactSharedInternals.H;
  if (__DEV__ && dispatcher === null) {
    console.error(
      'Invalid hook call. Hooks can only be called inside of the body of a function component. This could happen for' +
        ' one of the following reasons:\n' +
        '1. You might have mismatching versions of React and the renderer (such as React DOM)\n' +
        '2. You might be breaking the Rules of Hooks\n' +
        '3. You might have more than one copy of React in the same app\n' +
        'See https://react.dev/link/invalid-hook-call for tips about how to debug and fix this problem.',
    );
  }
  return dispatcher;
}

function warnIfNoEffectCallback(create, hookName) {
  if (__DEV__ && create == null) {
    console.warn(
      'React Hook ' +
        hookName +
        ' requires an effect callback. Did you forget to pass a callback to the hook?',
    );
  }
}

export function getCacheForType(resourceType) {
  const dispatcher = ReactSharedInternals.A;
  return dispatcher ? dispatcher.getCacheForType(resourceType) : resourceType();
}

export function useContext(Context) {
  const dispatcher = resolveDispatcher();
  if (__DEV__ && Context.$$typeof === REACT_CONSUMER_TYPE) {
    console.error(
      'Calling useContext(Context.Consumer) is not supported and will cause bugs. ' +
        'Did you mean to call useContext(Context) instead?',
    );
  }
  return dispatcher.useContext(Context);
}

export function useState(initialState) {
  return resolveDispatcher().useState(initialState);
}

export function useReducer(reducer, initialArg, init) {
  return resolveDispatcher().useReducer(reducer, initialArg, init);
}

export function useRef(initialValue) {
  return resolveDispatcher().useRef(initialValue);
}

export function useEffect(create, deps) {
  warnIfNoEffectCallback(create, 'useEffect');
  return resolveDispatcher().useEffect(create, deps);
}

export function useInsertionEffect(create, deps) {
  warnIfNoEffectCallback(create, 'useInsertionEffect');
  return resolveDispatcher().useInsertionEffect(create, deps);
}

export function useLayoutEffect(create, deps) {
  warnIfNoEffectCallback(create, 'useLayoutEffect');
  return resolveDispatcher().useLayoutEffect(create, deps);
}

export function useCallback(callback, deps) {
  return resolveDispatcher().useCallback(callback, deps);
}

export function useMemo(create, deps) {
  return resolveDispatcher().useMemo(create, deps);
}

export function useImperativeHandle(ref, create, deps) {
  return resolveDispatcher().useImperativeHandle(ref, create, deps);
}

export function useDebugValue(value, formatterFn) {
  if (__DEV__) {
    return resolveDispatcher().useDebugValue(value, formatterFn);
  }
}

export function useTransition() {
  return resolveDispatcher().useTransition();
}

export function useDeferredValue(value, initialValue) {
  return resolveDispatcher().useDeferredValue(value, initialValue);
}

export function useId() {
  return resolveDispatcher().useId();
}

export function useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot) {
  return resolveDispatcher().useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useCacheRefresh() {
  return resolveDispatcher().useCacheRefresh();
}

export function use(usable) {
  return resolveDispatcher().use(usable);
}

export function useMemoCache(size) {
  return resolveDispatcher().useMemoCache(size);
}

export function useEffectEvent(callback) {
  return resolveDispatcher().useEffectEvent(callback);
}

export function useOptimistic(passthrough, reducer) {
  return resolveDispatcher().useOptimistic(passthrough, reducer);
}

export function useActionState(action, initialState, permalink) {
  return resolveDispatcher().useActionState(action, initialState, permalink);
}
