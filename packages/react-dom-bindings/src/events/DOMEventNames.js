// @flow
import getVendorPrefixedEventName from './getVendorPrefixedEventName';

// afterblur and beforeblur are not browser events (createEventHandle experiments); textInput
// is the non-standard camelCase name browsers use.
export type DOMEventName =
  | 'abort' | 'afterblur' | 'beforeblur' | 'beforeinput' | 'beforetoggle' | 'blur'
  | 'canplay' | 'canplaythrough' | 'cancel' | 'change' | 'click' | 'close'
  | 'compositionend' | 'compositionstart' | 'compositionupdate' | 'contextmenu'
  | 'copy' | 'cut' | 'dblclick' | 'auxclick' | 'drag' | 'dragend' | 'dragenter'
  | 'dragexit' | 'dragleave' | 'dragover' | 'dragstart' | 'drop' | 'durationchange'
  | 'emptied' | 'encrypted' | 'ended' | 'error' | 'focus' | 'focusin' | 'focusout'
  | 'fullscreenchange' | 'fullscreenerror' | 'gotpointercapture' | 'hashchange'
  | 'input' | 'invalid' | 'keydown' | 'keypress' | 'keyup' | 'load' | 'loadstart'
  | 'loadeddata' | 'loadedmetadata' | 'lostpointercapture' | 'message' | 'mousedown'
  | 'mouseenter' | 'mouseleave' | 'mousemove' | 'mouseout' | 'mouseover' | 'mouseup'
  | 'paste' | 'pause' | 'play' | 'playing' | 'pointercancel' | 'pointerdown'
  | 'pointerenter' | 'pointerleave' | 'pointermove' | 'pointerout' | 'pointerover'
  | 'pointerup' | 'popstate' | 'progress' | 'ratechange' | 'reset' | 'resize'
  | 'scroll' | 'scrollend' | 'seeked' | 'seeking' | 'select' | 'selectstart'
  | 'selectionchange' | 'stalled' | 'submit' | 'suspend' | 'textInput' | 'timeupdate'
  | 'toggle' | 'touchcancel' | 'touchend' | 'touchmove' | 'touchstart'
  | 'volumechange' | 'waiting' | 'wheel';

const prefixed = (name: string): DOMEventName => getVendorPrefixedEventName(name) as any;

export const ANIMATION_CANCEL: DOMEventName = prefixed('animationcancel');
export const ANIMATION_END: DOMEventName = prefixed('animationend');
export const ANIMATION_ITERATION: DOMEventName = prefixed('animationiteration');
export const ANIMATION_START: DOMEventName = prefixed('animationstart');
export const TRANSITION_RUN: DOMEventName = prefixed('transitionrun');
export const TRANSITION_START: DOMEventName = prefixed('transitionstart');
export const TRANSITION_CANCEL: DOMEventName = prefixed('transitioncancel');
export const TRANSITION_END: DOMEventName = prefixed('transitionend');
