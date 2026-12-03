import {getFiberCurrentPropsFromNode} from '../client/ReactDOMComponentTree';

// A disabled interactive element gets none of these.
const mouseListenerNames = new Set([
  'onClick', 'onClickCapture', 'onDoubleClick', 'onDoubleClickCapture', 'onMouseDown',
  'onMouseDownCapture', 'onMouseMove', 'onMouseMoveCapture', 'onMouseUp', 'onMouseUpCapture',
  'onMouseEnter',
]);
const interactiveTags = new Set(['button', 'input', 'select', 'textarea']);

// null while the fiber is still work in progress (no node, or no props on the node yet).
export default function getListener(inst, registrationName) {
  const stateNode = inst.stateNode;
  const props = stateNode === null ? null : getFiberCurrentPropsFromNode(stateNode);
  if (props === null) {
    return null;
  }
  const listener = props[registrationName];
  if (mouseListenerNames.has(registrationName) && props.disabled && interactiveTags.has(inst.type)) {
    return null;
  }
  if (listener && typeof listener !== 'function') {
    throw new Error(
      `Expected \`${registrationName}\` listener to be a function, instead got a value of \`${typeof listener}\` type.`,
    );
  }
  return listener;
}
