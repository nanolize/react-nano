import getComponentNameFromType from 'shared/getComponentNameFromType';
import ReactSharedInternals from 'shared/ReactSharedInternals';
import hasOwnProperty from 'shared/hasOwnProperty';
import assign from 'shared/assign';
import {
  REACT_ELEMENT_TYPE,
  REACT_FRAGMENT_TYPE,
  REACT_LAZY_TYPE,
  REACT_OPTIMISTIC_KEY,
} from 'shared/ReactSymbols';
import {checkKeyStringCoercion} from 'shared/CheckStringCoercion';
import isArray from 'shared/isArray';
import {ownerStackLimit, enableOptimisticKey} from 'shared/ReactFeatureFlags';

// In DEV every element records where it was created: an Error whose stack is the owner stack
// (_debugStack) and a console task (_debugTask). The Error has to be created in the exported
// factory itself, because readers of the stack drop its first frame as the JSX call.

// V8 defaults to 10 frames. Fewer may miss react_stack_bottom_frame, more slow down Error().
const ownerStackTraceLimit = 10;

// eslint-disable-next-line react-internal/no-production-logging
const createTask = __DEV__ && console.createTask ? console.createTask : () => null;

function getTaskName(type) {
  if (type === REACT_FRAGMENT_TYPE) {
    return '<>';
  }
  // A lazy type is not initialized just to learn its name.
  if (!isLazyType(type)) {
    try {
      const name = getComponentNameFromType(type);
      if (name) {
        return '<' + name + '>';
      }
    } catch (x) {}
  }
  return '<...>';
}

function getOwner() {
  if (__DEV__) {
    const dispatcher = ReactSharedInternals.A;
    return dispatcher === null ? null : dispatcher.getOwner();
  }
  return null;
}

function UnknownOwner() {
  /** @noinline */
  return (() => Error('react-stack-top-frame'))();
}
// A method, so that its name survives minification.
const createFakeCallStack = {
  react_stack_bottom_frame(callStackForError) {
    return callStackForError();
  },
};

// DEV only: what elements get once ownerStackLimit is used up.
let unknownOwnerDebugStack;
let unknownOwnerDebugTask;
let specialPropKeyWarningShown;
let didWarnAboutOldJSXRuntime;
const didWarnAboutElementRef = {};
const didWarnAboutKeySpread = {};
if (__DEV__) {
  unknownOwnerDebugStack = createFakeCallStack.react_stack_bottom_frame.bind(
    createFakeCallStack,
    UnknownOwner,
  )();
  unknownOwnerDebugTask = createTask(getTaskName(UnknownOwner));
}

// Whether config has the prop, not counting the warning getters that DEV puts on props.
function hasValidProp(config, name) {
  if (__DEV__ && hasOwnProperty.call(config, name)) {
    const getter = Object.getOwnPropertyDescriptor(config, name).get;
    if (getter && getter.isReactWarning) {
      return false;
    }
  }
  return config[name] !== undefined;
}

function toKey(value) {
  if (enableOptimisticKey && value === REACT_OPTIMISTIC_KEY) {
    return REACT_OPTIMISTIC_KEY;
  }
  if (__DEV__) {
    checkKeyStringCoercion(value);
  }
  return '' + value;
}

// DEV only.
function defineKeyPropWarningGetter(props, type) {
  const displayName =
    typeof type === 'function' ? type.displayName || type.name || 'Unknown' : type;
  const warnAboutAccessingKey = function () {
    if (!specialPropKeyWarningShown) {
      specialPropKeyWarningShown = true;
      console.error(
        '%s: `key` is not a prop. Trying to access it will result ' +
          'in `undefined` being returned. If you need to access the same ' +
          'value within the child component, you should pass it as a different ' +
          'prop. (https://react.dev/link/special-props)',
        displayName,
      );
    }
  };
  warnAboutAccessingKey.isReactWarning = true;
  Object.defineProperty(props, 'key', {get: warnAboutAccessingKey, configurable: true});
}

// DEV only.
function elementRefGetterWithDeprecationWarning() {
  const componentName = getComponentNameFromType(this.type);
  if (!didWarnAboutElementRef[componentName]) {
    didWarnAboutElementRef[componentName] = true;
    console.error(
      'Accessing element.ref was removed in React 19. ref is now a ' +
        'regular prop. It will be removed from the JSX Element ' +
        'type in a future release.',
    );
  }
  const refProp = this.props.ref;
  return refProp !== undefined ? refProp : null;
}

function defineHidden(object, name, value) {
  Object.defineProperty(object, name, {
    configurable: false,
    enumerable: false,
    writable: true,
    value,
  });
}

// element.ref mirrors props.ref, with undefined as null for backwards compatibility.
function ReactElement(type, key, props, owner, debugStack, debugTask) {
  const refProp = props.ref;
  const ref = refProp !== undefined ? refProp : null;
  if (!__DEV__) {
    return {$$typeof: REACT_ELEMENT_TYPE, type, key, ref, props};
  }
  const element = {$$typeof: REACT_ELEMENT_TYPE, type, key, props, _owner: owner};
  // Not enumerable, and without a ref no getter, so that matchers and object diffs don't warn.
  Object.defineProperty(
    element,
    'ref',
    ref !== null
      ? {enumerable: false, get: elementRefGetterWithDeprecationWarning}
      : {enumerable: false, value: null},
  );
  // Mutable, so outside of the frozen element; hidden from test frameworks.
  element._store = {};
  defineHidden(element._store, 'validated', 0);
  // Set by Flight to the debug information of Server Components.
  defineHidden(element, '_debugInfo', null);
  defineHidden(element, '_debugStack', debugStack);
  defineHidden(element, '_debugTask', debugTask);
  if (Object.freeze) {
    Object.freeze(element.props);
    Object.freeze(element);
  }
  return element;
}

// A compiler-made config can be the props; a spread-in key is copied out (delete deopts in V8).
function propsWithoutKey(config) {
  if (!('key' in config)) {
    return config;
  }
  const props = {};
  for (const propName in config) {
    if (propName !== 'key') {
      props[propName] = config[propName];
    }
  }
  return props;
}

// A key can be given explicitly or spread in with the props (deprecated); the latter wins.
export function jsxProd(type, config, maybeKey) {
  let key = null;
  if (maybeKey !== undefined) {
    key = toKey(maybeKey);
  }
  if (hasValidProp(config, 'key')) {
    if (enableOptimisticKey && maybeKey === REACT_OPTIMISTIC_KEY) {
      key = REACT_OPTIMISTIC_KEY;
    } else {
      if (__DEV__) {
        checkKeyStringCoercion(config.key);
      }
      key = '' + config.key;
    }
  }
  return ReactElement(type, key, propsWithoutKey(config), getOwner(), undefined, undefined);
}

// jsx and jsxs in DEV, for dependencies that ship code compiled for production.
export function jsxProdSignatureRunningInDevWithDynamicChildren(type, config, maybeKey) {
  if (__DEV__) {
    const trackActualOwner = ReactSharedInternals.recentlyCreatedOwnerStacks++ < ownerStackLimit;
    let debugStack = unknownOwnerDebugStack;
    if (trackActualOwner) {
      const previousStackTraceLimit = Error.stackTraceLimit;
      Error.stackTraceLimit = ownerStackTraceLimit;
      debugStack = Error('react-stack-top-frame');
      Error.stackTraceLimit = previousStackTraceLimit;
    }
    return jsxDEVImpl(
      type,
      config,
      maybeKey,
      false,
      debugStack,
      trackActualOwner ? createTask(getTaskName(type)) : unknownOwnerDebugTask,
    );
  }
}

export function jsxProdSignatureRunningInDevWithStaticChildren(type, config, maybeKey) {
  if (__DEV__) {
    const trackActualOwner = ReactSharedInternals.recentlyCreatedOwnerStacks++ < ownerStackLimit;
    let debugStack = unknownOwnerDebugStack;
    if (trackActualOwner) {
      const previousStackTraceLimit = Error.stackTraceLimit;
      Error.stackTraceLimit = ownerStackTraceLimit;
      debugStack = Error('react-stack-top-frame');
      Error.stackTraceLimit = previousStackTraceLimit;
    }
    return jsxDEVImpl(
      type,
      config,
      maybeKey,
      true,
      debugStack,
      trackActualOwner ? createTask(getTaskName(type)) : unknownOwnerDebugTask,
    );
  }
}

export function jsxDEV(type, config, maybeKey, isStaticChildren) {
  const trackActualOwner =
    __DEV__ && ReactSharedInternals.recentlyCreatedOwnerStacks++ < ownerStackLimit;
  let debugStack = unknownOwnerDebugStack;
  if (trackActualOwner) {
    const previousStackTraceLimit = Error.stackTraceLimit;
    Error.stackTraceLimit = ownerStackTraceLimit;
    debugStack = Error('react-stack-top-frame');
    Error.stackTraceLimit = previousStackTraceLimit;
  }
  return jsxDEVImpl(
    type,
    config,
    maybeKey,
    isStaticChildren,
    debugStack,
    trackActualOwner ? createTask(getTaskName(type)) : unknownOwnerDebugTask,
  );
}

// Invalid element types are reported by the renderer, which knows the valid ones.
function jsxDEVImpl(type, config, maybeKey, isStaticChildren, debugStack, debugTask) {
  if (__DEV__) {
    const children = config.children;
    if (children !== undefined) {
      if (!isStaticChildren) {
        validateChildKeys(children);
      } else if (isArray(children)) {
        children.forEach(validateChildKeys);
        if (Object.freeze) {
          Object.freeze(children);
        }
      } else {
        console.error(
          'React.jsx: Static children should always be an array. ' +
            'You are likely explicitly calling React.jsxs or React.jsxDEV. ' +
            'Use the Babel transform instead.',
        );
      }
    }

    if (hasOwnProperty.call(config, 'key')) {
      const componentName = getComponentNameFromType(type);
      const keys = Object.keys(config).filter(k => k !== 'key');
      const otherProps = keys.length > 0 ? keys.join(': ..., ') + ': ...' : '';
      const beforeExample = '{key: someKey' + (otherProps && ', ' + otherProps) + '}';
      if (!didWarnAboutKeySpread[componentName + beforeExample]) {
        console.error(
          'A props object containing a "key" prop is being spread into JSX:\n' +
            '  let props = %s;\n' +
            '  <%s {...props} />\n' +
            'React keys must be passed directly to JSX without using spread:\n' +
            '  let props = %s;\n' +
            '  <%s key={someKey} {...props} />',
          beforeExample,
          componentName,
          '{' + otherProps + '}',
          componentName,
        );
        didWarnAboutKeySpread[componentName + beforeExample] = true;
      }
    }

    let key = null;
    if (maybeKey !== undefined) {
      key = toKey(maybeKey);
    }
    if (hasValidProp(config, 'key')) {
      key = toKey(config.key);
    }
    const props = propsWithoutKey(config);
    if (key) {
      defineKeyPropWarningGetter(props, type);
    }
    return ReactElement(type, key, props, getOwner(), debugStack, debugTask);
  }
}

// Unlike the jsx runtime, this does not warn about a key that is spread in.
export function createElement(type, config, children) {
  if (__DEV__) {
    for (let i = 2; i < arguments.length; i++) {
      validateChildKeys(arguments[i]);
    }
  }

  const props = {};
  let key = null;
  if (config != null) {
    // The modern transform also emits createElement with a key, so a key rules the warning out.
    if (__DEV__ && !didWarnAboutOldJSXRuntime && '__self' in config && !('key' in config)) {
      didWarnAboutOldJSXRuntime = true;
      console.warn(
        'Your app (or one of its dependencies) is using an outdated JSX ' +
          'transform. Update to the modern JSX transform for ' +
          'faster performance: https://react.dev/link/new-jsx-transform',
      );
    }
    if (hasValidProp(config, 'key')) {
      key = toKey(config.key);
    }
    for (const propName in config) {
      if (
        hasOwnProperty.call(config, propName) &&
        propName !== 'key' &&
        // What the old transform passed as props; the runtime has no use for them.
        propName !== '__self' &&
        propName !== '__source'
      ) {
        props[propName] = config[propName];
      }
    }
  }

  const childrenLength = arguments.length - 2;
  if (childrenLength === 1) {
    props.children = children;
  } else if (childrenLength > 1) {
    const childArray = Array(childrenLength);
    for (let i = 0; i < childrenLength; i++) {
      childArray[i] = arguments[i + 2];
    }
    if (__DEV__ && Object.freeze) {
      Object.freeze(childArray);
    }
    props.children = childArray;
  }

  if (type && type.defaultProps) {
    const defaultProps = type.defaultProps;
    for (const propName in defaultProps) {
      if (props[propName] === undefined) {
        props[propName] = defaultProps[propName];
      }
    }
  }
  if (__DEV__ && key) {
    defineKeyPropWarningGetter(props, type);
  }

  const trackActualOwner =
    __DEV__ && ReactSharedInternals.recentlyCreatedOwnerStacks++ < ownerStackLimit;
  let debugStack = unknownOwnerDebugStack;
  if (trackActualOwner) {
    const previousStackTraceLimit = Error.stackTraceLimit;
    Error.stackTraceLimit = ownerStackTraceLimit;
    debugStack = Error('react-stack-top-frame');
    Error.stackTraceLimit = previousStackTraceLimit;
  }
  return ReactElement(
    type,
    key,
    props,
    getOwner(),
    debugStack,
    trackActualOwner ? createTask(getTaskName(type)) : unknownOwnerDebugTask,
  );
}

export function cloneAndReplaceKey(oldElement, newKey) {
  const clonedElement = ReactElement(
    oldElement.type,
    newKey,
    oldElement.props,
    oldElement._owner,
    oldElement._debugStack,
    oldElement._debugTask,
  );
  if (__DEV__ && oldElement._store) {
    clonedElement._store.validated = oldElement._store.validated;
  }
  return clonedElement;
}

export function cloneElement(element, config, children) {
  if (element === null || element === undefined) {
    throw new Error(`The argument must be a React element, but you passed ${element}.`);
  }

  const props = assign({}, element.props);
  let key = element.key;
  // The owner is kept unless the ref is overridden.
  let owner = element._owner;
  if (config != null) {
    if (hasValidProp(config, 'ref')) {
      owner = getOwner();
    }
    if (hasValidProp(config, 'key')) {
      key = toKey(config.key);
    }
    for (const propName in config) {
      if (
        hasOwnProperty.call(config, propName) &&
        propName !== 'key' &&
        propName !== '__self' &&
        propName !== '__source' &&
        // An undefined ref is ignored, as if it were missing, for backwards compatibility.
        !(propName === 'ref' && config.ref === undefined)
      ) {
        props[propName] = config[propName];
      }
    }
  }

  const childrenLength = arguments.length - 2;
  if (childrenLength === 1) {
    props.children = children;
  } else if (childrenLength > 1) {
    const childArray = Array(childrenLength);
    for (let i = 0; i < childrenLength; i++) {
      childArray[i] = arguments[i + 2];
    }
    props.children = childArray;
  }

  const clonedElement = ReactElement(
    element.type,
    key,
    props,
    owner,
    element._debugStack,
    element._debugTask,
  );
  for (let i = 2; i < arguments.length; i++) {
    validateChildKeys(arguments[i]);
  }
  return clonedElement;
}

// DEV only. Marks an element in a static child position, which needs no key, as validated.
function validateChildKeys(node) {
  if (__DEV__) {
    if (isLazyType(node)) {
      const payload = node._payload;
      if (payload.status === 'fulfilled' && isValidElement(payload.value)) {
        node = payload.value;
      }
      // Else Flight moves the mark to the value when it unwraps the lazy.
    } else if (!isValidElement(node)) {
      return;
    }
    if (node._store) {
      node._store.validated = 1;
    }
  }
}

export function isValidElement(object) {
  return typeof object === 'object' && object !== null && object.$$typeof === REACT_ELEMENT_TYPE;
}

export function isLazyType(object) {
  return typeof object === 'object' && object !== null && object.$$typeof === REACT_LAZY_TYPE;
}
