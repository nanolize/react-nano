import {enableFlightLedgers} from 'shared/ReactFeatureFlags';
import ReactSharedInternals from 'shared/ReactSharedInternals';

const UNTERMINATED = 0;
const TERMINATED = 1;
const ERRORED = 2;

function createCacheNode() {
  return {
    s: UNTERMINATED, // status: whether the computation returned (v is the result) or threw (v is the error)
    v: undefined,
    o: null, // WeakMap of the next nodes by object or function argument
    p: null, // Map of the next nodes by primitive argument
    u: null, // unit that tracks the render effects of this entry, such as ledger writes
  };
}

function createCacheRoot() {
  return new WeakMap();
}

function getOrCreateNode(map, key) {
  let node = map.get(key);
  if (node === undefined) {
    node = createCacheNode();
    map.set(key, node);
  }
  return node;
}

export function cache(fn) {
  return function () {
    const dispatcher = ReactSharedInternals.A;
    if (!dispatcher) {
      return fn.apply(null, arguments);
    }
    let cacheNode = getOrCreateNode(dispatcher.getCacheForType(createCacheRoot), fn);
    for (let i = 0; i < arguments.length; i++) {
      const arg = arguments[i];
      if (typeof arg === 'function' || (typeof arg === 'object' && arg !== null)) {
        cacheNode = getOrCreateNode(cacheNode.o || (cacheNode.o = new WeakMap()), arg);
      } else {
        cacheNode = getOrCreateNode(cacheNode.p || (cacheNode.p = new Map()), arg);
      }
    }
    const units = enableFlightLedgers ? dispatcher.units : null;
    if (cacheNode.s !== UNTERMINATED) {
      // A reused entry also reuses the ledger writes that produced it.
      if (units !== null && cacheNode.u !== null) {
        units.hit(cacheNode.u);
      }
      if (cacheNode.s === ERRORED) {
        throw cacheNode.v;
      }
      return cacheNode.v;
    }
    try {
      let result;
      if (units !== null) {
        // Copied here, since passing `arguments` on can make V8 allocate it on hits too.
        const args = [];
        for (let i = 0; i < arguments.length; i++) {
          args[i] = arguments[i];
        }
        result = units.miss(cacheNode, fn, args);
      } else {
        result = fn.apply(null, arguments);
      }
      cacheNode.s = TERMINATED;
      cacheNode.v = result;
      return result;
    } catch (error) {
      cacheNode.s = ERRORED;
      cacheNode.v = error;
      throw error;
    }
  };
}

// Null outside of a cache scope, where cached functions run uncached.
export function cacheSignal() {
  const dispatcher = ReactSharedInternals.A;
  return dispatcher ? dispatcher.cacheSignal() : null;
}
