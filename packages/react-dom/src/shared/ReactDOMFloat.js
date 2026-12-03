import ReactDOMSharedInternals from 'shared/ReactDOMSharedInternals';
import {getCrossOriginString, getCrossOriginStringAs} from 'react-dom-bindings/src/shared/crossOriginStrings';

// Bad arguments only warn, in DEV: a hint may be called in any scope and is never critical.

const stringOrUndefined = value => (typeof value === 'string' ? value : undefined);

const isNonEmptyString = value => typeof value === 'string' && !!value;

// `asEnum` also spells out strings and numbers, for arguments that take one of a few values.
function describeValue(thing, asEnum) {
  if (thing == null) {
    return '`' + thing + '`';
  }
  if (thing === '') {
    return 'an empty string';
  }
  if (asEnum && typeof thing === 'string') {
    return JSON.stringify(thing);
  }
  if (asEnum && typeof thing === 'number') {
    return '`' + thing + '`';
  }
  return `something with type "${typeof thing}"`;
}

function encountered(what, thing, asEnum) {
  return ` The ${what} encountered was ${describeValue(thing, asEnum)}.`;
}

export function prefetchDNS(href) {
  if (__DEV__) {
    if (!isNonEmptyString(href)) {
      console.error(
        'ReactDOM.prefetchDNS(): Expected the `href` argument (first) to be a non-empty string but encountered %s instead.',
        describeValue(href),
      );
    } else if (arguments.length > 1) {
      const options = arguments[1];
      if (typeof options === 'object' && options.hasOwnProperty('crossOrigin')) {
        console.error(
          'ReactDOM.prefetchDNS(): Expected only one argument, `href`, but encountered %s as a second argument instead. This argument is reserved for future options and is currently disallowed. It looks like the you are attempting to set a crossOrigin property for this DNS lookup hint. Browsers do not perform DNS queries using CORS and setting this attribute on the resource hint has no effect. Try calling ReactDOM.prefetchDNS() with just a single string argument, `href`.',
          describeValue(options, true),
        );
      } else {
        console.error(
          'ReactDOM.prefetchDNS(): Expected only one argument, `href`, but encountered %s as a second argument instead. This argument is reserved for future options and is currently disallowed. Try calling ReactDOM.prefetchDNS() with just a single string argument, `href`.',
          describeValue(options, true),
        );
      }
    }
  }
  if (typeof href === 'string') {
    ReactDOMSharedInternals.d.D(href);
  }
}

export function preconnect(href, options) {
  if (__DEV__) {
    if (!isNonEmptyString(href)) {
      console.error(
        'ReactDOM.preconnect(): Expected the `href` argument (first) to be a non-empty string but encountered %s instead.',
        describeValue(href),
      );
    } else if (options != null && typeof options !== 'object') {
      console.error(
        'ReactDOM.preconnect(): Expected the `options` argument (second) to be an object but encountered %s instead. The only supported option at this time is `crossOrigin` which accepts a string.',
        describeValue(options, true),
      );
    } else if (options != null && typeof options.crossOrigin !== 'string') {
      console.error(
        'ReactDOM.preconnect(): Expected the `crossOrigin` option (second argument) to be a string but encountered %s instead. Try removing this option or passing a string value instead.',
        describeValue(options.crossOrigin),
      );
    }
  }
  if (typeof href === 'string') {
    ReactDOMSharedInternals.d.C(href, options ? getCrossOriginString(options.crossOrigin) : null);
  }
}

export function preload(href, options) {
  if (__DEV__) {
    let problems = isNonEmptyString(href) ? '' : encountered('`href` argument', href);
    if (options == null || typeof options !== 'object') {
      problems += encountered('`options` argument', options);
    } else if (!isNonEmptyString(options.as)) {
      problems += encountered('`as` option', options.as);
    }
    if (problems) {
      console.error(
        'ReactDOM.preload(): Expected two arguments, a non-empty `href` string and an `options` object with an `as` property valid for a `<link rel="preload" as="..." />` tag.%s',
        problems,
      );
    }
  }
  if (
    typeof href === 'string' &&
    typeof options === 'object' &&
    options !== null &&
    typeof options.as === 'string'
  ) {
    const as = options.as;
    ReactDOMSharedInternals.d.L(href, as, {
      crossOrigin: getCrossOriginStringAs(as, options.crossOrigin),
      integrity: stringOrUndefined(options.integrity),
      nonce: stringOrUndefined(options.nonce),
      type: stringOrUndefined(options.type),
      fetchPriority: stringOrUndefined(options.fetchPriority),
      referrerPolicy: stringOrUndefined(options.referrerPolicy),
      imageSrcSet: stringOrUndefined(options.imageSrcSet),
      imageSizes: stringOrUndefined(options.imageSizes),
      media: stringOrUndefined(options.media),
    });
  }
}

export function preloadModule(href, options) {
  if (__DEV__) {
    let problems = isNonEmptyString(href) ? '' : encountered('`href` argument', href);
    if (options !== undefined && typeof options !== 'object') {
      problems += encountered('`options` argument', options);
    } else if (options && 'as' in options && typeof options.as !== 'string') {
      problems += encountered('`as` option', options.as);
    }
    if (problems) {
      console.error(
        'ReactDOM.preloadModule(): Expected two arguments, a non-empty `href` string and, optionally, an `options` object with an `as` property valid for a `<link rel="modulepreload" as="..." />` tag.%s',
        problems,
      );
    }
  }
  if (typeof href === 'string') {
    if (options) {
      const crossOrigin = getCrossOriginStringAs(options.as, options.crossOrigin);
      ReactDOMSharedInternals.d.m(href, {
        as: typeof options.as === 'string' && options.as !== 'script' ? options.as : undefined,
        crossOrigin,
        integrity: stringOrUndefined(options.integrity),
        nonce: stringOrUndefined(options.nonce),
        fetchPriority: stringOrUndefined(options.fetchPriority),
      });
    } else {
      ReactDOMSharedInternals.d.m(href);
    }
  }
}

export function preinit(href, options) {
  if (__DEV__) {
    if (!isNonEmptyString(href)) {
      console.error(
        'ReactDOM.preinit(): Expected the `href` argument (first) to be a non-empty string but encountered %s instead.',
        describeValue(href),
      );
    } else if (options == null || typeof options !== 'object') {
      console.error(
        'ReactDOM.preinit(): Expected the `options` argument (second) to be an object with an `as` property describing the type of resource to be preinitialized but encountered %s instead.',
        describeValue(options, true),
      );
    } else if (options.as !== 'style' && options.as !== 'script') {
      console.error(
        'ReactDOM.preinit(): Expected the `as` property in the `options` argument (second) to contain a valid value describing the type of resource to be preinitialized but encountered %s instead. Valid values for `as` are "style" and "script".',
        describeValue(options.as, true),
      );
    }
  }
  if (typeof href === 'string' && options && typeof options.as === 'string') {
    const as = options.as;
    const resourceOptions = {
      crossOrigin: getCrossOriginStringAs(as, options.crossOrigin),
      integrity: stringOrUndefined(options.integrity),
      fetchPriority: stringOrUndefined(options.fetchPriority),
    };
    if (as === 'style') {
      ReactDOMSharedInternals.d.S(href, stringOrUndefined(options.precedence), resourceOptions);
    } else if (as === 'script') {
      resourceOptions.nonce = stringOrUndefined(options.nonce);
      ReactDOMSharedInternals.d.X(href, resourceOptions);
    }
  }
}

export function preinitModule(href, options) {
  if (__DEV__) {
    let problems = isNonEmptyString(href) ? '' : encountered('`href` argument', href);
    if (options !== undefined && typeof options !== 'object') {
      problems += encountered('`options` argument', options);
    } else if (options && 'as' in options && options.as !== 'script') {
      problems += encountered('`as` option', options.as, true);
    }
    if (problems) {
      console.error(
        'ReactDOM.preinitModule(): Expected up to two arguments, a non-empty `href` string and, optionally, an `options` object with a valid `as` property.%s',
        problems,
      );
    }
  }
  if (typeof href === 'string') {
    if (typeof options === 'object' && options !== null) {
      if (options.as == null || options.as === 'script') {
        ReactDOMSharedInternals.d.M(href, {
          crossOrigin: getCrossOriginStringAs(options.as, options.crossOrigin),
          integrity: stringOrUndefined(options.integrity),
          nonce: stringOrUndefined(options.nonce),
          fetchPriority: stringOrUndefined(options.fetchPriority),
        });
      }
    } else if (options == null) {
      ReactDOMSharedInternals.d.M(href);
    }
  }
}
