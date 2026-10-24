import React from 'react';
import { Tabs3D, type MaterialName } from './ui3d';
import type { Tab3DItem } from './ui3d/Tabs3D';
import { useGuidedView } from '../hooks/useGuidedView';
import { AdvancedOptions } from './AdvancedOptions';

export function ProgressiveTabs({ tabs, primary, active, onChange, material = 'teal' }: {
  tabs: Tab3DItem[]; primary: string[]; active: string; onChange: (key: string) => void; material?: MaterialName;
}) {
  const { guided } = useGuidedView();
  if (!guided) return <Tabs3D tabs={tabs} active={active} onChange={onChange} material={material} scrollable />;
  // Alerts stay visible, and a notification can always reveal its destination.
  const main = tabs.filter(tab => primary.includes(tab.key) || (tab.badge ?? 0) > 0);
  const more = tabs.filter(tab => !main.includes(tab));
  return <>
    <Tabs3D tabs={main} active={active} onChange={onChange} material={material} scrollable />
    {more.length > 0 && <AdvancedOptions title="More sections" compact revealKey={more.some(tab => tab.key === active) ? active : undefined}>
      <Tabs3D tabs={more} active={active} onChange={onChange} material={material} scrollable />
    </AdvancedOptions>}
  </>;
}
