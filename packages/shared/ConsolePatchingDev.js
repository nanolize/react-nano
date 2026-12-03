// Only the console object is patched: a method that was read off it earlier still logs.

const METHODS = ['log', 'info', 'warn', 'error', 'group', 'groupCollapsed', 'groupEnd'];

let disabledDepth = 0;
let originals;

// The mock Scheduler recognizes a disabled console by this function's name.
function disabledLog() {}
disabledLog.__reactDisabledLog = true;

function setMethods(valueOf) {
  const descriptors = {};
  METHODS.forEach(name => {
    descriptors[name] = {
      configurable: true,
      enumerable: true,
      writable: true,
      value: valueOf(name),
    };
  });
  Object.defineProperties(console, descriptors);
}

export function disableLogs() {
  if (__DEV__) {
    if (disabledDepth === 0) {
      originals = {};
      METHODS.forEach(name => {
        originals[name] = console[name];
      });
      setMethods(() => disabledLog);
    }
    disabledDepth++;
  }
}

export function reenableLogs() {
  if (__DEV__) {
    disabledDepth--;
    if (disabledDepth === 0) {
      setMethods(name => originals[name]);
    }
    if (disabledDepth < 0) {
      console.error(
        'disabledDepth fell below zero. This is a bug in React. Please file an issue.',
      );
    }
  }
}
