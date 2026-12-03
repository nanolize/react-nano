// @flow
export opaque type CrossOriginString: string = string;

// Any string but 'use-credentials' means anonymous, which is the empty attribute.
export function getCrossOriginString(input: ?string): ?CrossOriginString {
  if (typeof input === 'string') {
    return input === 'use-credentials' ? input : '';
  }
  return undefined;
}

// Fonts are always fetched in anonymous CORS mode.
export function getCrossOriginStringAs(as: ?string, input: ?string): ?CrossOriginString {
  return as === 'font' ? '' : getCrossOriginString(input);
}
