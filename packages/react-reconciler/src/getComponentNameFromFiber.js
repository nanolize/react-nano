/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {ReactComponentInfo} from 'shared/ReactTypes';
import type {Fiber} from './ReactInternalTypes';

import {
  enableLegacyHidden,
  enableViewTransition,
} from 'shared/ReactFeatureFlags';
import {
  FunctionComponent,
  ClassComponent,
  HostRoot,
  HostPortal,
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
  Fragment,
  Mode,
  ContextConsumer,
  ContextProvider,
  ForwardRef,
  Profiler,
  SuspenseComponent,
  MemoComponent,
  SimpleMemoComponent,
  LazyComponent,
  DehydratedFragment,
  SuspenseListComponent,
  ScopeComponent,
  OffscreenComponent,
  LegacyHiddenComponent,
  CacheComponent,
  TracingMarkerComponent,
  Throw,
  ViewTransitionComponent,
  ActivityComponent,
} from 'react-reconciler/src/ReactWorkTags';
import getComponentNameFromType from 'shared/getComponentNameFromType';
import {REACT_STRICT_MODE_TYPE} from 'shared/ReactSymbols';

const contextName = (context: any): string => context.displayName || 'Context';

export function getComponentNameFromOwner(
  owner: Fiber | ReactComponentInfo,
): string | null {
  return typeof owner.tag === 'number'
    ? getComponentNameFromFiber(owner as any)
    : typeof owner.name === 'string'
      ? owner.name
      : null;
}

// Agrees with shared/getComponentNameFromType wherever both can name a type.
export default function getComponentNameFromFiber(fiber: Fiber): string | null {
  const type = fiber.type;
  const parent = fiber.return;
  switch (fiber.tag) {
    case ActivityComponent:
      return 'Activity';
    case CacheComponent:
      return 'Cache';
    case DehydratedFragment:
      return 'DehydratedFragment';
    case Fragment:
      return 'Fragment';
    case HostPortal:
      return 'Portal';
    case HostRoot:
      return 'Root';
    case HostText:
      return 'Text';
    case Profiler:
      return 'Profiler';
    case ScopeComponent:
      return 'Scope';
    case SuspenseComponent:
      return 'Suspense';
    case SuspenseListComponent:
      return 'SuspenseList';
    case TracingMarkerComponent:
      return 'TracingMarker';
    case ViewTransitionComponent:
      return enableViewTransition ? 'ViewTransition' : null;
    case LegacyHiddenComponent:
      return enableLegacyHidden ? 'LegacyHidden' : null;
    case Mode:
      return type === REACT_STRICT_MODE_TYPE ? 'StrictMode' : 'Mode';
    case ContextConsumer:
      return contextName(type._context) + '.Consumer';
    case ContextProvider:
      return contextName(type);
    case ForwardRef: {
      const render = type.render;
      const inner = render.displayName || render.name || '';
      return (
        type.displayName ||
        (inner !== '' ? `ForwardRef(${inner})` : 'ForwardRef')
      );
    }
    case HostHoistable:
    case HostSingleton:
    case HostComponent:
      return type;
    case LazyComponent:
      return getComponentNameFromType(type);
    case OffscreenComponent:
      return parent !== null ? getComponentNameFromFiber(parent) : null;
    case ClassComponent:
    case FunctionComponent:
    case MemoComponent:
    case SimpleMemoComponent:
      return typeof type === 'function'
        ? type.displayName || type.name || null
        : typeof type === 'string'
          ? type
          : null;
    case Throw:
      if (__DEV__) {
        // An error thrown in child position is named after the innermost named Server
        // Component that produced the child, or else after the parent fiber.
        const debugInfo = fiber._debugInfo;
        if (debugInfo != null) {
          for (let i = debugInfo.length - 1; i >= 0; i--) {
            const name = debugInfo[i].name;
            if (typeof name === 'string') {
              return name;
            }
          }
        }
        return parent !== null ? getComponentNameFromFiber(parent) : null;
      }
  }
  return null;
}
