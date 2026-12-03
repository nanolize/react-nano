import {getFiberCurrentPropsFromNode} from '../../client/ReactDOMComponentTree';
import {startHostTransition} from 'react-reconciler/src/ReactFiberReconciler';
import {didCurrentEventScheduleTransition} from 'react-reconciler/src/ReactFiberRootScheduler';
import sanitizeURL from 'react-dom-bindings/src/shared/sanitizeURL';
import {checkAttributeStringCoercion} from 'shared/CheckStringCoercion';
import {SyntheticEvent} from '../SyntheticEvent';

// Has to agree with how ReactDOMComponent sets the action and formAction attributes.
function coerceFormActionProp(actionProp) {
  if (actionProp == null || typeof actionProp === 'symbol' || typeof actionProp === 'boolean') {
    return null;
  }
  if (typeof actionProp === 'function') {
    return actionProp;
  }
  if (__DEV__) {
    checkAttributeStringCoercion(actionProp, 'action');
  }
  return sanitizeURL(actionProp);
}

// `callback` is the action function, or null where only the pending status is wanted.
function startFormTransition(formInst, form, action, callback, formData) {
  const pendingState = {pending: true, data: formData, method: form.method, action};
  if (__DEV__) {
    Object.freeze(pendingState);
  }
  startHostTransition(formInst, pendingState, callback, formData);
}

// The action is queued as a listener of its own, which runs after the onSubmit handlers.
export function extractEvents(dispatchQueue, domEventName, maybeTargetInst, nativeEvent, nativeEventTarget) {
  // Seen from a root that contains this form's root, the deepest target is not the form.
  if (
    domEventName !== 'submit' ||
    !maybeTargetInst ||
    maybeTargetInst.stateNode !== nativeEventTarget
  ) {
    return;
  }
  const formInst = maybeTargetInst;
  const form = nativeEventTarget;
  let action = coerceFormActionProp(getFiberCurrentPropsFromNode(form).action);
  let submitter = nativeEvent.submitter;
  if (submitter) {
    const submitterProps = getFiberCurrentPropsFromNode(submitter);
    const submitterAction = submitterProps
      ? coerceFormActionProp(submitterProps.formAction)
      : submitter.getAttribute('formAction');
    if (submitterAction !== null) {
      action = submitterAction;
      // Its name and value stay out of the FormData: the action stands for them.
      submitter = null;
    }
  }

  const event = new SyntheticEvent('action', 'action', null, nativeEvent, nativeEventTarget);

  function submitForm() {
    if (nativeEvent.defaultPrevented) {
      // A handler took over the submission. Where it started a transition, the form is
      // pending for as long as that runs, but no action is called.
      if (didCurrentEventScheduleTransition()) {
        startFormTransition(formInst, form, action, null, new FormData(form, submitter));
      }
    } else if (typeof action === 'function') {
      // The action replaces the browser's navigation.
      event.preventDefault();
      startFormTransition(formInst, form, action, action, new FormData(form, submitter));
    }
  }

  dispatchQueue.push({
    event,
    listeners: [{instance: null, listener: submitForm, currentTarget: form}],
  });
}

export function dispatchReplayedFormAction(formInst, form, action, formData) {
  startFormTransition(formInst, form, action, action, formData);
}
