let didWarnValueNull = false;

export function validateProperties(type, props) {
  if (
    __DEV__ &&
    (type === 'input' || type === 'textarea' || type === 'select') &&
    props != null &&
    props.value === null &&
    !didWarnValueNull
  ) {
    didWarnValueNull = true;
    console.error(
      type === 'select' && props.multiple
        ? '`value` prop on `%s` should not be null. ' +
            'Consider using an empty array when `multiple` is set to `true` ' +
            'to clear the component or `undefined` for uncontrolled components.'
        : '`value` prop on `%s` should not be null. ' +
            'Consider using an empty string to clear the component or `undefined` ' +
            'for uncontrolled components.',
      type,
    );
  }
}
