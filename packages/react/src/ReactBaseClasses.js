import ReactNoopUpdateQueue from './ReactNoopUpdateQueue';
import assign from 'shared/assign';

const emptyObject = {};
if (__DEV__) {
  Object.freeze(emptyObject);
}

// The renderer replaces the updater, and refs when the component has string refs.
function Component(props, context, updater) {
  this.props = props;
  this.context = context;
  this.refs = emptyObject;
  this.updater = updater || ReactNoopUpdateQueue;
}

Component.prototype.isReactComponent = {};

Component.prototype.setState = function (partialState, callback) {
  if (
    typeof partialState !== 'object' &&
    typeof partialState !== 'function' &&
    partialState != null
  ) {
    throw new Error(
      'takes an object of state variables to update or a ' +
        'function which returns an object of state variables.',
    );
  }
  this.updater.enqueueSetState(this, partialState, callback, 'setState');
};

Component.prototype.forceUpdate = function (callback) {
  this.updater.enqueueForceUpdate(this, callback, 'forceUpdate');
};

if (__DEV__) {
  const defineDeprecationWarning = (methodName, advice) => {
    Object.defineProperty(Component.prototype, methodName, {
      get() {
        console.warn(
          '%s(...) is deprecated in plain JavaScript React classes. %s',
          methodName,
          advice,
        );
        return undefined;
      },
    });
  };
  defineDeprecationWarning(
    'isMounted',
    'Instead, make sure to clean up subscriptions and pending requests in ' +
      'componentWillUnmount to prevent memory leaks.',
  );
  defineDeprecationWarning(
    'replaceState',
    'Refactor your code to use setState instead (see ' +
      'https://github.com/react/react/issues/3236).',
  );
}

function PureComponent(props, context, updater) {
  this.props = props;
  this.context = context;
  this.refs = emptyObject;
  this.updater = updater || ReactNoopUpdateQueue;
}

const pureComponentPrototype = (PureComponent.prototype = Object.create(Component.prototype));
pureComponentPrototype.constructor = PureComponent;
// Own copies of the methods save a prototype jump.
assign(pureComponentPrototype, Component.prototype);
pureComponentPrototype.isPureReactComponent = true;

export {Component, PureComponent};
