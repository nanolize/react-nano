// @flow
import type {Dispatcher, AsyncDispatcher} from 'react-reconciler/src/ReactInternalTypes';
import type {Transition} from './ReactStartTransition';
import type {GestureProvider, GestureOptions} from 'shared/ReactTypes';

import {enableGestureTransition} from 'shared/ReactFeatureFlags';

export type RendererTask = boolean => RendererTask | null;

export type SharedStateClient = {
  H: null | Dispatcher, // the current dispatcher of Hooks
  A: null | AsyncDispatcher, // the current dispatcher of the cache
  T: null | Transition, // the current Transition
  S: null | ((Transition, mixed) => void), // called when a startTransition scope finishes
  // called when a startGestureTransition scope finishes; returns the cancel function
  G: null | ((Transition, GestureProvider, ?GestureOptions) => () => void),

  // The rest is DEV only.
  // Non-null inside an act scope, where renderers push their tasks instead of scheduling them.
  actQueue: null | Array<RendererTask>,
  // How many async startTransition scopes are still running.
  asyncTransitions: number,
  // For batchedUpdates in legacy mode.
  isBatchingLegacy: boolean,
  didScheduleLegacyUpdate: boolean,
  // Whether `use` was called in the current batch of work; act then yields to microtasks to
  // unwrap promises that have already resolved.
  didUsePromise: boolean,
  // Uncaught errors of the current act scope.
  thrownErrors: Array<mixed>,
  // Injected by the current renderer.
  getCurrentStack: null | (() => string),
  // Reset periodically; elements only get an owner stack up to ownerStackLimit.
  recentlyCreatedOwnerStacks: 0,
};

const ReactSharedInternals: SharedStateClient = {
  H: null,
  A: null,
  T: null,
  S: null,
} as any;
if (enableGestureTransition) {
  ReactSharedInternals.G = null;
}
if (__DEV__) {
  ReactSharedInternals.actQueue = null;
  ReactSharedInternals.asyncTransitions = 0;
  ReactSharedInternals.isBatchingLegacy = false;
  ReactSharedInternals.didScheduleLegacyUpdate = false;
  ReactSharedInternals.didUsePromise = false;
  ReactSharedInternals.thrownErrors = [];
  ReactSharedInternals.getCurrentStack = null;
  ReactSharedInternals.recentlyCreatedOwnerStacks = 0;
}

export default ReactSharedInternals;
