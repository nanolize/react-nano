import {REACT_MEMO_TYPE} from 'shared/ReactSymbols';
import {defineWrapperDisplayName} from './ReactWrapperDisplayName';

export function memo(type, compare) {
  if (__DEV__ && type == null) {
    console.error(
      'memo: The first argument must be a component. Instead received: %s',
      type === null ? 'null' : typeof type,
    );
  }
  const elementType = {
    $$typeof: REACT_MEMO_TYPE,
    type,
    compare: compare === undefined ? null : compare,
  };
  if (__DEV__) {
    defineWrapperDisplayName(elementType, type);
  }
  return elementType;
}
