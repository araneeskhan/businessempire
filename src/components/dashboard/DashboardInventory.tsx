import React, { useCallback } from 'react';
import { View } from 'react-native';
import { PackageOpen } from 'lucide-react-native';
import { ArmyInventory } from '../army/ArmyExpeditions';
import { Btn3D, Caption, Modal3D } from '../ui3d';
import { useToast } from '../ui/Toast';
import { useWorldSession } from '../../hooks/useWorldSession';
import { useGameStore } from '../../store/gameStore';
import { fmtTime } from '../../theme/tokens';
import { t } from '../../i18n';
import type { ArmyItem } from '../../data/armyExpedition';
import type { WorldAction } from '../../data/world';

/** Opens the shared-world inventory without changing the current town route. */
export function DashboardInventory({ onClose, onOpenProfile, onGenerals, onExplore, onLoot, onWorkshop }: {
  onClose: () => void; onOpenProfile: () => void; onGenerals: () => void; onExplore?: (item?: ArmyItem) => void; onLoot?: () => void; onWorkshop?: () => void;
}) {
  const session = useWorldSession();
  const lootCount = useGameStore(s => s.crimeInventory.reduce((sum, item) => sum + item.qty, 0));
  const workshopCredit = useGameStore(s => s.workshopRushCreditMs);
  const toast = useToast();
  const perform = useCallback(async (action: WorldAction, payload: Record<string, unknown>, title: string) => {
    const ok = await session.run(action, payload);
    if (ok) toast.show({ variant: 'success', title });
    else if (session.getCommandError()) toast.show({ variant: 'warning', title: 'Action unavailable', subtitle: session.getCommandError() });
    return ok;
  }, [session, toast]);

  return <Modal3D visible title="Inventory" titleIcon={<PackageOpen size={20} color="#FFFFFF" />} onClose={onClose} scrollable maxWidth={520} maxBodyHeight={620}>
    {!session.userId ? <View style={{ gap: 12 }}>
      <Caption localize>Sign in to access your shared-world inventory.</Caption>
      <Btn3D label="Sign in" material="teal" onPress={onOpenProfile} />
    </View> : session.snapshot?.account ? <>
      {!!session.error && <Caption ink="warn">{session.error}</Caption>}
      <ArmyInventory snapshot={session.snapshot} busy={session.busy} offset={session.serverOffset} onAction={perform} onGenerals={onGenerals} onExplore={onExplore} />
    </> : <View style={{ gap: 12 }}>
      <Caption localize>{session.loading ? 'Loading inventory...' : 'Temporarily unavailable. Please try again later.'}</Caption>
      {!!session.error && <Caption ink="warn">{session.error}</Caption>}
      {!session.loading && <Btn3D label="Retry" material="steel" onPress={()=>{void session.refresh();}} />}
    </View>}
    {(onLoot || onWorkshop) && <View style={{ gap: 8 }}>
      {onLoot && <Btn3D label="Crime loot" sublabel={t('{{v1}} items to sell or craft', { v1: lootCount })} fullWidth
        size="sm" material="steel" onPress={onLoot} />}
      {onWorkshop && workshopCredit > 0 && <Btn3D label="Workshop credit" sublabel={fmtTime(workshopCredit)}
        fullWidth size="sm" material="paper" onPress={onWorkshop} />}
    </View>}
  </Modal3D>;
}
