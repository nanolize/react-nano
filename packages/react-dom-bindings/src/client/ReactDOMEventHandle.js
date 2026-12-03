import {allNativeEvents} from '../events/EventRegistry';
import {
  getEventHandlerListeners,
  setEventHandlerListeners,
  doesTargetHaveEventHandle,
  addEventHandleToTarget,
} from './ReactDOMComponentTree';
import {ELEMENT_NODE} from './HTMLNodeType';
import {listenToNativeEventForNonManagedEventTarget} from '../events/DOMPluginEventSystem';
import {
  enableScopeAPI,
  enableCreateEventHandleAPI,
} from 'shared/ReactFeatureFlags';

export function createEventHandle(type, options) {
  if (!enableCreateEventHandleAPI) {
    return null;
  }
  if (!allNativeEvents.has(type)) {
    throw new Error(
      `Cannot call unstable_createEventHandle with "${type}", as it is not an event known to React.`,
    );
  }
  const capture =
    options != null && typeof options.capture === 'boolean'
      ? options.capture
      : false;

  const eventHandle = (target, callback) => {
    if (typeof callback !== 'function') {
      throw new Error(
        'ReactDOM.createEventHandle: setter called with an invalid ' +
          'callback. The callback must be a function.',
      );
    }
    if (!doesTargetHaveEventHandle(target, eventHandle)) {
      addEventHandleToTarget(target, eventHandle);
      // Elements and scopes are reached through the root's delegated listeners.
      const isManaged =
        target.nodeType === ELEMENT_NODE ||
        (enableScopeAPI && typeof target.getChildContextValues === 'function');
      if (!isManaged) {
        if (typeof target.addEventListener !== 'function') {
          throw new Error(
            'ReactDOM.createEventHandle: setter called on an invalid ' +
              'target. Provide a valid EventTarget or an element managed by React.',
          );
        }
        listenToNativeEventForNonManagedEventTarget(type, capture, target);
      }
    }
    const listener = {callback, capture, type};
    let listeners = getEventHandlerListeners(target);
    if (listeners === null) {
      setEventHandlerListeners(target, (listeners = new Set()));
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return eventHandle;
}
