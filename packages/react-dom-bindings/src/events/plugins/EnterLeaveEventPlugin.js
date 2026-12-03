import {registerDirectEvent} from '../EventRegistry';
import {isReplayingEvent} from '../CurrentReplayingEvent';
import {SyntheticMouseEvent, SyntheticPointerEvent} from '../SyntheticEvent';
import {getClosestInstanceFromNode, getNodeFromInstance, isContainerMarkedAsRoot} from '../../client/ReactDOMComponentTree';
import {accumulateEnterLeaveTwoPhaseListeners} from '../DOMPluginEventSystem';
import {HostComponent, HostSingleton, HostText} from 'react-reconciler/src/ReactWorkTags';
import {getNearestMountedFiber} from 'react-reconciler/src/ReactFiberTreeReflection';

export function registerEvents() {
  registerDirectEvent('onMouseEnter', ['mouseout', 'mouseover']);
  registerDirectEvent('onMouseLeave', ['mouseout', 'mouseover']);
  registerDirectEvent('onPointerEnter', ['pointerout', 'pointerover']);
  registerDirectEvent('onPointerLeave', ['pointerout', 'pointerover']);
}

// Enter and leave both come from the out event, which names the two nodes. An over event
// only counts where no out event came before it: the pointer entered from outside the window
// or from a node that is not React's, or the event is replayed for a target hydrated late.
export function extractEvents(dispatchQueue, domEventName, targetInst, nativeEvent, nativeEventTarget) {
  const isOverEvent = domEventName === 'mouseover' || domEventName === 'pointerover';
  if (!isOverEvent && domEventName !== 'mouseout' && domEventName !== 'pointerout') {
    return;
  }

  let from = null;
  let to = targetInst;
  if (isOverEvent) {
    const related = nativeEvent.relatedTarget || nativeEvent.fromElement;
    if (
      related &&
      !isReplayingEvent(nativeEvent) &&
      (getClosestInstanceFromNode(related) || isContainerMarkedAsRoot(related))
    ) {
      return;
    }
  } else {
    const related = nativeEvent.relatedTarget || nativeEvent.toElement;
    from = targetInst;
    to = related ? getClosestInstanceFromNode(related) : null;
    if (
      to !== null &&
      (to !== getNearestMountedFiber(to) ||
        (to.tag !== HostComponent && to.tag !== HostSingleton && to.tag !== HostText))
    ) {
      to = null;
    }
  }
  if (from === to) {
    return;
  }

  // Stands for the node on the side that is outside React's tree.
  let win = nativeEventTarget;
  if (nativeEventTarget.window !== nativeEventTarget) {
    // IE8 sometimes has no ownerDocument.
    const doc = nativeEventTarget.ownerDocument;
    win = doc ? doc.defaultView || doc.parentWindow : window;
  }
  const fromNode = from == null ? win : getNodeFromInstance(from);
  const toNode = to == null ? win : getNodeFromInstance(to);

  const isPointerEvent = domEventName === 'pointerout' || domEventName === 'pointerover';
  const SyntheticEventCtor = isPointerEvent ? SyntheticPointerEvent : SyntheticMouseEvent;
  const reactName = isPointerEvent ? 'onPointer' : 'onMouse';
  const eventTypePrefix = isPointerEvent ? 'pointer' : 'mouse';

  const leave = new SyntheticEventCtor(reactName + 'Leave', eventTypePrefix + 'leave', from, nativeEvent, nativeEventTarget);
  leave.target = fromNode;
  leave.relatedTarget = toNode;

  // Every root between the target and the document gets this native event: only the one
  // that owns the target dispatches the enter.
  let enter = null;
  if (getClosestInstanceFromNode(nativeEventTarget) === targetInst) {
    enter = new SyntheticEventCtor(reactName + 'Enter', eventTypePrefix + 'enter', to, nativeEvent, nativeEventTarget);
    enter.target = toNode;
    enter.relatedTarget = fromNode;
  }

  accumulateEnterLeaveTwoPhaseListeners(dispatchQueue, leave, enter, from, to);
}
