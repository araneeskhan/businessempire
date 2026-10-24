/**
 * Minimal ambient types for `react-test-renderer`, which ships no `.d.ts`.
 *
 * UI regression tests use this small surface, including canvas node mocks.
 * Declaring that surface here
 * keeps `tsc --noEmit` clean without adding `@types/react-test-renderer` to
 * package.json for a single test — the same reasoning that kept the boundary
 * test on the renderer already in node_modules instead of pulling in a testing
 * library.
 */
declare module 'react-test-renderer' {
  import type { ReactElement } from 'react';

  export interface ReactTestInstance {
    parent:ReactTestInstance|null;
    props: Record<string, any>;
    type: unknown;
    findAll(predicate: (node: ReactTestInstance) => boolean): ReactTestInstance[];
  }

  export interface ReactTestRendererJSON {
    type: string;
    props: Record<string, any>;
    children: Array<ReactTestRendererJSON | string> | null;
  }

  export interface ReactTestRenderer {
    root: ReactTestInstance;
    toJSON(): ReactTestRendererJSON | ReactTestRendererJSON[] | null;
    unmount(): void;
    update(el: ReactElement): void;
  }

  export function create(el: ReactElement,options?:{createNodeMock?:(element:ReactElement)=>unknown}): ReactTestRenderer;
  export function act(cb: () => void | Promise<void>): void;

  const TestRenderer: { create: typeof create; act: typeof act };
  export default TestRenderer;
}
