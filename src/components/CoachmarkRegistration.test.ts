import React, { useEffect, useRef } from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { View } from 'react-native';
import { CoachmarkProvider, useCoachmarkContext, useRegisterCoachmark } from '../context/CoachmarkContext';

it('does not let an old scene unregister the new scene tutorial target', async () => {
  const refs: any[] = [];
  let context: ReturnType<typeof useCoachmarkContext>;
  function Capture() { context = useCoachmarkContext(); return null; }
  function Target() {
    const ref = useRef<View>(null);
    useRegisterCoachmark('empire-tab', ref);
    useEffect(() => { refs.push(ref); }, []);
    return React.createElement(View, { ref });
  }
  const tree = (old: boolean) => React.createElement(CoachmarkProvider, { children: React.createElement(React.Fragment, {}, React.createElement(Capture),
    old && React.createElement(Target, { key: 'old' }), React.createElement(Target, { key: 'new' })) });
  let renderer: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(tree(true)); });
  expect(context!.getRef('empire-tab')).toBe(refs[1]);
  await act(async () => { renderer!.update(tree(false)); });
  expect(context!.getRef('empire-tab')).toBe(refs[1]);
  await act(async () => renderer!.unmount());
});
