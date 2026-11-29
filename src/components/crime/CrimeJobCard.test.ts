import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { CrimeJobCard } from './CrimeJobCard';
import { useGameStore } from '../../store/gameStore';
import { planCrime } from '../../data/crimePlanning';
import { CRIME_CATALOG } from '../../data/crimes';
import { xpForLevel } from '../../data/properties';

jest.mock('../ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const text = ({ children }: any) => React.createElement(Text, {}, children);
  return { Panel: ({ children }: any) => React.createElement(View, {}, children),
    Slot3D: () => null, Icon3D: () => null, Value: text, ValueSm: text, Caption: text, Label: text,
    Bar3D: () => null, useInk: () => ({ primary: '#222' }),
    Btn3D: ({ label, accessibilityLabel, onPress }: any) => React.createElement(Pressable, {
      accessibilityRole: 'button', accessibilityLabel: accessibilityLabel ?? label, onPress,
    }, React.createElement(Text, {}, label)) };
});

const crime = CRIME_CATALOG[0], now = Date.UTC(2026, 9, 11);
async function render(energy: number, level = crime.minPlayerLevel, job = crime, hqLevel = 1) {
  const context = { ...useGameStore.getInitialState(), xp: xpForLevel(level), hqLevel, crimeEnergy: energy, lastEnergyRegen: now };
  const onAttempt = jest.fn(), onPrepare = jest.fn();
  let renderer: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(CrimeJobCard, {
    crime: job, plan: planCrime(job, context, [], now), onAttempt, onPrepare,
  })); });
  const button = (name: string) => renderer!.root.findAll(node => node.props.accessibilityLabel === name
    && typeof node.props.onPress === 'function')[0];
  return { renderer: renderer!, button, onAttempt, onPrepare };
}

it('expands and collapses a job brief without executing a job', async () => {
  const { renderer, button, onAttempt } = await render(10);
  try {
    expect(button(`Show brief for ${crime.name}`).props.accessibilityState.expanded).toBe(false);
    await act(async () => button(`Show brief for ${crime.name}`).props.onPress());
    expect(button(`Hide brief for ${crime.name}`).props.accessibilityState.expanded).toBe(true);
    expect(JSON.stringify(renderer.toJSON())).toContain('Fine if arrested');
    expect(onAttempt).not.toHaveBeenCalled();
    await act(async () => button(`Hide brief for ${crime.name}`).props.onPress());
    expect(JSON.stringify(renderer.toJSON())).not.toContain('Fine if arrested');
    await act(async () => button(`Run ${crime.name}`).props.onPress());
    expect(onAttempt).toHaveBeenCalledTimes(1);
  } finally { await act(async () => renderer.unmount()); }
});

it('offers recovery instead of an executable job when energy is insufficient', async () => {
  const { renderer, button, onPrepare, onAttempt } = await render(0);
  try {
    expect(button(`Run ${crime.name}`)).toBeUndefined();
    await act(async () => button(`Prepare for ${crime.name}`).props.onPress());
    expect(onPrepare).toHaveBeenCalledWith('overview');
    expect(onAttempt).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer.toJSON())).toContain('recovery');
  } finally { await act(async () => renderer.unmount()); }
});

it('shows a level goal without an executable or irrelevant recovery button', async () => {
  const { renderer, button } = await render(10, 1);
  try {
    expect(button(`Run ${crime.name}`)).toBeUndefined();
    expect(button(`Prepare for ${crime.name}`)).toBeUndefined();
    expect(JSON.stringify(renderer.toJSON())).toContain(`Opens at HQ level ${crime.minHQLevel}`);
  } finally { await act(async () => renderer.unmount()); }
});

it('opens the job at its Empire HQ level with no XP at all', async () => {
  const { renderer, button } = await render(10, 1, crime, crime.minHQLevel);
  try {
    expect(button(`Run ${crime.name}`)).toBeDefined();
  } finally { await act(async () => renderer.unmount()); }
});

it('offers a capacity upgrade without a misleading natural recovery timer', async () => {
  const { renderer, button, onPrepare } = await render(10, crime.minPlayerLevel, { ...crime, energyCost: 35 }); // above the 30 base tank
  try {
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain('Expand capacity');
    expect(json).not.toContain('recovery');
    expect(button(`Run ${crime.name}`)).toBeUndefined();
    await act(async () => button(`Prepare for ${crime.name}`).props.onPress());
    expect(onPrepare).toHaveBeenCalledWith('overview');
  } finally { await act(async () => renderer.unmount()); }
});
