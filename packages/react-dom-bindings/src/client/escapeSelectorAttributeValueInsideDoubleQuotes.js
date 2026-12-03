// @flow
export default function escapeSelectorAttributeValueInsideDoubleQuotes(value: string): string {
  return value.replace(/[\n"\\]/g, ch => '\\' + ch.charCodeAt(0).toString(16) + ' ');
}
