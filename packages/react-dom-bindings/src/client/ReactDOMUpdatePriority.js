import {getEventPriority} from '../events/ReactDOMEventListener';
import {
  NoEventPriority,
  DefaultEventPriority,
} from 'react-reconciler/src/ReactEventPriorities';
import ReactDOMSharedInternals from 'shared/ReactDOMSharedInternals';

// ReactDOMSharedInternals.p holds the current update priority.
export function setCurrentUpdatePriority(newPriority) {
  ReactDOMSharedInternals.p = newPriority;
}

export function getCurrentUpdatePriority() {
  return ReactDOMSharedInternals.p;
}

export function resolveUpdatePriority() {
  const priority = ReactDOMSharedInternals.p;
  if (priority !== NoEventPriority) {
    return priority;
  }
  const event = window.event;
  return event === undefined
    ? DefaultEventPriority
    : getEventPriority(event.type);
}

export function runWithPriority(priority, fn) {
  const previous = ReactDOMSharedInternals.p;
  try {
    ReactDOMSharedInternals.p = priority;
    return fn();
  } finally {
    ReactDOMSharedInternals.p = previous;
  }
}
