// @flow
import {current, runWithFiberInDEV} from 'react-reconciler/src/ReactCurrentFiber';
import {
  HostComponent,
  HostHoistable,
  HostSingleton,
  HostText,
} from 'react-reconciler/src/ReactWorkTags';

import {describeDiff} from 'react-reconciler/src/ReactFiberHydrationDiffs';

// DEV only. Warns about nesting that the HTML parser would repair into a different tree than
// the one React renders (https://html.spec.whatwg.org/multipage/syntax.html), which breaks
// hydration; nesting that is merely invalid is let through.

type Info = {tag: string};

export type AncestorInfoDev = {
  current: ?Info,

  formTag: ?Info,
  aTagInScope: ?Info,
  buttonTagInScope: ?Info,
  nobrTagInScope: ?Info,
  pTagInButtonScope: ?Info,

  listItemTagAutoclosing: ?Info,
  dlItemTagAutoclosing: ?Info,

  // <head> or <body>
  containerTagInScope: ?Info,
  // True directly inside a #document, <html> or <body> container, where React places
  // html, head and body itself.
  implicitRootScope: boolean,
};

const words = string => new Set(string.split(' '));

// The parser's "special" category.
const specialTags = words(
  'address applet area article aside base basefont bgsound blockquote body br button caption ' +
    'center col colgroup dd details dir div dl dt embed fieldset figcaption figure footer form ' +
    'frame frameset h1 h2 h3 h4 h5 h6 head header hgroup hr html iframe img input isindex li ' +
    'link listing main marquee menu menuitem meta nav noembed noframes noscript object ol p ' +
    'param plaintext pre script section select source style summary table tbody td template ' +
    'textarea tfoot th thead title tr track ul wbr xmp',
);

// Tags that bound "has an element in scope"; the last three are the SVG integration points,
// taken without regard to namespace.
const inScopeTags = words(
  'applet caption html table td th marquee object select template foreignObject desc title',
);

const impliedEndTags = words('dd dt li option optgroup p rp rt');

const headings = words('h1 h2 h3 h4 h5 h6');

const emptyAncestorInfoDev = {
  current: null,

  formTag: null,
  aTagInScope: null,
  buttonTagInScope: null,
  nobrTagInScope: null,
  pTagInButtonScope: null,

  listItemTagAutoclosing: null,
  dlItemTagAutoclosing: null,

  containerTagInScope: null,
  implicitRootScope: false,
};

// The field of the ancestor info that an element with this tag occupies.
const fieldOfTag = {
  form: 'formTag',
  a: 'aTagInScope',
  button: 'buttonTagInScope',
  nobr: 'nobrTagInScope',
  p: 'pTagInButtonScope',
  li: 'listItemTagAutoclosing',
  dd: 'dlItemTagAutoclosing',
  dt: 'dlItemTagAutoclosing',
};

function updatedAncestorInfoDev(oldInfo, tag) {
  if (!__DEV__) {
    return null;
  }
  const ancestorInfo = {...(oldInfo || emptyAncestorInfoDev)};
  const info = {tag};

  if (inScopeTags.has(tag)) {
    ancestorInfo.aTagInScope = null;
    ancestorInfo.buttonTagInScope = null;
    ancestorInfo.nobrTagInScope = null;
  }
  if (inScopeTags.has(tag) || tag === 'button') {
    ancestorInfo.pTagInButtonScope = null;
  }
  // Per the li, dd and dt start tag rules of the "in body" insertion mode.
  if (specialTags.has(tag) && tag !== 'address' && tag !== 'div' && tag !== 'p') {
    ancestorInfo.listItemTagAutoclosing = null;
    ancestorInfo.dlItemTagAutoclosing = null;
  }

  ancestorInfo.current = info;
  if (fieldOfTag.hasOwnProperty(tag)) {
    ancestorInfo[fieldOfTag[tag]] = info;
  }

  const isDocumentOrHtml = tag === '#document' || tag === 'html';
  if (isDocumentOrHtml) {
    ancestorInfo.containerTagInScope = null;
  } else if (!ancestorInfo.containerTagInScope) {
    ancestorInfo.containerTagInScope = info;
  }

  // <head> is a singleton too, but doesn't open the root scope: rendering a body
  // from inside a head is not supported.
  ancestorInfo.implicitRootScope = oldInfo === null && (isDocumentOrHtml || tag === 'body');

  return ancestorInfo;
}

// Parents with an insertion mode of their own, and the only children the parser keeps in them.
const childrenOfParent = {
  tr: words('th td style script template'),
  tbody: words('tr style script template'),
  colgroup: words('col template'),
  table: words('caption colgroup tbody tfoot thead style script template'),
  head: words(
    'base basefont bgsound link meta title noscript noframes style script template',
  ),
  html: words('head body frameset'),
  frameset: words('frame'),
  '#document': words('html'),
};
childrenOfParent.thead = childrenOfParent.tfoot = childrenOfParent.tbody;

const tableParts = words('frameset frame tbody td tfoot th thead tr');
const closesSelect = words('caption col colgroup input');

function isTagValidWithParent(tag, parentTag, implicitRootScope) {
  // In the root scope most children of the document and of <html> end up in the body.
  const isRootParent = parentTag === '#document' || parentTag === 'html';
  if (
    typeof parentTag === 'string' &&
    childrenOfParent.hasOwnProperty(parentTag) &&
    !(implicitRootScope && isRootParent)
  ) {
    return childrenOfParent[parentTag].has(tag);
  }

  // "In body": only what makes the parser open or close elements implicitly is ruled out.
  if (headings.has(tag)) {
    return !headings.has(parentTag);
  }
  if (tag === 'rp' || tag === 'rt') {
    return !impliedEndTags.has(parentTag);
  }
  if (closesSelect.has(tag)) {
    return parentTag !== 'select';
  }
  if (tableParts.has(tag)) {
    // Valid only in the parents handled above, or when the parent isn't known.
    return parentTag == null;
  }
  switch (tag) {
    case 'head':
      return implicitRootScope || parentTag === null;
    case 'html':
      return (implicitRootScope && parentTag === '#document') || parentTag === null;
    case 'body':
      return (implicitRootScope && isRootParent) || parentTag === null;
  }
  return true;
}

// Start tags that close an open <p>.
const closesParagraph = words(
  'address article aside blockquote center details dialog dir div dl fieldset figcaption ' +
    'figure footer header hgroup main menu nav ol p section summary ul pre listing table hr ' +
    'xmp h1 h2 h3 h4 h5 h6',
);

function findInvalidAncestorForTag(tag, ancestorInfo) {
  if (closesParagraph.has(tag)) {
    return ancestorInfo.pTagInButtonScope;
  }
  if (tag === 'form') {
    return ancestorInfo.formTag || ancestorInfo.pTagInButtonScope;
  }
  return fieldOfTag.hasOwnProperty(tag) ? ancestorInfo[fieldOfTag[tag]] : null;
}

const didWarn = new Set();

function findAncestor(parent, tagName) {
  for (; parent; parent = parent.return) {
    const tag = parent.tag;
    if (
      (tag === HostComponent || tag === HostHoistable || tag === HostSingleton) &&
      parent.type === tagName
    ) {
      return parent;
    }
  }
  return null;
}

// The path from the root to `child` in the format of a hydration diff, with the ancestor and
// the child marked by '>'. `props` stands in for the child's props.
function describeAncestors(ancestor, child, props) {
  let node = null;
  let distanceFromLeaf = 0;
  for (let fiber = child; fiber; fiber = fiber.return) {
    if (fiber === ancestor) {
      distanceFromLeaf = 0;
    }
    node = {
      fiber,
      children: node !== null ? [node] : [],
      serverProps: fiber === child ? props : fiber === ancestor ? null : undefined,
      serverTail: [],
      distanceFromLeaf: distanceFromLeaf++,
    };
  }
  return node !== null ? describeDiff(node).replaceAll(/^[+-]/gm, '>') : '';
}

function validateDOMNesting(childTag, ancestorInfo) {
  if (!__DEV__) {
    return true;
  }
  ancestorInfo = ancestorInfo || emptyAncestorInfoDev;
  const parentInfo = ancestorInfo.current;
  const invalidParent = isTagValidWithParent(
    childTag,
    parentInfo && parentInfo.tag,
    ancestorInfo.implicitRootScope,
  )
    ? null
    : parentInfo;
  const invalid = invalidParent || findInvalidAncestorForTag(childTag, ancestorInfo);
  if (!invalid) {
    return true;
  }

  const ancestorTag = invalid.tag;
  const warnKey = !!invalidParent + '|' + childTag + '|' + ancestorTag;
  if (didWarn.has(warnKey)) {
    return false;
  }
  didWarn.add(warnKey);

  const child = current;
  const ancestor = child ? findAncestor(child.return, ancestorTag) : null;
  const description =
    child !== null && ancestor !== null ? describeAncestors(ancestor, child, null) : '';
  const tagDisplayName = '<' + childTag + '>';
  if (invalidParent) {
    console.error(
      'In HTML, %s cannot be a child of <%s>.%s\n' + 'This will cause a hydration error.%s',
      tagDisplayName,
      ancestorTag,
      ancestorTag === 'table' && childTag === 'tr'
        ? ' Add a <tbody>, <thead> or <tfoot> to your code to match the DOM tree generated by ' +
            'the browser.'
        : '',
      description,
    );
  } else {
    console.error(
      'In HTML, %s cannot be a descendant of <%s>.\n' + 'This will cause a hydration error.%s',
      tagDisplayName,
      ancestorTag,
      description,
    );
  }
  if (child) {
    // A second log with the ancestor's stack, unless the ancestor is the direct parent
    // within the same owner.
    const parent = child.return;
    if (
      ancestor !== null &&
      parent !== null &&
      (ancestor !== parent || parent._debugOwner !== child._debugOwner)
    ) {
      runWithFiberInDEV(ancestor, () => {
        console.error(
          '<%s> cannot contain a nested %s.\n' + 'See this log for the ancestor stack trace.',
          ancestorTag,
          tagDisplayName,
        );
      });
    }
  }
  return false;
}

function validateTextNesting(childText, parentTag, implicitRootScope) {
  if (!__DEV__ || implicitRootScope || isTagValidWithParent('#text', parentTag, false)) {
    return true;
  }
  const warnKey = '#text|' + parentTag;
  if (didWarn.has(warnKey)) {
    return false;
  }
  didWarn.add(warnKey);

  const child = current;
  const ancestor = child ? findAncestor(child, parentTag) : null;
  const description =
    child !== null && ancestor !== null
      ? describeAncestors(ancestor, child, child.tag !== HostText ? {children: null} : null)
      : '';
  if (/\S/.test(childText)) {
    console.error(
      'In HTML, text nodes cannot be a child of <%s>.\n' + 'This will cause a hydration error.%s',
      parentTag,
      description,
    );
  } else {
    console.error(
      'In HTML, whitespace text nodes cannot be a child of <%s>. ' +
        "Make sure you don't have any extra whitespace between tags on " +
        'each line of your source code.\n' +
        'This will cause a hydration error.%s',
      parentTag,
      description,
    );
  }
  return false;
}

export {updatedAncestorInfoDev, validateDOMNesting, validateTextNesting};
