// Shows the browser's loading indicator while a Transition is pending, by keeping a Navigation
// API navigation to the current entry open. Returns what stops it; without that API, nothing.
export function defaultOnDefaultTransitionIndicator() {
  if (typeof navigation !== 'object') {
    return;
  }

  let isCancelled = false;
  let pendingResolve = null;

  function finishNavigation() {
    if (pendingResolve !== null) {
      pendingResolve();
      pendingResolve = null;
    }
  }

  function handleNavigate(event) {
    if (event.canIntercept && event.info === 'react-transition') {
      event.intercept({
        handler: () => new Promise(resolve => (pendingResolve = resolve)),
        focusReset: 'manual',
        scroll: 'manual',
      });
    }
  }

  function handleNavigateComplete() {
    finishNavigation();
    if (!isCancelled) {
      // Another navigation ended ours. Chromium needs an async gap before the next one:
      // https://issues.chromium.org/u/1/issues/419746417
      setTimeout(startFakeNavigation, 20);
    }
  }

  function startFakeNavigation() {
    if (isCancelled || navigation.transition) {
      return;
    }
    const entry = navigation.currentEntry;
    if (entry && entry.url != null) {
      // Routers recognize the navigation by its info and ignore it.
      navigation.navigate(entry.url, {
        state: entry.getState(),
        info: 'react-transition',
        history: 'replace',
      });
    }
  }

  navigation.addEventListener('navigate', handleNavigate);
  navigation.addEventListener('navigatesuccess', handleNavigateComplete);
  navigation.addEventListener('navigateerror', handleNavigateComplete);

  // A fast Transition is over before this fires.
  setTimeout(startFakeNavigation, 100);

  return () => {
    isCancelled = true;
    navigation.removeEventListener('navigate', handleNavigate);
    navigation.removeEventListener('navigatesuccess', handleNavigateComplete);
    navigation.removeEventListener('navigateerror', handleNavigateComplete);
    finishNavigation();
  };
}
