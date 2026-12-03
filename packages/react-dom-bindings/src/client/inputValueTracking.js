import {checkFormFieldValueStringCoercion} from 'shared/CheckStringCoercion';

// A tracked input keeps, in node._valueTracker, the last value (or checked state, as 'true' or
// 'false') React knows of, so that a change event can be told from a repeated one.

function isCheckable(node) {
  const nodeName = node.nodeName;
  return (
    nodeName &&
    nodeName.toLowerCase() === 'input' &&
    (node.type === 'checkbox' || node.type === 'radio')
  );
}

function stringify(value) {
  if (__DEV__) {
    checkFormFieldValueStringCoercion(value);
  }
  return '' + value;
}

// Shadows the prototype's accessor on the node to see assignments. Returns undefined when
// that can't be done (the property is already an own one, or has no accessor pair).
function trackValueOnNode(node, field, currentValue) {
  const descriptor = Object.getOwnPropertyDescriptor(node.constructor.prototype, field);
  if (
    node.hasOwnProperty(field) ||
    descriptor === undefined ||
    typeof descriptor.get !== 'function' ||
    typeof descriptor.set !== 'function'
  ) {
    return;
  }
  Object.defineProperty(node, field, {
    configurable: true,
    get() {
      return descriptor.get.call(this);
    },
    set(value) {
      currentValue = stringify(value);
      descriptor.set.call(this, value);
    },
  });
  // Passing enumerable in the first call hits a bug in IE11 and Edge 14/15.
  Object.defineProperty(node, field, {enumerable: descriptor.enumerable});

  return {
    getValue: () => currentValue,
    setValue(value) {
      currentValue = stringify(value);
    },
    stopTracking() {
      node._valueTracker = null;
      delete node[field];
    },
  };
}

export function track(node) {
  if (!node._valueTracker) {
    const field = isCheckable(node) ? 'checked' : 'value';
    node._valueTracker = trackValueOnNode(node, field, '' + node[field]);
  }
}

// Starts tracking from what the server rendered and returns whether the node has changed since.
export function trackHydrated(node, initialValue, initialChecked) {
  if (node._valueTracker) {
    return false;
  }
  const checkable = isCheckable(node);
  const field = checkable ? 'checked' : 'value';
  const expected = checkable ? '' + initialChecked : initialValue;
  const current = '' + node[field];
  node._valueTracker = trackValueOnNode(node, field, expected);
  return current !== expected;
}

export function updateValueIfChanged(node) {
  if (!node) {
    return false;
  }
  const tracker = node._valueTracker;
  // Without a tracker every event counts as a change.
  if (!tracker) {
    return true;
  }
  const value = isCheckable(node) ? (node.checked ? 'true' : 'false') : node.value;
  if (value === tracker.getValue()) {
    return false;
  }
  tracker.setValue(value);
  return true;
}

export function stopTracking(node) {
  const tracker = node._valueTracker;
  if (tracker) {
    tracker.stopTracking();
  }
}
