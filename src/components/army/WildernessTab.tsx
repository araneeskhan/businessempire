/**
 * War Room › Wilderness (Dragons of Atlantis' wilds). Fifteen tiles in three
 * kinds; beat a garrison to hold the tile and raise that resource's production.
 * Rules live in data/wilderness.ts; this file only reads the store and draws.
 *
 * A wild garrison is public (no scouting), so every row shows the real verdict.
 */
import React, { memo, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { compositionPower, type ArmyComposition } from '../../data/combat';
import { threatFromRatio, THREAT_LABEL } from '../../data/warRoom';
import {
  WILD_BONUS_CAP, WILD_KINDS, WILD_LEVEL_HQ, WILD_TILES, sanitizeWildTiles, wildAttackBlocker, wildBonuses,
  wildHoldLimit, wildTileBonus, type WildKind, type WildTileDef,
} from '../../data/wilderness';
import { Btn3D, Caption, Icon3D, Label, Panel, Slot3D, ValueSm, glyphOn } from '../ui3d';
import { useToast } from '../ui';
import { StatStrip } from '../ui/StatStrip';
import { t } from '../../i18n';
import { Cell, Chip, THREAT_MATERIAL, fmtDuration, fmtN } from './armyShared';
import { AttackPlanner, type TargetVM } from './WarSection';
import { s as shared } from './armyStyles';

const KINDS: WildKind[] = ['farm', 'quarry', 'oilfield'];
const RESOURCE_LABEL = { food: 'Food', materials: 'Materials', fuel: 'Fuel' } as const;

function toTarget(tile: WildTileDef): TargetVM {
  return {
    id: tile.id, kind: 'wild', name: `${t(tile.name)} · ${t('Lv {{v1}}', { v1: tile.level })}`,
    subtitle: t('Wilderness'), icon: 'wrench', material: WILD_KINDS[tile.kind].material,
    power: compositionPower(tile.army), lootPool: 0, army: tile.army, defSpies: 0, marchSec: tile.marchSec,
  };
}

export const WildernessTab = memo(function WildernessTab() {
  const toast = useToast();
  const hqLevel = useGameStore(st => st.hqLevel ?? 1);
  const rawHeld = useGameStore(st => st.wildTiles);
  const troops = useGameStore(st => st.troops);
  const activeMarch = useGameStore(st => st.activeMarch);
  const additional = useGameStore(st => st.additionalMarches);
  const cooldowns = useGameStore(st => st.targetCooldowns);
  const ownSideMods = useGameStore(st => st.ownSideMods);
  const launchAttack = useGameStore(st => st.launchAttack);
  const abandon = useGameStore(st => st.abandonWildTile);
  const [picked, setPicked] = useState<WildTileDef | null>(null);

  const held = useMemo(() => sanitizeWildTiles(rawHeld), [rawHeld]);
  const marches = useMemo(() => [activeMarch, ...additional].filter(m => m !== null), [activeMarch, additional]);
  const marchingTo = new Set(marches.filter(m => m!.targetKind === 'wild').map(m => m!.targetId));
  const myPower = compositionPower(troops as ArmyComposition);
  const limit = wildHoldLimit(hqLevel);
  const bonus = wildBonuses(held);
  const heldCount = Object.keys(held).length;
  const mods = useMemo(() => ownSideMods(false), [ownSideMods]);
  const now = Date.now();

  return (
    <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
      <Panel title="Wilderness" titleIcon={<Icon3D name="globe" size={18} material="paper" flat />} headerTone="green"
        titleRight={<Label size={10}>{t('{{v1}} of {{v2}} held', { v1: heldCount, v2: limit })}</Label>}>
        <View style={st.stack}>
          <Caption localize size={11}>Beat a garrison with troops to hold its tile. Each tile adds to that resource's production for as long as you hold it.</Caption>
          <StatStrip>
            {(['food', 'materials', 'fuel'] as const).map(r => (
              <Cell key={r} value={`+${Math.round(bonus[r] * 100)}%`} label={RESOURCE_LABEL[r]} ink={bonus[r] > 0 ? 'good' : 'muted'} />
            ))}
          </StatStrip>
          <Caption size={10}>{t('Up to +{{v1}}% per resource. Your HQ level sets how many tiles you can hold.', { v1: Math.round(WILD_BONUS_CAP * 100) })}</Caption>
        </View>
      </Panel>

      {KINDS.map(kind => {
        const def = WILD_KINDS[kind];
        return (
          <Panel key={kind} flush title={def.name} headerTone={def.material}
            titleIcon={<Icon3D name={def.glyph} size={18} material="paper" flat />}
            titleRight={<Label size={10}>{t('{{v1}} production', { v1: t(RESOURCE_LABEL[def.resource]) })}</Label>}>
            {WILD_TILES.filter(tile => tile.kind === kind).map((tile, index) => {
              const own = !!held[tile.id];
              const marching = marchingTo.has(tile.id);
              const blocker = wildAttackBlocker(tile, held, hqLevel, marchingTo.size);
              const cooling = (cooldowns[tile.id] ?? 0) > now;
              const power = compositionPower(tile.army);
              const threat = threatFromRatio(myPower, power, true);
              const slotsFull = marches.length >= 3;
              return (
                <Panel.Row key={tile.id} first={index === 0} style={st.row}>
                  <Slot3D size={42} material={own ? def.material : blocker === 'locked' ? 'slate' : def.material}
                    icon={<Icon3D name={def.glyph} size={20} material={glyphOn(own || blocker !== 'locked' ? def.material : 'slate')} />}
                    qty={tile.level} />
                  <View style={st.text}>
                    <View style={st.titleLine}>
                      <ValueSm size={13} numberOfLines={1} containerStyle={st.shrink}>{t('Level {{v1}}', { v1: tile.level })}</ValueSm>
                      <Chip label={`+${Math.round(wildTileBonus(tile) * 100)}%`} material="green" compact />
                      {own ? <Chip label="HELD" material="gold" compact />
                        : blocker !== 'locked' && <Chip label={THREAT_LABEL[threat].toUpperCase()} material={THREAT_MATERIAL[threat]} compact />}
                    </View>
                    <Caption size={10} numberOfLines={1}>
                      {t('Garrison {{v1}} · {{v2}} round trip', { v1: fmtN(power), v2: fmtDuration(tile.marchSec * 2000) })}
                    </Caption>
                  </View>
                  {own ? <Btn3D label="Abandon" size="sm" material="steel"
                      onPress={() => { if (abandon(tile.id)) toast.show({ variant: 'info', title: t('Tile abandoned'), subtitle: t('Its bonus stops now. You can retake it later.') }); }} />
                    : blocker === 'locked' ? <Btn3D label={t('HQ {{v1}}', { v1: WILD_LEVEL_HQ[tile.level] })} size="sm" material="dim" muted disabled />
                    : marching ? <Btn3D label="Marching" size="sm" material="dim" muted disabled />
                    : <Btn3D label={blocker === 'full' ? 'Full' : cooling ? 'Wary' : 'Attack'} size="sm"
                        material={blocker || cooling || slotsFull ? 'dim' : 'red'} muted={!!blocker || cooling || slotsFull}
                        disabled={!!blocker || cooling || slotsFull} onPress={() => setPicked(tile)} />}
                </Panel.Row>
              );
            })}
          </Panel>
        );
      })}
      {heldCount >= limit && limit > 0 && <Caption localize size={11} align="center">All tile slots are in use. Abandon one or upgrade Empire HQ to hold more.</Caption>}
      <View style={shared.bottomPad} />

      {picked && <AttackPlanner target={toTarget(picked)} troops={troops} hasIntel mods={mods}
        onClose={() => setPicked(null)}
        onLaunch={(force, stance) => {
          if (launchAttack(picked.id, 'wild', force, undefined, stance)) {
            toast.show({ variant: 'success', title: t('Army on the march'), subtitle: toTarget(picked).name });
            setPicked(null);
          } else toast.show({ variant: 'error', title: t('Cannot launch'), subtitle: t('Check march slots, tile slots and available troops') });
        }} />}
    </ScrollView>
  );
});

const st = StyleSheet.create({
  content: { padding: 12, gap: 12 },
  stack: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  shrink: { flexShrink: 1, minWidth: 0 },
});
