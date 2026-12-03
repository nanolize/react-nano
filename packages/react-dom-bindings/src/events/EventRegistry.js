// @flow
import type {DOMEventName} from './DOMEventNames';

import {enableCreateEventHandleAPI} from 'shared/ReactFeatureFlags';

export const allNativeEvents: Set<DOMEventName> = new Set(
  enableCreateEventHandleAPI ? ['beforeblur', 'afterblur'] : [],
);

export const registrationNameDependencies: {
  [registrationName: string]: Array<DOMEventName>,
} = {};

// DEV only: lower cased registration name -> its proper casing, for the misspelled handler warnings.
export const possibleRegistrationNames: {
  [lowerCasedName: string]: string,
} = __DEV__ ? {} : (null as any);

export function registerTwoPhaseEvent(
  registrationName: string,
  dependencies: Array<DOMEventName>,
): void {
  registerDirectEvent(registrationName, dependencies);
  registerDirectEvent(registrationName + 'Capture', dependencies);
}

export function registerDirectEvent(registrationName: string, dependencies: Array<DOMEventName>) {
  if (__DEV__) {
    if (registrationNameDependencies[registrationName]) {
      console.error(
        'EventRegistry: More than one plugin attempted to publish the same ' +
          'registration name, `%s`.',
        registrationName,
      );
    }
    possibleRegistrationNames[registrationName.toLowerCase()] = registrationName;
    if (registrationName === 'onDoubleClick') {
      possibleRegistrationNames.ondblclick = registrationName;
    }
  }
  registrationNameDependencies[registrationName] = dependencies;
  dependencies.forEach(name => allNativeEvents.add(name));
}
