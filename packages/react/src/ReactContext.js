import {REACT_CONSUMER_TYPE, REACT_CONTEXT_TYPE} from 'shared/ReactSymbols';

export function createContext(defaultValue) {
  const context = {
    $$typeof: REACT_CONTEXT_TYPE,
    // Two renderers may run at once, a primary one (React DOM, React Native) and a secondary
    // one (React ART, Fabric), which keeps its value in the second field.
    _currentValue: defaultValue,
    _currentValue2: defaultValue,
    // How many concurrent renders of one renderer use this context (parallel server rendering).
    _threadCount: 0,
    Provider: null,
    Consumer: null,
  };
  context.Provider = context;
  context.Consumer = {$$typeof: REACT_CONSUMER_TYPE, _context: context};
  if (__DEV__) {
    context._currentRenderer = null;
    context._currentRenderer2 = null;
  }
  return context;
}
