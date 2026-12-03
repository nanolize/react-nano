// @flow
import type {EventPriority} from 'react-reconciler/src/ReactEventPriorities';
import type {HostDispatcher} from './shared/ReactDOMTypes';

import noop from 'shared/noop';

// Same value as the reconciler's NoEventPriority, which this isomorphic module can't import.
export const NoEventPriority: EventPriority = 0 as any;

type ReactDOMInternals = {
  // The current host dispatcher; a renderer replaces it with its own.
  d: HostDispatcher,
  // The current update priority.
  p: EventPriority,
  findDOMNode: null | ((componentOrElement: component(...props: any)) => null | Element | Text),
};

const Internals: ReactDOMInternals = {
  d: {
    f: noop,
    r(form: HTMLFormElement) {
      throw new Error(
        'Invalid form element. requestFormReset must be passed a form that was ' +
          'rendered by React.',
      );
    },
    D: noop,
    C: noop,
    L: noop,
    m: noop,
    X: noop,
    S: noop,
    M: noop,
  },
  p: NoEventPriority,
  findDOMNode: null,
};

export default Internals;
