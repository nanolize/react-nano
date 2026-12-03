// @flow
import {disableCommentsAsDOMContainers} from 'shared/ReactFeatureFlags';
import {
  ELEMENT_NODE,
  COMMENT_NODE,
  DOCUMENT_NODE,
  DOCUMENT_FRAGMENT_NODE,
} from './HTMLNodeType';

export function isValidContainer(node: any): boolean {
  if (!node) {
    return false;
  }
  const type = node.nodeType;
  return (
    type === ELEMENT_NODE ||
    type === DOCUMENT_NODE ||
    type === DOCUMENT_FRAGMENT_NODE ||
    (!disableCommentsAsDOMContainers &&
      type === COMMENT_NODE &&
      node.nodeValue === ' react-mount-point-unstable ')
  );
}
