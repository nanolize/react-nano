/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {ViewTransitionClass, ViewTransitionProps} from 'shared/ReactTypes';
import type {ViewTransitionInstance, Instance} from './ReactFiberConfig';

import {
  getCommittingRoot,
  getPendingTransitionTypes,
} from './ReactFiberWorkLoop';

export type ViewTransitionState = {
  // The generated view-transition-name, used when props give none.
  autoName: null | string,
  // Set during a commit that pairs this boundary with another one.
  paired: null | ViewTransitionState,
  // Set while a gesture is applied to a clone of this boundary.
  clones: null | Array<Instance>,
  ref: null | ViewTransitionInstance,
};

let autoNameCounter: number = 0;

// Only valid during a commit: a generated name takes the committing root's prefix.
export function getViewTransitionName(
  props: ViewTransitionProps,
  instance: ViewTransitionState,
): string {
  const explicit = props.name;
  if (explicit != null && explicit !== 'auto') {
    return explicit;
  }
  if (instance.autoName === null) {
    const root: any = getCommittingRoot();
    instance.autoName =
      '_' + root.identifierPrefix + 't_' + (autoNameCounter++).toString(32) + '_';
  }
  return instance.autoName;
}

function resolveClass(classes: ?ViewTransitionClass): ?string {
  if (classes == null || typeof classes === 'string') {
    return classes;
  }
  const types = getPendingTransitionTypes();
  const matches = [];
  if (types !== null) {
    for (let i = 0; i < types.length; i++) {
      const match = classes[types[i]];
      if (match === 'none') {
        // 'none' wins over every other matching type.
        return match;
      }
      if (match != null) {
        matches.push(match);
      }
    }
  }
  return matches.length > 0 ? matches.join(' ') : classes.default;
}

export function getViewTransitionClassName(
  defaultClass: ?ViewTransitionClass,
  eventClass: ?ViewTransitionClass,
): ?string {
  const eventName = resolveClass(eventClass);
  const name = eventName == null ? resolveClass(defaultClass) : eventName;
  return name === 'auto' ? null : name;
}
