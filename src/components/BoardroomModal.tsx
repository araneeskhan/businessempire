import React, { memo } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { GameModal as Modal } from "./GameModal";
import { useGameStore } from '../store/gameStore';
import {
  BOARDROOM_CATALOG, DIVIDEND_POLICIES, type DividendPolicy, type BoardroomDef,
} from '../data/boardrooms';
import {
  Panel, Well, Btn3D, Slot3D, Bar3D, Icon3D, Surface3D, Tabs3D,
  T3D, Value, ValueSm, Caption, Label,
  type MaterialName,
} from '../components/ui3d';
import { useToast } from '../components/ui';
import { fmt } from '../theme/tokens';
import { fireMoment } from '../utils/fireMoment';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

interface BoardroomModalProps {
  stockId: string | null;
  onClose: () => void;
}

export const BoardroomModal = memo(function BoardroomModal({ stockId, onClose }: BoardroomModalProps) {
  const stockPrices = useGameStore(s => s.stockPrices);
  const stockHoldings = useGameStore(s => s.stockHoldings);
  const boardrooms = useGameStore(s => s.boardrooms || {});
  const takeoverBoardroom = useGameStore(s => s.takeoverBoardroom);
  const setDividendPolicy = useGameStore(s => s.setDividendPolicy);
  const claimDividends = useGameStore(s => s.claimBoardroomDividends);
  const effectiveReqShares = useGameStore(s => stockId ? s.getBoardroomTakeoverRequirement(stockId) : 0);
  const toast = useToast();

  if (!stockId) return null;

  const def = BOARDROOM_CATALOG[stockId];
  if (!def) return null;

  const held = stockHoldings?.[stockId] || 0;
  const currPrice = stockPrices?.[stockId]?.price || 100;
  const ownershipPct = Math.min(100, (held / def.totalShares) * 100);
  const br = boardrooms[stockId];
  const currentPolicy = br?.dividendPolicy || 'income';

  const isChairman = !!br?.takenOver && held >= (br.controlShares ?? effectiveReqShares);

  const sharesNeeded = Math.max(0, effectiveReqShares - held);
  const estCostTo51 = sharesNeeded * currPrice;

  return (
    <Modal visible={!!stockId} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.overlay} onPress={onClose}>
        <Pressable style={s.modalContainer} onPress={e => e.stopPropagation()}>
          <Panel
            padding={16}
            headerTone={isChairman ? 'gold' : def.material}
            title={`${def.stockId} Corporate Boardroom`}
            titleIcon={<Icon3D name="crown" size={20} material={isChairman ? 'gold' : 'slate'} flat />}
          >
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
              {/* Ownership Status Row */}
              <View style={s.rowBetween}>
                <View style={s.row}>
                  <Slot3D size={48} material={isChairman ? 'gold' : def.material}
                    icon={<Icon3D name={def.glyph} size={24} material={isChairman ? 'gold' : def.material} />} />
                  <View style={s.shrink}>
                    <ValueSm size={16}>{def.stockId}</ValueSm>
                    <Caption localize size={11} ink={isChairman ? 'good' : 'primary'}>
                      {isChairman ? '● Majority Controller (Chairman)' : '○ Public Shareholder'}
                    </Caption>
                  </View>
                </View>
                <Chip
                  label={`${ownershipPct.toFixed(1)}%`}
                  material={isChairman ? 'gold' : ownershipPct >= 25 ? 'blue' : 'slate'}
                />
              </View>

              {/* Progress to 51% Takeover */}
              <View style={s.mt10}>
                <View style={s.rowBetween}>
                  <Label localize size={9}>VOTING EQUITY FLOAT</Label>
                  <ValueSm localize size={11}><GameLocalizedMessage message={"{{v1}} / {{v2}} shares"} values={{v1: (held.toLocaleString()), v2: (def.totalShares.toLocaleString())}} /></ValueSm>
                </View>
                <Bar3D
                  value={Math.min(1, ownershipPct / 100)}
                  material={isChairman ? 'gold' : 'blue'}
                  height={12}
                  style={s.mt4}
                  label={`${ownershipPct.toFixed(1)}% Owned (${(effectiveReqShares / def.totalShares * 100).toFixed(1)}% Control Target)`}
                />
              </View>

              {/* Takeover Action or Chairman Dashboard */}
              {!isChairman ? (
                <Well style={s.takeoverWell} contentStyle={s.takeoverContent}>
                  <T3D localize variant="title" size={14}>Hostile Takeover Bid</T3D>
                  <Caption localize size={11} style={s.mt2}><GameLocalizedMessage message={"Control requires {{v1}} shares after clout and concession support."} values={{v1: (effectiveReqShares.toLocaleString())}} /></Caption>
                  <View style={[s.rowBetween, s.mt6]}>
                    <Label localize size={9}>Shares Needed:</Label>
                    <ValueSm localize size={12}><GameLocalizedMessage message={"{{v1}} shares"} values={{v1: (sharesNeeded.toLocaleString())}} /></ValueSm>
                  </View>
                  <View style={s.rowBetween}>
                    <Label localize size={9}>Est. Acquisition Capital:</Label>
                    <ValueSm size={12} ink="money">{fmt(estCostTo51)}</ValueSm>
                  </View>

                  {held >= effectiveReqShares ? (
                    <Btn3D
                      label="Claim Chairman of the Board"
                      material="gold"
                      size="md"
                      fullWidth
                      glow
                      haptic="heavy"
                      style={s.mt10}
                      onPress={() => {
                        const ok = takeoverBoardroom(stockId);
                        if (ok) {
                          fireMoment({ variant: 'success', title: 'Takeover Complete', subtitle: `You now control ${def.stockId}` });
                        }
                      }}
                    />
                  ) : (
                    <Caption localize size={10} ink="warn" align="center" style={s.mt8}><GameLocalizedMessage message={"Buy {{v1}} more shares in the stock market to initiate a board takeover."} values={{v1: (sharesNeeded.toLocaleString())}} /></Caption>
                  )}
                </Well>
              ) : (
                <>
                  {/* Active Corporate Perk */}
                  <T3D localize variant="heading" size={13} style={s.sectionTitle}>Exclusive Chairman Perk</T3D>
                  <Well style={s.perkWell} contentStyle={s.perkContent}>
                    <View style={s.row}>
                      <Slot3D size={38} material="gold" icon={<Icon3D name="star" size={18} material="gold" />} />
                      <View style={s.shrink}>
                        <ValueSm size={14} ink="good">{def.perkTitle}</ValueSm>
                        <Caption size={11} ink="primary">{def.perkDesc}</Caption>
                      </View>
                      <Chip label="ACTIVE" material="gold" />
                    </View>
                  </Well>

                  {/* Dividend Policy Selector */}
                  <T3D localize variant="heading" size={13} style={s.sectionTitle}>Boardroom Dividend Mandate</T3D>
                  <View style={s.policyContainer}>
                    <Tabs3D
                      tabs={[
                        { key: 'growth', label: 'Growth' },
                        { key: 'income', label: 'Balanced' },
                        { key: 'aggressive', label: 'Cash Out' },
                      ]}
                      active={currentPolicy}
                      material="gold"
                      onChange={key => {
                        const policy = key as DividendPolicy;
                        if (setDividendPolicy(stockId, policy)) {
                          toast.show({ variant: 'info', title: 'Dividend Policy Enacted', subtitle: DIVIDEND_POLICIES[policy].label });
                        }
                      }}
                    />
                    <View style={s.policyDetails}>
                      <ValueSm localize size={12}>{DIVIDEND_POLICIES[currentPolicy].label}</ValueSm>
                      <ValueSm localize size={12} ink="money"><GameLocalizedMessage message={"{{v1}}/hr"} values={{v1: (fmt(held * currPrice * DIVIDEND_POLICIES[currentPolicy].ratePerHour))}} /></ValueSm>
                    </View>
                    <Caption localize size={11}>{DIVIDEND_POLICIES[currentPolicy].desc}</Caption>
                  </View>

                  <Btn3D
                    label="Collect Hourly Dividends"
                    material="green"
                    size="md"
                    fullWidth
                    haptic="success"
                    style={s.mt10}
                    onPress={() => {
                      const amt = claimDividends();
                      if (amt > 0) toast.show({ variant: 'success', title: `+${fmt(amt)}`, subtitle: 'Boardroom dividends paid out' });
                      else toast.show({ variant: 'info', title: 'Up to Date', subtitle: 'Dividends accrue hourly' });
                    }}
                  />
                </>
              )}

              <Btn3D label="Close" material="slate" size="sm" fullWidth style={s.mt10} onPress={onClose} />
            </ScrollView>
          </Panel>
        </Pressable>
      </Pressable>
    </Modal>
  );
});

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalContainer: { width: '100%', maxWidth: 440, maxHeight: '90%' },
  content: { gap: 10, paddingBottom: 10 },
  shrink: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  sectionTitle: { marginTop: 12, marginBottom: 4 },
  takeoverWell: { marginTop: 10 },
  takeoverContent: { padding: 10 },
  perkWell: { marginTop: 4 },
  perkContent: { padding: 10 },
  policyContainer: { gap: 10, marginTop: 4 },
  policyDetails: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  chip: { paddingHorizontal: 7, paddingVertical: 2 },
});
