// DEV only. Symbols, Temporal objects and objects with a throwing toString can't be coerced:
// these checks log which value it was, then coerce again so that the caller gets the exception.

function typeName(value) {
  return (
    (typeof Symbol === 'function' && Symbol.toStringTag && value[Symbol.toStringTag]) ||
    value.constructor.name ||
    'Object'
  );
}

function testStringCoercion(value) {
  return '' + value;
}

// `what` is a console format for the value's role; its arguments precede the type name.
function check(value, what, ...args) {
  if (__DEV__) {
    try {
      testStringCoercion(value);
    } catch (e) {
      console.error(
        what + ' This value must be coerced to a string before using it here.',
        ...args,
        typeName(value),
      );
      return testStringCoercion(value);
    }
  }
}

export function checkAttributeStringCoercion(value, attributeName) {
  return check(value, 'The provided `%s` attribute is an unsupported type %s.', attributeName);
}

export function checkKeyStringCoercion(value) {
  return check(value, 'The provided key is an unsupported type %s.');
}

export function checkPropStringCoercion(value, propName) {
  return check(value, 'The provided `%s` prop is an unsupported type %s.', propName);
}

export function checkOptionStringCoercion(value, propName) {
  return check(value, 'The provided `%s` option is an unsupported type %s.', propName);
}

export function checkCSSPropertyStringCoercion(value, propName) {
  return check(value, 'The provided `%s` CSS property is an unsupported type %s.', propName);
}

export function checkHtmlStringCoercion(value) {
  return check(value, 'The provided HTML markup uses a value of unsupported type %s.');
}

export function checkFormFieldValueStringCoercion(value) {
  return check(
    value,
    'Form field values (value, checked, defaultValue, or defaultChecked props)' +
      ' must be strings, not %s.',
  );
}
