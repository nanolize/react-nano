const typesWithReadOnlyValue = new Set([
  'button',
  'checkbox',
  'image',
  'hidden',
  'radio',
  'reset',
  'submit',
]);

export function checkControlledValueProps(tagName, props) {
  if (!__DEV__) {
    return;
  }
  const mutable = props.onChange || props.readOnly || props.disabled;
  if (
    props.value != null &&
    !mutable &&
    !props.onInput &&
    !typesWithReadOnlyValue.has(props.type)
  ) {
    console.error(
      'You provided a `value` prop to a form field without an ' +
        '`onChange` handler. This will render a read-only field. If ' +
        'the field should be mutable use `defaultValue`. Otherwise, set ' +
        (tagName === 'select' ? '`onChange`.' : 'either `onChange` or `readOnly`.'),
    );
  }
  if (props.checked != null && !mutable) {
    console.error(
      'You provided a `checked` prop to a form field without an ' +
        '`onChange` handler. This will render a read-only field. If ' +
        'the field should be mutable use `defaultChecked`. Otherwise, ' +
        'set either `onChange` or `readOnly`.',
    );
  }
}
