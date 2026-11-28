/**
 * LedgerTab — the empire-wide balance sheet.
 *
 * Answers the three questions no screen in this game answered before:
 * what do I own, what is draining me, and what is about to go wrong.
 *
 * ── ⚠️ Selector rule ───────────────────────────────────────────────────────
 * `selectLedger()` builds a fresh object on every call, and zustand compares
 * snapshots by REFERENCE — `useGameStore(selectLedger)` is an infinite render
 * loop ("The result of getSnapshot should be cached"), the same trap
 * documented for NemesisCard and SeasonCard.
 *
 * So this reads the store IMPERATIVELY via `getState()` and drives its refresh
 * off `useScreenNow(1000)` instead. That is also the better choice on its own
 * merits: `useScreenNow` unsubscribes while the tab is unfocused, so a balance
 * sheet nobody is looking at costs nothing.
 */
import React from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';

import { useGameStore } from '../store/gameStore';
import { OperatingMetrics } from './OperatingMetrics';
import { RiskBrief } from './RiskDesk';
import { LoanDesk } from './LoanDesk';
import { selectLedger } from '../store/ledgerSelector';
import type { Severity, LedgerGlyph } from '../data/ledger';
import { useScreenNow } from '../context/ClockContext';
import { useSkinThemeName } from '../theme/skinTheme';
import { fmt, fmtTime } from '../theme/tokens';
import {
  Panel, Well, Bar3D, Icon3D,
  T3D, Value, ValueSm, BodyBold, Caption, Label,
  type MaterialName, type InkRole, type GlyphName,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



/**
 * Local section header — the `components/ui` shim's `actionLabel` is paired
 * with an `onAction` press handler, and every heading here is a static
 * read-out, not a button. Same shape ArmyScreen's own `SectionTitle` uses.
 */
function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <View style={s.sectionTitle}>
      <T3D variant="label" size={11} ink="soft">{title.toUpperCase()}</T3D>
      {!!action && <Caption localize size={11}>{action}</Caption>}
    </View>
  );
}

/** Severity is the only thing that picks a colour here — never the category. */
const SEV_MATERIAL: Record<Severity, MaterialName> = {
  ok: 'slate', warn: 'orange', bad: 'red',
};
const SEV_INK: Record<Severity, InkRole> = {
  ok: 'soft', warn: 'warn', bad: 'bad',
};

/** Each asset class keeps a stable identity colour across the whole app. */
const ASSET_MATERIAL: Record<string, MaterialName> = {
  cash: 'green', vault: 'teal', property: 'indigo', stocks: 'green',
  fleet: 'teal', territory: 'red', army: 'orange',
};

function Row({
  glyph, material, title, detail, right, rightInk = 'primary', dim = false,
}: {
  glyph: LedgerGlyph; material: MaterialName; title: string; detail: string;
  right: string; rightInk?: InkRole; dim?: boolean;
}) {
  return (
    <View style={[s.row, dim && s.rowDim]}>
      <Icon3D name={glyph as GlyphName} size={26} material={material} flat />
      <View style={s.rowBody}>
        <BodyBold localize size={13} numberOfLines={1}>{title}</BodyBold>
        <Caption localize size={10} numberOfLines={2}>{detail}</Caption>
      </View>
      <ValueSm size={13} ink={rightInk} numberOfLines={1}>{right}</ValueSm>
    </View>
  );
}

export function LedgerTab() {
  // Refreshes once a second while focused, and not at all while it is not.
  useScreenNow(1000);
  const L = selectLedger(useGameStore.getState());

  // The panels below omit `tone`, so they follow the theme (steel on dark,
  // paperRaised on light). A hard-coded white hairline is invisible on paper,
  // so the divider has to follow it too — same rule Panel.Row uses.
  const light = useSkinThemeName() === 'light';
  const divider = light ? s.dividerLight : s.dividerDark;

  const positive = L.netPerSec >= 0;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <RiskBrief />
      <OperatingMetrics />

      {/* ══ NET CASH FLOW ═══════════════════════════════════════════════════ */}
      <Panel padding={16} elevation="lg">
        <Label localize>Net cash flow</Label>
        <T3D localize
          variant="hero"
          size={34}
          ink={positive ? 'good' : 'bad'}
          numberOfLines={1}
          adjustsFontSizeToFit
        ><GameLocalizedMessage2 message={"{{v1}}{{v2}}/s"} values={{v1: (positive ? '+' : '−'), v2: (fmt(Math.abs(L.netPerSec)))}} translateValues={["v1"]} /></T3D>
        <Caption localize size={11}>
          {L.liveBurnPerSec > 0
            ? <GameLocalizedMessage message={"{{v1}}/s earned − {{v2}}/s in salaries & upkeep"} values={{v1: (fmt(L.netPerSec + L.liveBurnPerSec)), v2: (fmt(L.liveBurnPerSec))}} />
            : 'Nothing is drawing against your income'}
        </Caption>

        <View style={s.totals}>
          <Well style={s.flex1} contentStyle={s.totalCell}>
            <Value size={15} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmt(L.totalAssets)}</Value>
            <Label localize size={9} align="center">Assets</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.totalCell}>
            <Value
              size={15}
              ink={L.totalLiabilities > 0 ? 'warn' : 'muted'}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {fmt(L.totalLiabilities)}
            </Value>
            <Label localize size={9} align="center">Owed</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.totalCell}>
            <Value localize size={15} ink={SEV_INK[L.worstRisk]}>
              {L.worstRisk === 'bad' ? 'HIGH' : L.worstRisk === 'warn' ? 'MED' : 'LOW'}
            </Value>
            <Label localize size={9} align="center">Risk</Label>
          </Well>
        </View>
      </Panel>

      {/* ══ ASSETS ══════════════════════════════════════════════════════════ */}
      <SectionTitle title="What you own" action={fmt(L.totalAssets)} />
      <Panel flush>
        {L.assets.map((a, i) => (
          <View key={a.id} style={i > 0 ? divider : undefined}>
            <Row
              glyph={a.glyph}
              material={ASSET_MATERIAL[a.id] ?? 'slate'}
              title={a.label}
              detail={`${a.detail} · ${a.hint}`}
              right={fmt(a.value)}
              rightInk="money"
            />
          </View>
        ))}
      </Panel>

      {/* ══ BURN ════════════════════════════════════════════════════════════ */}
      {/* The point of this panel: every cost the game applies, named, with the
          action that reduces it. Rows already netted out of income are dimmed
          and labelled, so the numbers cannot be read as double-charging. */}
      <SectionTitle
        title="What drains you"
        action={L.liveBurnPerSec > 0 ? `−${fmt(L.liveBurnPerSec)}/s live` : 'None live'}
      />
      {L.burn.length === 0 ? (
        <Panel padding={14}>
          <Caption localize size={12} align="center">
            Nothing is costing you yet. Advisors, crew and troops all draw a wage.
          </Caption>
        </Panel>
      ) : (
        <Panel flush>
          {L.burn.map((b, i) => (
            <View key={b.id} style={i > 0 ? divider : undefined}>
              <Row
                glyph={b.glyph}
                material={SEV_MATERIAL[b.severity]}
                title={b.label}
                detail={b.alreadyDeducted ? `Already inside your income · ${b.hint}` : b.hint}
                right={b.id.includes('maintenance') ? `−${fmt(b.perSec * 3600)}/hr` : `−${fmt(b.perSec)}/s`}
                rightInk={b.alreadyDeducted ? 'muted' : 'bad'}
                dim={b.alreadyDeducted}
              />
            </View>
          ))}
        </Panel>
      )}

      {/* ══ LIABILITIES ═════════════════════════════════════════════════════ */}
      {L.liabilities.length > 0 && (
        <>
          <SectionTitle title="What you owe" action={fmt(L.totalLiabilities)} />
          <Panel flush>
            {L.liabilities.map((l, i) => (
              <View key={l.id} style={i > 0 ? divider : undefined}>
                <Row
                  glyph={l.glyph}
                  material={SEV_MATERIAL[l.severity]}
                  title={l.label}
                  detail={l.detail}
                  right={fmt(l.amount)}
                  rightInk={SEV_INK[l.severity]}
                />
              </View>
            ))}
          </Panel>
        </>
      )}

      {/* ══ LOAN DESK — acts on the debt listed above ═══════════════════════ */}
      <SectionTitle title="Loan desk" action="Borrow against income" />
      <LoanDesk />

      {/* ══ RISK ════════════════════════════════════════════════════════════ */}
      <SectionTitle title="What can cost you" action={`${L.risks.length} tracked`} />
      <Panel flush>
        {L.risks.map((r, i) => (
          <View key={r.id} style={[s.riskRow, i > 0 && divider]}>
            <View style={s.row}>
              <Icon3D name={r.glyph as GlyphName} size={24} material={SEV_MATERIAL[r.severity]} flat />
              <View style={s.rowBody}>
                <BodyBold localize size={13} numberOfLines={1}>{r.label}</BodyBold>
                <Caption localize size={10} numberOfLines={2}>{r.detail}</Caption>
              </View>
              <ValueSm size={12} ink={SEV_INK[r.severity]}>{Math.round(r.level * 100)}%</ValueSm>
            </View>
            <Bar3D value={r.level} material={SEV_MATERIAL[r.severity]} height={10} style={s.riskBar} />
          </View>
        ))}
      </Panel>

      <Caption localize size={10} align="center" style={s.footnote}>
        Banked money is the only balance no raid can reach.
      </Caption>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { padding: 12, paddingBottom: 28, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  rowDim: { opacity: 0.62 },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  dividerDark:  { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: 'rgba(255,255,255,0.10)' },
  dividerLight: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: 'rgba(0,0,0,0.10)' },
  riskRow: { paddingBottom: 10 },
  riskBar: { marginHorizontal: 12, marginTop: 2 },
  totals: { flexDirection: 'row', gap: 8, marginTop: 12 },
  totalCell: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8 },
  flex1: { flex: 1 },
  footnote: { marginTop: 4 },
  sectionTitle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 4, marginTop: 4,
  },
});

export default LedgerTab;
