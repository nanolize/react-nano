// @flow
import {HostContextNamespaceNone} from './ReactFiberConfigDOM';

import {registrationNameDependencies, possibleRegistrationNames} from '../events/EventRegistry';

import {
  checkHtmlStringCoercion,
  checkAttributeStringCoercion,
} from 'shared/CheckStringCoercion';
import {checkControlledValueProps} from '../shared/ReactControlledValuePropTypes';

import {
  getValueForAttribute,
  getValueForAttributeOnCustomComponent,
  setValueForPropertyOnCustomComponent,
  setValueForKnownAttribute,
  setValueForAttribute,
  setValueForNamespacedAttribute,
} from './DOMPropertyOperations';
import {
  validateInputProps,
  initInput,
  updateInput,
  restoreControlledInputState,
} from './ReactDOMInput';
import {validateOptionProps} from './ReactDOMOption';
import {
  validateSelectProps,
  initSelect,
  restoreControlledSelectState,
  updateSelect,
} from './ReactDOMSelect';
import {
  validateTextareaProps,
  initTextarea,
  updateTextarea,
  restoreControlledTextareaState,
} from './ReactDOMTextarea';
import {setSrcObject} from './ReactDOMSrcObject';
import {validateTextNesting} from './validateDOMNesting';
import setTextContent from './setTextContent';
import {createDangerousStringForStyles, setValueForStyles} from './CSSPropertyOperations';
import {SVG_NAMESPACE, MATH_NAMESPACE} from './DOMNamespaces';
import isCustomElement from '../shared/isCustomElement';
import getAttributeAlias from '../shared/getAttributeAlias';
import possibleStandardNames from '../shared/possibleStandardNames';
import {validateProperties as validateARIAProperties} from '../shared/ReactDOMInvalidARIAHook';
import {validateProperties as validateInputProperties} from '../shared/ReactDOMNullInputValuePropHook';
import {validateProperties as validateUnknownProperties} from '../shared/ReactDOMUnknownPropertyHook';
import sanitizeURL from '../shared/sanitizeURL';
import noop from 'shared/noop';

import {trackHostMutation} from 'react-reconciler/src/ReactFiberMutationTracking';

import {
  enableHydrationChangeEvent,
  enableScrollEndPolyfill,
  enableSrcObject,
  enableViewTransition,
  enableViewTransitionParentEnterExit,
} from 'shared/ReactFeatureFlags';
import {mediaEventTypes, listenToNonDelegatedEvent} from '../events/DOMPluginEventSystem';

// This module is part of an import cycle (through the host config and the event system), so
// nothing imported from another module of react-dom-bindings may be read while it loads:
// the tables below only hold strings and functions that read the imports when called.

const words = string => string.split(' ');

const warnedOnce = new Set();

function errorOnce(id, ...args) {
  if (!warnedOnce.has(id)) {
    warnedOnce.add(id);
    console.error(...args);
  }
}

function validatePropertiesInDevelopment(type, props) {
  if (__DEV__) {
    validateARIAProperties(type, props);
    validateInputProperties(type, props);
    validateUnknownProperties(type, props, {
      registrationNameDependencies,
      possibleRegistrationNames,
    });
    if (
      props.contentEditable &&
      !props.suppressContentEditableWarning &&
      props.children != null
    ) {
      console.error(
        'A component is `contentEditable` and contains `children` managed by ' +
          'React. It is now your responsibility to guarantee that none of ' +
          'those nodes are unexpectedly modified or duplicated. This is ' +
          'probably not intentional.',
      );
    }
  }
}

function validateFormActionInDevelopment(tag, key, value, props) {
  if (!__DEV__ || value == null) {
    return;
  }
  const isFunction = typeof value === 'function';
  if (tag === 'form') {
    if (key === 'formAction') {
      console.error(
        'You can only pass the formAction prop to <input> or <button>. Use the action prop on <form>.',
      );
    } else if (isFunction) {
      if (props.encType != null || props.method != null) {
        errorOnce(
          'formActionMethod',
          'Cannot specify a encType or method for a form that specifies a ' +
            'function as the action. React provides those automatically. ' +
            'They will get overridden.',
        );
      }
      if (props.target != null) {
        errorOnce(
          'formActionTarget',
          'Cannot specify a target for a form that specifies a function as the action. ' +
            'The function will always be executed in the same window.',
        );
      }
    }
  } else if (tag !== 'input' && tag !== 'button') {
    console.error(
      key === 'action'
        ? 'You can only pass the action prop to <form>.'
        : 'You can only pass the formAction prop to <input> or <button>.',
    );
  } else if (key === 'action') {
    console.error(
      'You can only pass the action prop to <form>. Use the formAction prop on <input> or <button>.',
    );
  } else if (
    tag === 'input' &&
    props.type !== 'submit' &&
    props.type !== 'image' &&
    !warnedOnce.has('formActionType')
  ) {
    errorOnce(
      'formActionType',
      'An input can only specify a formAction along with type="submit" or type="image".',
    );
  } else if (
    tag === 'button' &&
    props.type != null &&
    props.type !== 'submit' &&
    !warnedOnce.has('formActionType')
  ) {
    errorOnce(
      'formActionType',
      'A button can only specify a formAction along with type="submit" or no type.',
    );
  } else if (isFunction) {
    // React takes over these attributes for a function action.
    if (props.name != null) {
      errorOnce(
        'formActionName',
        'Cannot specify a "name" prop for a button that specifies a function as a formAction. ' +
          'React needs it to encode which action should be invoked. It will get overridden.',
      );
    }
    if (props.formEncType != null || props.formMethod != null) {
      errorOnce(
        'formActionMethod',
        'Cannot specify a formEncType or formMethod for a button that specifies a ' +
          'function as a formAction. React provides those automatically. They will get overridden.',
      );
    }
    if (props.formTarget != null) {
      errorOnce(
        'formActionTarget',
        'Cannot specify a formTarget for a button that specifies a function as a formAction. ' +
          'The function will always be executed in the same window.',
      );
    }
  }
}

function warnForInvalidEventListener(registrationName, listener) {
  if (__DEV__) {
    if (listener === false) {
      console.error(
        'Expected `%s` listener to be a function, instead got `false`.\n\n' +
          'If you used to conditionally omit it with %s={condition && value}, ' +
          'pass %s={condition ? value : undefined} instead.',
        registrationName,
        registrationName,
        registrationName,
      );
    } else {
      console.error(
        'Expected `%s` listener to be a function, instead got a value of `%s` type.',
        registrationName,
        typeof listener,
      );
    }
  }
}

function warnForEmptyBooleanString(key, value) {
  if (__DEV__ && value === '') {
    errorOnce(
      'emptyString:' + key,
      'Received an empty string for a boolean attribute `%s`. ' +
        'This will treat the attribute as if it were false. ' +
        'Either pass `false` to silence this warning, or ' +
        'pass `true` if you used an empty string in earlier versions of React to indicate this attribute is true.',
      key,
    );
  }
}

// DEV: a Blob, MediaSource or MediaStream as the src of a tag that can't take one.
function warnForUnsupportedSrcObject(tag, value) {
  try {
    // Throws for any other object, which is then rendered as a string.
    URL.revokeObjectURL(URL.createObjectURL(value));
    if (tag === 'source') {
      console.error(
        'Passing Blob, MediaSource or MediaStream to <source src> is not supported. ' +
          'Pass it directly to <img src>, <video src> or <audio src> instead.',
      );
    } else {
      console.error(
        'Passing Blob, MediaSource or MediaStream to <%s src> is not supported.',
        tag,
      );
    }
  } catch (x) {}
}

function warnForEmptyURL(key) {
  if (__DEV__) {
    console.error(
      'An empty string ("") was passed to the %s attribute. ' +
        (key === 'src'
          ? 'This may cause the browser to download the whole page again over the network. '
          : '') +
        'To fix this, either do not render the element at all ' +
        'or pass null to %s instead of an empty string.',
      key,
      key,
    );
  }
}

// The HTML parser turns CR and CRLF into LF and can replace U+0000 by U+FFFD, so text that
// differs from the server's only in these is not a mismatch.
function normalizeMarkupForTextOrAttribute(markup) {
  if (__DEV__) {
    checkHtmlStringCoercion(markup);
  }
  return (typeof markup === 'string' ? markup : '' + markup)
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000|�/g, '');
}

function isSameAfterNormalizing(serverText, clientText) {
  const normalizedClientText = normalizeMarkupForTextOrAttribute(clientText);
  return normalizeMarkupForTextOrAttribute(serverText) === normalizedClientText;
}

export function trapClickOnNonInteractiveElement(node) {
  // Mobile Safari doesn't bubble clicks from non-interactive elements to a delegated
  // listener unless the target has a click listener of its own.
  node.onclick = noop;
}

export function clearClickListener(node) {
  if (node.onclick === noop) {
    node.onclick = null;
  }
}

const xlinkNamespace = 'http://www.w3.org/1999/xlink';
const xmlNamespace = 'http://www.w3.org/XML/1998/namespace';

// prop -> [namespace, qualified attribute name]
const namespacedAttributes = {
  xlinkActuate: [xlinkNamespace, 'xlink:actuate'],
  xlinkArcrole: [xlinkNamespace, 'xlink:arcrole'],
  xlinkRole: [xlinkNamespace, 'xlink:role'],
  xlinkShow: [xlinkNamespace, 'xlink:show'],
  xlinkTitle: [xlinkNamespace, 'xlink:title'],
  xlinkType: [xlinkNamespace, 'xlink:type'],
  xmlBase: [xmlNamespace, 'xml:base'],
  xmlLang: [xmlNamespace, 'xml:lang'],
  xmlSpace: [xmlNamespace, 'xml:space'],
};

// Enumerated attributes that are given as booleans and rendered as "true" or "false".
const booleanishProps =
  'contentEditable spellCheck draggable autoReverse externalResourcesRequired focusable preserveAlpha';

// Attributes that are present or absent.
const booleanProps =
  'allowFullScreen async autoPlay controls credentialless default defer disabled ' +
  'disablePictureInPicture disableRemotePlayback formNoValidate hidden loop noModule ' +
  'noValidate open playsInline readOnly required reversed scoped seamless itemScope';

const isFunctionOrSymbol = value => typeof value === 'function' || typeof value === 'symbol';

const isEventLikeName = key =>
  key.length > 2 && (key[0] === 'o' || key[0] === 'O') && (key[1] === 'n' || key[1] === 'N');

function setAttributeOrRemove(domElement, name, value, shouldSet) {
  if (shouldSet) {
    if (__DEV__) {
      checkAttributeStringCoercion(value, name);
    }
    domElement.setAttribute(name, value);
  } else {
    domElement.removeAttribute(name);
  }
}

// onClick, onScroll and onScrollEnd need something on the element itself. Returns whether
// the prop was one of them.
function listenForEventProp(domElement, key, value) {
  if (key !== 'onClick' && key !== 'onScroll' && key !== 'onScrollEnd') {
    return false;
  }
  if (value != null) {
    if (__DEV__ && typeof value !== 'function') {
      warnForInvalidEventListener(key, value);
    }
    if (key === 'onClick') {
      trapClickOnNonInteractiveElement(domElement);
    } else {
      if (key === 'onScrollEnd') {
        listenToNonDelegatedEvent('scrollend', domElement);
      }
      // The scrollend polyfill is driven by scroll events.
      if (key === 'onScroll' || enableScrollEndPolyfill) {
        listenToNonDelegatedEvent('scroll', domElement);
      }
    }
  }
  return true;
}

function setInnerHTML(domElement, value, props, prevValue) {
  if (value == null) {
    return;
  }
  if (typeof value !== 'object' || !('__html' in value)) {
    throw new Error(
      '`props.dangerouslySetInnerHTML` must be in the form `{__html: ...}`. ' +
        'Please visit https://react.dev/link/dangerously-set-inner-html ' +
        'for more information.',
    );
  }
  const nextHtml = value.__html;
  if (nextHtml != null) {
    if (props.children != null) {
      throw new Error('Can only set one of `children` or `props.dangerouslySetInnerHTML`.');
    }
    if ((prevValue != null ? prevValue.__html : undefined) !== nextHtml) {
      domElement.innerHTML = nextHtml;
    }
  }
}

// src, href and <object data>: attributes that take a URL, which must not be a javascript: one.
function setURLProp(domElement, tag, key, value) {
  if (key === 'data' && tag !== 'object') {
    setValueForKnownAttribute(domElement, 'data', value);
    return;
  }
  if (key !== 'href' && enableSrcObject && typeof value === 'object' && value !== null) {
    if (tag === 'img' || tag === 'video' || tag === 'audio') {
      try {
        setSrcObject(domElement, tag, value);
        return;
      } catch (x) {
        // Not something an object URL can be made of: rendered as a string below.
      }
    } else if (__DEV__) {
      warnForUnsupportedSrcObject(tag, value);
    }
  }
  // <a href=""> is a link that reloads the page.
  if (value === '' && !(tag === 'a' && key === 'href')) {
    warnForEmptyURL(key);
    domElement.removeAttribute(key);
    return;
  }
  setSanitizedAttribute(domElement, key, value, isFunctionOrSymbol(value));
}

function setSanitizedAttribute(domElement, key, value, omit) {
  if (omit || value == null || typeof value === 'boolean') {
    domElement.removeAttribute(key);
    return;
  }
  if (__DEV__) {
    checkAttributeStringCoercion(value, key);
  }
  domElement.setAttribute(key, sanitizeURL(value));
}

function setActionProp(domElement, tag, key, value, props, prevValue) {
  if (__DEV__) {
    validateFormActionInDevelopment(tag, key, value, props);
  }
  if (typeof value === 'function') {
    // The submit event is handled by React, so this URL is only followed when the form is
    // submitted behind its back.
    domElement.setAttribute(
      key,
      // eslint-disable-next-line no-script-url
      "javascript:throw new Error('" +
        'A React form was unexpectedly submitted. If you called form.submit() manually, ' +
        "consider using form.requestSubmit() instead. If you\\'re trying to use " +
        'event.stopPropagation() in a submit event handler, consider also calling ' +
        'event.preventDefault().' +
        "')",
    );
    return;
  }
  if (typeof prevValue === 'function') {
    // The attributes that the function action took over (and that the server set during
    // SSR) weren't diffed against their props; write them all again.
    const resetProps =
      key !== 'formAction'
        ? ['encType', 'method', 'target']
        : // An input's name is left to the input code: it may be turning into a radio button.
          tag !== 'input'
          ? ['name', 'formEncType', 'formMethod', 'formTarget']
          : ['formEncType', 'formMethod', 'formTarget'];
    resetProps.forEach(name => setProp(domElement, tag, name, props[name], props, null));
  }
  setSanitizedAttribute(domElement, key, value, typeof value === 'symbol');
}

// prop -> how to write it. A setter that made no host mutation (to be tracked) returns false.
const propSetters = new Map();

function defineSetter(names, setter) {
  words(names).forEach(name => propSetters.set(name, setter));
}

defineSetter('children', (domElement, tag, key, value) => {
  const type = typeof value;
  if (type !== 'string' && type !== 'number' && type !== 'bigint') {
    return false;
  }
  const text = '' + value;
  if (__DEV__) {
    validateTextNesting(text, tag, false);
  }
  // In IE11 an empty initial text hides the placeholder of a textarea until it had focus.
  if (tag !== 'body' && (tag !== 'textarea' || value !== '')) {
    setTextContent(domElement, text);
  }
});

defineSetter('className', (domElement, tag, key, value) =>
  setValueForKnownAttribute(domElement, 'class', value),
);
// In lower case because SVG is case sensitive.
defineSetter('tabIndex', (domElement, tag, key, value) =>
  setValueForKnownAttribute(domElement, 'tabindex', value),
);
defineSetter('dir role viewBox width height', (domElement, tag, key, value) =>
  setValueForKnownAttribute(domElement, key, value),
);

defineSetter('style', (domElement, tag, key, value, props, prevValue) => {
  setValueForStyles(domElement, value, prevValue);
  return false;
});

defineSetter('data src href', setURLProp);
defineSetter('action formAction', setActionProp);

defineSetter('onClick onScroll onScrollEnd', (domElement, tag, key, value) => {
  listenForEventProp(domElement, key, value);
  return false;
});

defineSetter('dangerouslySetInnerHTML', (domElement, tag, key, value, props, prevValue) =>
  setInnerHTML(domElement, value, props, prevValue),
);

// Set as properties: removing the multiple attribute doesn't update which options are selected.
defineSetter('multiple muted', (domElement, tag, key, value) => {
  domElement[key] = value && !isFunctionOrSymbol(value);
});

// Props that never reach the DOM here. autoFocus is applied at commit; it is a known prop
// only so that the server renders it.
defineSetter(
  'suppressContentEditableWarning suppressHydrationWarning defaultValue defaultChecked ' +
    'innerHTML ref autoFocus',
  () => {},
);
defineSetter('innerText textContent', () => false);

defineSetter('xlinkHref', (domElement, tag, key, value) => {
  if (value == null || typeof value === 'boolean' || isFunctionOrSymbol(value)) {
    domElement.removeAttribute('xlink:href');
    return;
  }
  if (__DEV__) {
    checkAttributeStringCoercion(value, key);
  }
  domElement.setAttributeNS(xlinkNamespace, 'xlink:href', sanitizeURL(value));
});

defineSetter(booleanishProps + ' value', (domElement, tag, key, value) =>
  setAttributeOrRemove(domElement, key, value, value != null && !isFunctionOrSymbol(value)),
);

function setBooleanProp(domElement, tag, key, value) {
  setAttributeOrRemove(domElement, key, '', value && !isFunctionOrSymbol(value));
}
defineSetter(booleanProps, setBooleanProp);
defineSetter('inert', (domElement, tag, key, value) => {
  warnForEmptyBooleanString(key, value);
  setBooleanProp(domElement, tag, key, value);
});

// Flags that can also carry a value.
defineSetter('capture download', (domElement, tag, key, value) => {
  if (value === true) {
    domElement.setAttribute(key, '');
  } else {
    setAttributeOrRemove(
      domElement,
      key,
      value,
      value !== false && value != null && !isFunctionOrSymbol(value),
    );
  }
});

const isNumeric = value => value != null && !isFunctionOrSymbol(value) && !isNaN(value);

defineSetter('cols rows size span', (domElement, tag, key, value) =>
  setAttributeOrRemove(domElement, key, value, isNumeric(value) && value >= 1),
);
defineSetter('rowSpan start', (domElement, tag, key, value) =>
  setAttributeOrRemove(domElement, key, value, isNumeric(value)),
);

defineSetter('popover', (domElement, tag, key, value) => {
  listenToNonDelegatedEvent('beforetoggle', domElement);
  listenToNonDelegatedEvent('toggle', domElement);
  setValueForAttribute(domElement, 'popover', value);
});

defineSetter(Object.keys(namespacedAttributes).join(' '), (domElement, tag, key, value) => {
  const [namespace, name] = namespacedAttributes[key];
  setValueForNamespacedAttribute(domElement, namespace, name, value);
});

defineSetter('is', (domElement, tag, key, value, props, prevValue) => {
  if (__DEV__ && prevValue != null) {
    console.error('Cannot update the "is" prop after it has been initialized.');
  }
  // createElement was given `is` already; the attribute is written for code that queries it.
  setValueForAttribute(domElement, 'is', value);
});

defineSetter('popoverTarget', (domElement, tag, key, value) => {
  if (__DEV__ && value != null && typeof value === 'object') {
    errorOnce(
      'popoverTargetObject',
      'The `popoverTarget` prop expects the ID of an Element as a string. Received %s instead.',
      value,
    );
  }
  return setOtherProp(domElement, tag, key, value);
});

function setOtherProp(domElement, tag, key, value) {
  if (isEventLikeName(key)) {
    if (
      __DEV__ &&
      registrationNameDependencies.hasOwnProperty(key) &&
      value != null &&
      typeof value !== 'function'
    ) {
      warnForInvalidEventListener(key, value);
    }
    return false;
  }
  setValueForAttribute(domElement, getAttributeAlias(key), value);
}

function setProp(domElement, tag, key, value, props, prevValue) {
  const setter = propSetters.get(key) || setOtherProp;
  if (setter(domElement, tag, key, value, props, prevValue) !== false) {
    trackHostMutation();
  }
}

function setPropOnCustomElement(domElement, tag, key, value, props, prevValue) {
  switch (key) {
    case 'style':
      setValueForStyles(domElement, value, prevValue);
      return;
    case 'dangerouslySetInnerHTML':
      setInnerHTML(domElement, value, props, prevValue);
      break;
    case 'children': {
      const type = typeof value;
      if (type !== 'string' && type !== 'number' && type !== 'bigint') {
        return;
      }
      setTextContent(domElement, '' + value);
      break;
    }
    case 'suppressContentEditableWarning':
    case 'suppressHydrationWarning':
    case 'innerHTML':
    case 'ref':
    case 'innerText':
    case 'textContent':
      return;
    default:
      if (listenForEventProp(domElement, key, value)) {
        return;
      }
      if (registrationNameDependencies.hasOwnProperty(key)) {
        if (__DEV__ && value != null && typeof value !== 'function') {
          warnForInvalidEventListener(key, value);
        }
      } else {
        // Tracks its host mutations itself.
        setValueForPropertyOnCustomComponent(domElement, key, value);
      }
      return;
  }
  trackHostMutation();
}

// Form controls. `held` props are not written by setProp but handed to the control's own
// init and update functions (a select's `multiple` is both). `unreset` props are not reset
// through setProp when they are removed.
const controls = new Map([
  [
    'input',
    {
      held: new Set(words('name type checked defaultChecked value defaultValue')),
      unreset: new Set(['checked', 'value']),
    },
  ],
  ['select', {held: new Set(['value', 'defaultValue', 'multiple']), unreset: new Set(['value'])}],
  [
    'textarea',
    {
      held: new Set(['value', 'defaultValue', 'children']),
      unreset: new Set(['value', 'children']),
    },
  ],
]);

const newHeldProps = () => ({
  name: null,
  type: null,
  value: null,
  defaultValue: null,
  checked: null,
  defaultChecked: null,
  multiple: null,
  children: null,
});

const voidTags = new Set(
  words('img input embed source link area base br col hr keygen meta param track wbr menuitem'),
);

// Content props that the tag can't have, and that are never written to it.
const isInvalidContent = (tag, key) =>
  tag === 'textarea'
    ? key === 'dangerouslySetInnerHTML'
    : (key === 'children' || key === 'dangerouslySetInnerHTML') && voidTags.has(tag);

function throwForInvalidContent(tag) {
  if (tag === 'textarea') {
    throw new Error('`dangerouslySetInnerHTML` does not make sense on <textarea>.');
  }
  throw new Error(
    `${tag} is a void element tag and must neither have \`children\` nor ` +
      'use `dangerouslySetInnerHTML`.',
  );
}

const errorAndLoad = ['error', 'load'];
const invalid = ['invalid'];

// The events that don't bubble (or that React doesn't delegate) are listened to on the
// elements that fire them. A hydrated element listens to fewer of them than a created one.
const eventsOfCreatedTags = new Map([
  ['img', errorAndLoad],
  ['image', errorAndLoad],
  ['embed', errorAndLoad],
  ['source', errorAndLoad],
  ['link', errorAndLoad],
  ['input', invalid],
  ['select', invalid],
  ['textarea', invalid],
  ['dialog', ['beforetoggle', 'toggle', 'cancel', 'close']],
  ['iframe', ['load']],
  ['object', ['load']],
  ['details', ['toggle']],
]);
const eventsOfHydratedTags = new Map(eventsOfCreatedTags)
  .set('embed', ['load'])
  .set('source', ['error'])
  .set('dialog', ['cancel', 'close']);

function listenToEventsOfTag(domElement, tag, eventsOfTags) {
  const events = tag === 'video' || tag === 'audio' ? mediaEventTypes : eventsOfTags.get(tag);
  if (events !== undefined) {
    events.forEach(type => listenToNonDelegatedEvent(type, domElement));
  }
}

export function setInitialProperties(domElement, tag, props) {
  if (__DEV__) {
    validatePropertiesInDevelopment(tag, props);
  }

  if (isCustomElement(tag, props)) {
    for (const key in props) {
      if (props.hasOwnProperty(key) && props[key] !== undefined) {
        setPropOnCustomElement(domElement, tag, key, props[key], props, undefined);
      }
    }
    return;
  }

  const control = controls.get(tag);
  if (__DEV__ && control !== undefined) {
    checkControlledValueProps(tag, props);
  }
  if (tag === 'option') {
    validateOptionProps(domElement, props);
  }
  listenToEventsOfTag(domElement, tag, eventsOfCreatedTags);

  // The browser starts to fetch an image when src or srcSet is set, so these are written
  // after the props that change what is fetched (crossOrigin, sizes).
  const isImg = tag === 'img';
  const held = control !== undefined || isImg ? newHeldProps() : null;
  for (const key in props) {
    if (!props.hasOwnProperty(key)) {
      continue;
    }
    const value = props[key];
    if (value == null) {
      continue;
    }
    if (control !== undefined && control.held.has(key)) {
      held[key] = value;
      if (key !== 'multiple') {
        continue;
      }
    }
    if (isInvalidContent(tag, key)) {
      throwForInvalidContent(tag);
    }
    if (isImg && (key === 'src' || key === 'srcSet')) {
      held[key] = value;
    } else if (tag === 'option' && key === 'selected') {
      domElement.selected = value && !isFunctionOrSymbol(value);
    } else {
      setProp(domElement, tag, key, value, props, null);
    }
  }

  switch (tag) {
    case 'img':
      if (held.srcSet != null) {
        setProp(domElement, tag, 'srcSet', props.srcSet, props, null);
      }
      if (held.src != null) {
        setProp(domElement, tag, 'src', props.src, props, null);
      }
      break;
    case 'input':
      validateInputProps(domElement, props);
      initInput(
        domElement,
        held.value,
        held.defaultValue,
        held.checked,
        held.defaultChecked,
        held.type,
        held.name,
        false,
      );
      break;
    case 'select':
      validateSelectProps(domElement, props);
      initSelect(domElement, held.value, held.defaultValue, held.multiple);
      break;
    case 'textarea':
      validateTextareaProps(domElement, props);
      initTextarea(domElement, held.value, held.defaultValue, held.children);
      break;
  }
}

export type SingletonType = 'html' | 'head' | 'body';

const emptyProps = {};

// A singleton's element outlives its fiber, so what the props put on it is taken back.
export function clearSingletonProperties(domElement, tag, props) {
  for (const key in props) {
    const value = props[key];
    if (props.hasOwnProperty(key) && value != null) {
      setProp(domElement, tag, key, null, emptyProps, value);
    }
  }
}

function warnForControlledSwitch(lastProps, nextProps) {
  const isControlled = props =>
    (props.type === 'checkbox' || props.type === 'radio' ? props.checked : props.value) != null;
  const wasControlled = isControlled(lastProps);
  if (wasControlled !== isControlled(nextProps)) {
    if (wasControlled) {
      errorOnce(
        'controlledToUncontrolled',
        'A component is changing a controlled input to be uncontrolled. ' +
          'This is likely caused by the value changing from a defined to ' +
          'undefined, which should not happen. ' +
          'Decide between using a controlled or uncontrolled input ' +
          'element for the lifetime of the component. More info: https://react.dev/link/controlled-components',
      );
    } else {
      errorOnce(
        'uncontrolledToControlled',
        'A component is changing an uncontrolled input to be controlled. ' +
          'This is likely caused by the value changing from undefined to ' +
          'a defined value, which should not happen. ' +
          'Decide between using a controlled or uncontrolled input ' +
          'element for the lifetime of the component. More info: https://react.dev/link/controlled-components',
      );
    }
  }
}

const ownOrNull = (props, key) =>
  props.hasOwnProperty(key) && props[key] != null ? props[key] : null;

export function updateProperties(domElement, tag, lastProps, nextProps) {
  if (__DEV__) {
    validatePropertiesInDevelopment(tag, nextProps);
  }

  if (isCustomElement(tag, nextProps)) {
    for (const key in lastProps) {
      const lastProp = lastProps[key];
      if (
        lastProps.hasOwnProperty(key) &&
        lastProp !== undefined &&
        !nextProps.hasOwnProperty(key)
      ) {
        setPropOnCustomElement(domElement, tag, key, undefined, nextProps, lastProp);
      }
    }
    for (const key in nextProps) {
      const nextProp = nextProps[key];
      const lastProp = lastProps[key];
      if (
        nextProps.hasOwnProperty(key) &&
        nextProp !== lastProp &&
        (nextProp !== undefined || lastProp !== undefined)
      ) {
        setPropOnCustomElement(domElement, tag, key, nextProp, nextProps, lastProp);
      }
    }
    return;
  }

  const control = controls.get(tag);
  const isOption = tag === 'option';

  for (const key in lastProps) {
    const lastProp = lastProps[key];
    if (lastProps.hasOwnProperty(key) && lastProp != null && !nextProps.hasOwnProperty(key)) {
      if (isOption && key === 'selected') {
        domElement.selected = false;
      } else if (control === undefined || !control.unreset.has(key)) {
        setProp(domElement, tag, key, null, nextProps, lastProp);
      }
    }
  }

  const held = control !== undefined ? newHeldProps() : null;
  for (const key in nextProps) {
    const nextProp = nextProps[key];
    const lastProp = lastProps[key];
    if (!nextProps.hasOwnProperty(key) || (nextProp == null && lastProp == null)) {
      continue;
    }
    const changed = nextProp !== lastProp;
    if (control !== undefined && control.held.has(key)) {
      // A textarea's children only matter when it mounts.
      if (key === 'children') {
        continue;
      }
      if (changed) {
        trackHostMutation();
      }
      held[key] = nextProp;
      if (key !== 'multiple') {
        continue;
      }
    }
    if (isInvalidContent(tag, key)) {
      // Controls check their content on every update, other tags when it changes.
      if (nextProp != null && (changed || control !== undefined)) {
        throwForInvalidContent(tag);
      }
    } else if (!changed) {
      continue;
    } else if (isOption && key === 'selected') {
      trackHostMutation();
      domElement.selected = nextProp && !isFunctionOrSymbol(nextProp);
    } else {
      setProp(domElement, tag, key, nextProp, nextProps, lastProp);
    }
  }

  // The controls are updated after their other props are: otherwise HTML5 validation could
  // refuse the new value, and a select needs its options to be reconciled first.
  switch (tag) {
    case 'input':
      if (__DEV__) {
        warnForControlledSwitch(lastProps, nextProps);
      }
      updateInput(
        domElement,
        held.value,
        held.defaultValue,
        ownOrNull(lastProps, 'defaultValue'),
        held.checked,
        held.defaultChecked,
        held.type,
        held.name,
      );
      break;
    case 'select':
      updateSelect(
        domElement,
        held.value,
        held.defaultValue,
        held.multiple,
        ownOrNull(lastProps, 'multiple'),
      );
      break;
    case 'textarea':
      updateTextarea(domElement, held.value, held.defaultValue);
      break;
  }
}

function getPossibleStandardName(propName) {
  if (__DEV__) {
    const lowerCasedName = propName.toLowerCase();
    if (possibleStandardNames.hasOwnProperty(lowerCasedName)) {
      return possibleStandardNames[lowerCasedName] || null;
    }
  }
  return null;
}

function getPropNameFromAttributeName(attrName) {
  return attrName === 'class' ? 'className' : attrName === 'for' ? 'htmlFor' : attrName;
}

// The element's attributes as props, to show a server rendered element in a hydration diff.
export function getPropsFromElement(domElement) {
  const serverProps = {};
  const attributes = domElement.attributes;
  for (let i = 0; i < attributes.length; i++) {
    const attr = attributes[i];
    serverProps[getPropNameFromAttributeName(attr.name)] =
      attr.name.toLowerCase() === 'style' ? getStylesObjectFromElement(domElement) : attr.value;
  }
  return serverProps;
}

// View transition annotations of the Fizz runtime.
function hasViewTransition(htmlElement) {
  return !!(
    htmlElement.getAttribute('vt-share') ||
    htmlElement.getAttribute('vt-exit') ||
    htmlElement.getAttribute('vt-enter') ||
    htmlElement.getAttribute('vt-update') ||
    (enableViewTransitionParentEnterExit &&
      (htmlElement.getAttribute('vt-parent-enter') || htmlElement.getAttribute('vt-parent-exit')))
  );
}

// Whether the element's view-transition-name style is one the Fizz runtime applied.
function isExpectedViewTransitionName(htmlElement) {
  if (!hasViewTransition(htmlElement)) {
    return false;
  }
  const expectedName = htmlElement.getAttribute('vt-name');
  const actualName = htmlElement.style['view-transition-name'];
  // Without a vt-name the name was generated.
  return expectedName ? expectedName === actualName : actualName.startsWith('_T_');
}

function getStylesObjectFromElement(domElement) {
  const styles = {};
  const style = domElement.style;
  for (let i = 0; i < style.length; i++) {
    const styleName = style[i];
    if (styleName !== 'view-transition-name' || !isExpectedViewTransitionName(domElement)) {
      styles[styleName] = style.getPropertyValue(styleName);
    }
  }
  return styles;
}

// The hydration diffs below are DEV only. They record, in serverDifferences, the server's
// value of each prop that the DOM doesn't have the way the client would render it.

function warnForPropDifference(propName, serverValue, clientValue, serverDifferences) {
  if (
    __DEV__ &&
    serverValue !== clientValue &&
    normalizeMarkupForTextOrAttribute(clientValue) !==
      normalizeMarkupForTextOrAttribute(serverValue)
  ) {
    serverDifferences[propName] = serverValue;
  }
}

function warnForExtraAttributes(domElement, attributeNames, serverDifferences) {
  if (__DEV__) {
    attributeNames.forEach(attributeName => {
      if (attributeName !== 'style') {
        serverDifferences[getPropNameFromAttributeName(attributeName)] =
          domElement.getAttribute(attributeName);
        return;
      }
      if (domElement.getAttribute(attributeName) === '') {
        return;
      }
      const style = domElement.style;
      const isOnlyViewTransitionStyles =
        (style.length === 1 && style[0] === 'view-transition-name') ||
        (style.length === 2 &&
          style[0] === 'view-transition-class' &&
          style[1] === 'view-transition-name');
      if (!isOnlyViewTransitionStyles || !isExpectedViewTransitionName(domElement)) {
        serverDifferences.style = getStylesObjectFromElement(domElement);
      }
    });
  }
}

// Parses the HTML as a child of an element like `parent` and reads it back. The same document
// is used, although that upgrades custom elements, because <noscript> parses differently in
// another one.
function normalizeHTML(parent, html) {
  if (__DEV__) {
    const namespace = parent.namespaceURI;
    const testElement =
      namespace === MATH_NAMESPACE || namespace === SVG_NAMESPACE
        ? parent.ownerDocument.createElementNS(namespace, parent.tagName)
        : parent.ownerDocument.createElement(parent.tagName);
    testElement.innerHTML = html;
    return testElement.innerHTML;
  }
}

function diffHydratedStyles(domElement, value, serverDifferences) {
  if (value != null && typeof value !== 'object') {
    if (__DEV__) {
      console.error(
        'The `style` prop expects a mapping from style properties to values, ' +
          "not a string. For example, style={{marginRight: spacing + 'em'}} when " +
          'using JSX.',
      );
    }
    return;
  }
  // The attribute as the server wrote it is compared first, which also covers styles that
  // this browser doesn't parse.
  const clientValue = createDangerousStringForStyles(value);
  const serverValue = domElement.getAttribute('style');
  if (serverValue === clientValue) {
    return;
  }
  const normalizedClientValue = normalizeMarkupForTextOrAttribute(clientValue);
  const normalizedServerValue = normalizeMarkupForTextOrAttribute(serverValue);
  if (normalizedServerValue === normalizedClientValue) {
    return;
  }
  // A trailing semicolon means the attribute was regenerated from the style object, as
  // happens when a view transition name is applied and removed. The server's format is lost
  // then and the styles pass undiffed.
  if (
    normalizedServerValue[normalizedServerValue.length - 1] === ';' &&
    hasViewTransition(domElement)
  ) {
    return;
  }
  serverDifferences.style = getStylesObjectFromElement(domElement);
}

function matchesString(serverValue, value, name) {
  if (__DEV__) {
    checkAttributeStringCoercion(value, name);
  }
  return serverValue === '' + value;
}

const omitsNonStrings = value =>
  value == null || typeof value === 'boolean' || isFunctionOrSymbol(value);

// The ways a prop's value becomes an attribute: `omits` tells whether the value renders no
// attribute, `matches` whether the attribute's value is what the value renders.
const STRING = {omits: omitsNonStrings, matches: matchesString};
const SANITIZED = {
  omits: omitsNonStrings,
  matches(serverValue, value, name) {
    if (__DEV__) {
      checkAttributeStringCoercion(value, name);
    }
    return serverValue === sanitizeURL('' + value);
  },
};
const BOOLEAN = {
  omits: value => !value || isFunctionOrSymbol(value),
  matches: () => true,
};
const OVERLOADED_BOOLEAN = {
  omits: value => value == null || value === false || isFunctionOrSymbol(value),
  matches: (serverValue, value, name) =>
    value === true ? serverValue === '' : matchesString(serverValue, value, name),
};
const BOOLEANISH = {
  omits: value => value == null || isFunctionOrSymbol(value),
  matches: (serverValue, value, name, attributeName) =>
    matchesString(serverValue, value, attributeName),
};
const NUMERIC = {
  omits: value => omitsNonStrings(value) || isNaN(value),
  matches: matchesString,
};
const POSITIVE_NUMERIC = {
  omits: value => NUMERIC.omits(value) || value < 1,
  matches: matchesString,
};

function hydrateAttribute(
  domElement,
  propKey,
  attributeName,
  value,
  extraAttributes,
  serverDifferences,
  kind,
) {
  extraAttributes.delete(attributeName);
  const serverValue = domElement.getAttribute(attributeName);
  if (
    kind.omits(value)
      ? serverValue === null
      : serverValue !== null && kind.matches(serverValue, value, propKey, attributeName)
  ) {
    return;
  }
  warnForPropDifference(propKey, serverValue, value, serverDifferences);
}

// prop -> [kind, attribute name], for the props whose attribute isn't a plain string under
// the prop's alias.
const hydratedAttributes = new Map([
  ['className', [STRING, 'class']],
  ['tabIndex', [STRING, 'tabindex']],
  ['xHeight', [STRING, 'x-height']],
  ['xlinkHref', [SANITIZED, 'xlink:href']],
  ['rowSpan', [NUMERIC, 'rowspan']],
  ['start', [NUMERIC, 'start']],
  ['inert', [BOOLEAN, 'inert']],
]);
for (const key in namespacedAttributes) {
  hydratedAttributes.set(key, [STRING, namespacedAttributes[key][1]]);
}
words(booleanishProps).forEach(key =>
  hydratedAttributes.set(key, [
    BOOLEANISH,
    // The SVG ones are case sensitive.
    key === 'contentEditable' || key === 'spellCheck' ? key.toLowerCase() : key,
  ]),
);
words(booleanProps).forEach(key => hydratedAttributes.set(key, [BOOLEAN, key.toLowerCase()]));
words('capture download').forEach(key => hydratedAttributes.set(key, [OVERLOADED_BOOLEAN, key]));
words('cols rows size span').forEach(key => hydratedAttributes.set(key, [POSITIVE_NUMERIC, key]));

// The Blob isn't read: its size is compared with the length of the server's data URL.
function hydrateSrcObjectAttribute(domElement, value, extraAttributes, serverDifferences) {
  extraAttributes.delete('src');
  const serverValue = domElement.getAttribute('src');
  if (serverValue != null && value != null) {
    const {size, type} = value;
    if (
      typeof size === 'number' &&
      typeof type === 'string' &&
      serverValue.indexOf('data:' + type + ';base64,') === 0
    ) {
      const prefixLength = 5 + type.length + 8;
      let byteLength = ((serverValue.length - prefixLength) / 4) * 3;
      if (serverValue[serverValue.length - 1] === '=') {
        byteLength--;
      }
      if (serverValue[serverValue.length - 2] === '=') {
        byteLength--;
      }
      if (byteLength === size) {
        return;
      }
    }
  }
  warnForPropDifference('src', serverValue, value, serverDifferences);
}

// What Fizz renders as the action of a form with a function action; keep in sync with it.
const EXPECTED_FORM_ACTION_URL =
  // eslint-disable-next-line no-script-url
  "javascript:throw new Error('React form unexpectedly submitted.')";

const neverHydratedProps = new Set(
  words(
    'suppressContentEditableWarning suppressHydrationWarning defaultValue defaultChecked innerHTML ref',
  ),
);
// Not validated on any tag, though only controls change them.
const controlledProps = new Set(['value', 'checked', 'selected']);
const readOnlyProperties = new Set(
  words(
    'offsetParent offsetTop offsetLeft offsetWidth offsetHeight isContentEditable outerText outerHTML',
  ),
);

// The HTML parser lower cases attribute names; SVG and MathML keep their casing. (In DEV
// the host context is an object that wraps the namespace.)
const parsesAsHTML = (hostContext, tag) =>
  hostContext.context === HostContextNamespaceNone && tag !== 'svg' && tag !== 'math';

function diffHydratedCustomComponentProp(
  domElement,
  tag,
  propKey,
  value,
  hostContext,
  extraAttributes,
  serverDifferences,
) {
  if (readOnlyProperties.has(propKey)) {
    extraAttributes.delete(propKey.toLowerCase());
    console.error('Assignment to read-only property will result in a no-op: `%s`', propKey);
    return;
  }
  // The server renders className as the class attribute.
  const attributeName = propKey === 'className' ? 'class' : propKey;
  extraAttributes.delete(
    parsesAsHTML(hostContext, tag) ? attributeName.toLowerCase() : attributeName,
  );
  warnForPropDifference(
    propKey,
    getValueForAttributeOnCustomComponent(domElement, attributeName, value),
    value,
    serverDifferences,
  );
}

function diffHydratedGenericElementProp(
  domElement,
  tag,
  propKey,
  value,
  hostContext,
  extraAttributes,
  serverDifferences,
) {
  const hydrate = (attributeName, kind) =>
    hydrateAttribute(
      domElement,
      propKey,
      attributeName,
      value,
      extraAttributes,
      serverDifferences,
      kind,
    );

  switch (propKey) {
    case 'multiple':
    case 'muted':
      extraAttributes.delete(propKey);
      warnForPropDifference(propKey, domElement[propKey], value, serverDifferences);
      return;
    case 'autoFocus':
      extraAttributes.delete('autofocus');
      warnForPropDifference(propKey, domElement.autofocus, value, serverDifferences);
      return;
    case 'data':
      if (tag !== 'object') {
        extraAttributes.delete(propKey);
        warnForPropDifference(
          propKey,
          domElement.getAttribute('data'),
          value,
          serverDifferences,
        );
        return;
      }
    // fallthrough
    case 'src':
      if (enableSrcObject && typeof value === 'object' && value !== null) {
        if (tag === 'img' || tag === 'video' || tag === 'audio') {
          try {
            // Throws for an object that isn't a source, which is diffed as a string below.
            URL.revokeObjectURL(URL.createObjectURL(value));
            hydrateSrcObjectAttribute(domElement, value, extraAttributes, serverDifferences);
            return;
          } catch (x) {}
        } else {
          warnForUnsupportedSrcObject(tag, value);
        }
      }
    // fallthrough
    case 'href':
      if (
        value === '' &&
        !(tag === 'a' && propKey === 'href') &&
        !(tag === 'object' && propKey === 'data')
      ) {
        warnForEmptyURL(propKey);
        return;
      }
      hydrate(propKey, SANITIZED);
      return;
    case 'action':
    case 'formAction': {
      const attributeName = propKey.toLowerCase();
      if (typeof value === 'function') {
        // The server renders whatever the function's progressive enhancement asks for into
        // these attributes, so there is nothing to compare them with.
        extraAttributes.delete(attributeName);
        words(
          propKey === 'formAction'
            ? 'name formenctype formmethod formtarget'
            : 'enctype method target',
        ).forEach(name => extraAttributes.delete(name));
      } else if (domElement.getAttribute(propKey) === EXPECTED_FORM_ACTION_URL) {
        extraAttributes.delete(attributeName);
        warnForPropDifference(propKey, 'function', value, serverDifferences);
      } else {
        hydrate(attributeName, SANITIZED);
      }
      return;
    }
    case 'inert':
      warnForEmptyBooleanString(propKey, value);
  }

  const known = hydratedAttributes.get(propKey);
  if (known !== undefined) {
    hydrate(known[1], known[0]);
    return;
  }
  if (isEventLikeName(propKey)) {
    return;
  }
  const attributeName = getAttributeAlias(propKey);
  let isMismatchDueToBadCasing = false;
  if (parsesAsHTML(hostContext, tag)) {
    extraAttributes.delete(attributeName.toLowerCase());
  } else {
    // The HTML parser accepts a badly cased SVG attribute, which the client would render
    // differently. The casing is reported elsewhere, so it isn't reported as a mismatch too.
    const standardName = getPossibleStandardName(propKey);
    if (standardName !== null && standardName !== propKey) {
      isMismatchDueToBadCasing = true;
      extraAttributes.delete(standardName);
    }
    extraAttributes.delete(attributeName);
  }
  const serverValue = getValueForAttribute(domElement, attributeName, value);
  if (!isMismatchDueToBadCasing) {
    warnForPropDifference(propKey, serverValue, value, serverDifferences);
  }
}

// Prepares a server rendered element for use. Returns false when its text content is not
// what the client renders.
export function hydrateProperties(domElement, tag, props, hostContext) {
  if (__DEV__) {
    validatePropertiesInDevelopment(tag, props);
  }

  const isControl = controls.has(tag);
  if (__DEV__ && isControl) {
    checkControlledValueProps(tag, props);
  }
  listenToEventsOfTag(domElement, tag, eventsOfHydratedTags);
  switch (tag) {
    case 'input':
      validateInputProps(domElement, props);
      // Sets the value property so that it diverges from the attribute, as after a mount.
      if (!enableHydrationChangeEvent) {
        initInput(
          domElement,
          props.value,
          props.defaultValue,
          props.checked,
          props.defaultChecked,
          props.type,
          props.name,
          true,
        );
      }
      break;
    case 'option':
      validateOptionProps(domElement, props);
      break;
    case 'select':
      validateSelectProps(domElement, props);
      break;
    case 'textarea':
      validateTextareaProps(domElement, props);
      if (!enableHydrationChangeEvent) {
        initTextarea(domElement, props.value, props.defaultValue, props.children);
      }
      break;
  }

  // Text children are compared with textContent, which also accepts markup the server
  // nested in them: the visible text is what has to match.
  const children = props.children;
  const childrenType = typeof children;
  if (
    (childrenType === 'string' || childrenType === 'number' || childrenType === 'bigint') &&
    domElement.textContent !== '' + children &&
    props.suppressHydrationWarning !== true &&
    !isSameAfterNormalizing(domElement.textContent, children)
  ) {
    return false;
  }

  if (props.popover != null) {
    listenToNonDelegatedEvent('beforetoggle', domElement);
    listenToNonDelegatedEvent('toggle', domElement);
  }
  if (props.onScroll != null) {
    listenToNonDelegatedEvent('scroll', domElement);
  }
  if (props.onScrollEnd != null) {
    listenToNonDelegatedEvent('scrollend', domElement);
    if (enableScrollEndPolyfill) {
      listenToNonDelegatedEvent('scroll', domElement);
    }
  }
  if (props.onClick != null) {
    trapClickOnNonInteractiveElement(domElement);
  }
  return true;
}

const viewTransitionAttributes = new Set(
  words('vt-name vt-update vt-enter vt-exit vt-share vt-parent-enter vt-parent-exit'),
);

// DEV: the props of the server rendered element that differ from the client's, or null.
export function diffHydratedProperties(domElement, tag, props, hostContext) {
  const serverDifferences = {};
  if (__DEV__) {
    // The attributes no prop accounts for, under the names the DOM has them.
    const extraAttributes = new Set();
    const attributes = domElement.attributes;
    for (let i = 0; i < attributes.length; i++) {
      const name = attributes[i].name.toLowerCase();
      // The Fizz runtime adds the view transition annotations.
      if (
        !controlledProps.has(name) &&
        !(enableViewTransition && viewTransitionAttributes.has(name))
      ) {
        extraAttributes.add(attributes[i].name);
      }
    }
    const isCustom = isCustomElement(tag, props);
    for (const propKey in props) {
      if (!props.hasOwnProperty(propKey)) {
        continue;
      }
      const value = props[propKey];
      if (value == null) {
        continue;
      }
      if (registrationNameDependencies.hasOwnProperty(propKey)) {
        if (typeof value !== 'function') {
          warnForInvalidEventListener(propKey, value);
        }
        continue;
      }
      if (
        props.suppressHydrationWarning === true ||
        neverHydratedProps.has(propKey) ||
        (!isCustom && controlledProps.has(propKey))
      ) {
        continue;
      }
      if (propKey === 'children') {
        if (typeof value === 'string' || typeof value === 'number') {
          warnForPropDifference('children', domElement.textContent, value, serverDifferences);
        }
      } else if (propKey === 'dangerouslySetInnerHTML') {
        const serverHTML = domElement.innerHTML;
        const nextHtml = value ? value.__html : undefined;
        if (nextHtml != null) {
          const expectedHTML = normalizeHTML(domElement, nextHtml);
          if (isCustom) {
            warnForPropDifference(propKey, serverHTML, expectedHTML, serverDifferences);
          } else if (serverHTML !== expectedHTML) {
            serverDifferences[propKey] = {__html: serverHTML};
          }
        }
      } else if (propKey === 'style') {
        extraAttributes.delete(propKey);
        diffHydratedStyles(domElement, value, serverDifferences);
      } else {
        (isCustom ? diffHydratedCustomComponentProp : diffHydratedGenericElementProp)(
          domElement,
          tag,
          propKey,
          value,
          hostContext,
          extraAttributes,
          serverDifferences,
        );
      }
    }
    if (extraAttributes.size > 0 && props.suppressHydrationWarning !== true) {
      warnForExtraAttributes(domElement, extraAttributes, serverDifferences);
    }
  }
  return Object.keys(serverDifferences).length === 0 ? null : serverDifferences;
}

export function hydrateText(textNode, text, parentProps) {
  return (
    textNode.nodeValue === text ||
    (parentProps !== null && parentProps.suppressHydrationWarning === true) ||
    isSameAfterNormalizing(textNode.nodeValue, text)
  );
}

// The server's text when it differs from the client's, else null.
export function diffHydratedText(textNode, text) {
  const serverText = textNode.nodeValue;
  if (serverText === text) {
    return null;
  }
  const normalizedClientText = normalizeMarkupForTextOrAttribute(text);
  return normalizeMarkupForTextOrAttribute(serverText) === normalizedClientText
    ? null
    : serverText;
}

export function restoreControlledState(domElement, tag, props) {
  switch (tag) {
    case 'input':
      restoreControlledInputState(domElement, props);
      return;
    case 'textarea':
      restoreControlledTextareaState(domElement, props);
      return;
    case 'select':
      restoreControlledSelectState(domElement, props);
      return;
  }
}
