/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import {requestPostPaintCallback} from './ReactFiberConfig';

let isScheduled = false;
let callbacks: Array<(endTime: number) => void> = [];

export function schedulePostPaintCallback(callback: (endTime: number) => void) {
  callbacks.push(callback);
  if (!isScheduled) {
    isScheduled = true;
    requestPostPaintCallback(endTime => {
      // Callbacks that are added while these run are called in the same pass.
      for (let i = 0; i < callbacks.length; i++) {
        callbacks[i](endTime);
      }
      isScheduled = false;
      callbacks = [];
    });
  }
}
