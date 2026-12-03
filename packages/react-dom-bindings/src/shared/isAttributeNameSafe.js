// @flow
const ATTRIBUTE_NAME_START_CHAR =
  ':A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD';

// Both are the inside of a RegExp character class.
export const ATTRIBUTE_NAME_CHAR: string =
  ATTRIBUTE_NAME_START_CHAR + '\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040';

const validName = new RegExp(
  '^[' + ATTRIBUTE_NAME_START_CHAR + '][' + ATTRIBUTE_NAME_CHAR + ']*$',
);

const verdicts = new Map<string, boolean>();

export default function isAttributeNameSafe(attributeName: string): boolean {
  let safe = verdicts.get(attributeName);
  if (safe === undefined) {
    safe = validName.test(attributeName);
    verdicts.set(attributeName, safe);
    if (__DEV__ && !safe) {
      console.error('Invalid attribute name: `%s`', attributeName);
    }
  }
  return safe;
}
