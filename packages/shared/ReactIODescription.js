// Properties that commonly identify what an I/O result was requested for, most specific first.
const STRING_KEYS = ['url', 'href', 'src', 'currentSrc', 'command'];

const hasUrl = holder => typeof holder === 'object' && holder !== null && typeof holder.url === 'string';

const isUseful = text => text.length >= 5 && text.length <= 500;

function describeObject(value) {
  if (value === null) {
    return '';
  }
  if (value instanceof Error) {
    // eslint-disable-next-line react-internal/safe-string-coercion
    return String(value.message);
  }
  for (let i = 0; i < STRING_KEYS.length; i++) {
    const candidate = value[STRING_KEYS[i]];
    if (typeof candidate === 'string') {
      return candidate;
    }
  }
  if (hasUrl(value.request)) {
    return value.request.url;
  }
  if (hasUrl(value.response)) {
    return value.response.url;
  }
  const idType = typeof value.id;
  if (idType === 'string' || idType === 'number' || idType === 'bigint') {
    // eslint-disable-next-line react-internal/safe-string-coercion
    return String(value.id);
  }
  if (typeof value.name === 'string') {
    return value.name;
  }
  const str = value.toString();
  return str.startsWith('[object ') || !isUseful(str) ? '' : str;
}

// A short DEV-only label for the value an I/O operation produced; '' when nothing useful is known.
export function getIODescription(value) {
  if (!__DEV__) {
    return '';
  }
  try {
    switch (typeof value) {
      case 'function':
        return value.name || '';
      case 'object':
        return describeObject(value);
      case 'string':
        return isUseful(value) ? value : '';
      case 'number':
      case 'bigint':
        // eslint-disable-next-line react-internal/safe-string-coercion
        return String(value);
      default:
        return '';
    }
  } catch (x) {
    return '';
  }
}
