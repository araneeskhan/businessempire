import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { CoachmarkProvider, useCoachmarkContext } from '../context/CoachmarkContext';
import { BossOrderBanner } from './EmpireHQCard';
import { useGameStore } from '../store/gameStore';
import { TUTORIAL_BOSS_STEP, TUTORIAL_COMPLETE } from '../data/playerJourney';

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text } = require('react-native');
  const box = (p: any) => React.createElement(View, null, p.children);
  const copy = (p: any) => React.createElement(Text, null, p.children ?? p.label);
  return { Panel: box, Well: box, Btn3D: copy, T3D: copy, Caption: copy, Label: copy, Bar3D: () => null, Icon3D: () => null };
});

let ctx: ReturnType<typeof useCoachmarkContext>;
function Capture() { ctx = useCoachmarkContext(); return null; }
const tree = () => React.createElement(CoachmarkProvider, { children: React.createElement(React.Fragment, {},
  React.createElement(Capture), React.createElement(BossOrderBanner, { onGo: jest.fn() })) });

describe("the tutorial's last step spotlights the Boss's Order", () => {
  it('registers the banner as the boss-order target only during that step', async () => {
    useGameStore.setState({ tutorialStep: TUTORIAL_BOSS_STEP, hqLevel: 1 } as never);
    let r!: ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(tree()); });
    expect(ctx!.getRef('boss-order')).toBeDefined();
    await act(async () => { useGameStore.setState({ tutorialStep: TUTORIAL_COMPLETE } as never); });
    expect(ctx!.getRef('boss-order')).toBeUndefined();
    await act(async () => r.unmount());
  });
});
