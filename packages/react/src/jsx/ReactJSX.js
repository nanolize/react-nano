import {REACT_FRAGMENT_TYPE} from 'shared/ReactSymbols';
import {
  jsxProd,
  jsxProdSignatureRunningInDevWithDynamicChildren,
  jsxProdSignatureRunningInDevWithStaticChildren,
  jsxDEV as jsxDEVImpl,
} from './ReactJSXElement';

// Production has no reason yet to treat static children differently.
export const jsx = __DEV__ ? jsxProdSignatureRunningInDevWithDynamicChildren : jsxProd;
export const jsxs = __DEV__ ? jsxProdSignatureRunningInDevWithStaticChildren : jsxProd;
export const jsxDEV = __DEV__ ? jsxDEVImpl : undefined;
export {REACT_FRAGMENT_TYPE as Fragment};
