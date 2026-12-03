import {getCurrentFiberOwnerNameInDevOrNull} from 'react-reconciler/src/ReactCurrentFiber';

import {getFiberCurrentPropsFromNode} from './ReactDOMComponentTree';
import {getToStringValue, toString} from './ToStringValue';
import {track, trackHydrated, updateValueIfChanged} from './inputValueTracking';
import {
  disableInputAttributeSyncing,
  enableHydrationChangeEvent,
} from 'shared/ReactFeatureFlags';
import {checkAttributeStringCoercion} from 'shared/CheckStringCoercion';
import escapeSelectorAttributeValueInsideDoubleQuotes from './escapeSelectorAttributeValueInsideDoubleQuotes';
import {queueChangeEvent} from '../events/ReactDOMEventReplaying';

const didWarnBoth = {};

export function validateInputProps(element, props) {
  if (__DEV__) {
    [
      ['checked', 'defaultChecked'],
      ['value', 'defaultValue'],
    ].forEach(([controlled, uncontrolled]) => {
      if (
        props[controlled] !== undefined &&
        props[uncontrolled] !== undefined &&
        !didWarnBoth[controlled]
      ) {
        didWarnBoth[controlled] = true;
        console.error(
          `%s contains an input of type %s with both ${controlled} and ${uncontrolled} props. ` +
            'Input elements must be either controlled or uncontrolled ' +
            `(specify either the ${controlled} prop, or the ${uncontrolled} prop, but not ` +
            'both). Decide between using a controlled or uncontrolled input ' +
            'element and remove one of these props. More info: ' +
            'https://react.dev/link/controlled-components',
          getCurrentFiberOwnerNameInDevOrNull() || 'A component',
          props.type,
        );
      }
    });
  }
}

function isAttributeValue(value, attributeName) {
  const type = typeof value;
  if (
    value == null ||
    type === 'function' ||
    type === 'symbol' ||
    type === 'boolean'
  ) {
    return false;
  }
  if (__DEV__) {
    checkAttributeStringCoercion(value, attributeName);
  }
  return true;
}

const stringify = value => toString(getToStringValue(value));

function setDefaultValue(node, value) {
  const text = toString(value);
  if (node.defaultValue !== text) {
    node.defaultValue = text;
  }
}

function toChecked(checked) {
  return (
    typeof checked !== 'function' && typeof checked !== 'symbol' && !!checked
  );
}

export function updateInput(
  element,
  value,
  defaultValue,
  lastDefaultValue,
  checked,
  defaultChecked,
  type,
  name,
) {
  // The name is taken away while type and checked change, so that the change
  // reaches the radio group in one step, and is put back at the end.
  element.name = '';

  if (isAttributeValue(type, 'type')) {
    element.type = type;
  } else {
    element.removeAttribute('type');
  }

  if (value != null) {
    // A number input is compared as a number, so that another spelling of the
    // same number ("0.0" while typing) is left alone; "" == 0 needs its own test.
    if (
      type === 'number'
        ? (value === 0 && element.value === '') ||
          // eslint-disable-next-line
          element.value != value
        : element.value !== stringify(value)
    ) {
      element.value = stringify(value);
    }
  } else if (type === 'submit' || type === 'reset') {
    // An empty value attribute would blank the button's label.
    element.removeAttribute('value');
  }

  if (!disableInputAttributeSyncing && value != null) {
    // A number input shows what is displayed; a value the browser sanitized
    // to "" is not equal and takes the React value.
    setDefaultValue(
      element,
      getToStringValue(
        // eslint-disable-next-line
        type === 'number' && element.value == value ? element.value : value,
      ),
    );
  } else if (defaultValue != null) {
    setDefaultValue(element, getToStringValue(defaultValue));
  } else if (lastDefaultValue != null) {
    element.removeAttribute('value');
  }

  if (disableInputAttributeSyncing) {
    if (defaultChecked == null) {
      element.removeAttribute('checked');
    } else {
      element.defaultChecked = !!defaultChecked;
    }
  } else if (checked == null && defaultChecked != null) {
    element.defaultChecked = !!defaultChecked;
  }

  if (checked != null) {
    // Assigned even when unchanged: it updates the value tracking of radio buttons.
    element.checked =
      checked && typeof checked !== 'function' && typeof checked !== 'symbol';
  }

  if (isAttributeValue(name, 'name')) {
    element.name = stringify(name);
  } else {
    element.removeAttribute('name');
  }
}

export function initInput(
  element,
  value,
  defaultValue,
  checked,
  defaultChecked,
  type,
  name,
  isHydrating,
) {
  if (isAttributeValue(type, 'type')) {
    element.type = type;
  }

  if (value != null || defaultValue != null) {
    const isButton = type === 'submit' || type === 'reset';
    // A value attribute on submit/reset would override the browser's label.
    if (isButton && value == null) {
      track(element);
      return;
    }

    const defaultText = defaultValue != null ? stringify(defaultValue) : '';
    const initialText = value != null ? stringify(value) : defaultText;

    // While hydrating the value stays, so that what the user typed is kept.
    if (!isHydrating || enableHydrationChangeEvent) {
      if (disableInputAttributeSyncing) {
        // Buttons always take the value, so that "" can clear their text.
        if (value != null && (isButton || initialText !== element.value)) {
          element.value = initialText;
        }
      } else if (initialText !== element.value) {
        element.value = initialText;
      }
    }

    if (!disableInputAttributeSyncing) {
      element.defaultValue = initialText;
    } else if (defaultValue != null) {
      element.defaultValue = defaultText;
    }
  }

  const initialChecked = toChecked(checked != null ? checked : defaultChecked);
  // eslint-disable-next-line no-self-assign
  element.checked =
    isHydrating && !enableHydrationChangeEvent
      ? element.checked
      : initialChecked;

  // Toggling defaultChecked first works around Chrome letting it change checked.
  if (!disableInputAttributeSyncing) {
    element.defaultChecked = !element.defaultChecked;
    element.defaultChecked = initialChecked;
  } else if (defaultChecked != null) {
    element.defaultChecked = !element.defaultChecked;
    element.defaultChecked = !!defaultChecked;
  }

  // Last, so that a radio group sees the finished input.
  if (isAttributeValue(name, 'name')) {
    element.name = name;
  }
  track(element);
}

export function hydrateInput(
  element,
  value,
  defaultValue,
  checked,
  defaultChecked,
) {
  const initialText =
    value != null
      ? stringify(value)
      : defaultValue != null
        ? stringify(defaultValue)
        : '';
  const initialChecked = toChecked(checked != null ? checked : defaultChecked);

  // Detaches checked from defaultChecked without touching the user's input.
  // eslint-disable-next-line no-self-assign
  element.checked = element.checked;

  if (
    trackHydrated(element, initialText, initialChecked) &&
    // Of a radio group only the selected input fires change.
    (element.type !== 'radio' || element.checked)
  ) {
    queueChangeEvent(element);
  }
}

function updateInputFromProps(element, props) {
  updateInput(
    element,
    props.value,
    props.defaultValue,
    props.defaultValue,
    props.checked,
    props.defaultChecked,
    props.type,
    props.name,
  );
}

export function restoreControlledInputState(element, props) {
  updateInputFromProps(element, props);
  const name = props.name;
  if (props.type !== 'radio' || name == null) {
    return;
  }
  let queryRoot = element;
  while (queryRoot.parentNode) {
    queryRoot = queryRoot.parentNode;
  }
  if (__DEV__) {
    checkAttributeStringCoercion(name, 'name');
  }
  // Inputs join a form through the form attribute too, and the input may be
  // outside any form or document, so the group is searched from the tree's root.
  const group = Array.from(
    queryRoot.querySelectorAll(
      'input[name="' +
        escapeSelectorAttributeValueInsideDoubleQuotes('' + name) +
        '"][type="radio"]',
    ),
  ).filter(other => other.form === element.form);

  group.forEach(other => {
    if (other === element) {
      return;
    }
    const otherProps = getFiberCurrentPropsFromNode(other);
    if (!otherProps) {
      throw new Error(
        'ReactDOMInput: Mixing React and non-React radio inputs with the ' +
          'same `name` is not supported.',
      );
    }
    // A controlled input that lost its check to the browser gets it back.
    updateInputFromProps(other, otherProps);
  });
  group.forEach(updateValueIfChanged);
}
