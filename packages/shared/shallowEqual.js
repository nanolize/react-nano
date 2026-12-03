import is from './objectIs';
import hasOwnProperty from './hasOwnProperty';

const isObject = value => typeof value === 'object' && value !== null;

export default function shallowEqual(objA, objB) {
  if (is(objA, objB)) {
    return true;
  }
  if (!isObject(objA) || !isObject(objB)) {
    return false;
  }
  const keys = Object.keys(objA);
  if (keys.length !== Object.keys(objB).length) {
    return false;
  }
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (!hasOwnProperty.call(objB, key) || !is(objA[key], objB[key])) {
      return false;
    }
  }
  return true;
}
