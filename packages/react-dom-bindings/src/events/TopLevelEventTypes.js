// @flow

// The animation and transition events are missing: their names are vendor-prefixed at run time.
export type TopLevelType =
  | 'abort' | 'canplay' | 'canplaythrough' | 'cancel' | 'change' | 'click' | 'close'
  | 'compositionend' | 'compositionstart' | 'compositionupdate' | 'contextmenu' | 'copy' | 'cut'
  | 'dblclick' | 'auxclick' | 'drag' | 'dragend' | 'dragenter' | 'dragexit' | 'dragleave'
  | 'dragover' | 'dragstart' | 'drop' | 'durationchange' | 'emptied' | 'encrypted' | 'ended'
  | 'error' | 'gotpointercapture' | 'input' | 'invalid' | 'keydown' | 'keypress' | 'keyup' | 'load'
  | 'loadstart' | 'loadeddata' | 'loadedmetadata' | 'lostpointercapture' | 'mousedown'
  | 'mousemove' | 'mouseout' | 'mouseover' | 'mouseup' | 'paste' | 'pause' | 'play' | 'playing'
  | 'pointercancel' | 'pointerdown' | 'pointerenter' | 'pointerleave' | 'pointermove'
  | 'pointerout' | 'pointerover' | 'pointerup' | 'progress' | 'ratechange' | 'reset' | 'resize'
  | 'scroll' | 'scrollend' | 'seeked' | 'seeking' | 'selectionchange' | 'stalled' | 'submit'
  | 'suspend' | 'textInput' | 'timeupdate' | 'toggle' | 'touchcancel' | 'touchend' | 'touchmove'
  | 'touchstart' | 'volumechange' | 'waiting' | 'wheel' | 'afterblur' | 'beforeblur' | 'focusin'
  | 'focusout';
