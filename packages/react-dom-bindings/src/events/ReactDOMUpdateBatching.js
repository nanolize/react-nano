import {needsStateRestore, restoreStateIfNeeded} from './ReactDOMControlledComponent';
import {batchedUpdates as batchedUpdatesImpl, flushSyncWork} from 'react-reconciler/src/ReactFiberReconciler';

export {discreteUpdates} from 'react-reconciler/src/ReactFiberReconciler';

let isInsideEventHandler = false;

export function batchedUpdates(fn, a, b) {
  if (isInsideEventHandler) {
    // Only the outermost batch restores controlled state, once it has completed.
    return fn(a, b);
  }
  isInsideEventHandler = true;
  try {
    return batchedUpdatesImpl(fn, a, b);
  } finally {
    isInsideEventHandler = false;
    // Where a controlled component's event led to no DOM change, the node has to go back to
    // the controlled value, which needs the updates of this event flushed first.
    if (needsStateRestore()) {
      flushSyncWork();
      restoreStateIfNeeded();
    }
  }
}
