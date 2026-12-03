import {disableClientCache} from 'shared/ReactFeatureFlags';
import {cache as cacheImpl, cacheSignal as cacheSignalImpl} from './ReactCacheImpl';

// On the client cache() does not cache yet. As on the server, the function it returns has
// length 0 and keeps no extra properties, so that apps can't depend on a difference.
function noopCache(fn) {
  return function () {
    return fn.apply(null, arguments);
  };
}

function noopCacheSignal() {
  return null;
}

export const cache = disableClientCache ? noopCache : cacheImpl;
export const cacheSignal = disableClientCache ? noopCacheSignal : cacheSignalImpl;
