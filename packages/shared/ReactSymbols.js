// @flow
// Symbols added here should also be added to react-devtools-shared/src/backend/ReactSymbols.
export const REACT_LEGACY_ELEMENT_TYPE = Symbol.for('react.element');
export const REACT_ELEMENT_TYPE = Symbol.for('react.transitional.element');
export const REACT_PORTAL_TYPE = Symbol.for('react.portal');
export const REACT_FRAGMENT_TYPE = Symbol.for('react.fragment');
export const REACT_STRICT_MODE_TYPE = Symbol.for('react.strict_mode');
export const REACT_PROFILER_TYPE = Symbol.for('react.profiler');
export const REACT_CONSUMER_TYPE = Symbol.for('react.consumer');
export const REACT_CONTEXT_TYPE = Symbol.for('react.context');
export const REACT_FORWARD_REF_TYPE = Symbol.for('react.forward_ref');
export const REACT_SUSPENSE_TYPE = Symbol.for('react.suspense');
export const REACT_SUSPENSE_LIST_TYPE = Symbol.for('react.suspense_list');
export const REACT_MEMO_TYPE = Symbol.for('react.memo');
export const REACT_LAZY_TYPE = Symbol.for('react.lazy');
export const REACT_SCOPE_TYPE = Symbol.for('react.scope');
export const REACT_ACTIVITY_TYPE = Symbol.for('react.activity');
export const REACT_LEGACY_HIDDEN_TYPE = Symbol.for('react.legacy_hidden');
export const REACT_TRACING_MARKER_TYPE = Symbol.for('react.tracing_marker');
export const REACT_MEMO_CACHE_SENTINEL = Symbol.for('react.memo_cache_sentinel');
export const REACT_VIEW_TRANSITION_TYPE = Symbol.for('react.view_transition');
export const REACT_RECOVERABLE_TYPE = Symbol.for('react.recoverable');
export const REACT_LEDGER_TOTAL_TYPE = Symbol.for('react.ledger_total');
export const REACT_LEDGER_DATA_TYPE = Symbol.for('react.ledger_data');

export const ASYNC_ITERATOR = Symbol.asyncIterator;

// A symbol at runtime; typed as `true` so that it can stand where a key is declared.
export type ReactOptimisticKey = true;
export const REACT_OPTIMISTIC_KEY: ReactOptimisticKey = Symbol.for('react.optimistic_key') as any;

export function getIteratorFn(maybeIterable: any): null | (() => any) {
  if (maybeIterable === null || typeof maybeIterable !== 'object') {
    return null;
  }
  const maybeIterator = maybeIterable[Symbol.iterator] || maybeIterable['@@iterator'];
  return typeof maybeIterator === 'function' ? maybeIterator : null;
}
