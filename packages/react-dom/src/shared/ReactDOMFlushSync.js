// @flow
import {DiscreteEventPriority} from 'react-reconciler/src/ReactEventPriorities';

import ReactSharedInternals from 'shared/ReactSharedInternals';
import ReactDOMSharedInternals from 'shared/ReactDOMSharedInternals';

declare function flushSync<R>(fn: () => R): R;
declare function flushSync(void): void;
export function flushSync<R>(fn: (() => R) | void): R | void {
  const previousTransition = ReactSharedInternals.T;
  const previousUpdatePriority = ReactDOMSharedInternals.p;
  try {
    ReactSharedInternals.T = null;
    ReactDOMSharedInternals.p = DiscreteEventPriority;
    if (fn) {
      return fn();
    }
  } finally {
    ReactSharedInternals.T = previousTransition;
    ReactDOMSharedInternals.p = previousUpdatePriority;
    // The dispatcher's flushSyncWork returns true when it could not flush because React is rendering.
    const wasInRender = ReactDOMSharedInternals.d.f();
    if (__DEV__ && wasInRender) {
      console.error(
        'flushSync was called from inside a lifecycle method. React cannot ' +
          'flush when React is already rendering. Consider moving this call to ' +
          'a scheduler task or micro task.',
      );
    }
  }
}
