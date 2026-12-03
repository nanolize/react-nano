import {
  REACT_ELEMENT_TYPE,
  REACT_LEDGER_TOTAL_TYPE,
  REACT_LEDGER_DATA_TYPE,
  REACT_FORWARD_REF_TYPE,
  REACT_LAZY_TYPE,
  REACT_MEMO_TYPE,
  REACT_SUSPENSE_TYPE,
  REACT_SUSPENSE_LIST_TYPE,
  REACT_VIEW_TRANSITION_TYPE,
} from 'shared/ReactSymbols';
import isArray from 'shared/isArray';
import getPrototypeOf from 'shared/getPrototypeOf';
import {enableViewTransition} from 'shared/ReactFeatureFlags';

const CLIENT_REFERENCE_TAG = Symbol.for('react.client.reference');
const ObjectPrototype = Object.prototype;

// DEV only: the element type that a props object or a children array was rendered by.
export const jsxPropsParents = new WeakMap();
export const jsxChildrenParents = new WeakMap();

// Also true for the Object.prototype of another realm.
function isObjectPrototype(object) {
  if (!object) {
    return false;
  }
  if (object === ObjectPrototype) {
    return true;
  }
  return (
    !getPrototypeOf(object) &&
    Object.getOwnPropertyNames(object).every(name => name in ObjectPrototype)
  );
}

export function isGetter(object, name) {
  if (object === ObjectPrototype || object === null) {
    return false;
  }
  const descriptor = Object.getOwnPropertyDescriptor(object, name);
  return descriptor === undefined
    ? isGetter(getPrototypeOf(object), name)
    : typeof descriptor.get === 'function';
}

export function isSimpleObject(object) {
  if (!isObjectPrototype(getPrototypeOf(object))) {
    return false;
  }
  return Object.getOwnPropertyNames(object).every(name => {
    const descriptor = Object.getOwnPropertyDescriptor(object, name);
    return (
      !!descriptor &&
      (descriptor.enumerable ||
        // The warning getters React puts on props for key and ref are not serialized.
        ((name === 'key' || name === 'ref') && typeof descriptor.get === 'function'))
    );
  });
}

export function objectName(object) {
  return ObjectPrototype.toString.call(object).slice(8, -1);
}

function describeKeyForErrorMessage(key) {
  const encodedKey = JSON.stringify(key);
  return '"' + key + '"' === encodedKey ? key : encodedKey;
}

function describeTaggedObject(value) {
  switch (value.$$typeof) {
    case CLIENT_REFERENCE_TAG:
      return 'client';
    case REACT_LEDGER_DATA_TYPE:
      return 'LedgerData';
    case REACT_LEDGER_TOTAL_TYPE:
      return 'LedgerTotal';
  }
}

export function describeValueForErrorMessage(value) {
  switch (typeof value) {
    case 'string':
      return JSON.stringify(value.length <= 10 ? value : value.slice(0, 10) + '...');
    case 'object': {
      if (isArray(value)) {
        return '[...]';
      }
      const tagged = value !== null && describeTaggedObject(value);
      if (tagged) {
        return tagged;
      }
      const name = objectName(value);
      return name === 'Object' ? '{...}' : name;
    }
    case 'function': {
      if (value.$$typeof === CLIENT_REFERENCE_TAG) {
        return 'client';
      }
      const name = value.displayName || value.name;
      return name ? 'function ' + name : 'function';
    }
    default:
      // eslint-disable-next-line react-internal/safe-string-coercion
      return String(value);
  }
}

function describeElementType(type) {
  if (typeof type === 'string') {
    return type;
  }
  if (type === REACT_SUSPENSE_TYPE) {
    return 'Suspense';
  }
  if (type === REACT_SUSPENSE_LIST_TYPE) {
    return 'SuspenseList';
  }
  if (type === REACT_VIEW_TRANSITION_TYPE && enableViewTransition) {
    return 'ViewTransition';
  }
  if (typeof type === 'object') {
    switch (type.$$typeof) {
      case REACT_FORWARD_REF_TYPE:
        return describeElementType(type.render);
      case REACT_MEMO_TYPE:
        return describeElementType(type.type);
      case REACT_LAZY_TYPE: {
        const init = type._init;
        try {
          return describeElementType(init(type._payload));
        } catch (x) {}
      }
    }
  }
  return '';
}

function describeNested(value) {
  return typeof value === 'object' && value !== null
    ? describeObjectForErrorMessage(value)
    : describeValueForErrorMessage(value);
}

// With expandedName, that property is never elided and a second line marks it with carets.
export function describeObjectForErrorMessage(objectOrArray, expandedName) {
  const objKind = objectName(objectOrArray);
  if (objKind !== 'Object' && objKind !== 'Array') {
    return objKind;
  }
  let str = '';
  let start = -1;
  let length = 0;
  function append(part, name, maxLength, elision) {
    if (name === expandedName) {
      start = str.length;
      length = part.length;
      str += part;
    } else {
      str += part.length < maxLength && str.length + part.length < 40 ? part : elision;
    }
  }

  if (isArray(objectOrArray)) {
    if (__DEV__ && jsxChildrenParents.has(objectOrArray)) {
      const type = jsxChildrenParents.get(objectOrArray);
      str = '<' + describeElementType(type) + '>';
      for (let i = 0; i < objectOrArray.length; i++) {
        const value = objectOrArray[i];
        const part = typeof value === 'string' ? value : '{' + describeNested(value) + '}';
        append(part, '' + i, 15, '{...}');
      }
      str += '</' + describeElementType(type) + '>';
    } else {
      str = '[';
      for (let i = 0; i < objectOrArray.length; i++) {
        if (i > 0) {
          str += ', ';
        }
        append(describeNested(objectOrArray[i]), '' + i, 10, '...');
      }
      str += ']';
    }
  } else if (objectOrArray.$$typeof === REACT_ELEMENT_TYPE) {
    str = '<' + describeElementType(objectOrArray.type) + '/>';
  } else {
    const tagged = describeTaggedObject(objectOrArray);
    if (tagged) {
      return tagged;
    }
    const names = Object.keys(objectOrArray);
    if (__DEV__ && jsxPropsParents.has(objectOrArray)) {
      str = '<' + (describeElementType(jsxPropsParents.get(objectOrArray)) || '...');
      for (let i = 0; i < names.length; i++) {
        const name = names[i];
        const value = objectOrArray[name];
        str += ' ' + describeKeyForErrorMessage(name) + '=';
        const part =
          name === expandedName ? describeNested(value) : describeValueForErrorMessage(value);
        append(typeof value === 'string' ? part : '{' + part + '}', name, 10, '...');
      }
      str += '>';
    } else {
      str = '{';
      for (let i = 0; i < names.length; i++) {
        const name = names[i];
        str += (i > 0 ? ', ' : '') + describeKeyForErrorMessage(name) + ': ';
        append(describeNested(objectOrArray[name]), name, 10, '...');
      }
      str += '}';
    }
  }
  if (expandedName === undefined) {
    return str;
  }
  return (
    '\n  ' + str + (start > -1 && length > 0 ? '\n  ' + ' '.repeat(start) + '^'.repeat(length) : '')
  );
}
