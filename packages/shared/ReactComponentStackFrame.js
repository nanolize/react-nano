import {disableLogs, reenableLogs} from 'shared/ConsolePatchingDev';
import ReactSharedInternals from 'shared/ReactSharedInternals';
import DefaultPrepareStackTrace from 'shared/DefaultPrepareStackTrace';
import {formatOwnerStack} from './ReactOwnerStackFrames';

// How this VM writes a stack frame, so that synthetic frames line up with native ones.
let prefix;
let suffix;

export function describeBuiltInComponentFrame(name) {
  if (prefix === undefined) {
    try {
      throw Error();
    } catch (x) {
      const stack = x.stack;
      const match = stack.trim().match(/\n( *(at )?)/);
      prefix = (match && match[1]) || '';
      if (stack.indexOf('\n    at') > -1) {
        suffix = ' (<anonymous>)'; // V8
      } else if (stack.indexOf('@') > -1) {
        suffix = '@unknown:0:0'; // JSC, SpiderMonkey
      } else {
        suffix = '';
      }
    }
  }
  return '\n' + prefix + name + suffix;
}

export function describeDebugInfoFrame(name, env, location) {
  if (location != null) {
    // The child's owner stack ends in this function, unless an async stack lost it.
    const childStack = formatOwnerStack(location);
    const lastLine = childStack.slice(childStack.lastIndexOf('\n') + 1);
    if (lastLine.indexOf(name) !== -1) {
      return '\n' + lastLine;
    }
  }
  return describeBuiltInComponentFrame(name + (env ? ' [' + env + ']' : ''));
}

const ROOT_FRAME = 'DetermineComponentFrameRoot';

function throwError() {
  throw Error();
}

// Returns the stacks of the error the component throws and of a control error thrown without
// entering it, both from inside a method named ROOT_FRAME to align them on.
const RunInRootFrame = {
  DetermineComponentFrameRoot(fn, construct) {
    let control;
    try {
      if (construct) {
        // A throwing setter: frozen or non-writable props would not throw in sloppy mode.
        const Fake = function () {
          throw Error();
        };
        Object.defineProperty(Fake.prototype, 'props', {set: throwError});
        if (typeof Reflect === 'object' && Reflect.construct) {
          // The control goes through the same construct call to pick up its extra frames.
          try {
            Reflect.construct(Fake, []);
          } catch (x) {
            control = x;
          }
          Reflect.construct(fn, [], Fake);
        } else {
          try {
            Fake.call();
          } catch (x) {
            control = x;
          }
          const prevProps = Object.getOwnPropertyDescriptor(fn.prototype, 'props');
          Object.defineProperty(fn.prototype, 'props', {configurable: true, set: throwError});
          try {
            // eslint-disable-next-line no-new
            new fn();
          } finally {
            if (prevProps !== undefined) {
              Object.defineProperty(fn.prototype, 'props', prevProps);
            } else {
              delete fn.prototype.props;
            }
          }
        }
      } else {
        try {
          throw Error();
        } catch (x) {
          control = x;
        }
        // Only throws if the component reads from React or its props.
        const maybePromise = fn();
        // An async component: silence the rejection of the promise it returned.
        if (maybePromise && typeof maybePromise.catch === 'function') {
          maybePromise.catch(() => {});
        }
      }
    } catch (sample) {
      if (sample && control && typeof sample.stack === 'string') {
        return [sample.stack, control.stack];
      }
    }
    return [null, null];
  },
};
RunInRootFrame.DetermineComponentFrameRoot.displayName = ROOT_FRAME;
const rootFrameName = Object.getOwnPropertyDescriptor(
  RunInRootFrame.DetermineComponentFrameRoot,
  'name',
);
// V8 writes the name property into stack traces; it is not configurable before ES6.
if (rootFrameName && rootFrameName.configurable) {
  Object.defineProperty(RunInRootFrame.DetermineComponentFrameRoot, 'name', {value: ROOT_FRAME});
}

// The first frame above the shared ones that only the sample has; undefined when unknown.
function findComponentFrame(fn, sampleStack, controlStack) {
  const sampleLines = sampleStack.split('\n');
  const controlLines = controlStack.split('\n');
  let s = sampleLines.findIndex(line => line.includes(ROOT_FRAME));
  let c = controlLines.findIndex(line => line.includes(ROOT_FRAME));
  if (s === -1 || c === -1) {
    // No root frame (stacks may be cut off): align on the root most frame they share.
    s = sampleLines.length - 1;
    c = controlLines.length - 1;
    while (s >= 1 && c >= 0 && sampleLines[s] !== controlLines[c]) {
      c--;
    }
  }
  // Skip the shared frames up to the one that made the two calls.
  while (s >= 1 && c >= 0 && sampleLines[s] === controlLines[c]) {
    s--;
    c--;
  }
  // A difference in the first frame of both means the sample threw before entering fn.
  if (s < 1 || c < 0 || (s === 1 && c === 1)) {
    return;
  }
  // The construct call may add more shared frames above; the next difference is fn.
  do {
    s--;
    c--;
    if (c < 0 || sampleLines[s] !== controlLines[c]) {
      // V8 prefixes native class frames with "new".
      const frame = '\n' + sampleLines[s].replace(' at new ', ' at ');
      return fn.displayName && frame.includes('<anonymous>')
        ? frame.replace('<anonymous>', fn.displayName)
        : frame;
    }
  } while (s >= 1 && c >= 0);
}

let reentry = false;
// DEV only.
let componentFrameCache;
if (__DEV__) {
  componentFrameCache = new (typeof WeakMap === 'function' ? WeakMap : Map)();
}

export function describeNativeComponentFrame(fn, construct) {
  // A stack requested from inside the fake render below is ignored.
  if (!fn || reentry) {
    return '';
  }
  if (__DEV__) {
    const cached = componentFrameCache.get(fn);
    if (cached !== undefined) {
      return cached;
    }
  }
  reentry = true;
  const previousPrepareStackTrace = Error.prepareStackTrace;
  Error.prepareStackTrace = DefaultPrepareStackTrace;
  let previousDispatcher = null;
  if (__DEV__) {
    // Warnings may call this from inside a render function.
    previousDispatcher = ReactSharedInternals.H;
    ReactSharedInternals.H = null;
    disableLogs();
  }
  let frame;
  try {
    const stacks = RunInRootFrame.DetermineComponentFrameRoot(fn, construct);
    if (stacks[0] && stacks[1]) {
      frame = findComponentFrame(fn, stacks[0], stacks[1]);
    }
  } finally {
    reentry = false;
    if (__DEV__) {
      ReactSharedInternals.H = previousDispatcher;
      reenableLogs();
    }
    Error.prepareStackTrace = previousPrepareStackTrace;
  }
  if (frame === undefined) {
    // The component could not be made to throw: fall back to its name.
    const name = fn.displayName || fn.name;
    frame = name ? describeBuiltInComponentFrame(name) : '';
  }
  if (__DEV__ && typeof fn === 'function') {
    componentFrameCache.set(fn, frame);
  }
  return frame;
}

export function describeClassComponentFrame(ctor) {
  return describeNativeComponentFrame(ctor, true);
}

export function describeFunctionComponentFrame(fn) {
  return describeNativeComponentFrame(fn, false);
}
