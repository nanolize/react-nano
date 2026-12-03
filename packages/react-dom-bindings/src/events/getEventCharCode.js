// @flow
// The code of the printable character a key event produces, 13 for Enter, 0 otherwise.
export default function getEventCharCode(nativeEvent: KeyboardEvent): number {
  const keyCode = nativeEvent.keyCode;
  let charCode = keyCode;
  if ('charCode' in nativeEvent) {
    charCode = nativeEvent.charCode;
    // Firefox reports no charCode for Enter.
    if (charCode === 0 && keyCode === 13) {
      charCode = 13;
    }
  }
  // Ctrl+Enter is a line feed in some browsers.
  if (charCode === 10) {
    charCode = 13;
  }
  return charCode >= 32 || charCode === 13 ? charCode : 0;
}
