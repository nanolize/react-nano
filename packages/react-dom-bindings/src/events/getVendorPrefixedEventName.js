import {canUseDOM} from 'shared/ExecutionEnvironment';

// Lower case animation/transition event name -> the name this browser fires it under.
const prefixedNames = {};

if (canUseDOM) {
  const style = document.createElement('div').style;
  const detect = (kind, suffixes, hasStandardEvent) => {
    const lowerKind = kind.toLowerCase();
    suffixes.forEach(suffix => {
      const name = lowerKind + suffix.toLowerCase();
      if (hasStandardEvent(suffix) && lowerKind in style) {
        prefixedNames[name] = name;
      } else if ('Webkit' + kind in style) {
        prefixedNames[name] = 'webkit' + kind + suffix;
      } else if ('Moz' + kind in style) {
        prefixedNames[name] = 'moz' + kind + suffix;
      }
    });
  };
  const hasAnimationEvent = 'AnimationEvent' in window;
  const hasTransitionEvent = 'TransitionEvent' in window;
  detect('Animation', ['Cancel', 'End', 'Iteration', 'Start'], () => hasAnimationEvent);
  // Only transitionend is distrusted when the unprefixed TransitionEvent is missing.
  detect(
    'Transition',
    ['Run', 'Start', 'Cancel', 'End'],
    suffix => suffix !== 'End' || hasTransitionEvent,
  );
}

export default function getVendorPrefixedEventName(eventName) {
  return prefixedNames[eventName] || eventName;
}
