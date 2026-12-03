// @flow
// Of the vendor prefixes, only ms is lower case in a camel cased name.
export default function hyphenateStyleName(name: string): string {
  return name
    .replace(/[A-Z]/g, '-$&')
    .toLowerCase()
    .replace(/^ms-/, '-ms-');
}
