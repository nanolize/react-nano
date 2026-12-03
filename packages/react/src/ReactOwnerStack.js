import ReactSharedInternals from 'shared/ReactSharedInternals';

// The stack the current renderer reports is the owner stack. Null in production.
export function captureOwnerStack() {
  if (__DEV__) {
    const getCurrentStack = ReactSharedInternals.getCurrentStack;
    return getCurrentStack === null ? null : getCurrentStack();
  }
  return null;
}
