import {ATTRIBUTE_NAME_CHAR} from './isAttributeNameSafe';
import isCustomElement from './isCustomElement';
import possibleStandardNames from './possibleStandardNames';
import hasOwnProperty from 'shared/hasOwnProperty';

const words = string => new Set(string.split(' '));

const reservedProps = words(
  'dangerouslySetInnerHTML children style suppressContentEditableWarning ' +
    'suppressHydrationWarning defaultValue defaultChecked innerHTML ref innerText textContent',
);

// Boolean attributes: the strings "true" and "false" are suspicious values for them.
const booleanProps = words(
  'checked selected multiple muted allowFullScreen async autoPlay controls credentialless ' +
    'default defer disabled disablePictureInPicture disableRemotePlayback formNoValidate ' +
    'hidden loop noModule noValidate open playsInline readOnly required reversed scoped ' +
    'seamless itemScope inert',
);

// Further props for which a boolean is a regular value.
const booleanishProps = words(
  'autoFocus contentEditable spellCheck draggable value autoReverse ' +
    'externalResourcesRequired focusable preserveAlpha capture download',
);

const handled = new Set();
const ariaName = __DEV__
  ? new RegExp('^(aria)(-|[A-Z])[' + ATTRIBUTE_NAME_CHAR + ']*$')
  : null;

// False for a prop whose value can't go into the DOM (a function or a symbol), which the
// caller reports. Every other problem is reported here, once per name, and counts as valid.
function validateProperty(tagName, name, value, eventRegistry) {
  if (handled.has(name)) {
    return true;
  }
  const report = (...args) => {
    console.error(...args);
    handled.add(name);
    return true;
  };

  const lowerCasedName = name.toLowerCase();
  if (lowerCasedName === 'onfocusin' || lowerCasedName === 'onfocusout') {
    return report(
      'React uses onFocus and onBlur instead of onFocusIn and onFocusOut. ' +
        'All React events are normalized to bubble, so onFocusIn and onFocusOut ' +
        'are not needed/supported by React.',
    );
  }

  // Unlike event handlers, actions can also have values of other types.
  if (
    typeof value === 'function' &&
    ((tagName === 'form' && name === 'action') ||
      ((tagName === 'input' || tagName === 'button') && name === 'formAction'))
  ) {
    return true;
  }

  const looksLikeEvent = /^on./.test(name);
  if (eventRegistry != null) {
    const {registrationNameDependencies, possibleRegistrationNames} = eventRegistry;
    if (registrationNameDependencies.hasOwnProperty(name)) {
      return true;
    }
    if (
      possibleRegistrationNames.hasOwnProperty(lowerCasedName) &&
      possibleRegistrationNames[lowerCasedName] != null
    ) {
      return report(
        'Invalid event handler property `%s`. Did you mean `%s`?',
        name,
        possibleRegistrationNames[lowerCasedName],
      );
    }
    if (looksLikeEvent) {
      return report('Unknown event handler property `%s`. It will be ignored.', name);
    }
  } else if (looksLikeEvent) {
    // On the server the event names aren't known; only the lower case ones are surely wrong.
    if (/^on[^A-Z]/.test(name)) {
      console.error(
        'Invalid event handler property `%s`. ' +
          'React events use the camelCase naming convention, for example `onClick`.',
        name,
      );
    }
    handled.add(name);
    return true;
  }

  // The ARIA hook validates these.
  if (ariaName.test(name)) {
    return true;
  }

  if (lowerCasedName === 'innerhtml') {
    return report(
      'Directly setting property `innerHTML` is not permitted. ' +
        'For more information, lookup documentation on `dangerouslySetInnerHTML`.',
    );
  }
  if (lowerCasedName === 'aria') {
    return report(
      'The `aria` attribute is reserved for future use in React. ' +
        'Pass individual `aria-` attributes instead.',
    );
  }
  if (lowerCasedName === 'is' && value != null && typeof value !== 'string') {
    return report(
      'Received a `%s` for a string attribute `is`. If this is expected, cast ' +
        'the value to a string.',
      typeof value,
    );
  }
  if (typeof value === 'number' && isNaN(value)) {
    return report(
      'Received NaN for the `%s` attribute. If this is expected, cast ' +
        'the value to a string.',
      name,
    );
  }

  if (hasOwnProperty.call(possibleStandardNames, lowerCasedName)) {
    const standardName = possibleStandardNames[lowerCasedName];
    if (standardName !== name) {
      return report('Invalid DOM property `%s`. Did you mean `%s`?', name, standardName);
    }
  } else if (name !== lowerCasedName) {
    // An unknown attribute is rendered in lower case by the server.
    return report(
      'React does not recognize the `%s` prop on a DOM element. If you ' +
        'intentionally want it to appear in the DOM as a custom ' +
        'attribute, spell it as lowercase `%s` instead. ' +
        'If you accidentally passed it from a parent component, remove ' +
        'it from the DOM element.',
      name,
      lowerCasedName,
    );
  }

  if (reservedProps.has(name)) {
    return true;
  }

  switch (typeof value) {
    case 'boolean': {
      const prefix = lowerCasedName.slice(0, 5);
      if (
        booleanProps.has(name) ||
        booleanishProps.has(name) ||
        prefix === 'data-' ||
        prefix === 'aria-'
      ) {
        return true;
      }
      return value
        ? report(
            'Received `%s` for a non-boolean attribute `%s`.\n\n' +
              'If you want to write it to the DOM, pass a string instead: ' +
              '%s="%s" or %s={value.toString()}.',
            value,
            name,
            name,
            value,
            name,
          )
        : report(
            'Received `%s` for a non-boolean attribute `%s`.\n\n' +
              'If you want to write it to the DOM, pass a string instead: ' +
              '%s="%s" or %s={value.toString()}.\n\n' +
              'If you used to conditionally omit it with %s={condition && value}, ' +
              'pass %s={condition ? value : undefined} instead.',
            value,
            name,
            name,
            value,
            name,
            name,
            name,
          );
    }
    case 'function':
    case 'symbol':
      handled.add(name);
      return false;
    case 'string':
      if ((value === 'false' || value === 'true') && booleanProps.has(name)) {
        return report(
          'Received the string `%s` for the boolean attribute `%s`. ' +
            '%s ' +
            'Did you mean %s={%s}?',
          value,
          name,
          value === 'false'
            ? 'The browser will interpret it as a truthy value.'
            : 'Although this works, it will not work as expected if you pass the string "false".',
          name,
          value,
        );
      }
  }
  return true;
}

export function validateProperties(type, props, eventRegistry) {
  if (isCustomElement(type, props) || typeof props.is === 'string') {
    return;
  }
  if (__DEV__) {
    const unknown = [];
    for (const key in props) {
      if (!validateProperty(type, key, props[key], eventRegistry)) {
        unknown.push('`' + key + '`');
      }
    }
    const names = unknown.join(', ');
    if (unknown.length === 1) {
      console.error(
        'Invalid value for prop %s on <%s> tag. Either remove it from the element, ' +
          'or pass a string or number value to keep it in the DOM. ' +
          'For details, see https://react.dev/link/attribute-behavior ',
        names,
        type,
      );
    } else if (unknown.length > 1) {
      console.error(
        'Invalid values for props %s on <%s> tag. Either remove them from the element, ' +
          'or pass a string or number value to keep them in the DOM. ' +
          'For details, see https://react.dev/link/attribute-behavior ',
        names,
        type,
      );
    }
  }
}
