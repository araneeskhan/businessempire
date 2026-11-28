import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View } from 'react-native';
import { Save, RotateCcw } from 'lucide-react-native';
import { WORLD_UNITS, WORLD_CAMPAIGN_UNITS, WORLD_ALL_UNITS, worldArmyCount, worldUnitCount, type WorldArmy } from '../../data/world';
import { Caption, IconBtn3D, Tabs3D } from '../ui3d';
import { useToast } from '../ui';

export function WorldFormationPresets({ owner, army, available, onLoad }: { owner: string; army: WorldArmy; available: WorldArmy; onLoad: (army: WorldArmy) => void }) {
  const [slot, setSlot] = useState('1'), [presets, setPresets] = useState<Record<string, WorldArmy>>({});
  const epoch = useRef(0), busy = useRef(false), toast = useToast();
  const key = 'world-formations:' + owner;
  useEffect(() => {
    const ticket = ++epoch.current; setPresets({}); busy.current = false;
    AsyncStorage.getItem(key).then(raw => {
      if (ticket !== epoch.current || !raw) return;
      const parsed = JSON.parse(raw), valid: Record<string, WorldArmy> = {};
      for (const slot of ['1', '2', '3']) {
        const value = parsed?.[slot];
        if (value && WORLD_UNITS.every(unit => Number.isSafeInteger(value[unit]) && value[unit] >= 0 && value[unit] <= 250)
          && WORLD_CAMPAIGN_UNITS.every(unit => value[unit] === undefined || Number.isSafeInteger(value[unit]) && value[unit] >= 0 && value[unit] <= 250)
          && worldArmyCount(value) <= 250) valid[slot] = value;
      }
      setPresets(valid);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { epoch.current++; };
  }, [key]);
  const save = async () => {
    if (busy.current) return; busy.current = true; const ticket = epoch.current;
    try { const next = { ...presets, [slot]: { ...army } }; await AsyncStorage.setItem(key, JSON.stringify(next));
      if (ticket === epoch.current) { setPresets(next); toast.show({ variant: 'success', title: 'Formation saved' }); }
    } catch { if (ticket === epoch.current) toast.show({ variant: 'warning', title: 'Formation could not be saved' }); }
    finally { if (ticket === epoch.current) busy.current = false; }
  };
  return <View style={{ gap: 8 }}><Caption localize>Formation presets</Caption>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ flex: 1 }}><Tabs3D tabs={['1', '2', '3'].map(key => ({ key, label: `Squad ${key}` }))} active={slot} onChange={setSlot} /></View>
      <IconBtn3D icon={<Save size={16} color="#FFFFFF" />} size={36} accessibilityLabel="Save formation" onPress={() => { void save(); }} />
      <IconBtn3D icon={<RotateCcw size={16} color="#FFFFFF" />} size={36} accessibilityLabel="Load formation" disabled={!presets[slot]} onPress={() => {
        const saved = presets[slot]; if (!saved) return;
        const units = WORLD_ALL_UNITS.filter(unit => available[unit] !== undefined);
        onLoad(Object.fromEntries(units.map(unit => [unit, Math.min(worldUnitCount(saved,unit), worldUnitCount(available,unit))])) as WorldArmy);
        toast.show({ variant: 'success', title: 'Formation loaded', subtitle: 'Limited to troops available after home reserves' });
      }} />
    </View></View>;
}
