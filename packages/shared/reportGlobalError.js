function reportGlobalErrorPolyfill(error) {
  if (typeof window === 'object' && typeof window.ErrorEvent === 'function') {
    const hasMessage =
      typeof error === 'object' && error !== null && typeof error.message === 'string';
    const event = new window.ErrorEvent('error', {
      bubbles: true,
      cancelable: true,
      // eslint-disable-next-line react-internal/safe-string-coercion
      message: String(hasMessage ? error.message : error),
      error,
    });
    if (!window.dispatchEvent(event)) {
      return;
    }
  } else if (typeof process === 'object' && typeof process.emit === 'function') {
    process.emit('uncaughtException', error);
    return;
  }
  console['error'](error);
}

export default typeof reportError === 'function' ? reportError : reportGlobalErrorPolyfill;
