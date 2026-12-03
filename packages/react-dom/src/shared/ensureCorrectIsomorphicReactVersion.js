// @flow
import reactDOMVersion from 'shared/ReactVersion';
import * as React from 'react';

export function ensureCorrectIsomorphicReactVersion() {
  const reactVersion = React.version;
  if (reactVersion !== reactDOMVersion) {
    throw new Error(
      'Incompatible React versions: The "react" and "react-dom" packages must ' +
        'have the exact same version. Instead got:\n' +
        `  - react:      ${reactVersion}\n` +
        `  - react-dom:  ${reactDOMVersion}\n` +
        'Learn more: https://react.dev/warnings/version-mismatch',
    );
  }
}
