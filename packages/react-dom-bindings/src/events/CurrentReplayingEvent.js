// @flow
import type {AnyNativeEvent} from '../events/PluginModuleType';

let replaying: null | AnyNativeEvent = null;

export function setReplayingEvent(event: AnyNativeEvent): void {
  if (__DEV__ && replaying !== null) {
    console.error(
      'Expected currently replaying event to be null. This error ' +
        'is likely caused by a bug in React. Please file an issue.',
    );
  }
  replaying = event;
}

export function resetReplayingEvent(): void {
  if (__DEV__ && replaying === null) {
    console.error(
      'Expected currently replaying event to not be null. This error ' +
        'is likely caused by a bug in React. Please file an issue.',
    );
  }
  replaying = null;
}

export function isReplayingEvent(event: AnyNativeEvent): boolean {
  return event === replaying;
}
