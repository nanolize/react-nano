// Not to be called directly: the build replaces thrown error messages with calls to this.
export default function formatProdErrorMessage(code) {
  let url = 'https://react.dev/errors/' + code;
  for (let i = 1; i < arguments.length; i++) {
    url += (i === 1 ? '?' : '&') + 'args[]=' + encodeURIComponent(arguments[i]);
  }
  return `Minified React error #${code}; visit ${url} for the full message or use the non-minified dev environment for full errors and additional helpful warnings.`;
}
