import {OMITTED_PROP_ERROR} from 'shared/ReactFlightPropertyAccess';
import hasOwnProperty from 'shared/hasOwnProperty';
import isArray from 'shared/isArray';
import {REACT_ELEMENT_TYPE} from './ReactSymbols';
import getComponentNameFromType from './getComponentNameFromType';

// Properties are [name, description] rows; a name is prefix + indentation + the property name.

const EMPTY_ARRAY = 0;
const COMPLEX_ARRAY = 1;
const PRIMITIVE_ARRAY = 2; // only values that JSON.stringify accepts
const ENTRIES_ARRAY = 3; // [string, value] tuples, as of Headers or a Map

// Wider objects and arrays are cut off here.
const OBJECT_WIDTH_LIMIT = 100;

const INDENT = '\xa0\xa0';
const ELLIPSIS = '…';
const REMOVED = '-\xa0';
const ADDED = '+\xa0';
const UNCHANGED = ' \xa0';

const toStringTag = value => Object.prototype.toString.call(value);

function getArrayKind(array) {
  let kind = EMPTY_ARRAY;
  for (let i = 0; i < array.length && i < OBJECT_WIDTH_LIMIT; i++) {
    const value = array[i];
    const type = typeof value;
    let itemKind = PRIMITIVE_ARRAY;
    if (type === 'object' && value !== null) {
      itemKind =
        isArray(value) && value.length === 2 && typeof value[0] === 'string'
          ? ENTRIES_ARRAY
          : COMPLEX_ARRAY;
    } else if (type === 'function' || type === 'bigint' || (type === 'string' && value.length > 50)) {
      itemKind = COMPLEX_ARRAY;
    }
    if (itemKind === COMPLEX_ARRAY || (kind !== EMPTY_ARRAY && kind !== itemKind)) {
      return COMPLEX_ARRAY;
    }
    kind = itemKind;
  }
  return kind;
}

export function addObjectToProperties(object, properties, indent, prefix) {
  // A typed array can hold millions of elements, and for...in would materialize a key for each.
  if (ArrayBuffer.isView(object)) {
    return;
  }
  let addedProperties = 0;
  for (const key in object) {
    if (hasOwnProperty.call(object, key) && key[0] !== '_') {
      addValueToProperties(key, object[key], properties, indent, prefix);
      if (++addedProperties >= OBJECT_WIDTH_LIMIT) {
        properties.push([
          prefix +
            INDENT.repeat(indent) +
            'Only ' +
            OBJECT_WIDTH_LIMIT +
            ' properties are shown. React will not log more properties of this object.',
          '',
        ]);
        break;
      }
    }
  }
}

// Doesn't dot into $$typeof of a window with an opaque origin.
function readReactElementTypeof(value) {
  return '$$typeof' in value && hasOwnProperty.call(value, '$$typeof') ? value.$$typeof : undefined;
}

const describeFunction = name => (name === '' ? '() => {}' : name + '() {}');

function describePrimitive(value) {
  switch (typeof value) {
    case 'object':
      return 'null';
    case 'function':
      // A proxy or a class with a static "name" may have a name that is no string.
      return describeFunction(typeof value.name === 'string' ? value.name : '');
    case 'string':
      return value === OMITTED_PROP_ERROR
        ? ELLIPSIS
        : JSON.stringify(value.length >= 1024 ? value.slice(0, 1023) + ELLIPSIS : value);
    case 'undefined':
      return 'undefined';
    case 'boolean':
      return value ? 'true' : 'false';
    default:
      // eslint-disable-next-line react-internal/safe-string-coercion
      return String(value);
  }
}

// Returns the description if one row is enough; else adds rows for the key and props.
function describeElement(propertyName, element, properties, indent, prefix) {
  const typeName = getComponentNameFromType(element.type) || ELLIPSIS;
  const key = element.key;
  const props = element.props;
  const propsKeys = Object.keys(props);
  if (key == null && propsKeys.length === 0) {
    return '<' + typeName + ' />';
  }
  if (indent < 3 || (propsKeys.length === 1 && propsKeys[0] === 'children' && key == null)) {
    return '<' + typeName + ' ' + ELLIPSIS + ' />';
  }
  properties.push([prefix + INDENT.repeat(indent) + propertyName, '<' + typeName]);
  if (key !== null) {
    addValueToProperties('key', key, properties, indent + 1, prefix);
  }
  let hasChildren = false;
  let addedProperties = 0;
  for (const propKey in props) {
    if (propKey === 'children') {
      const children = props.children;
      if (children != null && (!isArray(children) || children.length > 0)) {
        hasChildren = true;
      }
    } else if (hasOwnProperty.call(props, propKey) && propKey[0] !== '_') {
      addValueToProperties(propKey, props[propKey], properties, indent + 1, prefix);
    }
    if (++addedProperties >= OBJECT_WIDTH_LIMIT) {
      break;
    }
  }
  properties.push(['', hasChildren ? '>' + ELLIPSIS + '</' + typeName + '>' : '/>']);
}

// A settled promise is shown as its value or reason, wrapped in a Promise description.
function addPromise(propertyName, promise, properties, indent, prefix) {
  const status = promise.status;
  if (status === 'fulfilled' || status === 'rejected') {
    const idx = properties.length;
    const fulfilled = status === 'fulfilled';
    addValueToProperties(
      propertyName,
      fulfilled ? promise.value : promise.reason,
      properties,
      indent,
      prefix,
    );
    if (properties.length > idx) {
      const entry = properties[idx];
      entry[1] = fulfilled
        ? 'Promise<' + (entry[1] || 'Object') + '>'
        : 'Rejected Promise<' + entry[1] + '>';
      return;
    }
  }
  properties.push([INDENT.repeat(indent) + propertyName, 'Promise']);
}

// The description of a non-null object that fits one row, or undefined after adding its rows.
function describeObject(propertyName, value, properties, indent, prefix) {
  if (readReactElementTypeof(value) === REACT_ELEMENT_TYPE) {
    return describeElement(propertyName, value, properties, indent, prefix);
  }
  let objectName = toStringTag(value).slice(8, -1);
  if (ArrayBuffer.isView(value)) {
    // DataView is the one view without a length.
    return typeof value.length === 'number' ? objectName + '(' + value.length + ')' : objectName;
  }
  const name = prefix + INDENT.repeat(indent) + propertyName;
  if (objectName === 'Array') {
    const didTruncate = value.length > OBJECT_WIDTH_LIMIT;
    const kind = getArrayKind(value);
    if (kind === PRIMITIVE_ARRAY || kind === EMPTY_ARRAY) {
      return JSON.stringify(
        didTruncate ? value.slice(0, OBJECT_WIDTH_LIMIT).concat(ELLIPSIS) : value,
      );
    }
    if (kind === ENTRIES_ARRAY) {
      properties.push([name, '']);
      for (let i = 0; i < value.length && i < OBJECT_WIDTH_LIMIT; i++) {
        addValueToProperties(value[i][0], value[i][1], properties, indent + 1, prefix);
      }
      if (didTruncate) {
        addValueToProperties('' + OBJECT_WIDTH_LIMIT, ELLIPSIS, properties, indent + 1, prefix);
      }
      return;
    }
  }
  if (objectName === 'Promise') {
    addPromise(propertyName, value, properties, indent, prefix);
    return;
  }
  if (objectName === 'Object') {
    const proto = Object.getPrototypeOf(value);
    if (proto && typeof proto.constructor === 'function') {
      objectName = proto.constructor.name;
    }
  }
  properties.push([name, objectName === 'Object' ? (indent < 3 ? '' : ELLIPSIS) : objectName]);
  if (indent < 3) {
    addObjectToProperties(value, properties, indent + 1, prefix);
  }
}

export function addValueToProperties(propertyName, value, properties, indent, prefix) {
  const desc =
    typeof value === 'object' && value !== null
      ? describeObject(propertyName, value, properties, indent, prefix)
      : describePrimitive(value);
  if (desc !== undefined) {
    properties.push([prefix + INDENT.repeat(indent) + propertyName, desc]);
  }
}

// Adds the rows of a changed value that has a compact diff (children, same element, nested
// object, same function source). Returns whether it is deeply unequal; undefined without one.
function addCompactDiff(key, prevValue, nextValue, properties, indent) {
  const line = INDENT.repeat(indent) + key;
  if (indent === 0 && key === 'children') {
    // Children are expected to change and are logged with the child components.
    properties.push([REMOVED + line, ELLIPSIS], [ADDED + line, ELLIPSIS]);
    return true;
  }
  if (indent >= 3) {
    return;
  }
  if (
    typeof prevValue === 'object' &&
    typeof nextValue === 'object' &&
    prevValue !== null &&
    nextValue !== null &&
    readReactElementTypeof(prevValue) === readReactElementTypeof(nextValue)
  ) {
    if (readReactElementTypeof(nextValue) === REACT_ELEMENT_TYPE) {
      if (prevValue.type === nextValue.type && prevValue.key === nextValue.key) {
        // Changed props of a nested element are likely diffed elsewhere.
        const typeName = getComponentNameFromType(nextValue.type) || ELLIPSIS;
        const desc = '<' + typeName + ' ' + ELLIPSIS + ' />';
        properties.push([REMOVED + line, desc], [ADDED + line, desc]);
        return true;
      }
      return;
    }
    const nextKind = toStringTag(nextValue);
    if (
      toStringTag(prevValue) !== nextKind ||
      (nextKind !== '[object Object]' && nextKind !== '[object Array]')
    ) {
      return;
    }
    const entry = [UNCHANGED + line, nextKind === '[object Array]' ? 'Array' : ''];
    properties.push(entry);
    const prevLength = properties.length;
    if (!addObjectDiffToProperties(prevValue, nextValue, properties, indent + 1)) {
      return true;
    }
    if (prevLength === properties.length) {
      entry[1] = 'Referentially unequal but deeply equal objects. Consider memoization.';
    }
    return false;
  }
  if (
    typeof prevValue === 'function' &&
    typeof nextValue === 'function' &&
    prevValue.name === nextValue.name &&
    prevValue.length === nextValue.length &&
    Function.prototype.toString.call(prevValue) === Function.prototype.toString.call(nextValue)
  ) {
    properties.push([
      UNCHANGED + line,
      describeFunction(nextValue.name) +
        ' Referentially unequal function closure. Consider memoization.',
    ]);
    return false;
  }
}

// Inherited properties are diffed too. An added or removed property is listed by name only.
export function addObjectDiffToProperties(prev, next, properties, indent) {
  let isDeeplyEqual = true;
  let prevPropertiesChecked = 0;
  for (const key in prev) {
    if (prevPropertiesChecked > OBJECT_WIDTH_LIMIT) {
      properties.push([
        'Previous object has more than ' +
          OBJECT_WIDTH_LIMIT +
          ' properties. React will not attempt to diff objects with too many properties.',
        '',
      ]);
      isDeeplyEqual = false;
      break;
    }
    if (!(key in next)) {
      properties.push([REMOVED + INDENT.repeat(indent) + key, ELLIPSIS]);
      isDeeplyEqual = false;
    }
    prevPropertiesChecked++;
  }
  // Counts every property but the ones that got a compact diff.
  let nextPropertiesChecked = 0;
  for (const key in next) {
    if (nextPropertiesChecked > OBJECT_WIDTH_LIMIT) {
      properties.push([
        'Next object has more than ' +
          OBJECT_WIDTH_LIMIT +
          ' properties. React will not attempt to diff objects with too many properties.',
        '',
      ]);
      isDeeplyEqual = false;
      break;
    }
    if (!(key in prev)) {
      properties.push([ADDED + INDENT.repeat(indent) + key, ELLIPSIS]);
      isDeeplyEqual = false;
    } else if (prev[key] !== next[key]) {
      const isUnequal = addCompactDiff(key, prev[key], next[key], properties, indent);
      if (isUnequal !== undefined) {
        if (isUnequal) {
          isDeeplyEqual = false;
        }
        continue;
      }
      addValueToProperties(key, prev[key], properties, indent, REMOVED);
      addValueToProperties(key, next[key], properties, indent, ADDED);
      isDeeplyEqual = false;
    }
    nextPropertiesChecked++;
  }
  return isDeeplyEqual;
}
