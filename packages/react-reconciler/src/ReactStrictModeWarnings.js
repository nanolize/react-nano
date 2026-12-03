/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';

import {runWithFiberInDEV} from './ReactCurrentFiber';
import getComponentNameFromFiber from 'react-reconciler/src/getComponentNameFromFiber';
import {StrictLegacyMode} from './ReactTypeOfMode';

// The deprecated lifecycles, each with the advice its warnings give.
const LIFECYCLES = [
  [
    'componentWillMount',
    '* Move code with side effects to componentDidMount, and set initial state in the constructor.\n',
  ],
  [
    'componentWillReceiveProps',
    '* Move data fetching code or side effects to componentDidUpdate.\n' +
      "* If you're updating state whenever props change, refactor your " +
      'code to use memoization techniques or move it to ' +
      'static getDerivedStateFromProps. Learn more at: https://react.dev/link/derived-state\n',
  ],
  [
    'componentWillUpdate',
    '* Move data fetching code or side effects to componentDidUpdate.\n',
  ],
];

// Fibers to warn about at the next flush, by index into LIFECYCLES: those defining the
// lifecycle under its old name, and those defining its UNSAFE_ alias in strict mode.
const pendingRenamed: Array<Array<Fiber>> = [[], [], []];
const pendingUnsafe: Array<Array<Fiber>> = [[], [], []];
const warnedLifecycleTypes = new Set<mixed>();

// Fibers using legacy context, by the outermost strict-mode fiber above them.
let pendingLegacyContext: Map<Fiber, Array<Fiber>> = new Map();
const warnedLegacyContextTypes = new Set<mixed>();

// The sorted names of the components, each once; marks their types as warned about.
function describeComponents(fibers: Array<Fiber>, warnedTypes: Set<mixed>) {
  const names = new Set<string>();
  fibers.forEach(fiber => {
    names.add(getComponentNameFromFiber(fiber) || 'Component');
    warnedTypes.add(fiber.type);
  });
  return Array.from(names).sort().join(', ');
}

function drainLifecycleNames(fibers: Array<Fiber>): string {
  const names = describeComponents(fibers, warnedLifecycleTypes);
  fibers.length = 0;
  return names;
}

// Every method does nothing outside DEV.
const ReactStrictModeWarnings = {
  recordUnsafeLifecycleWarnings(fiber: Fiber, instance: any): void {
    if (__DEV__) {
      if (warnedLifecycleTypes.has(fiber.type)) {
        return;
      }
      LIFECYCLES.forEach(([name], i) => {
        if (
          typeof instance[name] === 'function' &&
          instance[name].__suppressDeprecationWarning !== true
        ) {
          pendingRenamed[i].push(fiber);
        }
        if (
          fiber.mode & StrictLegacyMode &&
          typeof instance['UNSAFE_' + name] === 'function'
        ) {
          pendingUnsafe[i].push(fiber);
        }
      });
    }
  },

  flushPendingUnsafeLifecycleWarnings(): void {
    if (__DEV__) {
      const renamed = pendingRenamed.map(drainLifecycleNames);
      const unsafe = pendingUnsafe.map(drainLifecycleNames);
      const details =
        'See https://react.dev/link/unsafe-component-lifecycles for details.\n\n';
      const components = '\nPlease update the following components: %s';
      LIFECYCLES.forEach(([name, advice], i) => {
        if (unsafe[i] !== '') {
          console.error(
            'Using UNSAFE_' +
              name +
              ' in strict mode is not recommended and may indicate bugs in your code. ' +
              details +
              advice +
              components,
            unsafe[i],
          );
        }
      });
      LIFECYCLES.forEach(([name, advice], i) => {
        if (renamed[i] !== '') {
          console.warn(
            name +
              ' has been renamed, and is not recommended for use. ' +
              details +
              advice +
              `* Rename ${name} to UNSAFE_${name} to suppress ` +
              'this warning in non-strict mode. In React 18.x, only the UNSAFE_ name will work. ' +
              'To rename all deprecated lifecycles to their new names, you can run ' +
              '`npx react-codemod rename-unsafe-lifecycles` in your project source folder.\n' +
              components,
            renamed[i],
          );
        }
      });
    }
  },

  recordLegacyContextWarning(fiber: Fiber, instance: any): void {
    if (__DEV__) {
      let strictRoot = null;
      for (let node: null | Fiber = fiber; node !== null; node = node.return) {
        if (node.mode & StrictLegacyMode) {
          strictRoot = node;
        }
      }
      if (strictRoot === null) {
        console.error(
          'Expected to find a StrictMode component in a strict mode tree. ' +
            'This error is likely caused by a bug in React. Please file an issue.',
        );
        return;
      }
      const type = fiber.type;
      if (
        !warnedLegacyContextTypes.has(type) &&
        (type.contextTypes != null ||
          type.childContextTypes != null ||
          (instance !== null && typeof instance.getChildContext === 'function'))
      ) {
        const fibers = pendingLegacyContext.get(strictRoot);
        if (fibers === undefined) {
          pendingLegacyContext.set(strictRoot, [fiber]);
        } else {
          fibers.push(fiber);
        }
      }
    }
  },

  // The pending fibers stay pending until discardPendingWarnings.
  flushLegacyContextWarning(): void {
    if (__DEV__) {
      pendingLegacyContext.forEach(fibers => {
        if (fibers.length === 0) {
          return;
        }
        const names = describeComponents(fibers, warnedLegacyContextTypes);
        runWithFiberInDEV(fibers[0], () => {
          console.error(
            'Legacy context API has been detected within a strict-mode tree.' +
              '\n\nThe old API will be supported in all 16.x releases, but applications ' +
              'using it should migrate to the new version.' +
              '\n\nPlease update the following components: %s' +
              '\n\nLearn more about this warning here: https://react.dev/link/legacy-context',
            names,
          );
        });
      });
    }
  },

  discardPendingWarnings(): void {
    if (__DEV__) {
      pendingRenamed.concat(pendingUnsafe).forEach(fibers => {
        fibers.length = 0;
      });
      pendingLegacyContext = new Map();
    }
  },
};

export default ReactStrictModeWarnings;
