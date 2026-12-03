// A binary min heap in an array, ordered by sortIndex and then by id.

function isBefore(a, b) {
  const diff = a.sortIndex - b.sortIndex;
  return (diff !== 0 ? diff : a.id - b.id) < 0;
}

export function push(heap, node) {
  let index = heap.length;
  heap.push(node);
  while (index > 0) {
    const parentIndex = (index - 1) >>> 1;
    const parent = heap[parentIndex];
    if (!isBefore(node, parent)) {
      break;
    }
    heap[index] = parent;
    index = parentIndex;
  }
  heap[index] = node;
}

export function peek(heap) {
  return heap.length === 0 ? null : heap[0];
}

export function pop(heap) {
  if (heap.length === 0) {
    return null;
  }
  const first = heap[0];
  const last = heap.pop();
  if (last !== first) {
    const length = heap.length;
    let index = 0;
    let childIndex = 1;
    while (childIndex < length) {
      if (childIndex + 1 < length && isBefore(heap[childIndex + 1], heap[childIndex])) {
        childIndex++;
      }
      if (!isBefore(heap[childIndex], last)) {
        break;
      }
      heap[index] = heap[childIndex];
      index = childIndex;
      childIndex = 2 * index + 1;
    }
    heap[index] = last;
  }
  return first;
}
