// @flow
import {canUseDOM} from 'shared/ExecutionEnvironment';

// Not reliable for change, reset, load, error and select.
export default function isEventSupported(eventNameSuffix: string): boolean {
  if (!canUseDOM) {
    return false;
  }
  const eventName = 'on' + eventNameSuffix;
  if (eventName in document) {
    return true;
  }
  const element: any = document.createElement('div');
  element.setAttribute(eventName, 'return;');
  return typeof element[eventName] === 'function';
}
