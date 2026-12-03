// @flow
import {Children} from 'react';

const warned = new Set<string>();

function errorOnce(message: string) {
  if (!warned.has(message)) {
    warned.add(message);
    console.error(message);
  }
}

export function validateOptionProps(element: Element, props: Object) {
  if (!__DEV__) {
    return;
  }
  if (props.value == null) {
    const children = props.children;
    if (typeof children === 'object' && children !== null) {
      Children.forEach(children, child => {
        const type = typeof child;
        if (child != null && type !== 'string' && type !== 'number' && type !== 'bigint') {
          errorOnce(
            'Cannot infer the option value of complex children. ' +
              'Pass a `value` prop or use a plain string as children to <option>.',
          );
        }
      });
    } else if (props.dangerouslySetInnerHTML != null) {
      errorOnce(
        'Pass a `value` prop if you set dangerouslyInnerHTML so React knows ' +
          'which value should be selected.',
      );
    }
  }
  if (props.selected != null) {
    errorOnce(
      'Use the `defaultValue` or `value` props on <select> instead of ' +
        'setting `selected` on <option>.',
    );
  }
}
