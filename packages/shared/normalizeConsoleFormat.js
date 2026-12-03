// Makes the format consume exactly the args from firstArg on, so that text can be added around it.
export default function normalizeConsoleFormat(formatString, args, firstArg) {
  let argIndex = firstArg;
  let normalized = '';
  let last = 0;
  for (let i = 0; i < formatString.length - 1; i++) {
    if (formatString[i] === '%' && 'Ocdfios'.includes(formatString[++i])) {
      if (argIndex < args.length) {
        argIndex++;
      } else {
        normalized += formatString.slice(last, i) + '%';
        last = i;
      }
    }
  }
  normalized += formatString.slice(last);
  for (; argIndex < args.length; argIndex++) {
    if (normalized !== '') {
      normalized += ' ';
    }
    // %o is what Chrome DevTools uses for non-strings by default.
    normalized += typeof args[argIndex] === 'string' ? '%s' : '%o';
  }
  return normalized;
}
