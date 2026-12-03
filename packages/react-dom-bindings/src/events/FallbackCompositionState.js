// Tracks the text of the composition target so that the composed text can be derived, for
// browsers without CompositionEvent data, as what changed between start and end.
let root = null;
let startText = null;
let fallbackText = null;

export function initialize(nativeEventTarget) {
  root = nativeEventTarget;
  startText = getText();
  return true;
}

export function reset() {
  root = startText = fallbackText = null;
}

export function getData() {
  if (!fallbackText) {
    const before = startText;
    const after = getText();
    let prefix = 0;
    while (prefix < before.length && before[prefix] === after[prefix]) {
      prefix++;
    }
    let suffix = 0;
    while (
      suffix < before.length - prefix &&
      before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
    ) {
      suffix++;
    }
    fallbackText = after.slice(prefix, suffix > 0 ? -suffix : undefined);
  }
  return fallbackText;
}

export function getText() {
  return 'value' in root ? root.value : root.textContent;
}
