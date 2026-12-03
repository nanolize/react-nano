// One char per byte, so equal strings mean equal bytes (usable as a Map key).
export default function binaryToComparableString(view) {
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  return String.fromCharCode.apply(String, bytes);
}
