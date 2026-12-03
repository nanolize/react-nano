import DefaultPrepareStackTrace from 'shared/DefaultPrepareStackTrace';

const TOP_FRAME_HEADER = 'Error: react-stack-top-frame\n';

// The frames between the JSX call and React's bottom frame; '' when that frame is not reached.
export function formatOwnerStack(error) {
  const prevPrepareStackTrace = Error.prepareStackTrace;
  Error.prepareStackTrace = DefaultPrepareStackTrace;
  let stack = error.stack;
  Error.prepareStackTrace = prevPrepareStackTrace;
  if (stack.startsWith(TOP_FRAME_HEADER)) {
    stack = stack.slice(TOP_FRAME_HEADER.length);
  }
  // The first frame is the JSX factory itself.
  stack = stack.slice(stack.indexOf('\n') + 1);
  const bottom = stack.indexOf('react_stack_bottom_frame');
  const end = bottom === -1 ? -1 : stack.lastIndexOf('\n', bottom);
  return end === -1 ? '' : stack.slice(0, end);
}
