// @flow
import {canUseDOM} from 'shared/ExecutionEnvironment';

export let passiveBrowserEventsSupported: boolean = false;

// A browser that knows the option reads `passive` off the options object.
if (canUseDOM) {
  try {
    const probe: any = Object.defineProperty({}, 'passive', {
      get() {
        passiveBrowserEventsSupported = true;
      },
    });
    window.addEventListener('test', probe, probe);
    window.removeEventListener('test', probe, probe);
  } catch (e) {
    passiveBrowserEventsSupported = false;
  }
}
