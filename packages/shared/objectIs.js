function is(x, y) {
  // eslint-disable-next-line no-self-compare
  return x === y ? x !== 0 || 1 / x === 1 / y : x !== x && y !== y;
}

export default typeof Object.is === 'function' ? Object.is : is;
