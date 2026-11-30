import React from 'react';
import { Tabs3D, type MaterialName } from './ui3d';
import type { Tab3DItem } from './ui3d/Tabs3D';

/**
 * A screen's section bar. Every section is always on the one scrollable bar.
 *
 * UI redesign (Nov 2026): Guided view used to keep only `primary` here and fold
 * the rest under a "More sections" disclosure, so half of every screen lived
 * one hidden tap deeper than the other half — the "don't know where to find
 * what" complaint. `primary` is kept in the signature for the callers and is
 * no longer used to hide anything.
 */
export function ProgressiveTabs({ tabs, active, onChange, material = 'teal' }: {
  tabs: Tab3DItem[]; primary?: string[]; active: string; onChange: (key: string) => void; material?: MaterialName;
}) {
  return <Tabs3D tabs={tabs} active={active} onChange={onChange} material={material} scrollable />;
}
