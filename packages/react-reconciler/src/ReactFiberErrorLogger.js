/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber, FiberRoot} from './ReactInternalTypes';
import type {CapturedValue} from './ReactCapturedValue';

import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import {ClassComponent} from './ReactWorkTags';
import reportGlobalError from 'shared/reportGlobalError';
import ReactSharedInternals from 'shared/ReactSharedInternals';
import {bindToConsole} from './ReactFiberConfig';

// DEV: names of the throwing component and of its boundary, handed to the default handlers
// beside their public arguments.
let thrownIn: null | string = null;
let caughtBy: null | string = null;

export function defaultOnUncaughtError(
  error: mixed,
  errorInfo: {+componentStack?: ?string},
): void {
  reportGlobalError(error);
  if (__DEV__) {
    // The component stack is appended by the console.error/warn wrapper.
    console.warn(
      '%s\n\n%s\n',
      thrownIn
        ? `An error occurred in the <${thrownIn}> component.`
        : 'An error occurred in one of your React components.',
      'Consider adding an error boundary to your tree to customize error handling behavior.\n' +
        'Visit https://react.dev/link/error-boundaries to learn more about error boundaries.',
    );
  }
}

export function defaultOnCaughtError(
  error: mixed,
  errorInfo: {
    +componentStack?: ?string,
    +errorBoundary?: ?component(...props: any),
  },
): void {
  if (!__DEV__) {
    // Bracket access keeps the build from routing this through the console wrapper.
    console['error'](error);
    return;
  }
  const thrownInMessage = thrownIn
    ? `The above error occurred in the <${thrownIn}> component.`
    : 'The above error occurred in one of your React components.';
  const recreateMessage =
    `React will try to recreate this component tree from scratch ` +
    `using the error boundary you provided, ${caughtBy || 'Anonymous'}.`;
  // The component stack is appended by DevTools or console.createTask.
  if (
    typeof error === 'object' &&
    error !== null &&
    typeof error.environmentName === 'string'
  ) {
    // An error of a Server environment is logged with that environment's badge.
    bindToConsole(
      'error',
      ['%o\n\n%s\n\n%s\n', error, thrownInMessage, recreateMessage],
      error.environmentName,
    )();
  } else {
    console.error(
      '%o\n\n%s\n\n%s\n',
      error,
      thrownInMessage,
      recreateMessage,
    );
  }
}

export function defaultOnRecoverableError(
  error: mixed,
  errorInfo: {+componentStack?: ?string},
) {
  reportGlobalError(error);
}

// The loggers must never throw into React: what a handler throws is rethrown in a later task.
function rethrowLater(error: mixed): void {
  setTimeout(() => {
    throw error;
  });
}

function nameOfSource(errorInfo: CapturedValue<mixed>): null | string {
  return errorInfo.source ? getComponentNameFromFiber(errorInfo.source) : null;
}

export function logUncaughtError(
  root: FiberRoot,
  errorInfo: CapturedValue<mixed>,
): void {
  try {
    if (__DEV__) {
      thrownIn = nameOfSource(errorInfo);
      caughtBy = null;
      if (ReactSharedInternals.actQueue !== null) {
        // Inside act, the error is rethrown to the test instead.
        ReactSharedInternals.thrownErrors.push(errorInfo.value);
        return;
      }
    }
    const report = root.onUncaughtError;
    report(errorInfo.value as any, {componentStack: errorInfo.stack});
  } catch (handlerError) {
    rethrowLater(handlerError);
  }
}

export function logCaughtError(
  root: FiberRoot,
  boundary: Fiber,
  errorInfo: CapturedValue<mixed>,
): void {
  try {
    if (__DEV__) {
      thrownIn = nameOfSource(errorInfo);
      caughtBy = getComponentNameFromFiber(boundary);
    }
    const report = root.onCaughtError;
    report(errorInfo.value as any, {
      componentStack: errorInfo.stack,
      errorBoundary:
        boundary.tag === ClassComponent ? boundary.stateNode : null,
    });
  } catch (handlerError) {
    rethrowLater(handlerError);
  }
}
