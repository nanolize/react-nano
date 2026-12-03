import {getFragmentInstanceOrTextInstanceSiblings} from 'react-reconciler/src/ReactFiberTreeReflection';

// A fragment without children is positioned by its parent and its next host sibling.
export function compareDocumentPositionForEmptyFragment(
  fragmentFiber,
  parentHostInstance,
  otherNode,
  getPublicInstance,
) {
  let result = parentHostInstance.compareDocumentPosition(otherNode);
  if (parentHostInstance === otherNode) {
    result = Node.DOCUMENT_POSITION_CONTAINS;
  } else if (result & Node.DOCUMENT_POSITION_CONTAINED_BY) {
    const nextSiblingFiber = getFragmentInstanceOrTextInstanceSiblings(fragmentFiber)[1];
    let isFollowing = false;
    if (nextSiblingFiber !== null) {
      const siblingResult = getPublicInstance(nextSiblingFiber).compareDocumentPosition(otherNode);
      isFollowing = siblingResult === 0 || siblingResult & Node.DOCUMENT_POSITION_FOLLOWING;
    }
    result = isFollowing ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING;
  }
  return result | Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
}
