let didWarnAboutMessageChannel = false;
let enqueueTaskImpl = null;

function enqueueWithMessageChannel(callback) {
  if (__DEV__ && !didWarnAboutMessageChannel) {
    didWarnAboutMessageChannel = true;
    if (typeof MessageChannel === 'undefined') {
      console.error(
        'This browser does not have a MessageChannel implementation, ' +
          'so enqueuing tasks via await act(async () => ...) will fail. ' +
          'Please file an issue at https://github.com/react/react/issues ' +
          'if you encounter this warning.',
      );
    }
  }
  const channel = new MessageChannel();
  channel.port1.onmessage = callback;
  channel.port2.postMessage(undefined);
}

export default function enqueueTask(task) {
  if (enqueueTaskImpl === null) {
    try {
      // Node's own setImmediate, untouched by fake timers; the name is built to evade bundlers.
      const requireString = ('require' + Math.random()).slice(0, 7);
      const nodeRequire = module && module[requireString];
      enqueueTaskImpl = nodeRequire.call(module, 'timers').setImmediate;
    } catch (_err) {
      // Browser: regular timers may be faked too.
      enqueueTaskImpl = enqueueWithMessageChannel;
    }
  }
  return enqueueTaskImpl(task);
}
