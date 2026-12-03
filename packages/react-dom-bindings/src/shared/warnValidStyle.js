const warnedNames = new Set();
const warnedValues = new Set();
let warnedNaN = false;
let warnedInfinity = false;

const trailingSemicolon = /;\s*$/;

export default function warnValidStyle(name, value) {
  if (!__DEV__) {
    return;
  }
  if (name.indexOf('-') > -1) {
    if (!warnedNames.has(name)) {
      warnedNames.add(name);
      console.error(
        'Unsupported style property %s. Did you mean %s?',
        name,
        name.replace(/^-ms-/, 'ms-').replace(/-(.)/g, (_, char) => char.toUpperCase()),
      );
    }
    // 'ms' is the one vendor prefix that is written in lower case.
  } else if (/^(?:webkit|moz|o)[A-Z]/.test(name)) {
    if (!warnedNames.has(name)) {
      warnedNames.add(name);
      console.error(
        'Unsupported vendor-prefixed style property %s. Did you mean %s?',
        name,
        name.charAt(0).toUpperCase() + name.slice(1),
      );
    }
  } else if (trailingSemicolon.test(value) && !warnedValues.has(value)) {
    warnedValues.add(value);
    console.error(
      "Style property values shouldn't contain a semicolon. " + 'Try "%s: %s" instead.',
      name,
      value.replace(trailingSemicolon, ''),
    );
  }
  if (typeof value === 'number') {
    if (isNaN(value)) {
      if (!warnedNaN) {
        warnedNaN = true;
        console.error('`NaN` is an invalid value for the `%s` css style property.', name);
      }
    } else if (!isFinite(value) && !warnedInfinity) {
      warnedInfinity = true;
      console.error('`Infinity` is an invalid value for the `%s` css style property.', name);
    }
  }
}
