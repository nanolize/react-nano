import isArray from 'shared/isArray';
import noop from 'shared/noop';
import {
  getIteratorFn,
  REACT_ELEMENT_TYPE,
  REACT_LAZY_TYPE,
  REACT_PORTAL_TYPE,
  REACT_OPTIMISTIC_KEY,
} from 'shared/ReactSymbols';
import {enableOptimisticKey} from 'shared/ReactFeatureFlags';
import {checkKeyStringCoercion} from 'shared/CheckStringCoercion';
import {isValidElement, cloneAndReplaceKey} from './jsx/ReactJSXElement';

// A child's name is its path: '.' and the child's key, with ':' between the levels of nested
// collections. A key reads '$' + the escaped explicit key, or the index in base 36.
const SEPARATOR = '.';
const SUBSEPARATOR = ':';

let didWarnAboutMaps = false;

function escape(key) {
  return '$' + key.replace(/[=:]/g, match => (match === '=' ? '=0' : '=2'));
}

function escapeUserProvidedKey(text) {
  return text.replace(/\/+/g, '$&/');
}

function getElementKey(element, index) {
  if (typeof element === 'object' && element !== null && element.key != null) {
    if (!enableOptimisticKey || element.key !== REACT_OPTIMISTIC_KEY) {
      if (__DEV__) {
        checkKeyStringCoercion(element.key);
      }
      return escape('' + element.key);
    }
    if (__DEV__) {
      console.error("React.Children helpers don't support optimisticKey.");
    }
  }
  return index.toString(36);
}

// The value of a thenable child; throws the thenable itself while it is pending.
function resolveThenable(thenable) {
  if (thenable.status !== 'fulfilled' && thenable.status !== 'rejected') {
    if (typeof thenable.status === 'string') {
      // Tracked by someone else. The listener lets a lazy thenable start: Flight parses on await.
      thenable.then(noop, noop);
    } else {
      thenable.status = 'pending';
      thenable.then(
        value => {
          if (thenable.status === 'pending') {
            thenable.status = 'fulfilled';
            thenable.value = value;
          }
        },
        error => {
          if (thenable.status === 'pending') {
            thenable.status = 'rejected';
            thenable.reason = error;
          }
        },
      );
    }
  }
  if (thenable.status === 'fulfilled') {
    return thenable.value;
  }
  if (thenable.status === 'rejected') {
    throw thenable.reason;
  }
  throw thenable;
}

// Adds what the callback returns for each leaf child, flattening arrays; returns the leaf count.
function mapIntoArray(children, array, escapedPrefix, nameSoFar, callback) {
  const type = typeof children;
  if (type === 'undefined' || type === 'boolean') {
    children = null;
  }

  let isLeaf = children === null || type === 'bigint' || type === 'string' || type === 'number';
  if (!isLeaf && type === 'object') {
    switch (children.$$typeof) {
      case REACT_ELEMENT_TYPE:
      case REACT_PORTAL_TYPE:
        isLeaf = true;
        break;
      case REACT_LAZY_TYPE: {
        const init = children._init;
        return mapIntoArray(init(children._payload), array, escapedPrefix, nameSoFar, callback);
      }
    }
  }

  if (isLeaf) {
    const child = children;
    const mappedChild = callback(child);
    // An only child is named as if it were in an array, so that its name survives more children.
    const childKey = nameSoFar === '' ? SEPARATOR + getElementKey(child, 0) : nameSoFar;
    if (isArray(mappedChild)) {
      mapIntoArray(mappedChild, array, escapeUserProvidedKey(childKey) + '/', '', c => c);
    } else if (isValidElement(mappedChild)) {
      // A key that the callback gave is kept in front of the child's own name.
      const hasNewKey = mappedChild.key != null && (!child || child.key !== mappedChild.key);
      if (__DEV__ && hasNewKey) {
        checkKeyStringCoercion(mappedChild.key);
      }
      const newChild = cloneAndReplaceKey(
        mappedChild,
        escapedPrefix +
          // eslint-disable-next-line react-internal/safe-string-coercion
          (hasNewKey ? escapeUserProvidedKey('' + mappedChild.key) + '/' : '') +
          childKey,
      );
      if (
        __DEV__ &&
        nameSoFar !== '' &&
        child != null &&
        isValidElement(child) &&
        child.key == null &&
        // Truthiness, not 1: libraries such as fbt set this property themselves.
        child._store &&
        !child._store.validated
      ) {
        // A child of a collection that had no key: the renderer prints the warning later.
        newChild._store.validated = 2;
      }
      array.push(newChild);
    } else if (mappedChild != null) {
      array.push(mappedChild);
    }
    return 1;
  }

  let subtreeCount = 0;
  const nextNamePrefix = nameSoFar === '' ? SEPARATOR : nameSoFar + SUBSEPARATOR;
  const visit = (child, index) => {
    const nextName = nextNamePrefix + getElementKey(child, index);
    subtreeCount += mapIntoArray(child, array, escapedPrefix, nextName, callback);
  };
  if (isArray(children)) {
    for (let i = 0; i < children.length; i++) {
      visit(children[i], i);
    }
    return subtreeCount;
  }
  const iteratorFn = getIteratorFn(children);
  if (typeof iteratorFn === 'function') {
    if (__DEV__ && iteratorFn === children.entries) {
      if (!didWarnAboutMaps) {
        console.warn(
          'Using Maps as children is not supported. ' +
            'Use an array of keyed ReactElements instead.',
        );
      }
      didWarnAboutMaps = true;
    }
    const iterator = iteratorFn.call(children);
    let step;
    let index = 0;
    while (!(step = iterator.next()).done) {
      visit(step.value, index++);
    }
  } else if (type === 'object') {
    if (typeof children.then === 'function') {
      return mapIntoArray(resolveThenable(children), array, escapedPrefix, nameSoFar, callback);
    }
    // eslint-disable-next-line react-internal/safe-string-coercion
    const childrenString = String(children);
    throw new Error(
      `Objects are not valid as a React child (found: ${
        childrenString === '[object Object]'
          ? 'object with keys {' + Object.keys(children).join(', ') + '}'
          : childrenString
      }). ` +
        'If you meant to render a collection of children, use an array ' +
        'instead.',
    );
  }
  return subtreeCount;
}

function mapChildren(children, func, context) {
  if (children == null) {
    return children;
  }
  const result = [];
  let count = 0;
  mapIntoArray(children, result, '', '', child => func.call(context, child, count++));
  return result;
}

function countChildren(children) {
  let n = 0;
  mapChildren(children, () => {
    n++;
  });
  return n;
}

function forEachChildren(children, forEachFunc, forEachContext) {
  mapChildren(
    children,
    function () {
      forEachFunc.apply(this, arguments);
    },
    forEachContext,
  );
}

function toArray(children) {
  return mapChildren(children, child => child) || [];
}

function onlyChild(children) {
  if (!isValidElement(children)) {
    throw new Error('React.Children.only expected to receive a single React element child.');
  }
  return children;
}

export {
  forEachChildren as forEach,
  mapChildren as map,
  countChildren as count,
  onlyChild as only,
  toArray,
};
