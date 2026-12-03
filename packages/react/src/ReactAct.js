import ReactSharedInternals from './ReactSharedInternalsClient';
import queueMacrotask from 'shared/enqueueTask';

// The number of act scopes on the stack: act calls can be nested.
let actScopeDepth = 0;

let didWarnNoAwaitAct = false;

function takeThrownErrors() {
  const errors = ReactSharedInternals.thrownErrors;
  const error =
    errors.length > 1 && typeof AggregateError === 'function'
      ? new AggregateError(errors)
      : errors[0];
  errors.length = 0;
  return error;
}

// Whether an act call was awaited is checked a few microtasks later, to allow for an act call
// that an async function returns without awaiting it.
const queueSeveralMicrotasks =
  typeof queueMicrotask === 'function'
    ? callback => {
        queueMicrotask(() => queueMicrotask(callback));
      }
    : queueMacrotask;

function popActScope(prevActScopeDepth) {
  if (prevActScopeDepth !== actScopeDepth - 1) {
    console.error(
      'You seem to have overlapping act() calls, this is not supported. ' +
        'Be sure to await previous act() calls before making a new one. ',
    );
  }
  actScopeDepth = prevActScopeDepth;
}

let isFlushing = false;

// A task that suspended on a promise stays first in the queue, for a later flush to resume it.
function flushActQueue(queue) {
  if (isFlushing) {
    return;
  }
  isFlushing = true;
  let i = 0;
  try {
    for (; i < queue.length; i++) {
      let callback = queue[i];
      while (true) {
        ReactSharedInternals.didUsePromise = false;
        const continuation = callback(false);
        if (continuation === null) {
          break;
        }
        if (ReactSharedInternals.didUsePromise) {
          queue[i] = callback;
          queue.splice(0, i);
          return;
        }
        callback = continuation;
      }
    }
    queue.length = 0;
  } catch (error) {
    // The tasks after the one that threw stay on the queue.
    queue.splice(0, i + 1);
    ReactSharedInternals.thrownErrors.push(error);
  } finally {
    isFlushing = false;
  }
}

// Flushes once per macrotask until no more tasks got queued in between, then settles the call.
function recursivelyFlushAsyncActWork(returnValue, resolve, reject) {
  const queue = ReactSharedInternals.actQueue;
  if (queue !== null) {
    if (queue.length !== 0) {
      try {
        flushActQueue(queue);
        queueMacrotask(() => recursivelyFlushAsyncActWork(returnValue, resolve, reject));
        return;
      } catch (error) {
        ReactSharedInternals.thrownErrors.push(error);
      }
    } else {
      ReactSharedInternals.actQueue = null;
    }
  }
  if (ReactSharedInternals.thrownErrors.length > 0) {
    reject(takeThrownErrors());
  } else {
    resolve(returnValue);
  }
}

export function act(callback) {
  if (!__DEV__) {
    throw new Error('act(...) is not supported in production builds of React.');
  }
  // A non-null actQueue tells renderers to push their tasks there; nested scopes share the queue.
  const prevActQueue = ReactSharedInternals.actQueue;
  const prevActScopeDepth = actScopeDepth;
  actScopeDepth++;
  const queue = (ReactSharedInternals.actQueue = prevActQueue !== null ? prevActQueue : []);
  const isOutermostScope = prevActScopeDepth === 0;
  let didAwaitActCall = false;
  const warnIfNotAwaited = message => {
    queueSeveralMicrotasks(() => {
      if (!didAwaitActCall && !didWarnNoAwaitAct) {
        didWarnNoAwaitAct = true;
        console.error(message);
      }
    });
  };

  let result;
  try {
    result = callback();
  } catch (error) {
    ReactSharedInternals.thrownErrors.push(error);
  }
  if (ReactSharedInternals.thrownErrors.length > 0) {
    popActScope(prevActScopeDepth);
    throw takeThrownErrors();
  }

  if (result !== null && typeof result === 'object' && typeof result.then === 'function') {
    const thenable = result;
    warnIfNotAwaited(
      'You called act(async () => ...) without await. ' +
        'This could lead to unexpected testing behaviour, ' +
        'interleaving multiple act calls and mixing their ' +
        'scopes. ' +
        'You should - await act(async () => ...);',
    );
    return {
      then(resolve, reject) {
        didAwaitActCall = true;
        thenable.then(
          returnValue => {
            popActScope(prevActScopeDepth);
            if (!isOutermostScope) {
              resolve(returnValue);
              return;
            }
            try {
              flushActQueue(queue);
              queueMacrotask(() => recursivelyFlushAsyncActWork(returnValue, resolve, reject));
            } catch (error) {
              // The thenable may be no real promise, so nothing else would catch this.
              ReactSharedInternals.thrownErrors.push(error);
            }
            if (ReactSharedInternals.thrownErrors.length > 0) {
              reject(takeThrownErrors());
            }
          },
          error => {
            popActScope(prevActScopeDepth);
            reject(ReactSharedInternals.thrownErrors.length > 0 ? takeThrownErrors() : error);
          },
        );
      },
    };
  }

  const returnValue = result;
  popActScope(prevActScopeDepth);
  if (isOutermostScope) {
    flushActQueue(queue);
    // Tasks remain when something suspended; they continue if the call is awaited.
    if (queue.length !== 0) {
      warnIfNotAwaited(
        'A component suspended inside an `act` scope, but the ' +
          '`act` call was not awaited. When testing React ' +
          'components that depend on asynchronous data, you must ' +
          'await the result:\n\n' +
          'await act(() => ...)',
      );
    }
    // A sync act call need not be awaited; awaiting it restores the queue (see then below).
    ReactSharedInternals.actQueue = null;
  }
  if (ReactSharedInternals.thrownErrors.length > 0) {
    throw takeThrownErrors();
  }
  return {
    then(resolve, reject) {
      didAwaitActCall = true;
      if (isOutermostScope) {
        ReactSharedInternals.actQueue = queue;
        queueMacrotask(() => recursivelyFlushAsyncActWork(returnValue, resolve, reject));
      } else {
        resolve(returnValue);
      }
    },
  };
}
