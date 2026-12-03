// @flow

import type {ReactNodeList, ReactFormState} from 'shared/ReactTypes';
import type {FiberRoot, TransitionTracingCallbacks} from 'react-reconciler/src/ReactInternalTypes';

import {isValidContainer} from 'react-dom-bindings/src/client/ReactDOMContainer';
import {queueExplicitHydrationTarget} from 'react-dom-bindings/src/events/ReactDOMEventReplaying';
import {REACT_ELEMENT_TYPE} from 'shared/ReactSymbols';
import {disableCommentsAsDOMContainers, enableDefaultTransitionIndicator} from 'shared/ReactFeatureFlags';
import {isContainerMarkedAsRoot, markContainerAsRoot, unmarkContainerAsRoot} from 'react-dom-bindings/src/client/ReactDOMComponentTree';
import {listenToAllSupportedEvents} from 'react-dom-bindings/src/events/DOMPluginEventSystem';
import {COMMENT_NODE} from 'react-dom-bindings/src/client/HTMLNodeType';
import {
  createContainer, createHydrationContainer, updateContainer, updateContainerSync, flushSyncWork,
  isAlreadyRendering, defaultOnUncaughtError, defaultOnCaughtError, defaultOnRecoverableError,
} from 'react-reconciler/src/ReactFiberReconciler';
import {defaultOnDefaultTransitionIndicator} from './ReactDOMDefaultTransitionIndicator';
import {ConcurrentRoot} from 'react-reconciler/src/ReactRootTags';

export type RootType = {
  render(children: ReactNodeList): void,
  unmount(): void,
  _internalRoot: FiberRoot | null,
};

type ErrorInfo = {+componentStack?: ?string};

export type CreateRootOptions = {
  unstable_strictMode?: boolean,
  unstable_transitionCallbacks?: TransitionTracingCallbacks,
  identifierPrefix?: string,
  onUncaughtError?: (error: mixed, errorInfo: ErrorInfo) => void,
  onCaughtError?: (
    error: mixed,
    errorInfo: {+componentStack?: ?string, +errorBoundary?: ?component(...props: any)},
  ) => void,
  onRecoverableError?: (error: mixed, errorInfo: ErrorInfo) => void,
  onDefaultTransitionIndicator?: () => void | (() => void),
};

export type HydrateRootOptions = {
  ...CreateRootOptions,
  onHydrated?: (hydrationBoundary: Comment) => void,
  onDeleted?: (hydrationBoundary: Comment) => void,
  formState?: ReactFormState<any, any> | null,
};

function ReactDOMRoot(internalRoot: FiberRoot) {
  this._internalRoot = internalRoot;
}

function ReactDOMHydrationRoot(internalRoot: FiberRoot) {
  this._internalRoot = internalRoot;
}

// A second parameter would change the arity of render, so it is read from `arguments`.
ReactDOMHydrationRoot.prototype.render = ReactDOMRoot.prototype.render = function (
  children: ReactNodeList,
): void {
  const root = this._internalRoot;
  if (root === null) {
    throw new Error('Cannot update an unmounted root.');
  }
  if (__DEV__) {
    const extra = arguments[1];
    if (typeof extra === 'function') {
      console.error(
        'does not support the second callback argument. To execute a side effect after ' +
          'rendering, declare it in a component body with useEffect().',
      );
    } else if (isValidContainer(extra)) {
      console.error(
        "You passed a container to the second argument of root.render(...). You don't need " +
          'to pass it again since you already passed it to create the root.',
      );
    } else if (extra !== undefined) {
      console.error(
        'You passed a second argument to root.render(...) but it only accepts one argument.',
      );
    }
  }
  updateContainer(children, root, null, null);
};

ReactDOMHydrationRoot.prototype.unmount = ReactDOMRoot.prototype.unmount = function (): void {
  if (__DEV__) {
    if (typeof arguments[0] === 'function') {
      console.error(
        'does not support a callback argument. To execute a side effect after rendering, ' +
          'declare it in a component body with useEffect().',
      );
    }
  }
  const root = this._internalRoot;
  if (root !== null) {
    this._internalRoot = null;
    const container = root.containerInfo;
    if (__DEV__) {
      if (isAlreadyRendering()) {
        console.error(
          'Attempted to synchronously unmount a root while React was already rendering. ' +
            'React cannot finish unmounting the root until the current render has completed, ' +
            'which may lead to a race condition.',
        );
      }
    }
    updateContainerSync(null, root, null, null);
    flushSyncWork();
    unmarkContainerAsRoot(container);
  }
};

ReactDOMHydrationRoot.prototype.unstable_scheduleHydration = function (target: Node) {
  if (target) {
    queueExplicitHydrationTarget(target);
  }
};

// The arguments that createContainer and createHydrationContainer take after hydrationCallbacks.
function containerSettings(options: any): Array<any> {
  const given = options == null ? {} : options;
  const setting = (name: string, fallback: mixed) =>
    given[name] === undefined ? fallback : given[name];
  return [
    given.unstable_strictMode === true,
    false, // concurrentUpdatesByDefaultOverride, which the reconciler ignores
    setting('identifierPrefix', ''),
    setting('onUncaughtError', defaultOnUncaughtError),
    setting('onCaughtError', defaultOnCaughtError),
    setting('onRecoverableError', defaultOnRecoverableError),
    enableDefaultTransitionIndicator
      ? setting('onDefaultTransitionIndicator', defaultOnDefaultTransitionIndicator)
      : defaultOnDefaultTransitionIndicator,
    setting('unstable_transitionCallbacks', null),
  ];
}

function warnIfReactDOMContainerInDEV(container: any) {
  if (__DEV__) {
    if (isContainerMarkedAsRoot(container)) {
      if (container._reactRootContainer) {
        console.error(
          'You are calling ReactDOMClient.createRoot() on a container that was ' +
            'previously passed to ReactDOM.render(). This is not supported.',
        );
      } else {
        console.error(
          'You are calling ReactDOMClient.createRoot() on a container that has already been ' +
            'passed to createRoot() before. Instead, call root.render() on the existing root ' +
            'instead if you want to update it.',
        );
      }
    }
  }
}

export function createRoot(
  container: Element | Document | DocumentFragment,
  options?: CreateRootOptions,
): RootType {
  if (!isValidContainer(container)) {
    throw new Error('Target container is not a DOM element.');
  }
  warnIfReactDOMContainerInDEV(container);

  if (__DEV__) {
    const given: any = options;
    if (given != null) {
      if (given.hydrate) {
        console.warn(
          'hydrate through createRoot is deprecated. Use ReactDOMClient.hydrateRoot(container, <App />) instead.',
        );
      } else if (typeof given === 'object' && given.$$typeof === REACT_ELEMENT_TYPE) {
        console.error(
          'You passed a JSX element to createRoot. You probably meant to call root.render ' +
            'instead. Example usage:\n\n  let root = createRoot(domContainer);\n  root.render(<App />);',
        );
      }
    }
  }

  const root = createContainer(container, ConcurrentRoot, null, ...containerSettings(options));
  markContainerAsRoot(root.current, container);
  listenToAllSupportedEvents(
    !disableCommentsAsDOMContainers && container.nodeType === COMMENT_NODE
      ? container.parentNode
      : container,
  );
  return new ReactDOMRoot(root);
}

export function hydrateRoot(
  container: Document | Element,
  initialChildren: ReactNodeList,
  options?: HydrateRootOptions,
): RootType {
  if (!isValidContainer(container)) {
    throw new Error('Target container is not a DOM element.');
  }
  warnIfReactDOMContainerInDEV(container);

  if (__DEV__) {
    if (initialChildren === undefined) {
      console.error(
        'Must provide initial children as second argument to hydrateRoot. Example usage: ' +
          'hydrateRoot(domContainer, <App />)',
      );
    }
  }

  // The options double as the hydration callbacks (onHydrated, onDeleted).
  const root = createHydrationContainer(
    initialChildren,
    null,
    container,
    ConcurrentRoot,
    options != null ? options : null,
    ...containerSettings(options),
    options != null && options.formState !== undefined ? options.formState : null,
  );
  markContainerAsRoot(root.current, container);
  listenToAllSupportedEvents(container);
  return new ReactDOMHydrationRoot(root);
}
