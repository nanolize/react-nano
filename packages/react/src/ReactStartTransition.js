// @flow
import type {Fiber} from 'react-reconciler/src/ReactInternalTypes';
import type {StartTransitionOptions, GestureProvider, GestureOptions} from 'shared/ReactTypes';
import type {TransitionTypes} from './ReactTransitionType';

import ReactSharedInternals from 'shared/ReactSharedInternals';
import {
  enableTransitionTracing,
  enableViewTransition,
  enableGestureTransition,
} from 'shared/ReactFeatureFlags';
import reportGlobalError from 'shared/reportGlobalError';
import noop from 'shared/noop';

export type Transition = {
  types: null | TransitionTypes, // enableViewTransition
  gesture: null | GestureProvider, // enableGestureTransition
  name: null | string, // enableTransitionTracing only
  startTime: number, // enableTransitionTracing only
  _updatedFibers: Set<Fiber>, // DEV only
  ...
};

function createTransition(
  types: null | TransitionTypes,
  gesture: null | GestureProvider,
  options: void | StartTransitionOptions,
): Transition {
  const transition: Transition = {} as any;
  if (enableViewTransition) {
    transition.types = types;
  }
  if (enableGestureTransition) {
    transition.gesture = gesture;
  }
  if (enableTransitionTracing) {
    transition.name = options !== undefined && options.name !== undefined ? options.name : null;
    transition.startTime = -1;
  }
  if (__DEV__) {
    transition._updatedFibers = new Set();
  }
  return transition;
}

function isThenable(value: any): boolean {
  return typeof value === 'object' && value !== null && typeof value.then === 'function';
}

function releaseAsyncTransition() {
  if (__DEV__) {
    ReactSharedInternals.asyncTransitions--;
  }
}

export function startTransition(scope: () => void, options?: StartTransitionOptions): void {
  const prevTransition = ReactSharedInternals.T;
  // A nested transition is entangled with its parent and shares its set of types, which shows
  // when the inner one adds a type without setting state.
  const currentTransition = createTransition(
    prevTransition !== null ? prevTransition.types : null,
    null,
    options,
  );
  ReactSharedInternals.T = currentTransition;
  try {
    const returnValue: any = scope();
    const onStartTransitionFinish = ReactSharedInternals.S;
    if (onStartTransitionFinish !== null) {
      onStartTransitionFinish(currentTransition, returnValue);
    }
    if (isThenable(returnValue)) {
      if (__DEV__) {
        // Counted so that addTransitionType can tell an async gap.
        ReactSharedInternals.asyncTransitions++;
        returnValue.then(releaseAsyncTransition, releaseAsyncTransition);
      }
      returnValue.then(noop, reportGlobalError);
    }
  } catch (error) {
    reportGlobalError(error);
  } finally {
    if (__DEV__ && prevTransition === null && currentTransition._updatedFibers) {
      const updatedFibersCount = currentTransition._updatedFibers.size;
      currentTransition._updatedFibers.clear();
      if (updatedFibersCount > 10) {
        console.warn(
          'Detected a large number of updates inside startTransition. ' +
            'If this is due to a subscription please re-write it to use React provided hooks. ' +
            'Otherwise concurrent mode guarantees are off the table.',
        );
      }
    }
    if (prevTransition !== null && currentTransition.types !== null) {
      // A set that the inner transition created goes to the parent.
      if (
        __DEV__ &&
        prevTransition.types !== null &&
        prevTransition.types !== currentTransition.types
      ) {
        console.error(
          'We expected inner Transitions to have transferred the outer types set and ' +
            'that you cannot add to the outer Transition while inside the inner.' +
            'This is a bug in React.',
        );
      }
      prevTransition.types = currentTransition.types;
    }
    ReactSharedInternals.T = prevTransition;
  }
}

export function startGestureTransition(
  provider: GestureProvider,
  scope: () => void,
  options?: GestureOptions & StartTransitionOptions,
): () => void {
  if (!enableGestureTransition) {
    // eslint-disable-next-line react-internal/prod-error-codes
    throw new Error(
      'startGestureTransition should not be exported when the enableGestureTransition flag is off.',
    );
  }
  // A null gesture stands for a regular transition, so the provider can't be left out.
  if (provider == null) {
    throw new Error('A Timeline is required as the first argument to startGestureTransition.');
  }
  const prevTransition = ReactSharedInternals.T;
  const currentTransition = createTransition(null, provider, options);
  ReactSharedInternals.T = currentTransition;
  try {
    const returnValue = scope();
    if (__DEV__ && isThenable(returnValue)) {
      console.error(
        'Cannot use an async function in startGestureTransition. It must be able to start immediately.',
      );
    }
    const onStartGestureTransitionFinish = ReactSharedInternals.G;
    if (onStartGestureTransitionFinish !== null) {
      return onStartGestureTransitionFinish(currentTransition, provider, options);
    }
  } catch (error) {
    reportGlobalError(error);
  } finally {
    ReactSharedInternals.T = prevTransition;
  }
  return noop;
}
