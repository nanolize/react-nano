// @flow
// Hyphenated names that the SVG and MathML specs reserved.
const reservedNames = new Set([
  'annotation-xml',
  'color-profile',
  'font-face',
  'font-face-src',
  'font-face-uri',
  'font-face-format',
  'font-face-name',
  'missing-glyph',
]);

export default function isCustomElement(tagName: string, props: Object): boolean {
  return tagName.indexOf('-') !== -1 && !reservedNames.has(tagName);
}
