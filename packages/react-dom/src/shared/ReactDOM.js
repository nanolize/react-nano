import ReactVersion from 'shared/ReactVersion';
import {isValidContainer} from 'react-dom-bindings/src/client/ReactDOMContainer';
import {createPortal as createPortalImpl} from 'react-reconciler/src/ReactPortal';
import {flushSync} from './ReactDOMFlushSync';
import {prefetchDNS, preconnect, preload, preloadModule, preinit, preinitModule} from './ReactDOMFloat';
import {requestFormReset, useFormStatus, useFormState} from 'react-dom-bindings/src/shared/ReactDOMFormActions';
import {browser} from './ReactDOMBrowser';

if (__DEV__) {
  if (
    typeof Map !== 'function' || Map.prototype == null ||
    typeof Map.prototype.forEach !== 'function' ||
    typeof Set !== 'function' || Set.prototype == null ||
    typeof Set.prototype.clear !== 'function' || typeof Set.prototype.forEach !== 'function'
  ) {
    console.error(
      'React depends on Map and Set built-in types. Make sure that you load a polyfill in ' +
        'older browsers. https://reactjs.org/link/react-polyfills',
    );
  }
}

// Everything is batched now: this only calls through.
function batchedUpdates(fn, a) {
  return fn(a);
}

function createPortal(children, container, key = null) {
  if (!isValidContainer(container)) {
    throw new Error('Target container is not a DOM element.');
  }
  return createPortalImpl(children, container, null, key);
}

export {
  ReactVersion as version, browser, createPortal, flushSync,
  batchedUpdates as unstable_batchedUpdates, prefetchDNS, preconnect, preload, preloadModule,
  preinit, preinitModule, requestFormReset, useFormStatus, useFormState,
};
