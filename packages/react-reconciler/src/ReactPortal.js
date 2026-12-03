/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {REACT_PORTAL_TYPE, REACT_OPTIMISTIC_KEY} from 'shared/ReactSymbols';
import {checkKeyStringCoercion} from 'shared/CheckStringCoercion';

import type {
  ReactNodeList,
  ReactPortal,
  ReactOptimisticKey,
} from 'shared/ReactTypes';

export function createPortal(
  children: ReactNodeList,
  containerInfo: any,
  implementation: any,
  key: void | null | string | ReactOptimisticKey = null,
): ReactPortal {
  const isStringKey = key != null && key !== REACT_OPTIMISTIC_KEY;
  if (__DEV__ && isStringKey) {
    checkKeyStringCoercion(key);
  }
  return {
    $$typeof: REACT_PORTAL_TYPE,
    key: isStringKey ? '' + key : key == null ? null : key,
    children,
    containerInfo,
    implementation,
  };
}
