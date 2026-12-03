// DEV only. An inner function without a name takes the wrapper's displayName, as in
// memo(props => ...), so that component stacks show its frames.
export function defineWrapperDisplayName(elementType, inner) {
  let ownName;
  Object.defineProperty(elementType, 'displayName', {
    enumerable: false,
    configurable: true,
    get() {
      return ownName;
    },
    set(name) {
      ownName = name;
      if (!inner.name && !inner.displayName) {
        Object.defineProperty(inner, 'name', {value: name});
        inner.displayName = name;
      }
    },
  });
}
