// @flow
import type {CrossOriginString} from 'react-dom-bindings/src/shared/crossOriginStrings';

export type PrefetchDNSOptions = {};
export type PreconnectOptions = {crossOrigin?: string};
export type PreloadOptions = {
  as: string,
  crossOrigin?: string,
  integrity?: string,
  type?: string,
  media?: string,
  nonce?: string,
  fetchPriority?: FetchPriorityEnum,
  imageSrcSet?: string,
  imageSizes?: string,
  referrerPolicy?: string,
};
export type PreloadModuleOptions = {
  as?: string,
  crossOrigin?: string,
  integrity?: string,
  nonce?: string,
  fetchPriority?: FetchPriorityEnum,
};
export type PreinitOptions = {
  as: string,
  precedence?: string,
  crossOrigin?: string,
  integrity?: string,
  nonce?: string,
  fetchPriority?: FetchPriorityEnum,
};
export type PreinitModuleOptions = PreloadModuleOptions;

export type CrossOriginEnum = '' | 'use-credentials' | CrossOriginString;
export type FetchPriorityEnum = 'high' | 'low' | 'auto';

// The option shapes that the host dispatcher's methods take.
export type PreinitStyleOptions = {
  crossOrigin?: ?CrossOriginEnum,
  integrity?: ?string,
  fetchPriority?: ?string,
};
export type PreinitScriptOptions = {
  ...PreinitStyleOptions,
  nonce?: ?string,
};
export type PreinitModuleScriptOptions = PreinitScriptOptions;
export type PreloadModuleImplOptions = {
  ...PreinitScriptOptions,
  as?: ?string,
};
export type PreloadImplOptions = {
  ...PreinitScriptOptions,
  type?: ?string,
  referrerPolicy?: ?string,
  imageSrcSet?: ?string,
  imageSizes?: ?string,
  media?: ?string,
};

export type HostDispatcher = {
  // flushSyncWork
  f: () => boolean | void,
  r: (form: HTMLFormElement) => void,
  // prefetchDNS, preconnect, preload, preloadModule
  D: (href: string) => void,
  C: (href: string, crossOrigin?: ?CrossOriginEnum) => void,
  L: (href: string, as: string, options?: ?Required<PreloadImplOptions>) => void,
  m: (href: string, options?: ?Required<PreloadModuleImplOptions>) => void,
  // preinitStyle, preinitScript, preinitModuleScript
  S: (href: string, precedence: ?string, options?: ?Required<PreinitStyleOptions>) => void,
  X: (src: string, options?: ?Required<PreinitScriptOptions>) => void,
  M: (src: string, options?: ?Required<PreinitModuleScriptOptions>) => void,
};

export type ImportMap = {
  imports?: {
    [specifier: string]: string,
  },
  scopes?: {
    [scope: string]: {
      [specifier: string]: string,
    },
  },
};
