// @flow
import type {Wakeable, Thenable, ReactDebugInfo, ReactIOInfo} from 'shared/ReactTypes';

import {REACT_LAZY_TYPE} from 'shared/ReactSymbols';
import noop from 'shared/noop';

const Uninitialized = -1;
const Pending = 0;
const Resolved = 1;
const Rejected = 2;

type LazyModule<T> = {default: T, ...};

// _result holds the loader, the thenable it returned, the loaded exports or the error, by _status.
type Payload<T> =
  | {_status: -1, _result: () => Thenable<LazyModule<T>>, _ioInfo?: ReactIOInfo}
  | {_status: 0, _result: Wakeable, _ioInfo?: ReactIOInfo}
  | {_status: 1, _result: LazyModule<T>, _ioInfo?: ReactIOInfo}
  | {_status: 2, _result: mixed, _ioInfo?: ReactIOInfo};

export type LazyComponent<T, P> = {
  $$typeof: symbol | number,
  _payload: P,
  _init: (payload: P) => T,
  // DEV only
  _debugInfo?: null | ReactDebugInfo,
  _store?: {validated: 0 | 1 | 2, ...}, // 0: not validated, 1: validated, 2: force fail
};

// Returns the default export once loaded; until then throws the thenable or the error.
function lazyInitializer(payload: any): any {
  if (payload._status === Uninitialized) {
    // DEV only: settle the promise that ioInfo.value exposes for introspection.
    let resolveDebugValue: any = null;
    let rejectDebugValue: any = null;
    const ioInfo = __DEV__ ? payload._ioInfo : null;
    if (ioInfo != null) {
      ioInfo.start = ioInfo.end = performance.now();
      ioInfo.value = new Promise((resolve, reject) => {
        resolveDebugValue = resolve;
        rejectDebugValue = reject;
      });
    }
    const isUnsettled = () => payload._status === Pending || payload._status === Uninitialized;
    const ctor = payload._result;
    // If this throws, the payload stays uninitialized and the next call tries again.
    const thenable = ctor();
    thenable.then(
      moduleObject => {
        if (!isUnsettled()) {
          return;
        }
        payload._status = Resolved;
        payload._result = moduleObject;
        if (ioInfo != null) {
          ioInfo.end = performance.now();
          const debugValue = moduleObject == null ? undefined : moduleObject.default;
          resolveDebugValue(debugValue);
          ioInfo.value.status = 'fulfilled';
          ioInfo.value.value = debugValue;
        }
        if (thenable.status === undefined) {
          thenable.status = 'fulfilled';
          thenable.value = moduleObject;
        }
      },
      error => {
        if (!isUnsettled()) {
          return;
        }
        payload._status = Rejected;
        payload._result = error;
        if (ioInfo != null) {
          ioInfo.end = performance.now();
          // No unhandled rejection for the debug promise.
          ioInfo.value.then(noop, noop);
          rejectDebugValue(error);
          ioInfo.value.status = 'rejected';
          ioInfo.value.reason = error;
        }
        if (thenable.status === undefined) {
          thenable.status = 'rejected';
          thenable.reason = error;
        }
      },
    );
    if (ioInfo != null && typeof thenable.displayName === 'string') {
      ioInfo.name = thenable.displayName;
    }
    if (payload._status === Uninitialized) {
      payload._status = Pending;
      payload._result = thenable;
    }
  }
  if (payload._status !== Resolved) {
    throw payload._result;
  }
  const moduleObject = payload._result;
  if (__DEV__) {
    // The messages are split so that bundlers don't take them for dynamic imports.
    if (moduleObject === undefined) {
      console.error(
        'lazy: Expected the result of a dynamic imp' +
          'ort() call. ' +
          'Instead received: %s\n\nYour code should look like: \n  ' +
          'const MyComponent = lazy(() => imp' +
          "ort('./MyComponent'))\n\n" +
          'Did you accidentally put curly braces around the import?',
        moduleObject,
      );
    }
    if (!('default' in moduleObject)) {
      console.error(
        'lazy: Expected the result of a dynamic imp' +
          'ort() call. ' +
          'Instead received: %s\n\nYour code should look like: \n  ' +
          'const MyComponent = lazy(() => imp' +
          "ort('./MyComponent'))",
        moduleObject,
      );
    }
  }
  return moduleObject.default;
}

export function lazy<T>(ctor: () => Thenable<LazyModule<T>>): LazyComponent<T, Payload<T>> {
  const payload: any = {_status: Uninitialized, _result: ctor};
  const lazyType: LazyComponent<T, Payload<T>> = {
    $$typeof: REACT_LAZY_TYPE,
    _payload: payload,
    _init: lazyInitializer,
  };
  if (__DEV__) {
    // No owner: ReactIOInfo can't hold a Fiber, and a lazy is usually created at the top level.
    const ioInfo: ReactIOInfo = {
      name: 'lazy',
      start: -1,
      end: -1,
      value: null,
      owner: null,
      debugStack: new Error('react-stack-top-frame'),
      // eslint-disable-next-line react-internal/no-production-logging
      debugTask: console.createTask ? console.createTask('lazy()') : null,
    };
    payload._ioInfo = ioInfo;
    lazyType._debugInfo = [{awaited: ioInfo}];
  }
  return lazyType;
}
