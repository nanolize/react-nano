import {ATTRIBUTE_NAME_CHAR} from './isAttributeNameSafe';
import validAriaProperties from './validAriaProperties';
import hasOwnProperty from 'shared/hasOwnProperty';

const handled = new Set();
const hyphenated = new RegExp('^(aria)-[' + ATTRIBUTE_NAME_CHAR + ']*$');
const camelCased = new RegExp('^(aria)[A-Z][' + ATTRIBUTE_NAME_CHAR + ']*$');

// False for an aria-* name that isn't an ARIA attribute, the first time it is seen. Misspelled
// names are reported here and count as valid.
function validateProperty(name) {
  if (handled.has(name)) {
    return true;
  }
  let message = null;
  let suggestion;
  if (camelCased.test(name)) {
    suggestion = 'aria-' + name.slice(4).toLowerCase();
    message = hasOwnProperty.call(validAriaProperties, suggestion)
      ? 'Invalid ARIA attribute `%s`. Did you mean `%s`?'
      : 'Invalid ARIA attribute `%s`. ARIA attributes follow the pattern aria-* and must be lowercase.';
  } else if (hyphenated.test(name)) {
    suggestion = name.toLowerCase();
    if (!hasOwnProperty.call(validAriaProperties, suggestion)) {
      handled.add(name);
      return false;
    }
    if (name !== suggestion) {
      message = 'Unknown ARIA attribute `%s`. Did you mean `%s`?';
    }
  }
  if (message !== null) {
    handled.add(name);
    if (message.endsWith('?')) {
      console.error(message, name, suggestion);
    } else {
      console.error(message, name);
    }
  }
  return true;
}

export function validateProperties(type, props) {
  if (!__DEV__) {
    return;
  }
  const invalid = [];
  for (const key in props) {
    if (!validateProperty(key)) {
      invalid.push('`' + key + '`');
    }
  }
  if (invalid.length > 0) {
    console.error(
      invalid.length === 1
        ? 'Invalid aria prop %s on <%s> tag. ' +
            'For details, see https://react.dev/link/invalid-aria-props'
        : 'Invalid aria props %s on <%s> tag. ' +
            'For details, see https://react.dev/link/invalid-aria-props',
      invalid.join(', '),
      type,
    );
  }
}
