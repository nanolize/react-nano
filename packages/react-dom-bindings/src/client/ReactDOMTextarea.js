import isArray from 'shared/isArray';

import {getCurrentFiberOwnerNameInDevOrNull} from 'react-reconciler/src/ReactCurrentFiber';
import {getToStringValue, toString} from './ToStringValue';
import {disableTextareaChildren} from 'shared/ReactFeatureFlags';

import {track, trackHydrated} from './inputValueTracking';
import {queueChangeEvent} from '../events/ReactDOMEventReplaying';

let didWarnValDefaultVal = false;

export function validateTextareaProps(element, props) {
  if (__DEV__) {
    if (
      props.value !== undefined &&
      props.defaultValue !== undefined &&
      !didWarnValDefaultVal
    ) {
      didWarnValDefaultVal = true;
      console.error(
        '%s contains a textarea with both value and defaultValue props. ' +
          'Textarea elements must be either controlled or uncontrolled ' +
          '(specify either the value prop, or the defaultValue prop, but not ' +
          'both). Decide between using a controlled or uncontrolled textarea ' +
          'and remove one of these props. More info: ' +
          'https://react.dev/link/controlled-components',
        getCurrentFiberOwnerNameInDevOrNull() || 'A component',
      );
    }
    if (props.children != null && props.value == null) {
      console.error(
        'Use the `defaultValue` or `value` props instead of setting ' +
          'children on <textarea>.',
      );
    }
  }
}

export function updateTextarea(element, value, defaultValue) {
  if (value != null) {
    const text = toString(getToStringValue(value));
    // Assigning an unchanged value would lose the text selection.
    if (text !== element.value) {
      element.value = text;
    }
    if (defaultValue == null) {
      if (element.defaultValue !== text) {
        element.defaultValue = text;
      }
      return;
    }
  }
  element.defaultValue =
    defaultValue != null ? toString(getToStringValue(defaultValue)) : '';
}

export function initTextarea(element, value, defaultValue, children) {
  let initial = value;
  if (initial == null) {
    if (children != null && !disableTextareaChildren) {
      if (defaultValue != null) {
        throw new Error(
          'If you supply `defaultValue` on a <textarea>, do not pass children.',
        );
      }
      if (isArray(children)) {
        if (children.length > 1) {
          throw new Error('<textarea> can only have at most one child.');
        }
        children = children[0];
      }
      defaultValue = children;
    }
    initial = defaultValue == null ? '' : defaultValue;
  }

  const stringValue = getToStringValue(initial);
  element.defaultValue = stringValue;

  // IE fills textContent from the placeholder, so value is only taken from
  // textContent when that is the expected initial value.
  const textContent = element.textContent;
  if (
    textContent === stringValue &&
    textContent !== '' &&
    textContent !== null
  ) {
    element.value = textContent;
  }
  track(element);
}

export function hydrateTextarea(element, value, defaultValue) {
  const initial = value != null ? value : defaultValue != null ? defaultValue : '';
  if (trackHydrated(element, toString(getToStringValue(initial)), false)) {
    // The user typed before hydration: replay the change event.
    queueChangeEvent(element);
  }
}

export function restoreControlledTextareaState(element, props) {
  updateTextarea(element, props.value, props.defaultValue);
}
