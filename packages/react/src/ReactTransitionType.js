// @flow
import ReactSharedInternals from 'shared/ReactSharedInternals';
import {enableViewTransition, enableGestureTransition} from 'shared/ReactFeatureFlags';
import {startTransition} from './ReactStartTransition';

export type TransitionTypes = Array<string>;

export function addTransitionType(type: string): void {
  if (!enableViewTransition) {
    return;
  }
  const transition = ReactSharedInternals.T;
  if (transition === null) {
    // In the async gap of an action: act as if a startTransition surrounded the call.
    if (__DEV__ && ReactSharedInternals.asyncTransitions === 0) {
      if (enableGestureTransition) {
        console.error(
          'addTransitionType can only be called inside a `startTransition()` ' +
            'or `startGestureTransition()` callback. ' +
            'It must be associated with a specific Transition.',
        );
      } else {
        console.error(
          'addTransitionType can only be called inside a `startTransition()` ' +
            'callback. It must be associated with a specific Transition.',
        );
      }
    }
    startTransition(addTransitionType.bind(null, type));
  } else if (transition.types === null) {
    transition.types = [type];
  } else if (transition.types.indexOf(type) === -1) {
    transition.types.push(type);
  }
}
