export default function prepareStackTrace(error, structuredStackTrace) {
  return structuredStackTrace.reduce(
    (stack, callSite) => stack + '\n    at ' + callSite.toString(),
    (error.name || 'Error') + ': ' + (error.message || ''),
  );
}
