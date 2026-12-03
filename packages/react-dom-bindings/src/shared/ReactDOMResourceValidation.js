// @flow
// DEV: true, after logging why, when a <link rel="stylesheet" precedence> has props that keep
// it from being treated as a hoistable resource.
export function validateLinkPropsForStyleResource(props: any): boolean {
  if (__DEV__) {
    const included = [];
    if (props.onLoad) included.push('`onLoad`');
    if (props.onError) included.push('`onError`');
    if (props.disabled != null) included.push('`disabled`');
    if (included.length) {
      const one = included.length === 1;
      const last = included.pop();
      const phrase =
        (one ? '' : included.join(', ') + (included.length > 1 ? ', and ' : ' and ')) +
        last +
        (one ? ' prop' : ' props');
      console.error(
        'React encountered a <link rel="stylesheet" href="%s" ... /> with a `precedence` prop that' +
          ' also included %s. The presence of loading and error handlers indicates an intent to manage' +
          ' the stylesheet loading state from your from your Component code and React will not hoist or' +
          ' deduplicate this stylesheet. If your intent was to have React hoist and deduplciate this stylesheet' +
          ' using the `precedence` prop remove the %s, otherwise remove the `precedence` prop.',
        props.href,
        (one ? 'an ' : 'the ') + phrase,
        phrase,
      );
      return true;
    }
  }
  return false;
}

function describe(thing: any, quoteStrings: boolean): string {
  return thing === null
    ? '`null`'
    : thing === undefined
      ? '`undefined`'
      : thing === ''
        ? 'an empty string'
        : quoteStrings && typeof thing === 'string'
          ? JSON.stringify(thing)
          : `something with type "${typeof thing}"`;
}

export function getValueDescriptorExpectingObjectForWarning(thing: any): string {
  return describe(thing, false);
}

export function getValueDescriptorExpectingEnumForWarning(thing: any): string {
  return describe(thing, true);
}
