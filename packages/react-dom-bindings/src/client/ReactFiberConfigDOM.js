// @flow
import type {Fiber, FiberRoot} from 'react-reconciler/src/ReactInternalTypes';
import type {
  BoundingRect,
  IntersectionObserverOptions,
  ObserveVisibleRectsCallback,
} from 'react-reconciler/src/ReactTestSelectors';
import type {ReactContext, ReactScopeInstance} from 'shared/ReactTypes';
import type {AncestorInfoDev} from './validateDOMNesting';
import type {FormStatus} from 'react-dom-bindings/src/shared/ReactDOMFormActions';
import type {TransitionTypes} from 'react/src/ReactTransitionType';
import type {SingletonType} from './ReactDOMComponent';

import {NotPending} from '../shared/ReactDOMFormActions';
import {setSrcObject} from './ReactDOMSrcObject';
import {getCurrentRootHostContainer} from 'react-reconciler/src/ReactFiberHostContext';
import {runWithFiberInDEV} from 'react-reconciler/src/ReactCurrentFiber';
import hasOwnProperty from 'shared/hasOwnProperty';
import {checkAttributeStringCoercion} from 'shared/CheckStringCoercion';
import {REACT_CONTEXT_TYPE} from 'shared/ReactSymbols';
// Loaded before any module that reaches ReactFiberLane: the event priorities and the
// lanes import each other, and the priorities have to be evaluated second.
export {
  setCurrentUpdatePriority,
  getCurrentUpdatePriority,
  resolveUpdatePriority,
} from './ReactDOMUpdatePriority';
import {
  precacheFiberNode,
  updateFiberProps,
  getFiberCurrentPropsFromNode,
  getInstanceFromNode,
  getClosestInstanceFromNode,
  getFiberFromScopeInstance,
  getInstanceFromNode as getInstanceFromNodeDOMTree,
  isContainerMarkedAsRoot,
  detachDeletedInstance,
  getResourcesFromRoot,
  isMarkedHoistable,
  markNodeAsHoistable,
  markNodeAsPendingLoad,
  clearPendingLoadOnNode,
  isNodePendingLoad,
  isOwnedInstance,
} from './ReactDOMComponentTree';
import {
  traverseFragmentInstancesAndTextInstances,
  getFragmentParentInstanceOrContainerFiber,
  getInstanceFromHostFiber,
  isFiberFollowing,
  isFiberPreceding,
  getFragmentInstanceOrTextInstanceSiblings,
  traverseFragmentInstancesAndTextInstancesDeeply,
  fiberIsPortaledIntoHost,
  getFragmentPortalContainerInfo,
  getFragmentRootContainerInfo,
  isFiberContainedByFragment,
  isFragmentContainedByFiber,
} from 'react-reconciler/src/ReactFiberTreeReflection';
import {compareDocumentPositionForEmptyFragment} from 'shared/ReactDOMFragmentRefShared';
import {hasRole} from './DOMAccessibilityRoles';
import {
  setInitialProperties,
  updateProperties,
  clearSingletonProperties,
  hydrateProperties,
  hydrateText,
  diffHydratedProperties,
  getPropsFromElement,
  diffHydratedText,
  trapClickOnNonInteractiveElement,
  clearClickListener,
} from './ReactDOMComponent';
import {hydrateInput} from './ReactDOMInput';
import {hydrateTextarea} from './ReactDOMTextarea';
import {hydrateSelect} from './ReactDOMSelect';
import {getSelectionInformation, restoreSelection} from './ReactInputSelection';
import setTextContent from './setTextContent';
import {
  validateDOMNesting,
  validateTextNesting,
  updatedAncestorInfoDev,
} from './validateDOMNesting';
import {
  isEnabled as ReactBrowserEventEmitterIsEnabled,
  setEnabled as ReactBrowserEventEmitterSetEnabled,
} from '../events/ReactDOMEventListener';
import {SVG_NAMESPACE, MATH_NAMESPACE} from './DOMNamespaces';
import {
  ELEMENT_NODE,
  TEXT_NODE,
  COMMENT_NODE,
  DOCUMENT_NODE,
  DOCUMENT_TYPE_NODE,
  DOCUMENT_FRAGMENT_NODE,
} from './HTMLNodeType';
import {
  flushEventReplaying,
  retryIfBlockedOn,
} from '../events/ReactDOMEventReplaying';
import {
  enableCreateEventHandleAPI,
  enableScopeAPI,
  enableMoveBefore,
  disableCommentsAsDOMContainers,
  enableSuspenseyImages,
  enableSrcObject,
  enableViewTransition,
  enableHydrationChangeEvent,
  enableProfilerTimer,
} from 'shared/ReactFeatureFlags';
import {
  HostComponent,
  HostHoistable,
  HostText,
  HostSingleton,
} from 'react-reconciler/src/ReactWorkTags';
import {listenToAllSupportedEvents} from '../events/DOMPluginEventSystem';
import {validateLinkPropsForStyleResource} from '../shared/ReactDOMResourceValidation';
import escapeSelectorAttributeValueInsideDoubleQuotes from './escapeSelectorAttributeValueInsideDoubleQuotes';
import {flushSyncWork as flushSyncWorkOnAllRoots} from 'react-reconciler/src/ReactFiberWorkLoop';
import {requestFormReset as requestFormResetOnFiber} from 'react-reconciler/src/ReactFiberHooks';
import ReactDOMSharedInternals from 'shared/ReactDOMSharedInternals';
export {default as rendererVersion} from 'shared/ReactVersion';
import noop from 'shared/noop';
import estimateBandwidth from './estimateBandwidth';

export type Type = string;
export type Props = {[key: string]: any};
type RawProps = {[key: string]: mixed};
export type EventTargetChildElement = {
  type: string,
  props: null | {style?: {[key: string]: any}},
};
export type Container = (Element | Document | DocumentFragment) & {
  _reactRootContainer?: FiberRoot,
};
export type Instance = Element;
export type TextInstance = Text;
// The start comments of dehydrated boundaries.
export type ActivityInstance = Comment;
export type SuspenseInstance = Comment & {_reactRetry?: () => void};
type FormStateMarkerInstance = Comment;
export type HydratableInstance =
  | Instance
  | TextInstance
  | ActivityInstance
  | SuspenseInstance
  | FormStateMarkerInstance;
export type PublicInstance = Element | Text;
type HostContextNamespace = 0 | 1 | 2;
export type HostContextDev = {
  context: HostContextNamespace,
  ancestorInfo: AncestorInfoDev,
};
export type HostContext = HostContextDev | HostContextNamespace;
export type UpdatePayload = Array<mixed>;
export type ChildSet = void;
export type TimeoutHandle = TimeoutID;
export type NoTimeout = -1;
export type RendererInspectionConfig = $ReadOnly<{}>;
export type TransitionStatus = FormStatus;
export type ViewTransitionInstance = {
  name: string,
  group: mixin$Animatable,
  imagePair: mixin$Animatable,
  old: mixin$Animatable,
  new: mixin$Animatable,
};
export type InstanceMeasurement = {
  rect: ClientRect | DOMRect,
  abs: boolean, // positioned absolute or fixed
  clip: boolean, // may clip its children
  view: boolean, // overlaps the viewport
};
export type RunningViewTransition = {
  skipTransition(): void,
  finished: Promise<void>,
};
// An AnimationTimeline, or an object that drives the animations it is given.
export type GestureTimeline =
  | AnimationTimeline
  | {
      currentTime: number,
      animate(animation: Animation): void | (() => void),
    };
export type FragmentInstanceType = FragmentInstance;
type HoistableTagType = 'link' | 'meta' | 'title';
// instance is the element once it exists; count the fibers that hold the
// resource; state is set for a stylesheet only.
export type Resource = {
  type: 'stylesheet' | 'style' | 'script' | 'void',
  instance: null | Instance,
  count: number,
  state: null | {loading: number, preload: null | HTMLLinkElement},
};
// Both maps are keyed as getStyleKey and getScriptKey make the keys.
export type RootResources = {
  hoistableStyles: Map<string, Resource>,
  hoistableScripts: Map<string, Resource>,
};
export type HoistableRoot = Document | ShadowRoot;
// What a commit waits for before it is shown.
export type SuspendedState = {
  stylesheets: null | Map<Resource, HoistableRoot>, // still to insert
  count: number, // stylesheets loading and running view transitions
  imgCount: number, // images decoding
  imgBytes: number, // estimated download of the incomplete images
  suspenseyImages: Array<HTMLImageElement>,
  waitingForImages: boolean, // false once the image timeout has passed
  waitingForViewTransition: boolean,
  unsuspend: null | (() => void),
};
export type FormInstance = HTMLFormElement;

export {detachDeletedInstance};
export * from 'react-reconciler/src/ReactFiberConfigWithNoPersistence';
export {getClosestInstanceFromNode as getInstanceFromNode};

export const rendererPackageName = 'react-dom';
export const extraDevToolsConfig = null;

// Comment data of the markers the server writes around boundaries and form state.
const ACTIVITY_START_DATA = '&';
const ACTIVITY_END_DATA = '/&';
const SUSPENSE_START_DATA = '$';
const SUSPENSE_END_DATA = '/$';
const SUSPENSE_PENDING_START_DATA = '$?';
const SUSPENSE_QUEUED_START_DATA = '$~';
const SUSPENSE_FALLBACK_START_DATA = '$!';
const PREAMBLE_CONTRIBUTION_HTML = 'html';
const PREAMBLE_CONTRIBUTION_BODY = 'body';
const PREAMBLE_CONTRIBUTION_HEAD = 'head';
const FORM_STATE_IS_MATCHING = 'F!';
const FORM_STATE_IS_NOT_MATCHING = 'F';

export const HostContextNamespaceNone: HostContextNamespace = 0;
const HostContextNamespaceSvg: HostContextNamespace = 1;
const HostContextNamespaceMath: HostContextNamespace = 2;

let eventsEnabled = null;
let selectionInformation = null;

function getOwnerDocumentFromRootContainer(rootContainerElement) {
  return rootContainerElement.nodeType === DOCUMENT_NODE
    ? rootContainerElement
    : rootContainerElement.ownerDocument;
}

function namespaceOfURI(namespaceURI) {
  return namespaceURI === SVG_NAMESPACE
    ? HostContextNamespaceSvg
    : namespaceURI === MATH_NAMESPACE
      ? HostContextNamespaceMath
      : HostContextNamespaceNone;
}

function childNamespace(parentNamespace, type) {
  if (parentNamespace === HostContextNamespaceNone) {
    return type === 'svg'
      ? HostContextNamespaceSvg
      : type === 'math'
        ? HostContextNamespaceMath
        : HostContextNamespaceNone;
  }
  return parentNamespace === HostContextNamespaceSvg && type === 'foreignObject'
    ? HostContextNamespaceNone
    : parentNamespace;
}

// A host context is the namespace; in DEV it is {context: namespace, ancestorInfo}.
export function getRootHostContext(rootContainerInstance: Container): HostContext {
  let type;
  let context;
  const nodeType = rootContainerInstance.nodeType;
  if (nodeType === DOCUMENT_NODE || nodeType === DOCUMENT_FRAGMENT_NODE) {
    type = nodeType === DOCUMENT_NODE ? '#document' : '#fragment';
    const root = rootContainerInstance.documentElement;
    context = root
      ? namespaceOfURI(root.namespaceURI)
      : HostContextNamespaceNone;
  } else {
    const container =
      !disableCommentsAsDOMContainers && nodeType === COMMENT_NODE
        ? rootContainerInstance.parentNode
        : rootContainerInstance;
    type = container.tagName;
    context = childNamespace(namespaceOfURI(container.namespaceURI), type);
  }
  if (__DEV__) {
    return {
      context,
      ancestorInfo: updatedAncestorInfoDev(null, type.toLowerCase()),
    };
  }
  return context;
}

export function getChildHostContext(
  parentHostContext: HostContext,
  type: string,
): HostContext {
  if (__DEV__) {
    return {
      context: childNamespace(parentHostContext.context, type),
      ancestorInfo: updatedAncestorInfoDev(parentHostContext.ancestorInfo, type),
    };
  }
  return childNamespace(parentHostContext, type);
}

export function getPublicInstance(instance: Instance): Instance {
  return instance;
}

export function prepareForCommit(containerInfo: Container): Object | null {
  eventsEnabled = ReactBrowserEventEmitterIsEnabled();
  selectionInformation = getSelectionInformation(containerInfo);
  let activeInstance = null;
  if (enableCreateEventHandleAPI) {
    const focusedElem = selectionInformation.focusedElem;
    if (focusedElem !== null) {
      activeInstance = getClosestInstanceFromNode(focusedElem);
    }
  }
  ReactBrowserEventEmitterSetEnabled(false);
  return activeInstance;
}

export function beforeActiveInstanceBlur(internalInstanceHandle: Object): void {
  if (enableCreateEventHandleAPI) {
    ReactBrowserEventEmitterSetEnabled(true);
    dispatchBeforeDetachedBlur(
      selectionInformation.focusedElem,
      internalInstanceHandle,
    );
    ReactBrowserEventEmitterSetEnabled(false);
  }
}

export function afterActiveInstanceBlur(): void {
  if (enableCreateEventHandleAPI) {
    ReactBrowserEventEmitterSetEnabled(true);
    dispatchAfterDetachedBlur(selectionInformation.focusedElem);
    ReactBrowserEventEmitterSetEnabled(false);
  }
}

export function resetAfterCommit(containerInfo: Container): void {
  restoreSelection(selectionInformation, containerInfo);
  ReactBrowserEventEmitterSetEnabled(eventsEnabled);
  eventsEnabled = null;
  selectionInformation = null;
}

export function createHoistableInstance(
  type: string,
  props: Props,
  rootContainerInstance: Container,
  internalInstanceHandle: Object,
): Instance {
  const domElement =
    getOwnerDocumentFromRootContainer(rootContainerInstance).createElement(type);
  precacheFiberNode(internalInstanceHandle, domElement);
  updateFiberProps(domElement, props);
  setInitialProperties(domElement, type, props);
  markNodeAsHoistable(domElement);
  return domElement;
}

let didWarnScriptTags = false;
const executableScriptType =
  /^(?:module|importmap|speculationrules|(?:application|text)\/(?:x-)?(?:ecma|java)script|text\/(?:javascript1\.[0-5]|jscript|livescript))$/;

// A script whose type is no script language is data, which React may render.
function isScriptDataBlock(props) {
  const scriptType = props.type;
  return (
    typeof scriptType === 'string' &&
    scriptType !== '' &&
    !executableScriptType.test(scriptType.toLowerCase())
  );
}

const warnedUnknownTags = {dialog: true, webview: true};

export function createInstance(
  type: string,
  props: Props,
  rootContainerInstance: Container,
  hostContext: HostContext,
  internalInstanceHandle: Object,
): Instance {
  let namespace = hostContext;
  if (__DEV__) {
    validateDOMNesting(type, hostContext.ancestorInfo);
    namespace = hostContext.context;
  }
  const ownerDocument = getOwnerDocumentFromRootContainer(
    rootContainerInstance,
  );
  let domElement;
  if (
    namespace === HostContextNamespaceSvg ||
    (namespace === HostContextNamespaceNone && type === 'svg')
  ) {
    domElement = ownerDocument.createElementNS(SVG_NAMESPACE, type);
  } else if (namespace === HostContextNamespaceMath || type === 'math') {
    domElement = ownerDocument.createElementNS(MATH_NAMESPACE, type);
  } else if (type === 'script') {
    if (__DEV__) {
      if (!didWarnScriptTags && !isScriptDataBlock(props)) {
        didWarnScriptTags = true;
        console.error(
          'Encountered a script tag while rendering React component. ' +
            'Scripts inside React components are never executed when rendering ' +
            'on the client. Consider using template tag instead ' +
            '(https://developer.mozilla.org/en-US/docs/Web/HTML/Element/template).',
        );
      }
    }
    // A script that the HTML parser created never executes when it is inserted.
    const div = ownerDocument.createElement('div');
    div.innerHTML = '<script><' + '/script>';
    domElement = div.removeChild(div.firstChild);
  } else {
    domElement =
      typeof props.is === 'string'
        ? ownerDocument.createElement(type, {is: props.is})
        : ownerDocument.createElement(type);
    if (type === 'select') {
      // Set before the options are appended, so that the first option of a
      // multiple or sized select is not selected by default.
      if (props.multiple) {
        domElement.multiple = true;
      } else if (props.size) {
        domElement.size = props.size;
      }
    } else if (__DEV__ && type.indexOf('-') === -1) {
      if (type !== type.toLowerCase()) {
        console.error(
          '<%s /> is using incorrect casing. ' +
            'Use PascalCase for React components, ' +
            'or lowercase for HTML elements.',
          type,
        );
      }
      if (
        Object.prototype.toString.call(domElement) ===
          '[object HTMLUnknownElement]' &&
        !hasOwnProperty.call(warnedUnknownTags, type)
      ) {
        warnedUnknownTags[type] = true;
        console.error(
          'The tag <%s> is unrecognized in this browser. ' +
            'If you meant to render a React component, start its name with ' +
            'an uppercase letter.',
          type,
        );
      }
    }
  }
  precacheFiberNode(internalInstanceHandle, domElement);
  updateFiberProps(domElement, props);
  return domElement;
}

let didWarnForClone = false;

export function cloneMutableInstance(
  instance: Instance,
  keepChildren: boolean,
): Instance {
  if (__DEV__) {
    const tagName = instance.tagName;
    if ((tagName === 'VIDEO' || tagName === 'IFRAME') && !didWarnForClone) {
      didWarnForClone = true;
      console.warn(
        'startGestureTransition() required cloning a <%s> element since it exists in ' +
          'both states of the gesture. This can be problematic since it will load it twice ' +
          'Try removing or hiding it with <Activity mode="offscreen"> in the optimistic state.',
        tagName.toLowerCase(),
      );
    }
  }
  return instance.cloneNode(keepChildren);
}

export function appendInitialChild(
  parentInstance: Instance,
  child: Instance | TextInstance,
): void {
  parentInstance.appendChild(child);
}

const isFormControl = type =>
  type === 'input' || type === 'select' || type === 'textarea';

// True asks for commitMount.
export function finalizeInitialChildren(
  domElement: Instance,
  type: string,
  props: Props,
  hostContext: HostContext,
): boolean {
  setInitialProperties(domElement, type, props);
  return type === 'img' || ((type === 'button' || isFormControl(type)) && !!props.autoFocus);
}

// True asks for commitHydratedInstance.
export function finalizeHydratedChildren(
  domElement: Instance,
  type: string,
  props: Props,
  hostContext: HostContext,
): boolean {
  return enableHydrationChangeEvent && (type === 'img' || isFormControl(type));
}

export function shouldSetTextContent(type: string, props: Props): boolean {
  const children = props.children;
  const html = props.dangerouslySetInnerHTML;
  return (
    type === 'textarea' ||
    type === 'noscript' ||
    typeof children === 'string' ||
    typeof children === 'number' ||
    typeof children === 'bigint' ||
    (typeof html === 'object' && html !== null && html.__html != null)
  );
}

export function createTextInstance(
  text: string,
  rootContainerInstance: Container,
  hostContext: HostContext,
  internalInstanceHandle: Object,
): TextInstance {
  if (__DEV__) {
    const ancestorInfo = hostContext.ancestorInfo;
    if (ancestorInfo.current != null) {
      validateTextNesting(
        text,
        ancestorInfo.current.tag,
        ancestorInfo.implicitRootScope,
      );
    }
  }
  const textNode =
    getOwnerDocumentFromRootContainer(rootContainerInstance).createTextNode(text);
  precacheFiberNode(internalInstanceHandle, textNode);
  return textNode;
}

export function cloneMutableTextInstance(
  textInstance: TextInstance,
): TextInstance {
  return textInstance.cloneNode(false);
}

let currentPopstateTransitionEvent = null;

// True for the first update inside each popstate event: it is rendered
// synchronously so that the browser can restore scroll and form state.
export function shouldAttemptEagerTransition(): boolean {
  const event = window.event;
  if (event && event.type === 'popstate') {
    if (event === currentPopstateTransitionEvent) {
      return false;
    }
    currentPopstateTransitionEvent = event;
    return true;
  }
  currentPopstateTransitionEvent = null;
  return false;
}

// The event during which the Scheduler runs its tasks (a message event) is no user event.
let schedulerEvent = undefined;
export function trackSchedulerEvent(): void {
  schedulerEvent = window.event;
}

export function resolveEventType(): null | string {
  const event = window.event;
  return event && event !== schedulerEvent ? event.type : null;
}

export function resolveEventTimeStamp(): number {
  const event = window.event;
  return event && event !== schedulerEvent ? event.timeStamp : -1.1;
}

export const isPrimaryRenderer = true;
export const warnsIfNotActing = true;
export const scheduleTimeout: any =
  typeof setTimeout === 'function' ? setTimeout : undefined;
export const cancelTimeout: any =
  typeof clearTimeout === 'function' ? clearTimeout : undefined;
export const noTimeout: -1 = -1;
const localPromise = typeof Promise === 'function' ? Promise : undefined;
const localRequestAnimationFrame =
  typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame
    : scheduleTimeout;

export function preparePortalMount(portalInstance: Instance): void {
  listenToAllSupportedEvents(portalInstance);
}

export function prepareScopeUpdate(
  scopeInstance: ReactScopeInstance,
  internalInstanceHandle: Object,
): void {
  if (enableScopeAPI) {
    precacheFiberNode(internalInstanceHandle, scopeInstance);
  }
}

export function getInstanceFromScope(
  scopeInstance: ReactScopeInstance,
): null | Object {
  return enableScopeAPI ? getFiberFromScopeInstance(scopeInstance) : null;
}

export const supportsMicrotasks = true;
export const scheduleMicrotask: any =
  typeof queueMicrotask === 'function'
    ? queueMicrotask
    : localPromise !== undefined
      ? callback =>
          localPromise.resolve(null).then(callback).catch(handleErrorInNextTick)
      : scheduleTimeout;

function handleErrorInNextTick(error) {
  setTimeout(() => {
    throw error;
  });
}

export const supportsMutation = true;

export function commitMount(
  domElement: Instance,
  type: string,
  newProps: Props,
  internalInstanceHandle: Object,
): void {
  if (type !== 'img') {
    // button, input, select and textarea, when finalizeInitialChildren asked for it.
    if ((type === 'button' || isFormControl(type)) && newProps.autoFocus) {
      domElement.focus();
    }
    return;
  }
  // Assigning src or srcset again makes the browser fire a load event that
  // was missed while the image was not in the document yet.
  const src = newProps.src;
  if (src) {
    if (enableSrcObject && typeof src === 'object') {
      try {
        setSrcObject(domElement, type, src);
        return;
      } catch (x) {
        // Not a Blob or media source: falls through to the string form.
      }
    }
    domElement.src = src;
  } else if (newProps.srcSet) {
    domElement.srcset = newProps.srcSet;
  }
}

export function commitHydratedInstance(
  domElement: Instance,
  type: string,
  props: Props,
  internalInstanceHandle: Object,
): void {
  if (!enableHydrationChangeEvent) {
    return;
  }
  if (type === 'input') {
    hydrateInput(
      domElement,
      props.value,
      props.defaultValue,
      props.checked,
      props.defaultChecked,
    );
  } else if (type === 'select') {
    hydrateSelect(domElement, props.value, props.defaultValue, props.multiple);
  } else if (type === 'textarea') {
    hydrateTextarea(domElement, props.value, props.defaultValue);
  }
}

export function commitUpdate(
  domElement: Instance,
  type: string,
  oldProps: Props,
  newProps: Props,
  internalInstanceHandle: Object,
): void {
  updateProperties(domElement, type, oldProps, newProps);
  updateFiberProps(domElement, newProps);
}

export function resetTextContent(domElement: Instance): void {
  setTextContent(domElement, '');
}

export function commitTextUpdate(
  textInstance: TextInstance,
  oldText: string,
  newText: string,
): void {
  textInstance.nodeValue = newText;
}

// moveBefore keeps the state (focus, iframes, animations) of a node that is already in the document.
const supportsMoveBefore =
  enableMoveBefore &&
  typeof window !== 'undefined' &&
  typeof window.Element.prototype.moveBefore === 'function';

export function appendChild(
  parentInstance: Instance,
  child: Instance | TextInstance,
): void {
  if (supportsMoveBefore && child.parentNode !== null) {
    parentInstance.moveBefore(child, null);
  } else {
    parentInstance.appendChild(child);
  }
}

export function insertBefore(
  parentInstance: Instance,
  child: Instance | TextInstance,
  beforeChild: Instance | TextInstance | SuspenseInstance | ActivityInstance,
): void {
  if (supportsMoveBefore && child.parentNode !== null) {
    parentInstance.moveBefore(child, beforeChild);
  } else {
    parentInstance.insertBefore(child, beforeChild);
  }
}

const isCommentContainer = container =>
  !disableCommentsAsDOMContainers && container.nodeType === COMMENT_NODE;

// The DOM parent of a root's children: body for a document or <html> container,
// the parent of a comment container, else the container.
function getContainerParent(container) {
  return container.nodeType === DOCUMENT_NODE
    ? container.body
    : isCommentContainer(container)
      ? container.parentNode
      : container.nodeName === 'HTML'
        ? container.ownerDocument.body
        : container;
}

function warnForReactChildrenConflict(container) {
  if (__DEV__) {
    if (container.__reactWarnedAboutChildrenConflict) {
      return;
    }
    const props = getFiberCurrentPropsFromNode(container);
    const fiber = props !== null ? getInstanceFromNode(container) : null;
    if (fiber === null) {
      return;
    }
    const conflict =
      typeof props.children === 'string' || typeof props.children === 'number'
        ? '"children" text content'
        : props.dangerouslySetInnerHTML != null
          ? '"dangerouslySetInnerHTML"'
          : null;
    if (conflict !== null) {
      container.__reactWarnedAboutChildrenConflict = true;
      runWithFiberInDEV(fiber, () => {
        console.error(
          'Cannot use a ref on a React element as a container to `createRoot` or `createPortal` ' +
            'if that element also sets ' +
            conflict +
            ' using React. It should be a leaf with no children. ' +
            "Otherwise it's ambiguous which children should be used.",
        );
      });
    }
  }
}

export function appendChildToContainer(
  container: Container,
  child: Instance | TextInstance,
): void {
  if (__DEV__) {
    warnForReactChildrenConflict(container);
  }
  if (isCommentContainer(container)) {
    insertBefore(container.parentNode, child, container);
    return;
  }
  const parentNode = getContainerParent(container);
  appendChild(parentNode, child);
  // A portal container that is no React root and has no click handler gets a
  // noop one: Safari only bubbles clicks from elements it takes for clickable.
  if (container._reactRootContainer == null && parentNode.onclick === null) {
    trapClickOnNonInteractiveElement(parentNode);
  }
}

export function insertInContainerBefore(
  container: Container,
  child: Instance | TextInstance,
  beforeChild: Instance | TextInstance | SuspenseInstance | ActivityInstance,
): void {
  if (__DEV__) {
    warnForReactChildrenConflict(container);
  }
  insertBefore(getContainerParent(container), child, beforeChild);
}

export function isSingletonScope(type: string): boolean {
  return type === 'head';
}

function createEvent(type, bubbles) {
  const event = document.createEvent('Event');
  event.initEvent(type, bubbles, false);
  return event;
}

function dispatchBeforeDetachedBlur(target, internalInstanceHandle) {
  if (enableCreateEventHandleAPI) {
    const event = createEvent('beforeblur', true);
    // Read by the event system to drop listeners inside the detached subtree.
    event._detachedInterceptFiber = internalInstanceHandle;
    target.dispatchEvent(event);
  }
}

function dispatchAfterDetachedBlur(target) {
  if (enableCreateEventHandleAPI) {
    const event = createEvent('afterblur', false);
    // The target is detached by now, so the event goes to the document.
    event.relatedTarget = target;
    document.dispatchEvent(event);
  }
}

export function removeChild(
  parentInstance: Instance,
  child: Instance | TextInstance | SuspenseInstance | ActivityInstance,
): void {
  parentInstance.removeChild(child);
}

export function removeChildFromContainer(
  container: Container,
  child: Instance | TextInstance | SuspenseInstance | ActivityInstance,
): void {
  getContainerParent(container).removeChild(child);
}

const isBoundaryStartData = data =>
  data === SUSPENSE_START_DATA ||
  data === SUSPENSE_PENDING_START_DATA ||
  data === SUSPENSE_QUEUED_START_DATA ||
  data === SUSPENSE_FALLBACK_START_DATA ||
  data === ACTIVITY_START_DATA;

const isBoundaryEndData = data =>
  data === SUSPENSE_END_DATA || data === ACTIVITY_END_DATA;

// Calls visit(node) for the boundary's start comment and every sibling up to its
// end comment, then onEnd(endComment), which is skipped when the end is missing.
// visit may remove the node it is given.
function forEachNodeOfBoundary(boundary, visit, onEnd, onMarker) {
  let node = boundary;
  let depth = 0;
  do {
    const nextNode = node.nextSibling;
    visit(node);
    if (nextNode && nextNode.nodeType === COMMENT_NODE) {
      const data = nextNode.data;
      if (isBoundaryEndData(data)) {
        if (depth === 0) {
          onEnd(nextNode);
          return;
        }
        depth--;
      } else if (isBoundaryStartData(data)) {
        depth++;
      } else if (onMarker) {
        onMarker(data);
      }
    }
    node = nextNode;
  } while (node);
}

function clearHydrationBoundary(parentInstance, hydrationInstance) {
  const ownerDocument = parentInstance.ownerDocument;
  forEachNodeOfBoundary(
    hydrationInstance,
    node => parentInstance.removeChild(node),
    endNode => parentInstance.removeChild(endNode),
    data => {
      // The boundary wrote attributes and children into the document's singletons.
      if (data === PREAMBLE_CONTRIBUTION_HTML) {
        clearSingletonPreambleContribution(ownerDocument.documentElement);
      } else if (data === PREAMBLE_CONTRIBUTION_HEAD) {
        clearSingletonPreambleContribution(ownerDocument.head);
        clearHead(ownerDocument.head);
      } else if (data === PREAMBLE_CONTRIBUTION_BODY) {
        clearSingletonPreambleContribution(ownerDocument.body);
      }
    },
  );
  // Events that waited for this boundary to hydrate are replayed.
  retryIfBlockedOn(hydrationInstance);
}

export function clearActivityBoundary(
  parentInstance: Instance,
  activityInstance: ActivityInstance,
): void {
  clearHydrationBoundary(parentInstance, activityInstance);
}

export function clearSuspenseBoundary(
  parentInstance: Instance,
  suspenseInstance: SuspenseInstance,
): void {
  clearHydrationBoundary(parentInstance, suspenseInstance);
}

function clearHydrationBoundaryFromContainer(container, hydrationInstance) {
  clearHydrationBoundary(getContainerParent(container), hydrationInstance);
  retryIfBlockedOn(container);
}

export function clearActivityBoundaryFromContainer(
  container: Container,
  activityInstance: ActivityInstance,
): void {
  clearHydrationBoundaryFromContainer(container, activityInstance);
}

export function clearSuspenseBoundaryFromContainer(
  container: Container,
  suspenseInstance: SuspenseInstance,
): void {
  clearHydrationBoundaryFromContainer(container, suspenseInstance);
}

// The server-rendered content of a boundary has no fibers, so what it showed
// is kept on the nodes themselves (_stashedDisplay, _stashedText).
function hideOrUnhideDehydratedBoundary(boundary, isHidden) {
  forEachNodeOfBoundary(
    boundary,
    node => {
      if (node.nodeType === ELEMENT_NODE) {
        if (isHidden) {
          node._stashedDisplay = node.style.display;
          node.style.display = 'none';
        } else {
          node.style.display = node._stashedDisplay || '';
          if (node.getAttribute('style') === '') {
            node.removeAttribute('style');
          }
        }
      } else if (node.nodeType === TEXT_NODE) {
        if (isHidden) {
          node._stashedText = node.nodeValue;
          node.nodeValue = '';
        } else {
          node.nodeValue = node._stashedText || '';
        }
      }
    },
    noop,
  );
}

export function hideDehydratedBoundary(
  suspenseInstance: SuspenseInstance,
): void {
  hideOrUnhideDehydratedBoundary(suspenseInstance, true);
}

export function hideInstance(instance: Instance): void {
  const style = instance.style;
  if (typeof style.setProperty === 'function') {
    style.setProperty('display', 'none', 'important');
  } else {
    style.display = 'none';
  }
}

export function hideTextInstance(textInstance: TextInstance): void {
  textInstance.nodeValue = '';
}

export function unhideDehydratedBoundary(
  dehydratedInstance: SuspenseInstance | ActivityInstance,
): void {
  hideOrUnhideDehydratedBoundary(dehydratedInstance, false);
}

// The own value of a style prop under its camelCase or hyphenated name, else null.
function getStyleProp(styleProp, name, hyphenatedName) {
  return styleProp == null
    ? null
    : styleProp.hasOwnProperty(name)
      ? styleProp[name]
      : hyphenatedName !== undefined && styleProp.hasOwnProperty(hyphenatedName)
        ? styleProp[hyphenatedName]
        : null;
}

const isUnsetStyle = value => value == null || typeof value === 'boolean';
// The props were validated when they were set, so plain coercion is safe.
const toStyleText = value => (isUnsetStyle(value) ? '' : ('' + value).trim());

export function unhideInstance(instance: Instance, props: Props): void {
  instance.style.display = toStyleText(getStyleProp(props.style, 'display'));
}

export function unhideTextInstance(
  textInstance: TextInstance,
  text: string,
): void {
  textInstance.nodeValue = text;
}

function warnForBlockInsideInline(instance) {
  if (__DEV__) {
    const descendants = instance.querySelectorAll('*');
    for (let i = 0; i < descendants.length; i++) {
      const node = descendants[i];
      if (getComputedStyle(node).display === 'block') {
        runWithFiberInDEV(
          getInstanceFromNode(node) || getInstanceFromNode(instance),
          (parentTag, childTag) => {
            console.error(
              "You're about to start a <ViewTransition> around a display: inline " +
                'element <%s>, which itself has a display: block element <%s> inside it. ' +
                'This might trigger a bug in Safari which causes the View Transition to ' +
                'be skipped with a duplicate name error.\n' +
                'https://bugs.webkit.org/show_bug.cgi?id=290923',
              parentTag.toLocaleLowerCase(),
              childTag.toLocaleLowerCase(),
            );
          },
          instance.tagName,
          node.tagName,
        );
        return;
      }
    }
  }
}

// A single rect counts as one even when empty; of several only those with an area count.
function countClientRects(rects) {
  if (rects.length === 1) {
    return 1;
  }
  let count = 0;
  for (let i = 0; i < rects.length; i++) {
    if (rects[i].width > 0 && rects[i].height > 0) {
      count++;
    }
  }
  return count;
}

export function applyViewTransitionName(
  instance: Instance,
  name: string,
  className: null | void | string,
): void {
  const style = instance.style;
  // A name that is no CSS identifier is encoded: escapes do not survive in the
  // pseudo-element selectors.
  style.viewTransitionName =
    CSS.escape(name) !== name ? 'r-' + btoa(name).replace(/=/g, '') : name;
  if (className != null) {
    style.viewTransitionClass = className;
  }
  const computedStyle = getComputedStyle(instance);
  if (computedStyle.display === 'inline') {
    // Inline boxes take no part in view transitions. One that is a single box
    // is made a block, with its vertical padding taken back by margins so the
    // layout stays; one that wraps over several lines cannot be fixed.
    const rects = instance.getClientRects();
    if (countClientRects(rects) === 1) {
      style.display = rects.length === 1 ? 'inline-block' : 'block';
      style.marginTop = '-' + computedStyle.paddingTop;
      style.marginBottom = '-' + computedStyle.paddingBottom;
    } else {
      warnForBlockInsideInline(instance);
    }
  }
}

export function restoreViewTransitionName(
  instance: Instance,
  props: Props,
): void {
  const style = instance.style;
  const styleProp = props.style;
  style.viewTransitionName = toStyleText(
    getStyleProp(styleProp, 'viewTransitionName', 'view-transition-name'),
  );
  style.viewTransitionClass = toStyleText(
    getStyleProp(styleProp, 'viewTransitionClass', 'view-transition-class'),
  );
  if (style.display === 'inline-block') {
    // Undoes what applyViewTransitionName did to an inline element.
    if (styleProp == null) {
      style.display = style.margin = '';
      return;
    }
    const display = styleProp.display;
    style.display = isUnsetStyle(display) ? '' : display;
    if (styleProp.margin != null) {
      style.margin = styleProp.margin;
    } else {
      const marginTop = getStyleProp(styleProp, 'marginTop', 'margin-top');
      style.marginTop = isUnsetStyle(marginTop) ? '' : marginTop;
      const marginBottom = getStyleProp(
        styleProp,
        'marginBottom',
        'margin-bottom',
      );
      style.marginBottom = isUnsetStyle(marginBottom) ? '' : marginBottom;
    }
  }
}

// An animation that keeps a pseudo-element of the view transition out of sight for good.
function hidePseudoElement(scope, pseudoElement, keyframes) {
  return scope.animate(keyframes, {
    duration: 0,
    fill: 'forwards',
    pseudoElement,
  });
}

const invisibleKeyframes = {opacity: [0, 0], pointerEvents: ['none', 'none']};

export function cancelViewTransitionName(
  instance: Instance,
  oldName: string,
  props: Props,
): void {
  restoreViewTransitionName(instance, props);
  // The name is gone from the new state, so its group would animate as an
  // exit: hide it.
  const documentElement = instance.ownerDocument.documentElement;
  if (documentElement !== null) {
    hidePseudoElement(
      documentElement,
      '::view-transition-group(' + oldName + ')',
      invisibleKeyframes,
    );
  }
}

export function cancelRootViewTransitionName(rootContainer: Container): void {
  const documentElement =
    getOwnerDocumentFromRootContainer(rootContainer).documentElement;
  if (isCommentContainer(rootContainer)) {
    if (__DEV__) {
      console.warn(
        'Cannot cancel root view transition on a comment node. All view transitions will be globally scoped.',
      );
    }
    return;
  }
  if (
    documentElement !== null &&
    documentElement.style.viewTransitionName === ''
  ) {
    documentElement.style.viewTransitionName = 'none';
    hidePseudoElement(
      documentElement,
      '::view-transition-group(root)',
      invisibleKeyframes,
    );
    // ::view-transition covers the page and takes every click. Without a size
    // it takes none, while the groups that do animate still block theirs.
    hidePseudoElement(documentElement, '::view-transition', {
      width: [0, 0],
      height: [0, 0],
    });
  }
}

// body for a document or <html> container; any other container, a comment too, itself.
function getContainerElement(rootContainer) {
  return rootContainer.nodeType === DOCUMENT_NODE
    ? rootContainer.body
    : rootContainer.nodeName === 'HTML'
      ? rootContainer.ownerDocument.body
      : rootContainer;
}

export function restoreRootViewTransitionName(rootContainer: Container): void {
  const containerInstance = getContainerElement(rootContainer);
  if (isCommentContainer(containerInstance)) {
    return;
  }
  // 'root' is left behind by removeRootViewTransitionClone, 'none' by the two functions around this one.
  if (containerInstance.style.viewTransitionName === 'root') {
    containerInstance.style.viewTransitionName = '';
  }
  const documentElement = containerInstance.ownerDocument.documentElement;
  if (
    documentElement !== null &&
    documentElement.style.viewTransitionName === 'none'
  ) {
    documentElement.style.viewTransitionName = '';
  }
}

const transformProperties = ['translate', 'scale', 'rotate', 'transform'];

const transformFunction = (name, parts) =>
  (parts.length === 3 ? name + '3d' : name) + '(' + parts.join(', ') + ')';

// The transform that equals a computed style's transform with its individual
// translate, rotate and scale properties applied.
function getComputedTransform(style) {
  let transform = style.transform === 'none' ? '' : style.transform;
  const prepend = (value, toFunction) => {
    if (value !== 'none' && value !== '') {
      transform = toFunction(value.split(' ')) + ' ' + transform;
    }
  };
  prepend(style.scale, parts => transformFunction('scale', parts));
  prepend(style.rotate, parts =>
    parts.length === 1
      ? 'rotate(' + parts[0] + ')'
      : parts.length === 2
        ? 'rotate' + parts[0].toUpperCase() + '(' + parts[1] + ')'
        : 'rotate3d(' + parts.join(', ') + ')',
  );
  prepend(style.translate, parts => transformFunction('translate', parts));
  return transform;
}

// A gesture's clone is rendered 20000px up and left of the viewport, where it
// is laid out and painted without being seen; its old snapshot is moved back.
function moveOutOfViewport(originalStyle, element) {
  const transform = getComputedTransform(originalStyle);
  const style = element.style;
  style.translate = style.scale = style.rotate = 'none';
  style.transform = 'translate(-20000px, -20000px) ' + transform;
}

function moveOldFrameIntoViewport(keyframe) {
  const transform = keyframe.transform;
  if (transform != null) {
    keyframe.transform =
      'translate(20000px, 20000px) ' + (transform === 'none' ? '' : transform);
  }
}

// Sets the transform properties to none and returns the function that puts them back.
function suspendTransforms(style) {
  const previous = transformProperties.map(property => style[property]);
  transformProperties.forEach(property => {
    style[property] = 'none';
  });
  return () =>
    transformProperties.forEach((property, i) => {
      style[property] = previous[i];
    });
}

export function cloneRootViewTransitionContainer(
  rootContainer: Container,
): Instance {
  const documentElement =
    getOwnerDocumentFromRootContainer(rootContainer).documentElement;
  if (
    documentElement !== null &&
    documentElement.style.viewTransitionName === ''
  ) {
    documentElement.style.viewTransitionName = 'none';
  }
  const containerInstance = getContainerElement(rootContainer);
  if (isCommentContainer(containerInstance)) {
    throw new Error(
      'Cannot use a startGestureTransition() with a comment node root.',
    );
  }
  const containerParent = containerInstance.parentNode;
  if (containerParent === null) {
    throw new Error(
      'Cannot use a startGestureTransition() on a detached root.',
    );
  }

  const clone = containerInstance.cloneNode(false);
  const computedStyle = getComputedStyle(containerInstance);
  if (
    computedStyle.position !== 'absolute' &&
    computedStyle.position !== 'fixed'
  ) {
    // The clone must not take part in the layout: it is positioned absolutely
    // over the container, measured from the nearest positioned ancestor with
    // the transforms of both left out.
    let positionedAncestor = containerParent;
    while (
      positionedAncestor.parentNode != null &&
      positionedAncestor.parentNode.nodeType !== DOCUMENT_NODE &&
      getComputedStyle(positionedAncestor).position === 'static'
    ) {
      positionedAncestor = positionedAncestor.parentNode;
    }
    const restoreAncestor = suspendTransforms(positionedAncestor.style);
    const restoreContainer = suspendTransforms(containerInstance.style);
    const ancestorRect = positionedAncestor.getBoundingClientRect();
    const rect = containerInstance.getBoundingClientRect();
    const cloneStyle = clone.style;
    cloneStyle.position = 'absolute';
    cloneStyle.top = rect.top - ancestorRect.top + 'px';
    cloneStyle.left = rect.left - ancestorRect.left + 'px';
    cloneStyle.width = rect.width + 'px';
    cloneStyle.height = rect.height + 'px';
    cloneStyle.margin = '0px';
    cloneStyle.boxSizing = 'border-box';
    restoreAncestor();
    restoreContainer();
  }
  // The clone, not the document element, is the root of the transition's new state.
  clone.style.viewTransitionName = 'root';
  moveOutOfViewport(computedStyle, clone);
  containerParent.insertBefore(clone, containerInstance.nextSibling);
  return clone;
}

export function removeRootViewTransitionClone(
  rootContainer: Container,
  clone: Instance,
): void {
  const containerInstance = getContainerElement(rootContainer);
  const containerParent = containerInstance.parentNode;
  if (containerParent === null) {
    throw new Error(
      'Cannot use a startGestureTransition() on a detached root.',
    );
  }
  containerParent.removeChild(clone);
  // The container takes the clone's place as "root" in the old state's snapshot.
  containerInstance.style.viewTransitionName = 'root';
}

function createMeasurement(rect, computedStyle, element): InstanceMeasurement {
  const ownerWindow = element.ownerDocument.defaultView;
  const position = computedStyle.position;
  return {
    rect,
    abs: position === 'absolute' || position === 'fixed',
    clip:
      computedStyle.clipPath !== 'none' ||
      computedStyle.overflow !== 'visible' ||
      computedStyle.filter !== 'none' ||
      computedStyle.mask !== 'none' ||
      computedStyle.borderRadius !== '0px',
    view:
      rect.bottom >= 0 &&
      rect.right >= 0 &&
      rect.top <= ownerWindow.innerHeight &&
      rect.left <= ownerWindow.innerWidth,
  };
}

export function measureInstance(instance: Instance): InstanceMeasurement {
  return createMeasurement(
    instance.getBoundingClientRect(),
    getComputedStyle(instance),
    instance,
  );
}

// A clone is rendered out of the viewport (see moveOutOfViewport); its rect is given where it will show.
export function measureClonedInstance(instance: Instance): InstanceMeasurement {
  const measured = instance.getBoundingClientRect();
  return createMeasurement(
    new DOMRect(
      measured.x + 20000,
      measured.y + 20000,
      measured.width,
      measured.height,
    ),
    getComputedStyle(instance),
    instance,
  );
}

export function wasInstanceInViewport(
  measurement: InstanceMeasurement,
): boolean {
  return measurement.view;
}

const hasResized = (oldRect, newRect) =>
  oldRect.height !== newRect.height || oldRect.width !== newRect.width;

export function hasInstanceChanged(
  oldMeasurement: InstanceMeasurement,
  newMeasurement: InstanceMeasurement,
): boolean {
  // A clipping element may show its children differently without changing itself.
  if (newMeasurement.clip) {
    return true;
  }
  const oldRect = oldMeasurement.rect;
  const newRect = newMeasurement.rect;
  return (
    oldRect.y !== newRect.y ||
    oldRect.x !== newRect.x ||
    hasResized(oldRect, newRect)
  );
}

export function hasInstanceAffectedParent(
  oldMeasurement: InstanceMeasurement,
  newMeasurement: InstanceMeasurement,
): boolean {
  // Out of flow it affects nothing, unless it was in flow before.
  if (newMeasurement.abs) {
    return !oldMeasurement.abs;
  }
  return hasResized(oldMeasurement.rect, newMeasurement.rect);
}

const SUSPENSEY_FONT_AND_IMAGE_TIMEOUT = 500;

// Browser messages of a transition that was skipped because the document was hidden or resized.
const ignoredInvalidStateMessages = new Set([
  'Transition was aborted because of invalid state',
  'Transition was aborted because of invalid state.',
  'Transition was aborted because of invalid state. Document hidden',
  'Transition was aborted because of invalid state. Viewport size changed',
  'Skipped ViewTransition due to document being hidden',
  'Skipped view transition due to viewport resize',
  'View transition was skipped because document visibility state is hidden.',
  'Skipping view transition because document visibility state has become hidden.',
  'Skipping view transition because viewport size changed.',
]);

// The error to report for a rejected view transition: null for none, in DEV an
// explaining Error with the browser's as its cause.
function customizeViewTransitionError(error, ignoreAbort) {
  if (typeof error !== 'object' || error === null) {
    return error;
  }
  const name = error.name;
  const message = error.message;
  if (
    (name === 'AbortError' && ignoreAbort) ||
    (name === 'InvalidStateError' && ignoredInvalidStateMessages.has(message))
  ) {
    return null;
  }
  if (__DEV__) {
    const explanation =
      name === 'TimeoutError'
        ? 'A ViewTransition timed out because a Navigation stalled. ' +
          'This can happen if a Navigation is blocked on React itself. ' +
          "Such as if it's resolved inside useEffect. " +
          'This can be solved by moving the resolution to useLayoutEffect.'
        : name === 'AbortError'
          ? 'A ViewTransition was aborted early. This might be because you have ' +
            'other View Transition libraries on the page and only one can run at ' +
            "a time. To avoid this, use only React's built-in <ViewTransition> " +
            'to coordinate.'
          : name === 'InvalidStateError' &&
              (message ===
                'Transition was aborted because of invalid state. Snapshot capture failed' ||
                message ===
                  'Transition was aborted because of invalid state. Animation start failed')
            ? 'A ViewTransition could not start. This usually means that two elements ' +
              'have the same view-transition-name at the same time. ' +
              'Check the console for details.'
            : null;
    if (explanation !== null) {
      // eslint-disable-next-line react-internal/prod-error-codes
      return new Error(explanation, {cause: error});
    }
  }
  return error;
}

// Not inline in the loop that calls it: the build refuses a closure over a loop's binding.
function imageSettled(image) {
  return new Promise(resolve => {
    image.addEventListener('load', resolve);
    image.addEventListener('error', resolve);
  });
}

/** @noinline */
function forceLayout(ownerDocument) {
  return ownerDocument.documentElement.clientHeight;
}

function clearRunningViewTransition(ownerDocument, transition) {
  if (ownerDocument.__reactViewTransition === transition) {
    ownerDocument.__reactViewTransition = null;
  }
}

// The value every keyframe has for a property, from the first that has one on:
// undefined when none has it, null when they differ.
function getSharedKeyframeValue(keyframes, property) {
  let shared;
  for (let i = 0; i < keyframes.length; i++) {
    const value = keyframes[i][property];
    if (shared === undefined) {
      shared = value;
    } else if (shared !== value) {
      return null;
    }
  }
  return shared;
}

const isViewTransitionPseudo = pseudoElement =>
  pseudoElement != null && pseudoElement.startsWith('::view-transition');

export function startViewTransition(
  suspendedState: null | SuspendedState,
  rootContainer: Container,
  transitionTypes: null | TransitionTypes,
  mutationCallback: () => void,
  layoutCallback: () => void,
  afterMutationCallback: () => void,
  spawnedWorkCallback: () => void,
  passiveCallback: () => mixed,
  errorCallback: (error: mixed) => void,
  blockedCallback: (reason: string) => void, // profiling only
  finishedAnimation: () => void, // profiling only
): null | RunningViewTransition {
  const ownerDocument = getOwnerDocumentFromRootContainer(rootContainer);
  try {
    const transition = ownerDocument.startViewTransition({
      update() {
        const ownerWindow = ownerDocument.defaultView;
        // The new state is not snapshotted before a navigation in progress has finished.
        const pendingNavigation =
          ownerWindow.navigation && ownerWindow.navigation.transition;
        const fontsWereLoaded = ownerDocument.fonts.status === 'loaded';
        mutationCallback();

        // Layout tells whether the mutation needs fonts that are not loaded yet.
        let fontsReady = null;
        if (fontsWereLoaded) {
          forceLayout(ownerDocument);
          if (ownerDocument.fonts.status === 'loading') {
            fontsReady = ownerDocument.fonts.ready;
          }
        }
        // Images in the viewport block too, unless they are too much to wait for.
        let imagesReady = [];
        if (suspendedState !== null) {
          const suspenseyImages = suspendedState.suspenseyImages;
          let imgBytes = 0;
          for (let i = 0; i < suspenseyImages.length; i++) {
            const image = suspenseyImages[i];
            if (image.complete) {
              continue;
            }
            const rect = image.getBoundingClientRect();
            if (
              rect.bottom > 0 &&
              rect.right > 0 &&
              rect.top < ownerWindow.innerHeight &&
              rect.left < ownerWindow.innerWidth
            ) {
              imgBytes += estimateImageBytes(image);
              if (imgBytes > estimatedBytesWithinLimit) {
                imagesReady = [];
                break;
              }
              imagesReady.push(imageSettled(image));
            }
          }
        }

        const finished = pendingNavigation ? pendingNavigation.finished : null;
        if (fontsReady === null && imagesReady.length === 0) {
          layoutCallback();
          if (finished === null) {
            afterMutationCallback();
            return;
          }
          return finished.then(afterMutationCallback, afterMutationCallback);
        }
        if (enableProfilerTimer) {
          blockedCallback(
            fontsReady === null
              ? 'Waiting on Images'
              : imagesReady.length > 0
                ? 'Waiting on Fonts and Images'
                : 'Waiting on Fonts',
          );
        }
        const blockingReady = Promise.race([
          Promise.all(
            fontsReady === null ? imagesReady : [fontsReady, ...imagesReady],
          ),
          new Promise(resolve =>
            setTimeout(resolve, SUSPENSEY_FONT_AND_IMAGE_TIMEOUT),
          ),
        ]).then(layoutCallback, layoutCallback);
        return (
          finished === null
            ? blockingReady
            : Promise.allSettled([finished, blockingReady])
        ).then(afterMutationCallback, afterMutationCallback);
      },
      types: transitionTypes,
    });
    ownerDocument.__reactViewTransition = transition;

    const viewTransitionAnimations = [];

    const readyCallback = () => {
      const animations = ownerDocument.documentElement.getAnimations({
        subtree: true,
      });
      for (let i = 0; i < animations.length; i++) {
        const effect = animations[i].effect;
        if (!isViewTransitionPseudo(effect.pseudoElement)) {
          continue;
        }
        viewTransitionAnimations.push(animations[i]);
        // A group whose size is the same in both states still animates width
        // and height, which costs a layout each frame and overrides the size
        // of a group that resizes while it animates: such keyframes go.
        const keyframes = effect.getKeyframes();
        const width = getSharedKeyframeValue(keyframes, 'width');
        const height = getSharedKeyframeValue(keyframes, 'height');
        if (width == null || height == null) {
          continue;
        }
        keyframes.forEach(keyframe => {
          delete keyframe.width;
          delete keyframe.height;
          if (keyframe.transform === 'none') {
            delete keyframe.transform;
          }
        });
        effect.setKeyframes(keyframes);
        const computedStyle = getComputedStyle(
          effect.target,
          effect.pseudoElement,
        );
        if (computedStyle.width !== width || computedStyle.height !== height) {
          // Without the keyframes the size is another one, so it is needed after
          // all: on the first and last frame.
          const first = keyframes[0];
          const last = keyframes[keyframes.length - 1];
          first.width = last.width = width;
          first.height = last.height = height;
          effect.setKeyframes(keyframes);
        }
      }
      spawnedWorkCallback();
    };

    const handleError = error => {
      clearRunningViewTransition(ownerDocument, transition);
      try {
        error = customizeViewTransitionError(error, false);
        if (error !== null) {
          errorCallback(error);
        }
      } finally {
        // The callbacks are noops when they already ran; otherwise the commit
        // goes on without a transition.
        mutationCallback();
        layoutCallback();
        spawnedWorkCallback();
        if (enableProfilerTimer) {
          finishedAnimation();
        }
      }
    };
    transition.ready.then(readyCallback, handleError);
    transition.finished.finally(() => {
      viewTransitionAnimations.forEach(animation => animation.cancel());
      clearRunningViewTransition(ownerDocument, transition);
      if (enableProfilerTimer) {
        finishedAnimation();
      }
      passiveCallback();
    });
    return transition;
  } catch (x) {
    // startViewTransition is missing or threw: commit without a transition.
    mutationCallback();
    layoutCallback();
    if (enableProfilerTimer) {
      finishedAnimation();
    }
    spawnedWorkCallback();
    return null;
  }
}

const OFFSCREEN_TRANSLATE = '20000px 20000px';

// The sum of two CSS translate values, each of one to three lengths.
function mergeTranslate(translateA, translateB) {
  if (!translateA || translateA === 'none') {
    return translateB || '';
  }
  if (!translateB || translateB === 'none') {
    return translateA;
  }
  const partsA = translateA.split(' ');
  const partsB = translateB.split(' ');
  const shared = Math.min(partsA.length, partsB.length);
  return (partsA.length > shared ? partsA : partsB)
    .map((part, i) =>
      i < shared ? 'calc(' + partsA[i] + ' + ' + partsB[i] + ')' : part,
    )
    .join(' ');
}

// Replays a view transition animation's keyframes on the gesture's timeline, over
// the part of it from rangeStart to rangeEnd (percent of a native timeline, time
// of a custom one). `gesture` is {timeline, animations, cleanups}.
function animateGesture(
  gesture,
  keyframes,
  targetElement,
  pseudoElement,
  rangeStart,
  rangeEnd,
  moveFirstFrameIntoViewport,
  moveAllFramesIntoViewport,
) {
  const width = getSharedKeyframeValue(keyframes, 'width');
  const height = getSharedKeyframeValue(keyframes, 'height');
  keyframes.forEach(keyframe => {
    // The timeline drives the progress, so the animation's own pacing goes.
    delete keyframe.easing;
    delete keyframe.computedOffset;
    if (keyframe.width === 'auto') {
      delete keyframe.width;
    }
    if (keyframe.height === 'auto') {
      delete keyframe.height;
    }
    if (keyframe.transform === 'none') {
      delete keyframe.transform;
    }
    // The new state was rendered out of the viewport: a group without a
    // transform of its own is translated back into it.
    if (moveAllFramesIntoViewport && keyframe.transform == null) {
      const translate = keyframe.translate;
      keyframe.translate = mergeTranslate(
        translate == null || translate === ''
          ? getComputedStyle(targetElement, pseudoElement).translate
          : translate,
        OFFSCREEN_TRANSLATE,
      );
    }
  });
  if (moveFirstFrameIntoViewport) {
    moveOldFrameIntoViewport(keyframes[0]);
  }
  if (width != null && height != null) {
    const computedStyle = getComputedStyle(targetElement, pseudoElement);
    if (computedStyle.width === width && computedStyle.height === height) {
      keyframes.forEach(keyframe => {
        delete keyframe.width;
        delete keyframe.height;
      });
    }
  }

  // The gesture runs from the new state back to the old one unless the range is reversed.
  const reverse = rangeStart > rangeEnd;
  const from = reverse ? rangeEnd : rangeStart;
  const to = reverse ? rangeStart : rangeEnd;
  const options: Object = {
    pseudoElement,
    easing: 'linear',
    fill: 'both',
    direction: reverse ? 'normal' : 'reverse',
  };
  const timeline = gesture.timeline;
  if (timeline instanceof AnimationTimeline) {
    options.timeline = timeline;
    options.rangeStart = from + '%';
    options.rangeEnd = to + '%';
    gesture.animations.push(targetElement.animate(keyframes, options));
  } else {
    options.delay = from;
    options.duration = to - from;
    const animation = targetElement.animate(keyframes, options);
    gesture.animations.push(animation);
    const cleanup = timeline.animate(animation);
    if (cleanup) {
      gesture.cleanups.push(cleanup);
    }
  }
}

const GROUP_PSEUDO = '::view-transition-group';
const NEW_PSEUDO = '::view-transition-new';
const OLD_PSEUDO = '::view-transition-old';

export function startGestureTransition(
  suspendedState: null | SuspendedState,
  rootContainer: Container,
  timeline: GestureTimeline,
  rangeStart: number,
  rangeEnd: number,
  transitionTypes: null | TransitionTypes,
  mutationCallback: () => void,
  animateCallback: () => void,
  errorCallback: (error: mixed) => void,
  finishedAnimation: () => void, // profiling only
): null | RunningViewTransition {
  const ownerDocument = getOwnerDocumentFromRootContainer(rootContainer);
  try {
    // The old state is snapshotted with the clones already laid out.
    forceLayout(ownerDocument);
    const transition = ownerDocument.startViewTransition({
      update: mutationCallback,
      types: transitionTypes,
    });
    ownerDocument.__reactViewTransition = transition;
    const gesture = {timeline, animations: [], cleanups: []};

    const readyCallback = () => {
      const documentElement = ownerDocument.documentElement;
      const animations = documentElement.getAnimations({subtree: true});
      const isTransitionEffect = effect =>
        isViewTransitionPseudo(effect.pseudoElement) &&
        effect.target === documentElement;
      const getEnd = timing =>
        timing.delay +
        (typeof timing.duration === 'number' ? timing.duration : 0);

      // Names are kept with their parentheses, as they follow the pseudo-element.
      const foundGroups = new Set();
      const foundNews = new Set();
      let longestDuration = 0;
      animations.forEach(animation => {
        const effect = animation.effect;
        if (!isTransitionEffect(effect)) {
          return;
        }
        const pseudoElement = effect.pseudoElement;
        longestDuration = Math.max(longestDuration, getEnd(effect.getTiming()));
        if (pseudoElement.startsWith(GROUP_PSEUDO)) {
          foundGroups.add(pseudoElement.slice(GROUP_PSEUDO.length));
        } else if (pseudoElement.startsWith(NEW_PSEUDO)) {
          foundNews.add(pseudoElement.slice(NEW_PSEUDO.length));
        }
      });
      // Every animation keeps its share of the longest one, mapped onto the range.
      const durationToRangeMultipler =
        (rangeEnd - rangeStart) / longestDuration;

      animations.forEach(animation => {
        const effect = animation.effect;
        if (animation.playState !== 'running' || !isTransitionEffect(effect)) {
          return;
        }
        const pseudoElement = effect.pseudoElement;
        animation.cancel();
        let isGeneratedGroupAnim = false;
        let isExitGroupAnim = false;
        if (pseudoElement.startsWith(GROUP_PSEUDO)) {
          if (foundNews.has(pseudoElement.slice(GROUP_PSEUDO.length))) {
            // The browser's own group animation starts where the old state is
            // (in the viewport) and ends where the clone is (outside of it).
            const animationName = animation.animationName;
            isGeneratedGroupAnim =
              animationName != null &&
              animationName.startsWith('-ua-view-transition-group-anim-');
          } else {
            // A group that only exits has no new position to animate to.
            isExitGroupAnim = true;
          }
        }
        const timing = effect.getTiming();
        let adjustedRangeStart =
          rangeEnd - getEnd(timing) * durationToRangeMultipler;
        let adjustedRangeEnd = rangeEnd - timing.delay * durationToRangeMultipler;
        if (
          timing.direction === 'reverse' ||
          timing.direction === 'alternate-reverse'
        ) {
          const temp = adjustedRangeStart;
          adjustedRangeStart = adjustedRangeEnd;
          adjustedRangeEnd = temp;
        }
        animateGesture(
          gesture,
          effect.getKeyframes(),
          effect.target,
          pseudoElement,
          adjustedRangeStart,
          adjustedRangeEnd,
          isGeneratedGroupAnim,
          isExitGroupAnim,
        );
        if (pseudoElement.startsWith(OLD_PSEUDO)) {
          const groupName = pseudoElement.slice(OLD_PSEUDO.length);
          if (!foundGroups.has(groupName) && !foundNews.has(groupName)) {
            // An exit whose group has no animation: the group still has to be
            // held inside the viewport for the whole range.
            foundGroups.add(groupName);
            animateGesture(
              gesture,
              [{}, {}],
              effect.target,
              GROUP_PSEUDO + groupName,
              rangeStart,
              rangeEnd,
              false,
              true,
            );
          }
        }
      });
      // A paused animation keeps the transition from finishing on its own.
      const blockingAnim = documentElement.animate([{}, {}], {
        pseudoElement: '::view-transition',
        duration: 1,
      });
      blockingAnim.pause();
      gesture.animations.push(blockingAnim);
      animateCallback();
    };
    // Chrome has not started the animations yet when ready resolves.
    const readyForAnimations =
      navigator.userAgent.indexOf('Chrome') !== -1
        ? () => requestAnimationFrame(readyCallback)
        : readyCallback;
    const handleError = error => {
      clearRunningViewTransition(ownerDocument, transition);
      try {
        error = customizeViewTransitionError(error, true);
        if (error !== null) {
          errorCallback(error);
        }
      } finally {
        mutationCallback();
        animateCallback();
        if (enableProfilerTimer) {
          finishedAnimation();
        }
      }
    };
    transition.ready.then(readyForAnimations, handleError);
    transition.finished.finally(() => {
      gesture.animations.forEach(animation => animation.cancel());
      gesture.cleanups.forEach(cleanup => cleanup());
      clearRunningViewTransition(ownerDocument, transition);
      if (enableProfilerTimer) {
        finishedAnimation();
      }
    });
    return transition;
  } catch (x) {
    mutationCallback();
    animateCallback();
    if (enableProfilerTimer) {
      finishedAnimation();
    }
    return null;
  }
}

export function stopViewTransition(transition: RunningViewTransition) {
  transition.skipTransition();
}

export function addViewTransitionFinishedListener(
  transition: RunningViewTransition,
  callback: () => void,
) {
  transition.finished.finally(callback);
}

// What a ViewTransition ref exposes for ::view-transition-<pseudo>(<name>): the
// Animatable interface, on the document element with the pseudo-element filled in.
class ViewTransitionPseudoElement {
  constructor(pseudo: string, name: string) {
    this._scope = document.documentElement;
    this._selector = '::view-transition-' + pseudo + '(' + name + ')';
  }

  animate(keyframes: any, options?: number | KeyframeAnimationOptions) {
    const opts: Object =
      typeof options === 'number'
        ? {duration: options}
        : Object.assign({}, options);
    opts.pseudoElement = this._selector;
    return this._scope.animate(keyframes, opts);
  }

  getAnimations(options?: GetAnimationsOptions): Array<Animation> {
    return this._scope.getAnimations({subtree: true}).filter(animation => {
      const effect: any = animation.effect;
      return (
        effect !== null &&
        effect.target === this._scope &&
        effect.pseudoElement === this._selector
      );
    });
  }

  getComputedStyle(): CSSStyleDeclaration {
    return getComputedStyle(this._scope, this._selector);
  }
}

export function createViewTransitionInstance(
  name: string,
): ViewTransitionInstance {
  return {
    name,
    group: new ViewTransitionPseudoElement('group', name),
    imagePair: new ViewTransitionPseudoElement('image-pair', name),
    old: new ViewTransitionPseudoElement('old', name),
    new: new ViewTransitionPseudoElement('new', name),
  };
}

export function getCurrentGestureOffset(timeline: GestureTimeline): number {
  const time = timeline.currentTime;
  if (time === null) {
    throw new Error(
      'Cannot start a gesture with a disconnected AnimationTimeline.',
    );
  }
  // A scroll timeline's time is a CSSUnitValue in percent.
  return typeof time === 'number' ? time : time.value;
}

const isOnceOption = opts =>
  opts != null && typeof opts !== 'boolean' && opts.once === true;

// The options a fragment's listener is attached to the children with: once and
// signal are handled by the fragment instance, for all children together.
function getAttachOptions(opts) {
  if (
    opts == null ||
    typeof opts === 'boolean' ||
    (opts.once !== true && !(opts.signal instanceof AbortSignal))
  ) {
    return opts;
  }
  return {capture: opts.capture, passive: opts.passive};
}

const isCaptureOption = opts =>
  opts != null && (typeof opts === 'boolean' ? opts : !!opts.capture);

// As on an EventTarget, a listener is identified by type, callback and capture.
function indexOfEventListener(listeners, type, listener, optionsOrUseCapture) {
  const capture = isCaptureOption(optionsOrUseCapture);
  return listeners.findIndex(
    item =>
      item.type === type &&
      item.listener === listener &&
      isCaptureOption(item.optionsOrUseCapture) === capture,
  );
}

function forEachStoredListener(fragmentInstance, node, method) {
  const listeners = fragmentInstance._eventListeners;
  if (listeners !== null) {
    for (let i = 0; i < listeners.length; i++) {
      const {type, attachedListener, optionsOrUseCapture} = listeners[i];
      node[method](type, attachedListener, getAttachOptions(optionsOrUseCapture));
    }
  }
}

function getFragmentChildren(fragmentFiber) {
  const children = [];
  traverseFragmentInstancesAndTextInstances(fragmentFiber, child => {
    children.push(child);
    return false;
  });
  return children;
}

function forEachFragmentElement(fragmentFiber, fn) {
  traverseFragmentInstancesAndTextInstances(fragmentFiber, child => {
    if (child.tag !== HostText) {
      fn(getInstanceFromHostFiber(child));
    }
    return false;
  });
}

function setFocusOnFiberIfFocusable(fiber, focusOptions) {
  return (
    fiber.tag !== HostText &&
    setFocusIfFocusable(getInstanceFromHostFiber(fiber), focusOptions)
  );
}

// An IntersectionObserver reports the removal of a target it stops observing
// only if it still observes it at the next paint, so its unobserve calls wait
// until after that paint.
let pendingIntersectionUnobserves = [];
let intersectionUnobserveScheduled = false;

function scrollTextNodeIntoView(textNode, alignToTop) {
  const range = textNode.ownerDocument.createRange();
  range.selectNodeContents(textNode);
  const rect = range.getBoundingClientRect();
  window.scrollTo(
    window.scrollX + rect.left,
    alignToTop
      ? window.scrollY + rect.top
      : window.scrollY + rect.bottom - window.innerHeight,
  );
}

// Whether a DOM position that the fragment's first and last host child gave for
// otherNode holds in the fiber tree too; it does not where portals are involved.
function validateDocumentPositionWithFiberTree(
  documentPosition,
  fragmentFiber,
  precedingBoundaryFiber,
  followingBoundaryFiber,
  otherNode,
) {
  const otherFiber = getClosestInstanceFromNode(otherNode);
  if (documentPosition & Node.DOCUMENT_POSITION_CONTAINED_BY) {
    return !!otherFiber && isFiberContainedByFragment(otherFiber, fragmentFiber);
  }
  if (documentPosition & Node.DOCUMENT_POSITION_CONTAINS) {
    if (otherFiber === null) {
      // A node outside React (the document, the container, anything above it)
      // contains the fragment when it contains the root's container.
      const rootContainer = getFragmentRootContainerInfo(fragmentFiber);
      return rootContainer !== null && otherNode.contains(rootContainer);
    }
    return isFragmentContainedByFiber(fragmentFiber, otherFiber);
  }
  if (documentPosition & Node.DOCUMENT_POSITION_PRECEDING) {
    return (
      !!otherFiber &&
      (otherFiber === precedingBoundaryFiber ||
        isFiberPreceding(precedingBoundaryFiber, otherFiber))
    );
  }
  if (documentPosition & Node.DOCUMENT_POSITION_FOLLOWING) {
    return (
      !!otherFiber &&
      (otherFiber === followingBoundaryFiber ||
        isFiberFollowing(followingBoundaryFiber, otherFiber))
    );
  }
  return false;
}

// The ref of a Fragment: acts on the fragment's top-level host children.
class FragmentInstance {
  constructor(fragmentFiber: Fiber) {
    this._fragmentFiber = fragmentFiber;
    // Of {type, listener, optionsOrUseCapture, attachedListener, cleanup}.
    this._eventListeners = null;
    // Set of IntersectionObserver | ResizeObserver, or null.
    this._observers = null;
  }

  addEventListener(
    type: string,
    listener: EventListener,
    optionsOrUseCapture?: EventListenerOptionsOrUseCapture,
  ): void {
    let signal = null;
    if (optionsOrUseCapture != null && typeof optionsOrUseCapture !== 'boolean') {
      signal = optionsOrUseCapture.signal || null;
      if (signal !== null && signal.aborted) {
        return;
      }
    }
    if (this._eventListeners === null) {
      this._eventListeners = [];
    }
    const listeners = this._eventListeners;
    if (
      indexOfEventListener(listeners, type, listener, optionsOrUseCapture) !== -1
    ) {
      return;
    }
    const fragmentInstance = this;
    const remove = () =>
      fragmentInstance.removeEventListener(type, listener, optionsOrUseCapture);
    let attachedListener = listener;
    if (isOnceOption(optionsOrUseCapture)) {
      // Removed from every child when it fires on one of them.
      attachedListener = function (event: Event) {
        remove();
        if (typeof listener === 'function') {
          listener.call(this, event);
        } else {
          listener.handleEvent(event);
        }
      };
    }
    let cleanup = null;
    if (signal !== null) {
      const abortSignal = signal;
      abortSignal.addEventListener('abort', remove, {once: true});
      cleanup = () => abortSignal.removeEventListener('abort', remove);
    }
    listeners.push({
      type,
      listener,
      optionsOrUseCapture,
      attachedListener,
      cleanup,
    });
    const attachOptions = getAttachOptions(optionsOrUseCapture);
    traverseFragmentInstancesAndTextInstances(this._fragmentFiber, child => {
      getInstanceFromHostFiber(child).addEventListener(
        type,
        attachedListener,
        attachOptions,
      );
      return false;
    });
  }

  removeEventListener(
    type: string,
    listener: EventListener,
    optionsOrUseCapture?: EventListenerOptionsOrUseCapture,
  ): void {
    const listeners = this._eventListeners;
    if (listeners === null) {
      return;
    }
    const index = indexOfEventListener(
      listeners,
      type,
      listener,
      optionsOrUseCapture,
    );
    if (index === -1) {
      return;
    }
    const {attachedListener, cleanup} = listeners[index];
    const attachOptions = getAttachOptions(listeners[index].optionsOrUseCapture);
    traverseFragmentInstancesAndTextInstances(this._fragmentFiber, child => {
      getInstanceFromHostFiber(child).removeEventListener(
        type,
        attachedListener,
        attachOptions,
      );
      return false;
    });
    listeners.splice(index, 1);
    if (cleanup !== null) {
      cleanup();
    }
  }

  dispatchEvent(event: Event): boolean {
    const parentHostFiber = getFragmentParentInstanceOrContainerFiber(
      this._fragmentFiber,
    );
    if (parentHostFiber === null) {
      return true;
    }
    const parentHostInstance = getInstanceFromHostFiber(parentHostFiber);
    const listeners = this._eventListeners;
    if ((listeners === null || listeners.length === 0) && event.bubbles) {
      return parentHostInstance.dispatchEvent(event);
    }
    // A temporary node takes the fragment's place: the fragment's listeners
    // fire on it, and from it the event goes on to the parent. A document may
    // only hold a comment beside its element.
    const temp =
      parentHostInstance.nodeType === DOCUMENT_NODE
        ? parentHostInstance.createComment('')
        : document.createTextNode('');
    forEachStoredListener(this, temp, 'addEventListener');
    parentHostInstance.appendChild(temp);
    const notCanceled = temp.dispatchEvent(event);
    forEachStoredListener(this, temp, 'removeEventListener');
    parentHostInstance.removeChild(temp);
    return notCanceled;
  }

  focus(focusOptions?: FocusOptions): void {
    traverseFragmentInstancesAndTextInstancesDeeply(
      this._fragmentFiber,
      setFocusOnFiberIfFocusable,
      focusOptions,
    );
  }

  focusLast(focusOptions?: FocusOptions): void {
    const children = [];
    traverseFragmentInstancesAndTextInstancesDeeply(
      this._fragmentFiber,
      child => {
        children.push(child);
        return false;
      },
    );
    for (let i = children.length - 1; i >= 0; i--) {
      if (setFocusOnFiberIfFocusable(children[i], focusOptions)) {
        break;
      }
    }
  }

  blur(): void {
    const parentHostFiber = getFragmentParentInstanceOrContainerFiber(
      this._fragmentFiber,
    );
    if (parentHostFiber === null) {
      return;
    }
    const activeElement = getOwnerDocumentFromRootContainer(
      getInstanceFromHostFiber(parentHostFiber),
    ).activeElement;
    if (activeElement === null) {
      return;
    }
    traverseFragmentInstancesAndTextInstances(this._fragmentFiber, child => {
      if (child.tag === HostText) {
        return false;
      }
      const instance = getInstanceFromHostFiber(child);
      if (instance === activeElement || instance.contains(activeElement)) {
        activeElement.blur();
        return true;
      }
      return false;
    });
  }

  observeUsing(observer: IntersectionObserver | ResizeObserver): void {
    if (__DEV__) {
      let hasText = false;
      let hasElement = false;
      traverseFragmentInstancesAndTextInstances(this._fragmentFiber, child => {
        if (child.tag === HostText) {
          hasText = true;
          return false;
        }
        hasElement = true;
        return true;
      });
      if (hasText && !hasElement) {
        console.error(
          'observeUsing() was called on a FragmentInstance with only text children. ' +
            'Observers do not work on text nodes.',
        );
      }
    }
    if (this._observers === null) {
      this._observers = new Set();
    }
    this._observers.add(observer);
    forEachFragmentElement(this._fragmentFiber, instance =>
      observer.observe(instance),
    );
  }

  unobserveUsing(observer: IntersectionObserver | ResizeObserver): void {
    const observers = this._observers;
    if (observers === null || !observers.has(observer)) {
      if (__DEV__) {
        console.error(
          'You are calling unobserveUsing() with an observer that is not being observed with this fragment ' +
            'instance. First attach the observer with observeUsing()',
        );
      }
      return;
    }
    observers.delete(observer);
    forEachFragmentElement(this._fragmentFiber, instance =>
      observer.unobserve(instance),
    );
    // Children that were deleted but whose unobserve still waits for the paint.
    pendingIntersectionUnobserves = pendingIntersectionUnobserves.filter(
      pending => {
        if (
          pending.fragmentInstance === this &&
          pending.observer === observer
        ) {
          observer.unobserve(pending.instance);
          return false;
        }
        return true;
      },
    );
  }

  getClientRects(): Array<DOMRect> {
    const rects = [];
    traverseFragmentInstancesAndTextInstances(this._fragmentFiber, child => {
      let source = getInstanceFromHostFiber(child);
      if (child.tag === HostText) {
        const range = source.ownerDocument.createRange();
        range.selectNodeContents(source);
        source = range;
      }
      rects.push.apply(rects, source.getClientRects());
      return false;
    });
    return rects;
  }

  getRootNode(getRootNodeOptions?: {
    composed: boolean,
  }): Document | ShadowRoot | FragmentInstanceType {
    const parentHostFiber = getFragmentParentInstanceOrContainerFiber(
      this._fragmentFiber,
    );
    return parentHostFiber === null
      ? this
      : getInstanceFromHostFiber(parentHostFiber).getRootNode(getRootNodeOptions);
  }

  compareDocumentPosition(otherNode: Instance): number {
    const {
      DOCUMENT_POSITION_DISCONNECTED,
      DOCUMENT_POSITION_PRECEDING,
      DOCUMENT_POSITION_FOLLOWING,
      DOCUMENT_POSITION_CONTAINED_BY,
      DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC,
    } = Node;
    const fragmentFiber = this._fragmentFiber;
    const parentHostFiber =
      getFragmentParentInstanceOrContainerFiber(fragmentFiber);
    if (parentHostFiber === null) {
      return DOCUMENT_POSITION_DISCONNECTED;
    }
    const children = getFragmentChildren(fragmentFiber);
    const parentHostInstance = getInstanceFromHostFiber(parentHostFiber);
    // The children of a portaled fragment are in the portal's container, not in the host parent.
    const isPortaled = fiberIsPortaledIntoHost(fragmentFiber);
    if (children.length === 0) {
      const portalContainer = isPortaled
        ? getFragmentPortalContainerInfo(fragmentFiber)
        : null;
      return compareDocumentPositionForEmptyFragment(
        fragmentFiber,
        portalContainer != null ? portalContainer : parentHostInstance,
        otherNode,
        getInstanceFromHostFiber,
      );
    }
    const firstFiber = children[0];
    const lastFiber = children[children.length - 1];
    const firstNode = getInstanceFromHostFiber(firstFiber);
    const lastNode = getInstanceFromHostFiber(lastFiber);
    const domParent = isPortaled ? firstNode.parentElement : parentHostInstance;
    if (domParent == null) {
      return DOCUMENT_POSITION_DISCONNECTED;
    }
    const firstIsContained =
      domParent.compareDocumentPosition(firstNode) &
      DOCUMENT_POSITION_CONTAINED_BY;
    const lastIsContained =
      domParent.compareDocumentPosition(lastNode) &
      DOCUMENT_POSITION_CONTAINED_BY;
    const firstResult = firstNode.compareDocumentPosition(otherNode);
    const lastResult = lastNode.compareDocumentPosition(otherNode);
    const isFirst = firstNode === otherNode;
    const isLast = lastNode === otherNode;

    let result;
    if (
      (firstIsContained && isFirst) ||
      (lastIsContained && isLast) ||
      (firstResult | lastResult) & DOCUMENT_POSITION_CONTAINED_BY ||
      (firstIsContained &&
        lastIsContained &&
        firstResult & DOCUMENT_POSITION_FOLLOWING &&
        lastResult & DOCUMENT_POSITION_PRECEDING)
    ) {
      // otherNode is a child of the fragment, inside one, or between two of them.
      result = DOCUMENT_POSITION_CONTAINED_BY;
    } else if (isFirst || isLast) {
      // A child of the fragment that is not in the document where it is expected.
      result = DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
    } else {
      result = firstResult;
    }
    if (
      result &
      (DOCUMENT_POSITION_DISCONNECTED | DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC)
    ) {
      return result;
    }
    return validateDocumentPositionWithFiberTree(
      result,
      fragmentFiber,
      firstFiber,
      lastFiber,
      otherNode,
    )
      ? result
      : DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
  }

  scrollIntoView(alignToTop?: boolean): void {
    if (typeof alignToTop === 'object') {
      throw new Error(
        'FragmentInstance.scrollIntoView() does not support ' +
          'scrollIntoViewOptions. Use the alignToTop boolean instead.',
      );
    }
    const fragmentFiber = this._fragmentFiber;
    const children = getFragmentChildren(fragmentFiber);
    const resolvedAlignToTop = alignToTop !== false;
    const scrollTo = fiber => {
      if (fiber.tag === HostText) {
        scrollTextNodeIntoView(
          getInstanceFromHostFiber(fiber),
          resolvedAlignToTop,
        );
      } else {
        getInstanceFromHostFiber(fiber).scrollIntoView(alignToTop);
      }
    };
    if (children.length > 0) {
      // Every child is scrolled to, ending with the one to align with: the
      // first for the top, the last for the bottom.
      if (resolvedAlignToTop) {
        children.reverse();
      }
      children.forEach(scrollTo);
      return;
    }
    // An empty fragment scrolls to where it would be: its next or previous
    // host sibling, or its parent.
    const siblings = getFragmentInstanceOrTextInstanceSiblings(fragmentFiber);
    const previous = siblings[0];
    const next = siblings[1];
    const targetFiber = resolvedAlignToTop
      ? next ||
        previous ||
        getFragmentParentInstanceOrContainerFiber(fragmentFiber)
      : previous || next;
    if (targetFiber === null) {
      return;
    }
    const target = getInstanceFromHostFiber(targetFiber);
    if (target.nodeType === DOCUMENT_FRAGMENT_NODE) {
      const host = 'host' in target ? target.host : null;
      if (host !== null) {
        host.scrollIntoView(alignToTop);
      } else if (__DEV__) {
        console.warn(
          'You are attempting to scroll a FragmentInstance that is only ' +
            'mounted inside a detached DocumentFragment. No scroll was ' +
            'performed.',
        );
      }
    } else if (target.nodeType !== DOCUMENT_NODE) {
      scrollTo(targetFiber);
    }
  }
}

// reactFragments on a host node holds the fragment instances it is a child of.
function addFragmentHandleToInstance(instance, fragmentInstance) {
  if (instance.reactFragments == null) {
    instance.reactFragments = new Set();
  }
  instance.reactFragments.add(fragmentInstance);
}

export function createFragmentInstance(
  fragmentFiber: Fiber,
): FragmentInstanceType {
  const fragmentInstance: any = new FragmentInstance(fragmentFiber);
  traverseFragmentInstancesAndTextInstances(fragmentFiber, child => {
    addFragmentHandleToInstance(
      getInstanceFromHostFiber(child),
      fragmentInstance,
    );
    return false;
  });
  return fragmentInstance;
}

export function updateFragmentInstanceFiber(
  fragmentFiber: Fiber,
  instance: FragmentInstanceType,
): void {
  instance._fragmentFiber = fragmentFiber;
}

const isSamePendingUnobserve = (pending, fragmentInstance, observer, instance) =>
  pending.fragmentInstance === fragmentInstance &&
  pending.observer === observer &&
  pending.instance === instance;

export function commitNewChildToFragmentInstance(
  childInstance: Instance | Text,
  fragmentInstance: FragmentInstanceType,
): void {
  forEachStoredListener(fragmentInstance, childInstance, 'addEventListener');
  if (childInstance.nodeType === TEXT_NODE) {
    return;
  }
  const observers = fragmentInstance._observers;
  if (observers !== null) {
    observers.forEach(observer => {
      // A child that was removed and is back before the paint stays observed.
      pendingIntersectionUnobserves = pendingIntersectionUnobserves.filter(
        pending =>
          !isSamePendingUnobserve(
            pending,
            fragmentInstance,
            observer,
            childInstance,
          ),
      );
      observer.observe(childInstance);
    });
  }
  addFragmentHandleToInstance(childInstance, fragmentInstance);
}

export function deleteChildFromFragmentInstance(
  childInstance: Instance | Text,
  fragmentInstance: FragmentInstanceType,
): void {
  forEachStoredListener(fragmentInstance, childInstance, 'removeEventListener');
  if (childInstance.nodeType === TEXT_NODE) {
    return;
  }
  const observers = fragmentInstance._observers;
  if (observers !== null) {
    observers.forEach(observer => {
      // Only an IntersectionObserver has a rootMargin.
      if (typeof observer.rootMargin !== 'string') {
        observer.unobserve(childInstance);
        return;
      }
      pendingIntersectionUnobserves.push({
        fragmentInstance,
        observer,
        instance: childInstance,
      });
      if (!intersectionUnobserveScheduled) {
        intersectionUnobserveScheduled = true;
        requestPostPaintCallback(() => {
          intersectionUnobserveScheduled = false;
          const pending = pendingIntersectionUnobserves;
          pendingIntersectionUnobserves = [];
          pending.forEach(item => item.observer.unobserve(item.instance));
        });
      }
    });
  }
  if (childInstance.reactFragments != null) {
    childInstance.reactFragments.delete(fragmentInstance);
  }
}

export function clearContainer(container: Container): void {
  const nodeType = container.nodeType;
  if (nodeType === DOCUMENT_NODE) {
    clearContainerSparingly(container);
  } else if (nodeType === ELEMENT_NODE) {
    const nodeName = container.nodeName;
    if (nodeName === 'HEAD' || nodeName === 'HTML' || nodeName === 'BODY') {
      clearContainerSparingly(container);
    } else {
      container.textContent = '';
    }
  }
}

const isStylesheetLink = node =>
  node.nodeName === 'LINK' && node.rel.toLowerCase() === 'stylesheet';

// Empties a document or one of its singletons, keeping the doctype, the html,
// head and body elements themselves (emptied the same way), scripts and styles.
function clearContainerSparingly(container) {
  let nextNode = container.firstChild;
  if (nextNode && nextNode.nodeType === DOCUMENT_TYPE_NODE) {
    nextNode = nextNode.nextSibling;
  }
  while (nextNode) {
    const node = nextNode;
    nextNode = nextNode.nextSibling;
    const nodeName = node.nodeName;
    if (nodeName === 'HTML' || nodeName === 'HEAD' || nodeName === 'BODY') {
      clearContainerSparingly(node);
      detachDeletedInstance(node);
    } else if (
      nodeName !== 'SCRIPT' &&
      nodeName !== 'STYLE' &&
      !isStylesheetLink(node)
    ) {
      container.removeChild(node);
    }
  }
}

function clearHead(head) {
  let node = head.firstChild;
  while (node) {
    const nextNode = node.nextSibling;
    const nodeName = node.nodeName;
    if (
      !isMarkedHoistable(node) &&
      nodeName !== 'SCRIPT' &&
      nodeName !== 'STYLE' &&
      !isStylesheetLink(node)
    ) {
      head.removeChild(node);
    }
    node = nextNode;
  }
}

export function bindInstance(
  instance: Instance,
  props: Props,
  internalInstanceHandle: mixed,
) {
  precacheFiberNode(internalInstanceHandle, instance);
  updateFiberProps(instance, props);
}

export const supportsHydration = true;

// The server emits hidden inputs for form actions, which no component rendered.
const isHiddenInput = node =>
  node.nodeType === ELEMENT_NODE &&
  node.nodeName === 'INPUT' &&
  node.type === 'hidden';

const hasAttributeValue = (element, name, value) =>
  element.getAttribute(name) === (value == null ? null : value);

// In a root or a singleton other scripts and extensions insert elements too, so
// a hoistable type only hydrates an element that is recognizably the same.
function isHydratableInRootOrSingleton(element, type, props) {
  switch (type) {
    case 'meta':
      // Only meta with itemprop is a host component; others are hoistables.
      return element.hasAttribute('itemprop');
    case 'link': {
      const rel = element.getAttribute('rel');
      return (
        !(rel === 'stylesheet' && element.hasAttribute('data-precedence')) &&
        rel === props.rel &&
        hasAttributeValue(element, 'href', props.href === '' ? null : props.href) &&
        hasAttributeValue(element, 'crossorigin', props.crossOrigin) &&
        hasAttributeValue(element, 'title', props.title)
      );
    }
    case 'style':
      return !element.hasAttribute('data-precedence');
    case 'script': {
      const src = element.getAttribute('src');
      return (
        (hasAttributeValue(element, 'src', props.src) &&
          hasAttributeValue(element, 'type', props.type) &&
          hasAttributeValue(element, 'crossorigin', props.crossOrigin)) ||
        // An async script that differs is a resource; any other is taken to be
        // this one, and the mismatch is reported.
        !(src && element.hasAttribute('async') && !element.hasAttribute('itemprop'))
      );
    }
    default:
      return true;
  }
}

export function canHydrateInstance(
  instance: HydratableInstance,
  type: string,
  props: Props,
  inRootOrSingleton: boolean,
): null | Instance {
  while (instance.nodeType === ELEMENT_NODE) {
    const element = instance;
    if (element.nodeName.toLowerCase() !== type.toLowerCase()) {
      if (!inRootOrSingleton && !isHiddenInput(element)) {
        return null;
      }
    } else if (!inRootOrSingleton) {
      if (type !== 'input' || element.type !== 'hidden') {
        return element;
      }
      if (__DEV__) {
        checkAttributeStringCoercion(props.name, 'name');
      }
      const name = props.name == null ? null : '' + props.name;
      // A hidden input of another name is one the server added: it is skipped.
      if (props.type === 'hidden' && element.getAttribute('name') === name) {
        return element;
      }
    } else if (
      !isMarkedHoistable(element) &&
      isHydratableInRootOrSingleton(element, type, props)
    ) {
      return element;
    }
    const nextInstance = getNextHydratableSibling(element);
    if (nextInstance === null) {
      break;
    }
    instance = nextInstance;
  }
  return null;
}

// The first hydratable of a node type from `instance` on. What precedes it can
// be skipped in a root or singleton, and hidden inputs where skipHiddenInputs.
function findHydratableOfNodeType(
  instance,
  nodeType,
  inRootOrSingleton,
  skipHiddenInputs,
) {
  while (instance.nodeType !== nodeType) {
    if (!inRootOrSingleton && !(skipHiddenInputs && isHiddenInput(instance))) {
      return null;
    }
    instance = getNextHydratableSibling(instance);
    if (instance === null) {
      return null;
    }
  }
  return instance;
}

export function canHydrateTextInstance(
  instance: HydratableInstance,
  text: string,
  inRootOrSingleton: boolean,
): null | TextInstance {
  // The server emits no text node for an empty string.
  return text === ''
    ? null
    : findHydratableOfNodeType(instance, TEXT_NODE, inRootOrSingleton, true);
}

export function canHydrateActivityInstance(
  instance: HydratableInstance,
  inRootOrSingleton: boolean,
): null | ActivityInstance {
  const comment = findHydratableOfNodeType(
    instance,
    COMMENT_NODE,
    inRootOrSingleton,
    true,
  );
  return comment !== null && comment.data === ACTIVITY_START_DATA
    ? comment
    : null;
}

export function canHydrateSuspenseInstance(
  instance: HydratableInstance,
  inRootOrSingleton: boolean,
): null | SuspenseInstance {
  const comment = findHydratableOfNodeType(
    instance,
    COMMENT_NODE,
    inRootOrSingleton,
    true,
  );
  return comment !== null && comment.data !== ACTIVITY_START_DATA
    ? comment
    : null;
}

export function isSuspenseInstancePending(instance: SuspenseInstance): boolean {
  return (
    instance.data === SUSPENSE_PENDING_START_DATA ||
    instance.data === SUSPENSE_QUEUED_START_DATA
  );
}

// A pending boundary of a document that finished loading will never be
// completed by the server: it failed.
export function isSuspenseInstanceFallback(
  instance: SuspenseInstance,
): boolean {
  return (
    instance.data === SUSPENSE_FALLBACK_START_DATA ||
    (instance.data === SUSPENSE_PENDING_START_DATA &&
      instance.ownerDocument.readyState !== 'loading')
  );
}

// The server writes the error of a client-rendered boundary into the dataset
// of the <template> that follows the boundary's start comment.
export function getSuspenseInstanceFallbackErrorDetails(
  instance: SuspenseInstance,
): {
  digest?: null | string,
  message?: string,
  stack?: string,
  componentStack?: string,
} {
  const dataset = (instance.nextSibling && instance.nextSibling.dataset) || {};
  if (__DEV__) {
    return {
      message: dataset.msg,
      digest: dataset.dgst,
      stack: dataset.stck,
      componentStack: dataset.cstck,
    };
  }
  return {digest: dataset.dgst};
}

// The server's runtime calls instance._reactRetry when it completes or fails the boundary.
export function registerSuspenseInstanceRetry(
  instance: SuspenseInstance,
  callback: () => void,
) {
  const ownerDocument = instance.ownerDocument;
  if (instance.data === SUSPENSE_QUEUED_START_DATA) {
    instance._reactRetry = callback;
  } else if (
    instance.data !== SUSPENSE_PENDING_START_DATA ||
    ownerDocument.readyState !== 'loading'
  ) {
    callback();
  } else {
    // Still streaming: retried at the latest when the document is complete.
    const listener = () => {
      callback();
      ownerDocument.removeEventListener('DOMContentLoaded', listener);
    };
    ownerDocument.addEventListener('DOMContentLoaded', listener);
    instance._reactRetry = listener;
  }
}

const isFormStateMarkerData = data =>
  data === FORM_STATE_IS_MATCHING || data === FORM_STATE_IS_NOT_MATCHING;

export function canHydrateFormStateMarker(
  instance: HydratableInstance,
  inRootOrSingleton: boolean,
): null | FormStateMarkerInstance {
  const comment = findHydratableOfNodeType(
    instance,
    COMMENT_NODE,
    inRootOrSingleton,
    false,
  );
  return comment !== null && isFormStateMarkerData(comment.data)
    ? comment
    : null;
}

export function isFormStateMarkerMatching(
  markerInstance: FormStateMarkerInstance,
): boolean {
  return markerInstance.data === FORM_STATE_IS_MATCHING;
}

// The node itself or its first following sibling that can hydrate: an element,
// a text, a boundary start or a form state marker. Null at the end of the
// parent or of the boundary the node is in.
function getNextHydratable(node) {
  for (; node != null; node = node.nextSibling) {
    const nodeType = node.nodeType;
    if (nodeType === ELEMENT_NODE || nodeType === TEXT_NODE) {
      break;
    }
    if (nodeType === COMMENT_NODE) {
      const data = node.data;
      if (isBoundaryStartData(data) || isFormStateMarkerData(data)) {
        break;
      }
      if (isBoundaryEndData(data)) {
        return null;
      }
    }
  }
  return node;
}

export function getNextHydratableSibling(
  instance: HydratableInstance,
): null | HydratableInstance {
  return getNextHydratable(instance.nextSibling);
}

export function getFirstHydratableChild(
  parentInstance: Instance,
): null | HydratableInstance {
  return getNextHydratable(parentInstance.firstChild);
}

export function getFirstHydratableChildWithinContainer(
  parentContainer: Container,
): null | HydratableInstance {
  return getNextHydratable(
    getContainerElement(parentContainer).firstChild,
  );
}

export function getFirstHydratableChildWithinActivityInstance(
  parentInstance: ActivityInstance,
): null | HydratableInstance {
  return getNextHydratable(parentInstance.nextSibling);
}

export function getFirstHydratableChildWithinSuspenseInstance(
  parentInstance: SuspenseInstance,
): null | HydratableInstance {
  return getNextHydratable(parentInstance.nextSibling);
}

// Where hydration goes on after the children of <head>, which lie elsewhere in the document.
let previousHydratableOnEnteringScopedSingleton = null;

export function getFirstHydratableChildWithinSingleton(
  type: string,
  singletonInstance: Instance,
  currentHydratableInstance: null | HydratableInstance,
): null | HydratableInstance {
  if (isSingletonScope(type)) {
    previousHydratableOnEnteringScopedSingleton = currentHydratableInstance;
    return getNextHydratable(singletonInstance.firstChild);
  }
  return currentHydratableInstance;
}

export function getNextHydratableSiblingAfterSingleton(
  type: string,
  currentHydratableInstance: null | HydratableInstance,
): null | HydratableInstance {
  if (isSingletonScope(type)) {
    const previous = previousHydratableOnEnteringScopedSingleton;
    previousHydratableOnEnteringScopedSingleton = null;
    return previous;
  }
  return currentHydratableInstance;
}

export function describeHydratableInstanceForDevWarnings(
  instance: HydratableInstance,
): string | {type: string, props: $ReadOnly<Props>} {
  if (instance.nodeType === ELEMENT_NODE) {
    return {
      type: instance.nodeName.toLowerCase(),
      props: getPropsFromElement(instance),
    };
  }
  if (instance.nodeType === COMMENT_NODE) {
    return {
      type: instance.data === ACTIVITY_START_DATA ? 'Activity' : 'Suspense',
      props: {},
    };
  }
  return instance.nodeValue;
}

export function validateHydratableInstance(
  type: string,
  props: Props,
  hostContext: HostContext,
): boolean {
  if (__DEV__) {
    return validateDOMNesting(type, hostContext.ancestorInfo);
  }
  return true;
}

export function hydrateInstance(
  instance: Instance,
  type: string,
  props: Props,
  hostContext: HostContext,
  internalInstanceHandle: Object,
): boolean {
  precacheFiberNode(internalInstanceHandle, instance);
  updateFiberProps(instance, props);
  return hydrateProperties(instance, type, props, hostContext);
}

export function diffHydratedPropsForDevWarnings(
  instance: Instance,
  type: string,
  props: Props,
  hostContext: HostContext,
): null | $ReadOnly<Props> {
  return diffHydratedProperties(instance, type, props, hostContext);
}

export function validateHydratableTextInstance(
  text: string,
  hostContext: HostContext,
): boolean {
  if (__DEV__) {
    const ancestorInfo = hostContext.ancestorInfo;
    if (ancestorInfo.current != null) {
      return validateTextNesting(
        text,
        ancestorInfo.current.tag,
        ancestorInfo.implicitRootScope,
      );
    }
  }
  return true;
}

export function hydrateTextInstance(
  textInstance: TextInstance,
  text: string,
  internalInstanceHandle: Object,
  parentInstanceProps: null | Props,
): boolean {
  precacheFiberNode(internalInstanceHandle, textInstance);
  return hydrateText(textInstance, text, parentInstanceProps);
}

export function diffHydratedTextForDevWarnings(
  textInstance: TextInstance,
  text: string,
  parentProps: null | Props,
): null | string {
  return parentProps === null || parentProps.suppressHydrationWarning !== true
    ? diffHydratedText(textInstance, text)
    : null;
}

export function hydrateActivityInstance(
  activityInstance: ActivityInstance,
  internalInstanceHandle: Object,
) {
  precacheFiberNode(internalInstanceHandle, activityInstance);
}

export function hydrateSuspenseInstance(
  suspenseInstance: SuspenseInstance,
  internalInstanceHandle: Object,
) {
  precacheFiberNode(internalInstanceHandle, suspenseInstance);
}

function getNextHydratableInstanceAfterHydrationBoundary(boundary) {
  let next = null;
  forEachNodeOfBoundary(boundary, noop, endNode => {
    next = getNextHydratableSibling(endNode);
  });
  return next;
}

export function getNextHydratableInstanceAfterActivityInstance(
  activityInstance: ActivityInstance,
): null | HydratableInstance {
  return getNextHydratableInstanceAfterHydrationBoundary(activityInstance);
}

export function getNextHydratableInstanceAfterSuspenseInstance(
  suspenseInstance: SuspenseInstance,
): null | HydratableInstance {
  return getNextHydratableInstanceAfterHydrationBoundary(suspenseInstance);
}

// The start comment of the dehydrated boundary that a node is a direct child of, if any.
export function getParentHydrationBoundary(
  targetInstance: Node,
): null | SuspenseInstance | ActivityInstance {
  let depth = 0;
  for (
    let node = targetInstance.previousSibling;
    node;
    node = node.previousSibling
  ) {
    if (node.nodeType !== COMMENT_NODE) {
      continue;
    }
    const data = node.data;
    if (isBoundaryStartData(data)) {
      if (depth === 0) {
        return node;
      }
      depth--;
    } else if (isBoundaryEndData(data)) {
      depth++;
    }
  }
  return null;
}

export function commitHydratedContainer(container: Container): void {
  retryIfBlockedOn(container);
}

export function commitHydratedActivityInstance(
  activityInstance: ActivityInstance,
): void {
  retryIfBlockedOn(activityInstance);
}

export function commitHydratedSuspenseInstance(
  suspenseInstance: SuspenseInstance,
): void {
  retryIfBlockedOn(suspenseInstance);
}

export function flushHydrationEvents(): void {
  if (enableHydrationChangeEvent) {
    flushEventReplaying();
  }
}

// What follows the children of a form or button may be the hidden inputs the server added.
export function shouldDeleteUnhydratedTailInstances(
  parentType: string,
): boolean {
  return parentType !== 'form' && parentType !== 'button';
}

export const supportsTestSelectors = true;

export function findFiberRoot(node: Instance): null | FiberRoot {
  const queue = [node];
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    if (isContainerMarkedAsRoot(current)) {
      return getInstanceFromNodeDOMTree(current);
    }
    queue.push(...current.children);
  }
  return null;
}

const toBoundingRect = rect => ({
  x: rect.left,
  y: rect.top,
  width: rect.width,
  height: rect.height,
});

export function getBoundingRect(node: Instance): BoundingRect {
  return toBoundingRect(node.getBoundingClientRect());
}

export function matchAccessibilityRole(node: Instance, role: string): boolean {
  return !!hasRole(node, role);
}

// The text directly inside a host element, without that of its descendants.
export function getTextContent(fiber: Fiber): string | null {
  switch (fiber.tag) {
    case HostHoistable:
    case HostSingleton:
    case HostComponent: {
      let textContent = '';
      const childNodes = fiber.stateNode.childNodes;
      for (let i = 0; i < childNodes.length; i++) {
        if (childNodes[i].nodeType === TEXT_NODE) {
          textContent += childNodes[i].textContent;
        }
      }
      return textContent;
    }
    case HostText:
      return fiber.stateNode.textContent;
  }
  return null;
}

export function isHiddenSubtree(fiber: Fiber): boolean {
  return fiber.tag === HostComponent && fiber.memoizedProps.hidden === true;
}

export function setFocusIfFocusable(
  node: Instance,
  focusOptions?: FocusOptions,
): boolean {
  const ownerDocument = node.ownerDocument;
  if (ownerDocument.activeElement === node) {
    return true;
  }
  // focus() does not say whether it worked, and activeElement cannot tell when
  // the node is not in the document: a focus event is the evidence.
  let didFocus = false;
  const handleFocus = () => {
    didFocus = true;
  };
  try {
    ownerDocument.addEventListener('focus', handleFocus, true);
    (node.focus || HTMLElement.prototype.focus).call(node, focusOptions);
  } finally {
    ownerDocument.removeEventListener('focus', handleFocus, true);
  }
  return didFocus;
}

export function setupIntersectionObserver(
  targets: Array<Instance>,
  callback: ObserveVisibleRectsCallback,
  options?: IntersectionObserverOptions,
): {
  disconnect: () => void,
  observe: (instance: Instance) => void,
  unobserve: (instance: Instance) => void,
} {
  // target -> {rect, ratio}, as last reported.
  const rectRatioCache = new Map();
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      rectRatioCache.set(entry.target, {
        rect: toBoundingRect(entry.boundingClientRect),
        ratio: entry.intersectionRatio,
      });
    });
    callback(Array.from(rectRatioCache.values()));
  }, options);
  const observe = target => {
    rectRatioCache.set(target, {rect: getBoundingRect(target), ratio: 0});
    observer.observe(target);
  };
  targets.forEach(observe);
  return {
    disconnect: () => observer.disconnect(),
    observe,
    unobserve: target => {
      rectRatioCache.delete(target);
      observer.unobserve(target);
    },
  };
}

// The first frame callback runs before the paint, the second after it.
export function requestPostPaintCallback(callback: (time: number) => void) {
  localRequestAnimationFrame(() => {
    localRequestAnimationFrame(time => callback(time));
  });
}

export const supportsSingletons = true;

export function isHostSingletonType(type: string): boolean {
  return type === 'html' || type === 'head' || type === 'body';
}

export function resolveSingletonInstance(
  type: string,
  props: Props,
  rootContainerInstance: Container,
  hostContext: HostContext,
  validateDOMNestingDev: boolean,
): Instance {
  if (__DEV__) {
    if (validateDOMNestingDev) {
      validateDOMNesting(type, hostContext.ancestorInfo);
    }
  }
  const ownerDocument = getOwnerDocumentFromRootContainer(
    rootContainerInstance,
  );
  if (type === 'html') {
    if (!ownerDocument.documentElement) {
      throw new Error(
        'React expected an <html> element (document.documentElement) to exist in the Document but one was' +
          ' not found. React never removes the documentElement for any Document it renders into so' +
          ' the cause is likely in some other script running on this page.',
      );
    }
    return ownerDocument.documentElement;
  }
  if (type === 'head') {
    if (!ownerDocument.head) {
      throw new Error(
        'React expected a <head> element (document.head) to exist in the Document but one was' +
          ' not found. React never removes the head for any Document it renders into so' +
          ' the cause is likely in some other script running on this page.',
      );
    }
    return ownerDocument.head;
  }
  if (type === 'body') {
    if (!ownerDocument.body) {
      throw new Error(
        'React expected a <body> element (document.body) to exist in the Document but one was' +
          ' not found. React never removes the body for any Document it renders into so' +
          ' the cause is likely in some other script running on this page.',
      );
    }
    return ownerDocument.body;
  }
  throw new Error(
    'resolveSingletonInstance was called with an element type that is not supported. This is a bug in React.',
  );
}

function removeAllAttributes(instance) {
  const attributes = instance.attributes;
  while (attributes.length) {
    instance.removeAttributeNode(attributes[0]);
  }
}

export function acquireSingletonInstance(
  type: string,
  props: Props,
  instance: Instance,
  internalInstanceHandle: Object,
): void {
  if (__DEV__) {
    if (
      !isContainerMarkedAsRoot(instance) &&
      getInstanceFromNodeDOMTree(instance)
    ) {
      const tagName = instance.tagName.toLowerCase();
      console.error(
        'You are mounting a new %s component when a previous one has not first unmounted. It is an' +
          ' error to render more than one %s component at a time and attributes and children of these' +
          ' components will likely fail in unpredictable ways. Please only render a single instance of' +
          ' <%s> and if you need to mount a new one, ensure any previous ones have unmounted first.',
        tagName,
        tagName,
        tagName,
      );
    }
    if (!isHostSingletonType(type)) {
      console.error(
        'acquireSingletonInstance was called with an element type that is not supported. This is a bug in React.',
      );
    }
  }
  removeAllAttributes(instance);
  setInitialProperties(instance, type, props);
  precacheFiberNode(internalInstanceHandle, instance);
  updateFiberProps(instance, props);
}

export function releaseSingletonInstance(
  instance: Instance,
  type: SingletonType,
  props: Props,
): void {
  clearSingletonProperties(instance, type, props);
  if (props.dangerouslySetInnerHTML != null) {
    instance.textContent = '';
  }
  clearClickListener(instance);
  detachDeletedInstance(instance);
}

function clearSingletonPreambleContribution(instance) {
  removeAllAttributes(instance);
  detachDeletedInstance(instance);
}

export const supportsResources = true;

// Bits of a stylesheet resource's state.loading.
const NotLoaded = 0b000;
const Loaded = 0b001;
const Errored = 0b010;
const Settled = 0b011;
const Inserted = 0b100;

// Hoistables of one commit hydrate from the same scan of the document.
export function prepareToCommitHoistables() {
  tagCaches = null;
}

// The props of the preloads React made, by resource key (or by selector for
// what is no style or script): a resource of that key adopts their fetch options.
const preloadPropsMap = new Map();
const preconnectsSet = new Set();

export function getHoistableRoot(container: Container): HoistableRoot {
  if (typeof container.getRootNode === 'function') {
    const rootNode = container.getRootNode();
    if (
      rootNode.nodeType === DOCUMENT_NODE ||
      rootNode.nodeType === DOCUMENT_FRAGMENT_NODE
    ) {
      return rootNode;
    }
  }
  return getOwnerDocumentFromRootContainer(container);
}

function getDocumentFromRoot(root) {
  return root.ownerDocument || root;
}

// Another copy of the renderer may have installed its dispatcher before: it is called first.
const previousDispatcher = ReactDOMSharedInternals.d;
ReactDOMSharedInternals.d = {
  f: flushSyncWork,
  r: requestFormReset,
  D: prefetchDNS,
  C: preconnect,
  L: preload,
  m: preloadModule,
  X: preinitScript,
  S: preinitStyle,
  M: preinitModuleScript,
};

function flushSyncWork() {
  const previousWasRendering = previousDispatcher.f();
  const wasRendering = flushSyncWorkOnAllRoots();
  return previousWasRendering || wasRendering;
}

function requestFormReset(form) {
  const formInst = getInstanceFromNodeDOMTree(form);
  if (
    formInst !== null &&
    formInst.tag === HostComponent &&
    formInst.type === 'form'
  ) {
    requestFormResetOnFiber(formInst);
  } else {
    // Not this renderer's form.
    previousDispatcher.r(form);
  }
}

// Resource hints outside a render go to the global document.
const globalDocument = typeof document === 'undefined' ? null : document;

const escapeValue = escapeSelectorAttributeValueInsideDoubleQuotes;

function appendHoistableLink(ownerDocument, props, tracksLoad) {
  const instance = ownerDocument.createElement('link');
  if (tracksLoad) {
    markNodeAsPendingLoad(instance);
    instance.onload = instance.onerror = () =>
      clearPendingLoadOnNode(instance);
  }
  setInitialProperties(instance, 'link', props);
  markNodeAsHoistable(instance);
  ownerDocument.head.appendChild(instance);
  return instance;
}

function preconnectAs(rel, href, crossOrigin) {
  const ownerDocument = globalDocument;
  if (ownerDocument && typeof href === 'string' && href) {
    let key = `link[rel="${rel}"][href="${escapeValue(href)}"]`;
    if (typeof crossOrigin === 'string') {
      key += `[crossorigin="${crossOrigin}"]`;
    }
    if (!preconnectsSet.has(key)) {
      preconnectsSet.add(key);
      if (ownerDocument.querySelector(key) === null) {
        appendHoistableLink(ownerDocument, {rel, crossOrigin, href}, false);
      }
    }
  }
}

function prefetchDNS(href) {
  previousDispatcher.D(href);
  preconnectAs('dns-prefetch', href, null);
}

function preconnect(href, crossOrigin) {
  previousDispatcher.C(href, crossOrigin);
  preconnectAs('preconnect', href, crossOrigin);
}

function preload(href, as, options) {
  previousDispatcher.L(href, as, options);
  const ownerDocument = globalDocument;
  if (!ownerDocument || !href || !as) {
    return;
  }
  // A responsive image is identified by its srcset and sizes, not its href.
  const imageSrcSet = as === 'image' && options ? options.imageSrcSet : null;
  let preloadSelector = `link[rel="preload"][as="${escapeValue(as)}"]`;
  if (imageSrcSet) {
    preloadSelector += `[imagesrcset="${escapeValue(imageSrcSet)}"]`;
    if (typeof options.imageSizes === 'string') {
      preloadSelector += `[imagesizes="${escapeValue(options.imageSizes)}"]`;
    }
  } else {
    preloadSelector += `[href="${escapeValue(href)}"]`;
  }
  const key =
    as === 'style'
      ? getStyleKey(href)
      : as === 'script'
        ? getScriptKey(href)
        : preloadSelector;
  if (preloadPropsMap.has(key)) {
    return;
  }
  const preloadProps = Object.assign(
    {rel: 'preload', href: imageSrcSet ? undefined : href, as},
    options,
  );
  preloadPropsMap.set(key, preloadProps);
  if (
    ownerDocument.querySelector(preloadSelector) !== null ||
    // The resource itself is in the document already.
    (as === 'style' &&
      ownerDocument.querySelector(getStylesheetSelectorFromKey(key))) ||
    (as === 'script' &&
      ownerDocument.querySelector(getScriptSelectorFromKey(key)))
  ) {
    return;
  }
  appendHoistableLink(ownerDocument, preloadProps, as === 'style');
}

const scriptLikeDestinations = new Set([
  'audioworklet',
  'paintworklet',
  'serviceworker',
  'sharedworker',
  'worker',
  'script',
]);

function preloadModule(href, options) {
  previousDispatcher.m(href, options);
  const ownerDocument = globalDocument;
  if (!ownerDocument || !href) {
    return;
  }
  const as = options && typeof options.as === 'string' ? options.as : 'script';
  const preloadSelector = `link[rel="modulepreload"][as="${escapeValue(as)}"][href="${escapeValue(href)}"]`;
  const isScriptLike = scriptLikeDestinations.has(as);
  const key = isScriptLike ? getScriptKey(href) : preloadSelector;
  if (preloadPropsMap.has(key)) {
    return;
  }
  const props = Object.assign({rel: 'modulepreload', href}, options);
  preloadPropsMap.set(key, props);
  if (
    ownerDocument.querySelector(preloadSelector) === null &&
    !(
      isScriptLike &&
      ownerDocument.querySelector(getScriptSelectorFromKey(key))
    )
  ) {
    appendHoistableLink(ownerDocument, props, false);
  }
}

function createResource(type, state) {
  return {type, instance: null, count: 0, state};
}

// A stylesheet link that is not in the document yet. Its _p settles when it
// has loaded or failed, which a commit that inserts it waits for.
function createStylesheetLink(ownerDocument, stylesheetProps, key) {
  const preloadProps = preloadPropsMap.get(key);
  if (preloadProps) {
    adoptPreloadPropsForStylesheet(stylesheetProps, preloadProps);
  }
  const link = ownerDocument.createElement('link');
  markNodeAsHoistable(link);
  link._p = new Promise((resolve, reject) => {
    link.onload = resolve;
    link.onerror = reject;
  });
  setInitialProperties(link, 'link', stylesheetProps);
  return link;
}

function appendHoistableScript(ownerDocument, scriptProps) {
  const instance = ownerDocument.createElement('script');
  markNodeAsHoistable(instance);
  // 'link' on purpose: a script resource's props are set without the script tag's own handling.
  setInitialProperties(instance, 'link', scriptProps);
  ownerDocument.head.appendChild(instance);
  return instance;
}

function preinitStyle(href, precedence, options) {
  previousDispatcher.S(href, precedence, options);
  const ownerDocument = globalDocument;
  if (!ownerDocument || !href) {
    return;
  }
  const styles = getResourcesFromRoot(ownerDocument).hoistableStyles;
  const key = getStyleKey(href);
  precedence = precedence || 'default';
  if (styles.get(key)) {
    return;
  }
  const resource = createResource('stylesheet', {
    loading: NotLoaded,
    preload: null,
  });
  const state = resource.state;
  let instance = ownerDocument.querySelector(getStylesheetSelectorFromKey(key));
  if (instance) {
    state.loading = Loaded | Inserted;
  } else {
    instance = createStylesheetLink(
      ownerDocument,
      Object.assign(
        {rel: 'stylesheet', href, 'data-precedence': precedence},
        options,
      ),
      key,
    );
    instance.addEventListener('load', () => {
      state.loading |= Loaded;
    });
    instance.addEventListener('error', () => {
      state.loading |= Errored;
    });
    state.loading |= Inserted;
    insertStylesheet(instance, precedence, ownerDocument);
  }
  resource.instance = instance;
  resource.count = 1;
  styles.set(key, resource);
}

function preinitScriptWithProps(src, scriptProps, options) {
  const ownerDocument = globalDocument;
  if (!ownerDocument || !src) {
    return;
  }
  const scripts = getResourcesFromRoot(ownerDocument).hoistableScripts;
  const key = getScriptKey(src);
  if (scripts.get(key)) {
    return;
  }
  const resource = createResource('script', null);
  resource.instance = ownerDocument.querySelector(getScriptSelectorFromKey(key));
  if (!resource.instance) {
    Object.assign(scriptProps, options);
    const preloadProps = preloadPropsMap.get(key);
    if (preloadProps) {
      adoptPreloadPropsForScript(scriptProps, preloadProps);
    }
    resource.instance = appendHoistableScript(ownerDocument, scriptProps);
  }
  resource.count = 1;
  scripts.set(key, resource);
}

function preinitScript(src, options) {
  previousDispatcher.X(src, options);
  preinitScriptWithProps(src, {src, async: true}, options);
}

function preinitModuleScript(src, options) {
  previousDispatcher.M(src, options);
  preinitScriptWithProps(src, {src, async: true, type: 'module'}, options);
}

function getOrCreateResource(resources, key, type) {
  let resource = resources.get(key);
  if (!resource) {
    resource = createResource(type, null);
    resources.set(key, resource);
  }
  return resource;
}

// The resource that a hoistable fiber of this type stands for: null for one
// that is an instance of its own, a 'void' resource for one that renders nothing.
export function getResource(
  type: string,
  currentProps: any,
  pendingProps: any,
  currentResource: null | Resource,
): null | Resource {
  const currentContainer = getCurrentRootHostContainer();
  const resourceRoot = currentContainer
    ? getHoistableRoot(currentContainer)
    : null;
  if (!resourceRoot) {
    throw new Error(
      '"resourceRoot" was expected to exist. This is a bug in React.',
    );
  }
  switch (type) {
    case 'meta':
    case 'title':
      return null;
    case 'style':
      return typeof pendingProps.precedence === 'string' &&
        typeof pendingProps.href === 'string'
        ? getOrCreateResource(
            getResourcesFromRoot(resourceRoot).hoistableStyles,
            getStyleKey(pendingProps.href),
            'style',
          )
        : createResource('void', null);
    case 'link': {
      const isStylesheet =
        pendingProps.rel === 'stylesheet' &&
        typeof pendingProps.href === 'string' &&
        typeof pendingProps.precedence === 'string';
      const resource = isStylesheet
        ? getStylesheetResource(resourceRoot, pendingProps)
        : null;
      // A fiber does not change between a stylesheet resource and another link.
      if (currentProps && (currentResource === null) === isStylesheet) {
        let diff = '';
        if (__DEV__) {
          // A blank line separates the message from the two described links.
          diff =
            '\n\n  - ' +
            describeLinkForResourceErrorDEV(currentProps) +
            '\n  + ' +
            describeLinkForResourceErrorDEV(pendingProps);
        }
        if (isStylesheet) {
          throw new Error(
            'Expected <link> not to update to be updated to a stylesheet with precedence.' +
              ' Check the `rel`, `href`, and `precedence` props of this component.' +
              ' Alternatively, check whether two different <link> components render in the same slot or share the same key.' +
              diff,
          );
        }
        throw new Error(
          'Expected stylesheet with precedence to not be updated to a different kind of <link>.' +
            ' Check the `rel`, `href`, and `precedence` props of this component.' +
            ' Alternatively, check whether two different <link> components render in the same slot or share the same key.' +
            diff,
        );
      }
      return resource;
    }
    case 'script': {
      const async = pendingProps.async;
      const src = pendingProps.src;
      return typeof src === 'string' &&
        async &&
        typeof async !== 'function' &&
        typeof async !== 'symbol'
        ? getOrCreateResource(
            getResourcesFromRoot(resourceRoot).hoistableScripts,
            getScriptKey(src),
            'script',
          )
        : createResource('void', null);
    }
    default:
      throw new Error(
        `getResource encountered a type it did not expect: "${type}". this is a bug in React.`,
      );
  }
}

function getStylesheetResource(resourceRoot, props) {
  const key = getStyleKey(props.href);
  const styles = getResourcesFromRoot(resourceRoot).hoistableStyles;
  let resource = styles.get(key);
  if (resource) {
    return resource;
  }
  resource = createResource('stylesheet', {loading: NotLoaded, preload: null});
  styles.set(key, resource);
  const ownerDocument = getDocumentFromRoot(resourceRoot);
  const instance = ownerDocument.querySelector(
    getStylesheetSelectorFromKey(key),
  );
  if (instance) {
    // Without _p the link was not made by this React (the server rendered it):
    // it is taken for loaded. With it, the commit that suspends on it tracks it.
    if (!instance._p) {
      resource.instance = instance;
      resource.state.loading = Loaded | Inserted;
    }
  } else {
    // The stylesheet is fetched during render and inserted at commit.
    let preloadProps = preloadPropsMap.get(key);
    if (!preloadProps) {
      preloadProps = {
        rel: 'preload',
        as: 'style',
        href: props.href,
        crossOrigin: props.crossOrigin,
        integrity: props.integrity,
        media: props.media,
        hrefLang: props.hrefLang,
        referrerPolicy: props.referrerPolicy,
      };
      preloadPropsMap.set(key, preloadProps);
    }
    preloadStylesheet(ownerDocument, key, preloadProps, resource.state);
  }
  return resource;
}

function describeLinkForResourceErrorDEV(props) {
  if (__DEV__) {
    let describedProps = 0;
    let description = '<link';
    ['rel', 'href', 'precedence'].forEach(name => {
      const value = props[name];
      if (typeof value === 'string') {
        describedProps++;
        description += ` ${name}="${value}"`;
      } else if (hasOwnProperty.call(props, name)) {
        describedProps++;
        const invalid = value === null ? 'null' : 'invalid type ' + typeof value;
        description +=
          name === 'precedence'
            ? ` precedence={${invalid}}`
            : ` ${name}="${invalid}"`;
      }
    });
    if (Object.getOwnPropertyNames(props).length > describedProps) {
      description += ' ...';
    }
    return description + ' />';
  }
  return '';
}

// Style keys are attribute selectors without brackets, script keys with them.
function getStyleKey(href) {
  return `href="${escapeValue(href)}"`;
}

function getStylesheetSelectorFromKey(key) {
  return `link[rel="stylesheet"][${key}]`;
}

function getScriptKey(src) {
  return `[src="${escapeValue(src)}"]`;
}

function getScriptSelectorFromKey(key) {
  return 'script[async]' + key;
}

function stylesheetPropsFromRawProps(rawProps) {
  return {
    ...rawProps,
    'data-precedence': rawProps.precedence,
    precedence: null,
  };
}

function preloadStylesheet(ownerDocument, key, preloadProps, state) {
  let instance = ownerDocument.querySelector(
    `link[rel="preload"][as="style"][${key}]`,
  );
  if (!instance) {
    instance = appendHoistableLink(ownerDocument, preloadProps, true);
  } else if (!isNodePendingLoad(instance)) {
    // A preload that the server rendered, or one that has settled: there is
    // nothing to listen to, and it is taken for loaded.
    state.loading = Loaded;
    return;
  }
  state.preload = instance;
  instance.addEventListener('load', () => (state.loading |= Loaded));
  instance.addEventListener('error', () => (state.loading |= Errored));
}

export function acquireResource(
  hoistableRoot: HoistableRoot,
  resource: Resource,
  props: any,
): null | Instance {
  resource.count++;
  const type = resource.type;
  if (resource.instance !== null) {
    if (
      type === 'stylesheet' &&
      (resource.state.loading & Inserted) === NotLoaded
    ) {
      resource.state.loading |= Inserted;
      insertStylesheet(resource.instance, props.precedence, hoistableRoot);
    }
    return resource.instance;
  }
  if (type === 'void') {
    return null;
  }
  const ownerDocument = getDocumentFromRoot(hoistableRoot);
  let key;
  let instance;
  // An element of the same key that is in the root already (the server's, or
  // one that was inserted without React) is adopted.
  if (type === 'style') {
    instance = hoistableRoot.querySelector(
      `style[data-href~="${escapeValue(props.href)}"]`,
    );
  } else if (type === 'stylesheet') {
    key = getStyleKey(props.href);
    instance = hoistableRoot.querySelector(getStylesheetSelectorFromKey(key));
  } else if (type === 'script') {
    key = getScriptKey(props.src);
    instance = hoistableRoot.querySelector(getScriptSelectorFromKey(key));
  } else {
    throw new Error(
      `acquireResource encountered a resource type it did not expect: "${type}". this is a bug in React.`,
    );
  }
  if (instance) {
    markNodeAsHoistable(instance);
  } else if (type === 'style') {
    instance = ownerDocument.createElement('style');
    markNodeAsHoistable(instance);
    setInitialProperties(instance, 'style', {
      ...props,
      'data-href': props.href,
      'data-precedence': props.precedence,
      href: null,
      precedence: null,
    });
    insertStylesheet(instance, props.precedence, hoistableRoot);
  } else if (type === 'stylesheet') {
    instance = createStylesheetLink(
      ownerDocument,
      stylesheetPropsFromRawProps(props),
      key,
    );
    insertStylesheet(instance, props.precedence, hoistableRoot);
  } else {
    let scriptProps = props;
    const preloadProps = preloadPropsMap.get(key);
    if (preloadProps) {
      scriptProps = {...props};
      adoptPreloadPropsForScript(scriptProps, preloadProps);
    }
    instance = appendHoistableScript(ownerDocument, scriptProps);
  }
  if (type === 'stylesheet') {
    resource.state.loading |= Inserted;
  }
  resource.instance = instance;
  return instance;
}

export function releaseResource(resource: Resource): void {
  resource.count--;
}

// Styles are ordered by precedence, in the order the precedences first appeared:
// after the last of the same precedence, else after all styles that have one,
// else first in the head or shadow root.
function insertStylesheet(instance, precedence, root) {
  const nodes = root.querySelectorAll(
    'link[rel="stylesheet"][data-precedence],style[data-precedence]',
  );
  let prior = null;
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].dataset.precedence === precedence) {
      prior = nodes[i];
    } else if (prior !== null) {
      break;
    }
  }
  if (prior === null && nodes.length) {
    prior = nodes[nodes.length - 1];
  }
  insertAfterOrFirst(instance, prior, root);
}

function insertAfterOrFirst(instance, prior, root) {
  if (prior) {
    prior.parentNode.insertBefore(instance, prior.nextSibling);
  } else {
    const parent = root.nodeType === DOCUMENT_NODE ? root.head : root;
    parent.insertBefore(instance, parent.firstChild);
  }
}

function adoptPreloadProps(props, preloadProps, names) {
  names.forEach(name => {
    if (props[name] == null) {
      props[name] = preloadProps[name];
    }
  });
}

function adoptPreloadPropsForStylesheet(stylesheetProps, preloadProps) {
  adoptPreloadProps(stylesheetProps, preloadProps, [
    'crossOrigin',
    'referrerPolicy',
    'title',
  ]);
}

function adoptPreloadPropsForScript(scriptProps, preloadProps) {
  adoptPreloadProps(scriptProps, preloadProps, [
    'crossOrigin',
    'referrerPolicy',
    'integrity',
  ]);
}

// ownerDocument -> Map of tag + key attribute value -> the elements of that tag
// which a hoistable may still hydrate. Reset before each commit.
let tagCaches = null;

export function hydrateHoistable(
  hoistableRoot: HoistableRoot,
  type: HoistableTagType,
  props: any,
  internalInstanceHandle: Object,
): Instance {
  const ownerDocument = getDocumentFromRoot(hoistableRoot);
  let instance;
  if (type === 'title') {
    instance = ownerDocument.getElementsByTagName('title')[0];
    if (
      !instance ||
      isOwnedInstance(instance) ||
      instance.namespaceURI === SVG_NAMESPACE ||
      instance.hasAttribute('itemprop')
    ) {
      instance = ownerDocument.createElement(type);
      ownerDocument.head.insertBefore(
        instance,
        ownerDocument.querySelector('head > title'),
      );
    }
    setInitialProperties(instance, type, props);
  } else if (type === 'link' || type === 'meta') {
    const isLink = type === 'link';
    const keyAttribute = isLink ? 'href' : 'content';
    const nodes = getHydratableHoistableCache(
      type,
      keyAttribute,
      ownerDocument,
    ).get(type + (props[keyAttribute] || ''));
    const index = nodes
      ? nodes.findIndex(node => {
          if (isLink) {
            return (
              hasAttributeValue(
                node,
                'href',
                props.href === '' ? null : props.href,
              ) &&
              hasAttributeValue(node, 'rel', props.rel) &&
              hasAttributeValue(node, 'title', props.title) &&
              hasAttributeValue(node, 'crossorigin', props.crossOrigin)
            );
          }
          if (__DEV__) {
            checkAttributeStringCoercion(props.content, 'content');
          }
          return (
            hasAttributeValue(
              node,
              'content',
              props.content == null ? null : '' + props.content,
            ) &&
            hasAttributeValue(node, 'name', props.name) &&
            hasAttributeValue(node, 'property', props.property) &&
            hasAttributeValue(node, 'http-equiv', props.httpEquiv) &&
            hasAttributeValue(node, 'charset', props.charSet)
          );
        })
      : -1;
    if (index !== -1) {
      instance = nodes.splice(index, 1)[0];
    } else {
      instance = ownerDocument.createElement(type);
      setInitialProperties(instance, type, props);
      ownerDocument.head.appendChild(instance);
    }
  } else {
    throw new Error(
      `getNodesForType encountered a type it did not expect: "${type}". This is a bug in React.`,
    );
  }
  precacheFiberNode(internalInstanceHandle, instance);
  markNodeAsHoistable(instance);
  return instance;
}

function getHydratableHoistableCache(type, keyAttribute, ownerDocument) {
  if (tagCaches === null) {
    tagCaches = new Map();
  }
  let cache = tagCaches.get(ownerDocument);
  if (!cache) {
    cache = new Map();
    tagCaches.set(ownerDocument, cache);
  }
  if (cache.has(type)) {
    return cache;
  }
  // The bare tag marks the scan as done; it is also the key of the elements
  // that have no key attribute.
  cache.set(type, null);
  const nodes = ownerDocument.getElementsByTagName(type);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (
      !isOwnedInstance(node) &&
      (type !== 'link' || node.getAttribute('rel') !== 'stylesheet') &&
      node.namespaceURI !== SVG_NAMESPACE
    ) {
      const key = type + (node.getAttribute(keyAttribute) || '');
      const existing = cache.get(key);
      if (existing) {
        existing.push(node);
      } else {
        cache.set(key, [node]);
      }
    }
  }
  return cache;
}

export function mountHoistable(
  hoistableRoot: HoistableRoot,
  type: HoistableTagType,
  instance: Instance,
): void {
  const ownerDocument = getDocumentFromRoot(hoistableRoot);
  // A new title goes before the others: the first title is the document's.
  ownerDocument.head.insertBefore(
    instance,
    type === 'title' ? ownerDocument.querySelector('head > title') : null,
  );
}

export function unmountHoistable(instance: Instance): void {
  instance.parentNode.removeChild(instance);
}

// Whether an element of this type and props is hoisted to the head or a
// resource. In DEV, one that is not and is rendered outside of any container
// element's scope (ancestorInfo.containerTagInScope) is reported, as it has no
// place to go.
export function isHostHoistableType(
  type: string,
  props: RawProps,
  hostContext: HostContext,
): boolean {
  let namespace = hostContext;
  let warnIfOutside = noop;
  if (__DEV__) {
    namespace = hostContext.context;
    if (!hostContext.ancestorInfo.containerTagInScope) {
      warnIfOutside = (...args) => console.error(...args);
    }
  }
  const hasLoadListeners = props.onLoad || props.onError;

  if (namespace === HostContextNamespaceSvg || props.itemProp != null) {
    if (__DEV__) {
      if (
        props.itemProp != null &&
        (type === 'meta' ||
          type === 'title' ||
          type === 'style' ||
          type === 'link' ||
          type === 'script')
      ) {
        warnIfOutside(
          'Cannot render a <%s> outside the main document if it has an `itemProp` prop. `itemProp` suggests the tag belongs to an' +
            ' `itemScope` which can appear anywhere in the DOM. If you were intending for React to hoist this <%s> remove the `itemProp` prop.' +
            ' Otherwise, try moving this tag into the <head> or <body> of the Document.',
          type,
          type,
        );
      }
    }
    return false;
  }
  switch (type) {
    case 'meta':
    case 'title':
      return true;
    case 'style':
      if (
        typeof props.precedence === 'string' &&
        typeof props.href === 'string' &&
        props.href !== ''
      ) {
        return true;
      }
      if (__DEV__) {
        warnIfOutside(
          'Cannot render a <style> outside the main document without knowing its precedence and a unique href key.' +
            ' React can hoist and deduplicate <style> tags if you provide a `precedence` prop along with an `href` prop that' +
            ' does not conflict with the `href` values used in any other hoisted <style> or <link rel="stylesheet" ...> tags. ' +
            ' Note that hoisting <style> tags is considered an advanced feature that most will not use directly.' +
            ' Consider moving the <style> tag to the <head> or consider adding a `precedence="default"` and `href="some unique resource identifier"`.',
        );
      }
      return false;
    case 'link': {
      const hasRelAndHref =
        typeof props.rel === 'string' &&
        typeof props.href === 'string' &&
        props.href !== '';
      const isStylesheet = props.rel === 'stylesheet';
      const hasPrecedence = typeof props.precedence === 'string';
      if (!hasRelAndHref || hasLoadListeners) {
        if (__DEV__) {
          if (isStylesheet && hasPrecedence) {
            validateLinkPropsForStyleResource(props);
          }
          if (!hasRelAndHref) {
            warnIfOutside(
              'Cannot render a <link> outside the main document without a `rel` and `href` prop.' +
                ' Try adding a `rel` and/or `href` prop to this <link> or moving the link into the <head> tag',
            );
          } else {
            warnIfOutside(
              'Cannot render a <link> with onLoad or onError listeners outside the main document.' +
                ' Try removing onLoad={...} and onError={...} or moving it into the root <head> tag or' +
                ' somewhere in the <body>.',
            );
          }
        }
        return false;
      }
      if (!isStylesheet) {
        return true;
      }
      if (__DEV__) {
        if (!hasPrecedence) {
          warnIfOutside(
            'Cannot render a <link rel="stylesheet" /> outside the main document without knowing its precedence.' +
              ' Consider adding precedence="default" or moving it into the root <head> tag.',
          );
        }
      }
      return hasPrecedence && props.disabled == null;
    }
    case 'script': {
      const isAsync =
        props.async &&
        typeof props.async !== 'function' &&
        typeof props.async !== 'symbol';
      if (
        isAsync &&
        !hasLoadListeners &&
        props.src &&
        typeof props.src === 'string'
      ) {
        return true;
      }
      if (__DEV__) {
        if (!isAsync) {
          warnIfOutside(
            'Cannot render a sync or defer <script> outside the main document without knowing its order.' +
              ' Try adding async="" or moving it into the root <head> tag.',
          );
        } else if (hasLoadListeners) {
          warnIfOutside(
            'Cannot render a <script> with onLoad or onError listeners outside the main document.' +
              ' Try removing onLoad={...} and onError={...} or moving it into the root <head> tag or' +
              ' somewhere in the <body>.',
          );
        } else {
          warnIfOutside(
            'Cannot render a <script> outside the main document without `async={true}` and a non-empty `src` prop.' +
              ' Ensure there is a valid `src` and either make the script async or move it into the root <head> tag or' +
              ' somewhere in the <body>.',
          );
        }
      }
      return false;
    }
    case 'noscript':
    case 'template':
      if (__DEV__) {
        warnIfOutside(
          'Cannot render <%s> outside the main document. Try moving it into the root <head> tag.',
          type,
        );
      }
      return false;
  }
  return false;
}

// An image that the commit may wait for: one with a source that is not lazy and
// has no load handler of its own.
export function maySuspendCommit(type: Type, props: Props): boolean {
  return (
    (enableSuspenseyImages || enableViewTransition) &&
    type === 'img' &&
    props.src != null &&
    props.src !== '' &&
    props.onLoad == null &&
    props.loading !== 'lazy'
  );
}

export function maySuspendCommitOnUpdate(
  type: Type,
  oldProps: Props,
  newProps: Props,
): boolean {
  return (
    maySuspendCommit(type, newProps) &&
    (newProps.src !== oldProps.src || newProps.srcSet !== oldProps.srcSet)
  );
}

export function maySuspendCommitInSyncRender(
  type: Type,
  props: Props,
): boolean {
  return false;
}

const isUninsertedStylesheet = resource =>
  resource.type === 'stylesheet' &&
  (resource.state.loading & Inserted) === NotLoaded;

export function mayResourceSuspendCommit(resource: Resource): boolean {
  return isUninsertedStylesheet(resource);
}

export function preloadInstance(
  instance: Instance,
  type: Type,
  props: Props,
): boolean {
  return !!instance.complete;
}

// False while a stylesheet's preload has neither loaded nor failed.
export function preloadResource(resource: Resource): boolean {
  return !(
    resource.type === 'stylesheet' &&
    (resource.state.loading & Settled) === NotLoaded
  );
}

export function startSuspendingCommit(): SuspendedState {
  return {
    stylesheets: null,
    count: 0,
    imgCount: 0,
    imgBytes: 0,
    suspenseyImages: [],
    waitingForImages: true,
    waitingForViewTransition: false,
    // Null once the commit went ahead or was canceled; noop until it waits.
    unsuspend: noop,
  };
}

// A guess from the layout size, at a quarter of a byte for each device pixel.
function estimateImageBytes(instance) {
  const pixelRatio = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  return (
    (instance.width || 100) * (instance.height || 100) * pixelRatio * 0.25
  );
}

export function suspendInstance(
  state: SuspendedState,
  instance: Instance,
  type: Type,
  props: Props,
): void {
  if (!enableSuspenseyImages && !enableViewTransition) {
    return;
  }
  if (typeof instance.decode === 'function') {
    state.imgCount++;
    if (!instance.complete) {
      state.imgBytes += estimateImageBytes(instance);
      state.suspenseyImages.push(instance);
    }
    const ping = () => {
      state.imgCount--;
      checkIfFullyUnsuspended(state);
    };
    instance.decode().then(ping, ping);
  }
}

function onUnsuspend(state) {
  state.count--;
  checkIfFullyUnsuspended(state);
}

export function suspendResource(
  state: SuspendedState,
  hoistableRoot: HoistableRoot,
  resource: Resource,
  props: any,
): void {
  if (
    resource.type !== 'stylesheet' ||
    // A stylesheet whose media does not match blocks no paint.
    (typeof props.media === 'string' &&
      matchMedia(props.media).matches === false) ||
    !isUninsertedStylesheet(resource)
  ) {
    return;
  }
  const ping = () => onUnsuspend(state);
  if (resource.instance === null) {
    const key = getStyleKey(props.href);
    const instance = hoistableRoot.querySelector(
      getStylesheetSelectorFromKey(key),
    );
    if (instance) {
      // In the document already: only its load is left to wait for, if React tracks it.
      const loading = instance._p;
      if (
        loading !== null &&
        typeof loading === 'object' &&
        typeof loading.then === 'function'
      ) {
        state.count++;
        loading.then(ping, ping);
      }
      resource.state.loading |= Inserted;
      resource.instance = instance;
      markNodeAsHoistable(instance);
      return;
    }
    resource.instance = createStylesheetLink(
      getDocumentFromRoot(hoistableRoot),
      stylesheetPropsFromRawProps(props),
      key,
    );
  }
  // Inserted when everything the commit waits for is ready (insertSuspendedStylesheets).
  if (state.stylesheets === null) {
    state.stylesheets = new Map();
  }
  state.stylesheets.set(resource, hoistableRoot);

  const preloadEl = resource.state.preload;
  if (preloadEl && (resource.state.loading & Settled) === NotLoaded) {
    state.count++;
    preloadEl.addEventListener('load', ping);
    preloadEl.addEventListener('error', ping);
  }
}

export function suspendOnActiveViewTransition(
  state: SuspendedState,
  rootContainer: Container,
): void {
  const activeViewTransition =
    getOwnerDocumentFromRootContainer(rootContainer).__reactViewTransition;
  if (activeViewTransition == null) {
    return;
  }
  state.count++;
  state.waitingForViewTransition = true;
  const ping = () => onUnsuspend(state);
  activeViewTransition.finished.then(ping, ping);
}

const SUSPENSEY_STYLESHEET_TIMEOUT = 60000;
const SUSPENSEY_IMAGE_TIMEOUT = 800;
const SUSPENSEY_IMAGE_TIME_ESTIMATE = 500;

// The image bytes that load within SUSPENSEY_IMAGE_TIME_ESTIMATE; 0 until first needed.
let estimatedBytesWithinLimit = 0;

function unsuspend(state) {
  const commit = state.unsuspend;
  if (commit) {
    state.unsuspend = null;
    commit();
  }
}

function insertStylesheetsAndUnsuspend(state) {
  if (state.stylesheets) {
    insertSuspendedStylesheets(state, state.stylesheets);
  }
  unsuspend(state);
}

// Null when the commit can go ahead, else a function that takes the commit
// callback and returns the function that cancels the wait.
export function waitForCommitToBeReady(
  state: SuspendedState,
  timeoutOffset: number,
): null | ((commit: () => void) => () => void) {
  if (state.stylesheets && state.count === 0) {
    insertSuspendedStylesheets(state, state.stylesheets);
  }
  if (state.count === 0 && state.imgCount === 0) {
    return null;
  }
  return commit => {
    // A stylesheet that neither loads nor fails does not block for good.
    const stylesheetTimer = setTimeout(
      () => insertStylesheetsAndUnsuspend(state),
      SUSPENSEY_STYLESHEET_TIMEOUT + timeoutOffset,
    );
    if (state.imgBytes > 0 && estimatedBytesWithinLimit === 0) {
      // Mbps to bytes per millisecond is a factor of 125.
      estimatedBytesWithinLimit =
        estimateBandwidth() * 125 * SUSPENSEY_IMAGE_TIME_ESTIMATE;
    }
    // Images that will not make it in time are hardly waited for.
    const imgTimeout =
      state.imgBytes > estimatedBytesWithinLimit ? 50 : SUSPENSEY_IMAGE_TIMEOUT;
    const imgTimer = setTimeout(() => {
      state.waitingForImages = false;
      if (state.count === 0) {
        insertStylesheetsAndUnsuspend(state);
      }
    }, imgTimeout + timeoutOffset);

    state.unsuspend = commit;
    return () => {
      state.unsuspend = null;
      clearTimeout(stylesheetTimer);
      clearTimeout(imgTimer);
    };
  };
}

export function getSuspendedCommitReason(
  state: SuspendedState,
  rootContainer: Container,
): null | string {
  if (state.waitingForViewTransition) {
    return 'Waiting for the previous Animation';
  }
  if (state.count > 0) {
    return state.imgCount > 0
      ? 'Suspended on CSS and Images'
      : 'Suspended on CSS';
  }
  return state.imgCount === 1
    ? 'Suspended on an Image'
    : state.imgCount > 0
      ? 'Suspended on Images'
      : null;
}

function checkIfFullyUnsuspended(state) {
  if (state.count === 0 && (state.imgCount === 0 || !state.waitingForImages)) {
    if (state.stylesheets) {
      // Inserting makes the commit wait for the stylesheets themselves.
      insertSuspendedStylesheets(state, state.stylesheets);
    } else {
      unsuspend(state);
    }
  }
}

function insertSuspendedStylesheets(state, resources) {
  state.stylesheets = null;
  if (state.unsuspend === null) {
    // The commit was canceled or has happened.
    return;
  }
  // Held while inserting, so that a stylesheet that settles synchronously does not unsuspend.
  state.count++;
  // root -> Map of precedence -> last element of it; under null, the last of all.
  const precedencesByRoot = new Map();
  resources.forEach((root, resource) => {
    if (resource.state.loading & Inserted) {
      return;
    }
    let precedences = precedencesByRoot.get(root);
    if (!precedences) {
      precedences = new Map();
      precedencesByRoot.set(root, precedences);
      const nodes = root.querySelectorAll(
        'link[data-precedence],style[data-precedence]',
      );
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        // A style with media="not all" is one the server's runtime has yet to
        // move into place.
        if (
          node.nodeName === 'LINK' ||
          node.getAttribute('media') !== 'not all'
        ) {
          precedences.set(node.dataset.precedence, node);
          precedences.set(null, node);
        }
      }
    }
    const last = precedences.get(null);
    const instance = resource.instance;
    const precedence = instance.getAttribute('data-precedence');
    const prior = precedences.get(precedence) || last;
    if (prior === last) {
      precedences.set(null, instance);
    }
    precedences.set(precedence, instance);

    state.count++;
    const onComplete = () => onUnsuspend(state);
    instance.addEventListener('load', onComplete);
    instance.addEventListener('error', onComplete);
    insertAfterOrFirst(instance, prior, root);
    resource.state.loading |= Inserted;
  });
  onUnsuspend(state);
}

export const NotPendingTransition: TransitionStatus = NotPending;
export const HostTransitionContext: ReactContext<TransitionStatus> = {
  $$typeof: REACT_CONTEXT_TYPE,
  Provider: null,
  Consumer: null,
  _currentValue: NotPendingTransition,
  _currentValue2: NotPendingTransition,
  _threadCount: 0,
};

export function resetFormInstance(form: FormInstance): void {
  // Events are off during commit; the reset event must reach its listeners.
  ReactBrowserEventEmitterSetEnabled(true);
  form.reset();
  ReactBrowserEventEmitterSetEnabled(false);
}
