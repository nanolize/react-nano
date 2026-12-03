import ReactSharedInternals from 'shared/ReactSharedInternals';

const clock =
  typeof performance === 'object' && typeof performance.now === 'function' ? performance : Date;
let lastResetTime = 0;

export function resetOwnerStackLimit() {
  if (!__DEV__) {
    // eslint-disable-next-line react-internal/prod-error-codes
    throw new Error(
      'resetOwnerStackLimit should never be called in production mode. This is a bug in React.',
    );
  }
  const now = clock.now();
  if (now - lastResetTime > 1000) {
    ReactSharedInternals.recentlyCreatedOwnerStacks = 0;
    lastResetTime = now;
  }
}
