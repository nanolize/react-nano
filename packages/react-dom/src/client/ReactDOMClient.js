import {createRoot, hydrateRoot} from './ReactDOMRoot';
import {injectIntoDevTools, findHostInstance} from 'react-reconciler/src/ReactFiberReconciler';
import {canUseDOM} from 'shared/ExecutionEnvironment';
import ReactVersion from 'shared/ReactVersion';
import Internals from 'shared/ReactDOMSharedInternals';
import {ensureCorrectIsomorphicReactVersion} from '../shared/ensureCorrectIsomorphicReactVersion';

ensureCorrectIsomorphicReactVersion();

if (__DEV__) {
  if (
    typeof Map !== 'function' || Map.prototype == null ||
    typeof Map.prototype.forEach !== 'function' ||
    typeof Set !== 'function' || Set.prototype == null ||
    typeof Set.prototype.clear !== 'function' || typeof Set.prototype.forEach !== 'function'
  ) {
    console.error(
      'React depends on Map and Set built-in types. Make sure that you load a polyfill in ' +
        'older browsers. https://react.dev/link/react-polyfills',
    );
  }
}

Internals.findDOMNode = function findDOMNode(componentOrElement) {
  return findHostInstance(componentOrElement);
};

export {ReactVersion as version, createRoot, hydrateRoot};

const foundDevTools = injectIntoDevTools();

if (__DEV__) {
  if (!foundDevTools && canUseDOM && window.top === window.self) {
    const userAgent = navigator.userAgent;
    // Chrome and Firefox have the extension; chrome-extension:// and the like get no hint.
    if (
      (userAgent.includes('Chrome') && !userAgent.includes('Edge')) ||
      userAgent.includes('Firefox')
    ) {
      const protocol = window.location.protocol;
      if (/^(https?|file):$/.test(protocol)) {
        // eslint-disable-next-line react-internal/no-production-logging
        console.info(
          '%cDownload the React DevTools for a better development experience: ' +
            'https://react.dev/link/react-devtools' +
            (protocol === 'file:'
              ? '\nYou might need to use a local HTTP server (instead of file://): ' +
                'https://react.dev/link/react-devtools-faq'
              : ''),
          'font-weight:bold',
        );
      }
    }
  }
}
