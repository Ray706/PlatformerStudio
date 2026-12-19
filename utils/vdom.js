import * as compat from 'preact/compat';
import htm from 'htm';

/**
 * Consolidate all VDOM operations to a single instance of preact/compat.
 * This fixes "Argument 1 ('node') to Node.insertBefore must be an instance of Node"
 * by ensuring every component and hook used across the app originates from
 * the same reconciler instance. We use the * as compat import to safely
 * access re-exports that might be missed by named imports in some ESM builds.
 */
const {
  render,
  createPortal,
  createElement,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  useContext,
  useLayoutEffect,
  Component
} = compat;

// Standard Preact 'h' alias
const h = createElement;

// Bind htm to the shared reconciler
const html = htm.bind(h);

export {
  html,
  render,
  createPortal,
  createElement,
  h,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  useContext,
  useLayoutEffect,
  Component
};
