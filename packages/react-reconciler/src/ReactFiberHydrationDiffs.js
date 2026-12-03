/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow
 */

import type {Fiber} from './ReactInternalTypes';

import {HostComponent, HostHoistable, HostSingleton, LazyComponent, ActivityComponent, SuspenseComponent, SuspenseListComponent, FunctionComponent, ForwardRef, SimpleMemoComponent, ClassComponent, HostText} from './ReactWorkTags';

import {enableSrcObject} from 'shared/ReactFeatureFlags';

import {REACT_ELEMENT_TYPE} from 'shared/ReactSymbols';
import getComponentNameFromType from 'shared/getComponentNameFromType';

import isArray from 'shared/isArray';

type Props = $ReadOnly<{[propName: string]: mixed}>;

export type HydrationDiffNode = {
  fiber: Fiber,
  children: Array<HydrationDiffNode>,
  // undefined: not compared; null: no server node matched; a string: a text node.
  serverProps: void | null | Props | string,
  // Server nodes left over after the last child.
  serverTail: Array<$ReadOnly<{type: string, props: Props}> | string>,
  distanceFromLeaf: number,
};

const maxRowLength = 120;
const idealDepth = 15;

const needsEscaping = /["'&<>\n\t]|^\s|\s$/;

// The start of a row: the column of the diff mark, then two spaces a level.
function rowStart(mark: ' ' | '+' | '-', indent: number): string {
  return mark + ' ' + '  '.repeat(indent);
}

function isTextContent(value: mixed): boolean {
  const type = typeof value;
  return type === 'string' || type === 'number' || type === 'bigint';
}

function objectName(object: mixed): string {
  // $FlowFixMe[method-unbinding]
  return Object.prototype.toString
    .call(object)
    .replace(/^\[object (.*)\]$/, '$1');
}

function describeFiberType(fiber: Fiber): null | string {
  let named;
  switch (fiber.tag) {
    case HostHoistable:
    case HostSingleton:
    case HostComponent:
      return fiber.type;
    case LazyComponent:
      return 'Lazy';
    case ActivityComponent:
      return 'Activity';
    case SuspenseComponent:
      return 'Suspense';
    case SuspenseListComponent:
      return 'SuspenseList';
    case FunctionComponent:
    case SimpleMemoComponent:
    case ClassComponent:
      named = fiber.type;
      break;
    case ForwardRef:
      named = fiber.type.render;
      break;
    default:
      // Reads like a fragment: only its children show.
      return null;
  }
  return named.displayName || named.name || null;
}

function describeTextNode(content: string, maxLength: number): string {
  if (needsEscaping.test(content)) {
    const encoded = JSON.stringify(content);
    if (encoded.length <= maxLength - 2) {
      return '{' + encoded + '}';
    }
    return maxLength < 8
      ? '{"..."}'
      : '{' + encoded.slice(0, maxLength - 7) + '..."}';
  }
  if (content.length <= maxLength) {
    return content;
  }
  return maxLength < 5 ? '{"..."}' : content.slice(0, maxLength - 3) + '...';
}

function describeTextDiff(clientText: string, serverProps: mixed, indent: number): string {
  const maxLength = maxRowLength - indent * 2;
  const row = (mark: ' ' | '+' | '-', text: string) =>
    rowStart(mark, indent) + describeTextNode(text, maxLength) + '\n';
  if (serverProps === null) {
    return row('+', clientText);
  }
  if (typeof serverProps !== 'string') {
    return row(' ', clientText);
  }
  let serverText: string = serverProps;
  let firstDiff = 0;
  while (
    firstDiff < serverText.length &&
    firstDiff < clientText.length &&
    serverText.charCodeAt(firstDiff) === clientText.charCodeAt(firstDiff)
  ) {
    firstDiff++;
  }
  if (firstDiff > maxLength - 8 && firstDiff > 10) {
    // The difference would fall off the end of the row: cut the start instead.
    clientText = '...' + clientText.slice(firstDiff - 8);
    serverText = '...' + serverText.slice(firstDiff - 8);
  }
  return row('+', clientText) + row('-', serverText);
}

function describeValue(value: mixed, maxLength: number): string {
  switch (typeof value) {
    case 'string': {
      const encoded = JSON.stringify(value);
      if (encoded.length <= maxLength) {
        return encoded;
      }
      return maxLength < 5 ? '"..."' : encoded.slice(0, maxLength - 4) + '..."';
    }
    case 'object': {
      if (value === null) {
        return 'null';
      }
      if (isArray(value)) {
        return '[...]';
      }
      if ((value as any).$$typeof === REACT_ELEMENT_TYPE) {
        const type = getComponentNameFromType((value as any).type);
        return type ? '<' + type + '>' : '<...>';
      }
      const name = objectName(value);
      if (name === 'Object') {
        let properties = '';
        maxLength -= 2;
        for (const key in value) {
          if (!value.hasOwnProperty(key)) {
            continue;
          }
          const quoted = JSON.stringify(key);
          // A key that needs quotes is shown quoted, and read under its quoted name.
          const propName = quoted === '"' + key + '"' ? key : quoted;
          maxLength -= propName.length - 2;
          const propValue = describeValue(
            value[propName],
            maxLength < 15 ? maxLength : 15,
          );
          maxLength -= propValue.length;
          if (maxLength < 0) {
            properties += properties === '' ? '...' : ', ...';
            break;
          }
          properties +=
            (properties === '' ? '' : ',') + propName + ':' + propValue;
        }
        return '{' + properties + '}';
      }
      if (enableSrcObject && (name === 'Blob' || name === 'File')) {
        return name + ':' + (value as any).type;
      }
      return name;
    }
    case 'function': {
      const name = (value as any).displayName || value.name;
      return name ? 'function ' + name : 'function';
    }
    default:
      // eslint-disable-next-line react-internal/safe-string-coercion
      return String(value);
  }
}

function describePropValue(value: mixed, maxLength: number): string {
  if (typeof value !== 'string' || needsEscaping.test(value)) {
    return '{' + describeValue(value, maxLength - 2) + '}';
  }
  if (value.length <= maxLength - 2) {
    return '"' + value + '"';
  }
  return maxLength < 5 ? '"..."' : '"' + value.slice(0, maxLength - 5) + '..."';
}

// An element that is there for context only: one row, as many props as fit, no children.
function describeCollapsedElement(type: string, props: Props, indent: number): string {
  let remaining = maxRowLength - indent * 2 - type.length - 2;
  let content = '';
  for (const propName in props) {
    if (!props.hasOwnProperty(propName) || propName === 'children') {
      continue;
    }
    const propValue = describePropValue(props[propName], 15);
    remaining -= propName.length + propValue.length + 2;
    if (remaining < 0) {
      content += ' ...';
      break;
    }
    content += ' ' + propName + '=' + propValue;
  }
  return rowStart(' ', indent) + '<' + type + content + '>\n';
}

// All props but children: on one row when they fit, else on a row each.
function describeExpandedElement(type: string, props: Props, rowPrefix: string): string {
  let remaining = maxRowLength - rowPrefix.length - type.length;
  const properties = [];
  for (const propName in props) {
    if (!props.hasOwnProperty(propName) || propName === 'children') {
      continue;
    }
    const propValue = describePropValue(
      props[propName],
      maxRowLength - rowPrefix.length - propName.length - 1,
    );
    remaining -= propName.length + propValue.length + 2;
    properties.push(propName + '=' + propValue);
  }
  const open = rowPrefix + '<' + type;
  if (properties.length === 0) {
    return open + '>\n';
  }
  if (remaining > 0) {
    return open + ' ' + properties.join(' ') + '>\n';
  }
  const propPrefix = '\n' + rowPrefix + '  ';
  return open + propPrefix + properties.join(propPrefix) + '\n' + rowPrefix + '>\n';
}

// The properties of two plain objects, a row each: every client property as added,
// every server property as removed.
function describePropertiesDiff(clientObject: Props, serverObject: Props, indent: number): string {
  const row = (mark: '+' | '-', propName: string, value: mixed) =>
    rowStart(mark, indent) +
    propName +
    ': ' +
    describeValue(value, maxRowLength - indent * 2 - propName.length - 2) +
    '\n';
  let properties = '';
  for (const propName in clientObject) {
    if (clientObject.hasOwnProperty(propName)) {
      properties += row('+', propName, clientObject[propName]);
      if (serverObject.hasOwnProperty(propName)) {
        properties += row('-', propName, serverObject[propName]);
      }
    }
  }
  for (const propName in serverObject) {
    if (
      serverObject.hasOwnProperty(propName) &&
      !clientObject.hasOwnProperty(propName)
    ) {
      properties += row('-', propName, serverObject[propName]);
    }
  }
  return properties;
}

function describeElementDiff(
  type: string,
  clientProps: Props,
  serverProps: Props,
  indent: number,
): string {
  const open = rowStart(' ', indent);
  let content = '';

  // Server props not matched yet, by lower case name: their case can differ from the client's.
  const serverPropNames: Map<string, string> = new Map();
  for (const propName in serverProps) {
    if (serverProps.hasOwnProperty(propName)) {
      serverPropNames.set(propName.toLowerCase(), propName);
    }
  }

  if (serverPropNames.size === 1 && serverPropNames.has('children')) {
    content = describeExpandedElement(type, clientProps, open);
  } else {
    const propIndent = indent + 1;
    const describe = (propName: string, value: mixed) =>
      describePropValue(
        value,
        maxRowLength - propIndent * 2 - propName.length - 1,
      );
    for (const propName in clientProps) {
      if (!clientProps.hasOwnProperty(propName) || propName === 'children') {
        continue;
      }
      const clientValue = clientProps[propName];
      const clientPropValue = describe(propName, clientValue);
      const lowerName = propName.toLowerCase();
      const serverPropName = serverPropNames.get(lowerName);
      if (serverPropName === undefined) {
        // Taken as equal.
        content +=
          rowStart(' ', propIndent) + propName + '=' + clientPropValue + '\n';
        continue;
      }
      serverPropNames.delete(lowerName);
      const serverValue = serverProps[serverPropName];
      const serverPropValue = describe(propName, serverValue);
      if (
        typeof clientValue === 'object' &&
        clientValue !== null &&
        typeof serverValue === 'object' &&
        serverValue !== null &&
        objectName(clientValue) === 'Object' &&
        objectName(serverValue) === 'Object' &&
        // Plain objects are worth a nested diff when they are large or were shortened.
        (Object.keys(clientValue).length > 2 ||
          Object.keys(serverValue).length > 2 ||
          clientPropValue.indexOf('...') > -1 ||
          serverPropValue.indexOf('...') > -1)
      ) {
        content +=
          rowStart(' ', propIndent) +
          propName +
          '={{\n' +
          describePropertiesDiff(clientValue, serverValue, indent + 2) +
          rowStart(' ', propIndent) +
          '}}\n';
      } else {
        content +=
          rowStart('+', propIndent) +
          propName +
          '=' +
          clientPropValue +
          '\n' +
          rowStart('-', propIndent) +
          propName +
          '=' +
          serverPropValue +
          '\n';
      }
    }
    serverPropNames.forEach(propName => {
      if (propName !== 'children') {
        content +=
          rowStart('-', propIndent) +
          propName +
          '=' +
          describe(propName, serverProps[propName]) +
          '\n';
      }
    });
    content =
      content === ''
        ? open + '<' + type + '>\n'
        : open + '<' + type + '\n' + content + open + '>\n';
  }

  const serverChildren = serverProps.children;
  const clientChildren = clientProps.children;
  const clientText = isTextContent(clientChildren)
    ? '' + (clientChildren as any)
    : '';
  if (isTextContent(serverChildren)) {
    content += describeTextDiff(
      clientText,
      '' + (serverChildren as any),
      indent + 1,
    );
  } else if (isTextContent(clientChildren)) {
    // Text that the server lacks is new; beside other server children it is no difference.
    content += describeTextDiff(
      clientText,
      serverChildren == null ? null : undefined,
      indent + 1,
    );
  }
  return content;
}

function describeSiblingFiber(fiber: Fiber, indent: number): string {
  const type = describeFiberType(fiber);
  if (type !== null) {
    return rowStart(' ', indent) + '<' + type + '>\n';
  }
  let content = '';
  for (let child = fiber.child; child; child = child.sibling) {
    content += describeSiblingFiber(child, indent);
  }
  return content;
}

function describeNode(node: HydrationDiffNode, indent: number): string {
  // Long chains of single children that neither differ nor sit near a leaf collapse to "...".
  let notable = node;
  while (
    notable.serverProps === undefined &&
    notable.serverTail.length === 0 &&
    notable.children.length === 1 &&
    notable.distanceFromLeaf > 3 &&
    notable.distanceFromLeaf > idealDepth - indent
  ) {
    notable = notable.children[0];
  }
  if (notable !== node && node.children[0] !== notable) {
    return rowStart(' ', indent) + '...\n' + describeNode(notable, indent + 1);
  }

  const {fiber, serverProps, serverTail} = node;
  let content = '';

  // Server Components that rendered this fiber.
  const debugInfo = fiber._debugInfo;
  if (debugInfo) {
    for (let i = 0; i < debugInfo.length; i++) {
      const name = debugInfo[i].name;
      if (typeof name === 'string') {
        content += rowStart(' ', indent++) + '<' + name + '>\n';
      }
    }
  }

  // The pending props: a diff may be asked for before the fiber completes.
  const clientProps = fiber.pendingProps;
  const type = describeFiberType(fiber);
  if (fiber.tag === HostText) {
    content += describeTextDiff(clientProps, serverProps, indent++);
  } else if (type === null) {
    // No row of its own.
  } else if (serverProps === undefined) {
    content += describeCollapsedElement(type, clientProps, indent++);
  } else if (serverProps === null) {
    content += describeExpandedElement(
      type,
      clientProps,
      rowStart('+', indent++),
    );
  } else if (typeof serverProps === 'string') {
    if (__DEV__) {
      console.error(
        'Should not have matched a non HostText fiber to a Text node. This is a bug in React.',
      );
    }
  } else {
    content += describeElementDiff(type, clientProps, serverProps, indent++);
  }

  let childFiber = fiber.child;
  let diffIndex = 0;
  for (
    ;
    childFiber && diffIndex < node.children.length;
    childFiber = childFiber.sibling
  ) {
    const childNode = node.children[diffIndex];
    if (childNode.fiber === childFiber) {
      content += describeNode(childNode, indent);
      diffIndex++;
    } else {
      content += describeSiblingFiber(childFiber, indent);
    }
  }
  if (childFiber && node.children.length > 0) {
    // Siblings after the last compared child may or may not match: leave them out.
    content += rowStart(' ', indent) + '...\n';
  }

  if (serverProps === null) {
    indent--;
  }
  for (let i = 0; i < serverTail.length; i++) {
    const tailNode = serverTail[i];
    content +=
      typeof tailNode === 'string'
        ? rowStart('-', indent) +
          describeTextNode(tailNode, maxRowLength - indent * 2) +
          '\n'
        : describeExpandedElement(
            tailNode.type,
            tailNode.props,
            rowStart('-', indent),
          );
  }
  return content;
}

export function describeDiff(rootNode: HydrationDiffNode): string {
  try {
    return '\n\n' + describeNode(rootNode, 0);
  } catch (x) {
    return '';
  }
}
