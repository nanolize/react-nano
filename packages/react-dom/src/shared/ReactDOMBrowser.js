// @flow
import type {ReactRecoverable, ReactRecoverableReason} from 'shared/ReactTypes';

import {REACT_RECOVERABLE_TYPE} from 'shared/ReactSymbols';

export function browser(reason?: ReactRecoverableReason): ReactRecoverable {
  return {$$typeof: REACT_RECOVERABLE_TYPE, _reason: reason};
}
