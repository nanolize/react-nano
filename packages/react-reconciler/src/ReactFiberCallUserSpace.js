/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {isRendering, setIsRendering} from './ReactCurrentFiber';
import {captureCommitPhaseError} from './ReactFiberWorkLoop';

// Every user-space entry point is a method literally named `react_stack_bottom_frame`:
// DEV stack traces are cut at the frame of that name. Binding to the holder keeps the
// name through minification. All exports are null outside DEV.
const inDEV = holder =>
  __DEV__ ? holder.react_stack_bottom_frame.bind(holder) : null;

export const callComponentInDEV = inDEV({
  react_stack_bottom_frame(Component, props, secondArg) {
    const before = isRendering;
    setIsRendering(true);
    try {
      return Component(props, secondArg);
    } finally {
      setIsRendering(before);
    }
  },
});

export const callRenderInDEV = inDEV({
  react_stack_bottom_frame(instance) {
    const before = isRendering;
    setIsRendering(true);
    try {
      return instance.render();
    } finally {
      setIsRendering(before);
    }
  },
});

export const callComponentDidMountInDEV = inDEV({
  react_stack_bottom_frame(finishedWork, instance) {
    try {
      instance.componentDidMount();
    } catch (error) {
      captureCommitPhaseError(finishedWork, finishedWork.return, error);
    }
  },
});

export const callComponentDidUpdateInDEV = inDEV({
  react_stack_bottom_frame(
    finishedWork,
    instance,
    prevProps,
    prevState,
    snapshot,
  ) {
    try {
      instance.componentDidUpdate(prevProps, prevState, snapshot);
    } catch (error) {
      captureCommitPhaseError(finishedWork, finishedWork.return, error);
    }
  },
});

export const callComponentDidCatchInDEV = inDEV({
  react_stack_bottom_frame(instance, errorInfo) {
    const {value, stack} = errorInfo;
    instance.componentDidCatch(value, {
      componentStack: stack === null ? '' : stack,
    });
  },
});

export const callComponentWillUnmountInDEV = inDEV({
  react_stack_bottom_frame(current, nearestMountedAncestor, instance) {
    try {
      instance.componentWillUnmount();
    } catch (error) {
      captureCommitPhaseError(current, nearestMountedAncestor, error);
    }
  },
});

export const callCreateInDEV = inDEV({
  react_stack_bottom_frame(effect) {
    return (effect.inst.destroy = (0, effect.create)());
  },
});

export const callDestroyInDEV = inDEV({
  react_stack_bottom_frame(current, nearestMountedAncestor, destroy) {
    try {
      destroy();
    } catch (error) {
      captureCommitPhaseError(current, nearestMountedAncestor, error);
    }
  },
});

export const callLazyInitInDEV = inDEV({
  react_stack_bottom_frame(lazy) {
    const payload = lazy._payload;
    return (0, lazy._init)(payload);
  },
});
