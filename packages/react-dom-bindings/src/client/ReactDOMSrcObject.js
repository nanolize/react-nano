// @flow
// Points src at an object URL of the Blob/MediaSource and revokes it once the element loaded or failed.
export function setSrcObject(domElement: Element, tag: string, value: any) {
  const url = URL.createObjectURL(value);
  const events = [tag === 'img' ? 'load' : 'loadstart', 'error'];
  const release = () => {
    URL.revokeObjectURL(url);
    events.forEach(type => domElement.removeEventListener(type, release));
  };
  events.forEach(type => domElement.addEventListener(type, release));
  domElement.setAttribute('src', url);
}
