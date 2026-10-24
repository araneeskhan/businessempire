import React from 'react';
import { Tabs3D } from './ui3d';
import { useGuidedView } from '../hooks/useGuidedView';

export function GuideViewSwitch() {
  const { guided, setMode } = useGuidedView();
  return <Tabs3D tabs={[{ key: 'guided', label: 'Guided' }, { key: 'full', label: 'All systems' }]}
    active={guided ? 'guided' : 'full'} onChange={key => setMode(key === 'guided' ? 'guided' : 'full')} material="blue" />;
}
