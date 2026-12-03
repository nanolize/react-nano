// @flow
import type {ReactDebugInfo} from './ReactTypes';

export type ReactElement = {
  $$typeof: any,
  type: any,
  key: any,
  ref: any,
  props: any,
  _owner: any, // DEV only
  // DEV only; validated is 0 (not validated), 1 (validated) or 2 (force fail)
  _store: {validated: 0 | 1 | 2, ...},
  _debugInfo: null | ReactDebugInfo,
  _debugStack: Error,
  _debugTask: null | ConsoleTask,
};
