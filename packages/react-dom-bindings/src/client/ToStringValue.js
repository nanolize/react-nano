// @flow
import {checkFormFieldValueStringCoercion} from 'shared/CheckStringCoercion';

export opaque type ToStringValue = boolean | number | bigint | Object | string | null | void;

export function toString(value: ToStringValue): string {
  return '' + (value as any);
}

// Functions and symbols become ''; everything else is kept for a later toString.
export function getToStringValue(value: mixed): ToStringValue {
  const type = typeof value;
  if (type === 'function' || type === 'symbol') {
    return '';
  }
  if (__DEV__ && type === 'object') {
    checkFormFieldValueStringCoercion(value);
  }
  return value as any;
}
