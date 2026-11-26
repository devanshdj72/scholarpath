// Minimal React typings (the build environment has React but not @types/react).
declare module 'react' {
  export type ReactNode = any;
  export interface Context<T> { Provider: any; _v?: T }
  export function useState<S>(init: S | (() => S)): [S, (v: S | ((p: S) => S)) => void];
  export function useState<S = undefined>(): [S | undefined, (v: S | undefined | ((p: S | undefined) => S | undefined)) => void];
  export function useEffect(f: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useLayoutEffect(f: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useMemo<T>(f: () => T, deps: readonly unknown[]): T;
  export function useCallback<T extends (...a: any[]) => any>(f: T, deps: readonly unknown[]): T;
  export function useRef<T>(init: T): { current: T };
  export function useContext<T>(c: Context<T>): T;
  export function createContext<T>(d: T): Context<T>;
  export function useSyncExternalStore<T>(sub: (cb: () => void) => () => void, get: () => T): T;
  export const Fragment: any;
  export const StrictMode: any;
  const React: any;
  export default React;
}
declare module 'react-dom/client' { export function createRoot(el: Element): { render(n: any): void } }
declare module 'react/jsx-runtime' {
  export const jsx: any; export const jsxs: any; export const Fragment: any;
  export namespace JSX {
    interface IntrinsicElements { [k: string]: any }
    type Element = any;
    interface IntrinsicAttributes { key?: any }
    interface ElementChildrenAttribute { children: {} }
  }
}
