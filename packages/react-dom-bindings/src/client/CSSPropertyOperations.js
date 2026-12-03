import {shorthandToLonghand} from './CSSShorthandProperty';

import hyphenateStyleName from '../shared/hyphenateStyleName';
import warnValidStyle from '../shared/warnValidStyle';
import isUnitlessNumber from '../shared/isUnitlessNumber';
import {checkCSSPropertyStringCoercion} from 'shared/CheckStringCoercion';
import {trackHostMutation} from 'react-reconciler/src/ReactFiberMutationTracking';

const isCustomProperty = name => name.indexOf('--') === 0;
const isValueEmpty = value => value == null || typeof value === 'boolean' || value === '';
const needsPx = (name, value) => typeof value === 'number' && value !== 0 && !isUnitlessNumber(name);

function stringify(name, value) {
  if (__DEV__) {
    checkCSSPropertyStringCoercion(value, name);
  }
  return ('' + value).trim();
}

// DEV only: the style attribute the server would have rendered for these styles, to compare
// against during hydration. Nothing is validated or escaped, so it is of no other use.
export function createDangerousStringForStyles(styles) {
  if (__DEV__) {
    const declarations = [];
    for (const name in styles) {
      const value = styles[name];
      if (styles.hasOwnProperty(name) && !isValueEmpty(value)) {
        declarations.push(
          isCustomProperty(name)
            ? name + ':' + stringify(name, value)
            : hyphenateStyleName(name) +
                ':' +
                (needsPx(name, value) ? value + 'px' : stringify(name, value)),
        );
      }
    }
    return declarations.join(';') || null;
  }
}

function assignStyle(style, name, value) {
  if (isCustomProperty(name)) {
    style.setProperty(name, value);
  } else if (name === 'float') {
    style.cssFloat = value;
  } else {
    style[name] = value;
  }
}

function setValueForStyle(style, name, value) {
  const custom = isCustomProperty(name);
  if (__DEV__ && !custom) {
    warnValidStyle(name, value);
  }
  if (isValueEmpty(value)) {
    value = '';
  } else if (!custom) {
    if (needsPx(name, value)) {
      style[name] = value + 'px';
      return;
    }
    if (name !== 'float') {
      value = stringify(name, value);
    }
  }
  assignStyle(style, name, value);
}

export function setValueForStyles(node, styles, prevStyles) {
  if (styles != null && typeof styles !== 'object') {
    throw new Error(
      'The `style` prop expects a mapping from style properties to values, ' +
        "not a string. For example, style={{marginRight: spacing + 'em'}} when " +
        'using JSX.',
    );
  }
  if (__DEV__ && styles) {
    // Mutating a style object after passing it is not supported.
    Object.freeze(styles);
  }

  const style = node.style;
  if (prevStyles == null) {
    for (const name in styles) {
      if (styles.hasOwnProperty(name)) {
        setValueForStyle(style, name, styles[name]);
      }
    }
    return;
  }
  if (__DEV__) {
    validateShorthandPropertyCollisionInDev(prevStyles, styles);
  }
  for (const name in prevStyles) {
    if (prevStyles.hasOwnProperty(name) && (styles == null || !styles.hasOwnProperty(name))) {
      assignStyle(style, name, '');
      trackHostMutation();
    }
  }
  for (const name in styles) {
    const value = styles[name];
    if (styles.hasOwnProperty(name) && prevStyles[name] !== value) {
      setValueForStyle(style, name, value);
      trackHostMutation();
    }
  }
}

// Records `key` as the origin of each longhand it sets (itself, when it isn't a shorthand).
function expandInto(expanded, key) {
  (shorthandToLonghand[key] || [key]).forEach(longhand => {
    expanded[longhand] = key;
  });
}

// Warns when an update writes or clears a property while another property that overlaps it
// stays set, since assigning a shorthand resets its longhands and the result then depends on
// the order of the writes: {font, fontVariant} -> {font: changed, fontVariant}, -> {fontVariant}
// or -> {font}.
function validateShorthandPropertyCollisionInDev(prevStyles, nextStyles) {
  if (!__DEV__ || !nextStyles) {
    return;
  }
  // longhand -> the property of the update that touches it.
  const updates = {};
  for (const key in prevStyles) {
    if (prevStyles.hasOwnProperty(key) && !nextStyles.hasOwnProperty(key)) {
      expandInto(updates, key);
    }
  }
  // longhand -> the property that should determine it after the update.
  const expected = {};
  for (const key in nextStyles) {
    if (nextStyles.hasOwnProperty(key) && prevStyles[key] !== nextStyles[key]) {
      expandInto(updates, key);
    }
    expandInto(expected, key);
  }
  const warned = new Set();
  for (const longhand in updates) {
    const updatedKey = updates[longhand];
    const expectedKey = expected[longhand];
    const pair = updatedKey + ',' + expectedKey;
    if (expectedKey && updatedKey !== expectedKey && !warned.has(pair)) {
      warned.add(pair);
      console.error(
        '%s a style property during rerender (%s) when a ' +
          'conflicting property is set (%s) can lead to styling bugs. To ' +
          "avoid this, don't mix shorthand and non-shorthand properties " +
          'for the same value; instead, replace the shorthand with ' +
          'separate values.',
        isValueEmpty(nextStyles[updatedKey]) ? 'Removing' : 'Updating',
        updatedKey,
        expectedKey,
      );
    }
  }
}
