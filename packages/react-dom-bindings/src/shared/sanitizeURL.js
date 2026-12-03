// @flow
// Per the URL parser, leading C0 controls and spaces are trimmed and tabs and newlines are
// dropped anywhere in the scheme.
const javaScriptProtocol = new RegExp(
  '^[\\u0000-\\u001F ]*' + 'javascript'.split('').join('[\\r\\n\\t]*') + '[\\r\\n\\t]*:',
  'i',
);

export default function sanitizeURL<T>(url: T): T | string {
  return javaScriptProtocol.test('' + (url as any))
    ? "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')"
    : url;
}
