import {getCurrentFiberOwnerNameInDevOrNull} from 'react-reconciler/src/ReactCurrentFiber';

import {getToStringValue, toString} from './ToStringValue';
import isArray from 'shared/isArray';
import {queueChangeEvent} from '../events/ReactDOMEventReplaying';

let didWarnValueDefaultValue = false;

function toValueSet(values) {
  const set = new Set();
  if (values != null) {
    for (let i = 0; i < values.length; i++) {
      set.add('' + values[i]);
    }
  }
  return set;
}

function updateOptions(node, multiple, propValue, setDefaultSelected) {
  const options = node.options;
  if (multiple) {
    const wanted = toValueSet(propValue);
    for (let i = 0; i < options.length; i++) {
      const option = options[i];
      const selected = wanted.has(option.value);
      if (option.selected !== selected) {
        option.selected = selected;
      }
      if (selected && setDefaultSelected) {
        option.defaultSelected = true;
      }
    }
    return;
  }
  // select.value is not assigned: browsers disagree on what it does.
  const wanted = toString(getToStringValue(propValue));
  let firstEnabled = null;
  for (let i = 0; i < options.length; i++) {
    const option = options[i];
    if (option.value === wanted) {
      option.selected = true;
      if (setDefaultSelected) {
        option.defaultSelected = true;
      }
      return;
    }
    if (firstEnabled === null && !option.disabled) {
      firstEnabled = option;
    }
  }
  if (firstEnabled !== null) {
    firstEnabled.selected = true;
  }
}

export function validateSelectProps(element, props) {
  if (__DEV__) {
    const owner = getCurrentFiberOwnerNameInDevOrNull();
    const addendum = owner
      ? '\n\nCheck the render method of `' + owner + '`.'
      : '';
    ['value', 'defaultValue'].forEach(propName => {
      const value = props[propName];
      if (value == null) {
        return;
      }
      if (props.multiple && !isArray(value)) {
        console.error(
          'The `%s` prop supplied to <select> must be an array if ' +
            '`multiple` is true.%s',
          propName,
          addendum,
        );
      } else if (!props.multiple && isArray(value)) {
        console.error(
          'The `%s` prop supplied to <select> must be a scalar ' +
            'value if `multiple` is false.%s',
          propName,
          addendum,
        );
      }
    });
    if (
      props.value !== undefined &&
      props.defaultValue !== undefined &&
      !didWarnValueDefaultValue
    ) {
      didWarnValueDefaultValue = true;
      console.error(
        'Select elements must be either controlled or uncontrolled ' +
          '(specify either the value prop, or the defaultValue prop, but not ' +
          'both). Decide between using a controlled or uncontrolled select ' +
          'element and remove one of these props. More info: ' +
          'https://react.dev/link/controlled-components',
      );
    }
  }
}

export function initSelect(element, value, defaultValue, multiple) {
  element.multiple = !!multiple;
  if (value != null) {
    updateOptions(element, !!multiple, value, false);
  } else if (defaultValue != null) {
    updateOptions(element, !!multiple, defaultValue, true);
  }
}

export function hydrateSelect(element, value, defaultValue, multiple) {
  const options = element.options;
  const propValue = value != null ? value : defaultValue;
  let isSelected;
  if (multiple) {
    const wanted = toValueSet(propValue);
    isSelected = option => wanted.has(option.value);
  } else {
    let wanted =
      propValue == null ? null : toString(getToStringValue(propValue));
    isSelected = option => {
      if (wanted == null && !option.disabled) {
        // Without a value the browser selects the first enabled option.
        wanted = option.value;
      }
      return option.value === wanted;
    };
  }
  for (let i = 0; i < options.length; i++) {
    if (options[i].selected !== isSelected(options[i])) {
      // The user changed the selection before hydration: replay the change event.
      queueChangeEvent(element);
      return;
    }
  }
}

export function updateSelect(
  element,
  value,
  defaultValue,
  multiple,
  wasMultiple,
) {
  if (value != null) {
    updateOptions(element, !!multiple, value, false);
  } else if (!!wasMultiple !== !!multiple) {
    if (defaultValue != null) {
      updateOptions(element, !!multiple, defaultValue, true);
    } else {
      updateOptions(element, !!multiple, multiple ? [] : '', false);
    }
  }
}

export function restoreControlledSelectState(element, props) {
  if (props.value != null) {
    updateOptions(element, !!props.multiple, props.value, false);
  }
}
