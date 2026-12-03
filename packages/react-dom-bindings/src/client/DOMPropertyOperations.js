import isAttributeNameSafe from '../shared/isAttributeNameSafe';
import {checkAttributeStringCoercion} from 'shared/CheckStringCoercion';
import {getFiberCurrentPropsFromNode} from './ReactDOMComponentTree';
import {trackHostMutation} from 'react-reconciler/src/ReactFiberMutationTracking';

function isOmittedType(value) {
  const type = typeof value;
  return value === null || type === 'undefined' || type === 'function' || type === 'symbol';
}

// The attributes that take booleans as the strings "true" and "false".
function isDataOrAria(name) {
  const prefix = name.toLowerCase().slice(0, 5);
  return prefix === 'data-' || prefix === 'aria-';
}

// Browsers hide the nonce attribute under a CSP, so that one is read from the property.
function readAttribute(node, name) {
  return name.toLowerCase() === 'nonce' ? node.nonce : node.getAttribute(name);
}

function sameAsExpected(value, expected, name) {
  if (__DEV__) {
    checkAttributeStringCoercion(expected, name);
  }
  return value === '' + expected;
}

// DEV only, for hydration diffs. Returns `expected` itself when the DOM has what setting
// `expected` would have produced, else the attribute's value (null when absent).
export function getValueForAttribute(node, name, expected) {
  if (__DEV__) {
    if (!isAttributeNameSafe(name)) {
      return;
    }
    if (!node.hasAttribute(name)) {
      const type = typeof expected;
      if (type === 'function' || type === 'symbol' || (type === 'boolean' && !isDataOrAria(name))) {
        return expected;
      }
      return expected === undefined ? undefined : null;
    }
    const value = readAttribute(node, name);
    return sameAsExpected(value, expected, name) ? expected : value;
  }
}

export function getValueForAttributeOnCustomComponent(node, name, expected) {
  if (__DEV__) {
    if (!isAttributeNameSafe(name)) {
      return;
    }
    if (!node.hasAttribute(name)) {
      const type = typeof expected;
      if (type === 'symbol' || type === 'object' || type === 'function' || expected === false) {
        return expected;
      }
      return expected === undefined ? undefined : null;
    }
    const value = readAttribute(node, name);
    if (value === '' && expected === true) {
      return true;
    }
    return sameAsExpected(value, expected, name) ? expected : value;
  }
}

function writeAttribute(node, namespace, name, value, omit) {
  if (omit) {
    node.removeAttribute(name);
    return;
  }
  if (__DEV__) {
    checkAttributeStringCoercion(value, name);
  }
  if (namespace === null) {
    node.setAttribute(name, value);
  } else {
    node.setAttributeNS(namespace, name, value);
  }
}

export function setValueForAttribute(node, name, value) {
  if (isAttributeNameSafe(name)) {
    writeAttribute(
      node,
      null,
      name,
      value,
      isOmittedType(value) || (typeof value === 'boolean' && !isDataOrAria(name)),
    );
  }
}

export function setValueForKnownAttribute(node, name, value) {
  writeAttribute(node, null, name, value, isOmittedType(value) || typeof value === 'boolean');
}

export function setValueForNamespacedAttribute(node, namespace, name, value) {
  writeAttribute(node, namespace, name, value, isOmittedType(value) || typeof value === 'boolean');
}

export function setValueForPropertyOnCustomComponent(node, name, value) {
  if (name[0] === 'o' && name[1] === 'n') {
    // on* props are event listeners: onfoo listens to "foo", onfooCapture in the capture phase.
    const useCapture = name.endsWith('Capture');
    const eventName = name.slice(2, useCapture ? name.length - 7 : undefined);

    const prevProps = getFiberCurrentPropsFromNode(node);
    const prevValue = prevProps != null ? prevProps[name] : null;
    if (typeof prevValue === 'function') {
      node.removeEventListener(eventName, prevValue, useCapture);
    }
    if (typeof value === 'function') {
      if (typeof prevValue !== 'function' && prevValue !== null) {
        // The prop held something else before, which went into a property or an attribute.
        if (name in node) {
          node[name] = null;
        } else if (node.hasAttribute(name)) {
          node.removeAttribute(name);
        }
      }
      node.addEventListener(eventName, value, useCapture);
      return;
    }
  }

  trackHostMutation();

  if (name in node) {
    node[name] = value;
  } else if (value === true) {
    node.setAttribute(name, '');
  } else {
    setValueForAttribute(node, name, value);
  }
}
