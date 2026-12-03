import {TEXT_NODE} from '../client/HTMLNodeType';

export default function getEventTarget(nativeEvent) {
  let target = nativeEvent.target || nativeEvent.srcElement || window;
  // An SVG <use> instance stands in for the element it references.
  target = target.correspondingUseElement || target;
  return target.nodeType === TEXT_NODE ? target.parentNode : target;
}
