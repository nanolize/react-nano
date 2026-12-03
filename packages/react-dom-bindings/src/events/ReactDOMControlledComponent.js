import {
  getInstanceFromNode,
  getFiberCurrentPropsFromNode,
} from '../client/ReactDOMComponentTree';
import {restoreControlledState} from 'react-dom-bindings/src/client/ReactDOMComponent';

let pendingTargets = null;

export function enqueueStateRestore(target) {
  if (pendingTargets === null) {
    pendingTargets = [target];
  } else {
    pendingTargets.push(target);
  }
}

export function needsStateRestore() {
  return pendingTargets !== null;
}

export function restoreStateIfNeeded() {
  const targets = pendingTargets;
  if (targets === null) {
    return;
  }
  pendingTargets = null;
  for (let i = 0; i < targets.length; i++) {
    const fiber = getInstanceFromNode(targets[i]);
    const node = fiber && fiber.stateNode;
    if (node) {
      restoreControlledState(
        node,
        fiber.type,
        getFiberCurrentPropsFromNode(node),
      );
    }
  }
}
