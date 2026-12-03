import {describeBuiltInComponentFrame} from 'shared/ReactComponentStackFrame';
import {formatOwnerStack} from 'shared/ReactOwnerStackFrames';

export function getOwnerStackByComponentInfoInDev(componentInfo) {
  if (!__DEV__) {
    return '';
  }
  try {
    // Without an owner there is no stack frame, so the root component is named instead.
    if (!componentInfo.owner && typeof componentInfo.name === 'string') {
      return describeBuiltInComponentFrame(componentInfo.name);
    }
    let info = '';
    let owner = componentInfo;
    while (owner && owner.debugStack != null) {
      const ownerStack = owner.debugStack;
      owner = owner.owner;
      if (owner) {
        info += '\n' + formatOwnerStack(ownerStack);
      }
    }
    return info;
  } catch (x) {
    return '\nError generating stack: ' + x.message + '\n' + x.stack;
  }
}
