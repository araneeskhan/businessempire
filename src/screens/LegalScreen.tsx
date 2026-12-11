import React, { useState, memo, useCallback, useMemo } from "react";
import { UnderworldSwitch } from '../components/districts/UnderworldSwitch';
import { StatStrip, statCellStyle } from '../components/ui/StatStrip';
import { useGuidedView } from '../hooks/useGuidedView';
import { AdvancedOptions } from '../components/AdvancedOptions';
import { ProgressiveTabs } from '../components/ProgressiveTabs';
import { FeatureGuide } from '../components/FeatureGuide';
import { View, StyleSheet, ScrollView, Pressable } from "react-native";
import { DistrictScreen } from '../components/town/DistrictScreen';
import { LegalDistrict } from '../components/districts/DistrictBriefs';
import { useFacilityBack,useFacilityRoute } from '../components/districts/FacilityDistrict';
import { useDirectEntryBack } from '../hooks/useDirectEntryBack';
import { useScreenNow, ClockActivityProvider } from "../context/ClockContext";
import { OperationsBrief } from '../components/EmpireOperations';
import { CaseworkBoard, RiskBrief } from "../components/RiskDesk";
import { useGameStore } from "../store/gameStore";
import { useFocusSection } from "../lib/navFocus";
import { ActionCue } from "../components/ActionCue";
import { TaxOffice } from "../components/TaxOffice";
import { taxPolicy } from "../store/taxOffice";
import {
  FRONT_CATALOG,
  getTaxRate,
  getVaultInterestRate,
  getCreditRating,
  getTrustStatus,
  TRUST_STATUS,
  VAULT_ACCESS_MIN_TRUST,
} from "../data/frontBusinesses";
import { fmt, fmtTime } from "../theme/tokens";
import { haptics } from "../theme/haptics";
import { useToast, EmojiIcon } from "../components/ui";
import {
  Tabs3D,
  Panel,
  Well,
  Btn3D,
  Bar3D,
  Slot3D,
  Surface3D,
  Input3D,
  Icon3D,
  Chip3D,
  T3D,
  Value,
  ValueSm,
  Body,
  Caption,
  Label,
  materialForColor,
  glyphOn,
  useSurface,
  type MaterialName,
  type InkRole,
  type GlyphName,
} from "../components/ui3d";
import { PoliticsTab } from "../components/PoliticsTab";
import { OffshoreTab } from "../components/OffshoreTab";
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import { toNumberSafe } from '../lib/num';



const LEGAL_ACCENT: MaterialName = "green";

// ─── Helpers ──────────────────────────────────────────────────────────────────
// `getTrustStatus` (frontBusinesses.ts) is the ONLY place trust breakpoints are
// decided — a second, locally-duplicated threshold function used to live here
// with DIFFERENT numbers (70/30 vs the real 60/30 used by tax rate and vault
// interest), so the same trust score could render as "MONITORED" in one panel
// and "FLAGGED" in another, in two different colours, on the same screen.
const STATUS_MATERIAL: Record<string, MaterialName> = {
  COMPLIANT: "green",
  MONITORED: "gold",
  FLAGGED: "red",
  "UNDER AUDIT": "red",
};

// ─── Shared presentation ──────────────────────────────────────────────────────

/** A recessed KPI cell. */
function Cell({
  value,
  label,
  ink = "primary",
}: {
  value: string;
  label: string;
  ink?: InkRole;
}) {
  return (
    <View style={statCellStyle}>
      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Value>
      {/* ⚠️ A `Label` names the number above it — `soft` (the default) measures
          3.08:1 on a light well; `primary` measures 5.86:1. This one cell
          feeds every KPI row on this screen, so the fix travels everywhere
          `<Cell>` is used without touching a single call site. */}
      <Label localize size={9} ink="primary" align="center" numberOfLines={1}>
        {label}
      </Label>
    </View>
  );
}

/** Small material-tinted status chip. */
function Chip({
  label,
  material = "slate",
}: {
  label: React.ReactNode;
  material?: MaterialName;
}) {
  return (
    <Surface3D
      material={material}
      radius={8}
      depth={2}
      stroke={1.5}
      grow={false}
      contentStyle={s.chip}
    >
      <T3D localize variant="label" size={9} stroke={0}>
        {label}
      </T3D>
    </Surface3D>
  );
}

/** Percentage/MAX quick-fill row for an amount input. */
function PctRow({
  options,
  onPick,
}: {
  options: { label: string; pct: number }[];
  onPick: (pct: number) => void;
}) {
  return (
    <View style={s.pctRow}>
      {options.map((o) => (
        <Pressable
          key={o.label}
          onPress={() => onPick(o.pct)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={o.label}
        >
          <ValueSm localize size={12} ink="money">
            {o.label}
          </ValueSm>
        </Pressable>
      ))}
    </View>
  );
}

/** Trust score ring — the hero's centrepiece. */
function TrustRing({
  trust,
  auditActive,
}: {
  trust: number;
  auditActive: boolean;
}) {
  const status = getTrustStatus(trust, auditActive);
  const material = materialForColor(status.color, "green");
  return (
    <View style={s.trustRingWrap}>
      <Slot3D
        size={78}
        material={material}
        icon={
          <View style={s.trustRingContent}>
            <T3D variant="hero" size={26} stroke={1.5}>
              {trust}
            </T3D>
            <T3D variant="caption" size={9} stroke={0}>
              / 100
            </T3D>
          </View>
        }
      />
      <Chip label={status.label} material={material} />
    </View>
  );
}

/**
 * A glyph sitting inside a themed body row reads its own ground.
 *
 * `T3D` flips its ink off `SurfaceContext` automatically; `Icon3D` does NOT —
 * the same asymmetry the Notifications panel documents as "a red alert
 * rendered as a blank pink square". Every icon that used to be a bitmap with a
 * hard-coded `inkOnDark.*` tint (which only reads correctly on a DARK surface,
 * and this screen ships light) goes through here instead.
 */
function WellIcon({ name, size = 14 }: { name: GlyphName; size?: number }) {
  const surface = useSurface();
  return <Icon3D name={name} size={size} material={glyphOn(surface)} flat />;
}

/**
 * ⚠️ A separator must derive from its surface, never a literal.
 * `assessDivider` used to be a hard-coded `rgba(255,255,255,0.12)` border —
 * invisible on this screen's shipping LIGHT skin, the same trap `Panel.Row`
 * and the Season ladder's `LadderRail` document elsewhere in this codebase.
 */
function HRule() {
  const surface = useSurface();
  const isLight = (surface as any)?.tone === "light";
  return (
    <View
      style={[
        s.hrule,
        {
          backgroundColor: isLight
            ? "rgba(15,23,42,0.14)"
            : "rgba(255,255,255,0.14)",
        },
      ]}
      pointerEvents="none"
    />
  );
}

// ─── Sub-tabs ─────────────────────────────────────────────────────────────────
type LegalTab =
  | "overview"
  | "casework"
  | "politics"
  | "offshore"
  | "fronts"
  | "vault"
  | "alerts";

/** Which `NotifFocus` values name a tab on THIS screen. See useFocusSection. */
const LEGAL_FOCUS = new Set<string>([
  "overview",
  "casework",
  "politics",
  "offshore",
  "vault",
  "alerts",
]);

// ─── Overview Tab ─────────────────────────────────────────────────────────────
const AuditBanner = memo(function AuditBanner({
  auditEndsAt,
  auditFineCost,
  payAuditFine,
}: {
  auditEndsAt: number;
  auditFineCost: number;
  payAuditFine: () => boolean;
}) {
  const now = useScreenNow();
  const toast = useToast();
  const canAfford = useGameStore((st) => {
    const m = st.money;
    return typeof m === "number"
      ? m >= auditFineCost
      : (m as any).gte?.(auditFineCost) ?? false;
  });
  const currentMoney = useGameStore((st) =>
    typeof st.money === "number" ? st.money : toNumberSafe(st.money)
  );

  return (
    <Panel
      title="Accounts Under Audit"
      titleIcon={
        <Icon3D name="warning" size={18} material={glyphOn("red")} flat />
      }
      headerTone="red"
      padding={12}
    >
      <Caption localize size={12}><GameLocalizedMessage2 message={"Vault frozen. Resolves in {{v1}}."} values={{v1: (fmtTime(Math.max(0, auditEndsAt - now)))}} /></Caption>
      <Btn3D
        label={
          canAfford ? "Pay Fine" : `Need ${fmt(auditFineCost - currentMoney)}`
        }
        sublabel={canAfford ? fmt(auditFineCost) : undefined}
        material="red"
        size="md"
        fullWidth
        muted={!canAfford}
        haptic="success"
        style={s.mt10}
        onPress={() => {
          const ok = payAuditFine();
          if (ok)
            toast.show({
              variant: "success",
              title: "Audit Settled",
              subtitle: "Vault unfrozen.",
            });
          else toast.show({ variant: "error", title: "Insufficient funds" });
        }}
      />
      <Caption localize size={11} align="center" style={s.mt8}>
        Or wait for the audit to expire naturally.
      </Caption>
    </Panel>
  );
});

const BribeInspectorButton = memo(function BribeInspectorButton({
  bribeCost,
  bribeInspector,
}: {
  bribeCost: number;
  bribeInspector: () => boolean;
}) {
  const toast = useToast();
  const canAfford = useGameStore((st) => {
    const m = st.money;
    return typeof m === "number"
      ? m >= bribeCost
      : (m as any).gte?.(bribeCost) ?? false;
  });

  return (
    <Btn3D
      label={canAfford ? "Bribe Inspector" : "Insufficient Funds"}
      sublabel={fmt(bribeCost)}
      icon={
        <Icon3D
          name="money"
          size={18}
          material={glyphOn(canAfford ? "gold" : "dim")}
          flat
        />
      }
      material={canAfford ? "gold" : "dim"}
      size="md"
      fullWidth
      muted={!canAfford}
      glow={canAfford}
      haptic="success"
      style={s.mt10}
      onPress={() => {
        const ok = bribeInspector();
        if (ok)
          toast.show({
            variant: "success",
            title: "Inspector Bribed",
            subtitle: "Suspicion −25. He won't talk.",
          });
        else
          toast.show({
            variant: "error",
            title: "Cannot bribe",
            subtitle: "Insufficient funds",
          });
      }}
    />
  );
});


const PRDonationCell = memo(function PRDonationCell({
  preset,
  onDonate,
}: {
  preset: number;
  onDonate: (preset: number) => void;
}) {
  const canAfford = useGameStore((st) => {
    const m = st.money;
    return typeof m === "number"
      ? m >= preset
      : (m as any).gte?.(preset) ?? false;
  });
  const gain = Math.min(10, Math.floor(Math.log10(Math.max(1, preset))));

  return (
    <Pressable
      key={preset}
      onPress={() => onDonate(preset)}
      style={s.prCell}
      accessibilityRole="button"
      accessibilityLabel={`Donate ${fmt(preset)}`}
      accessibilityState={{ disabled: !canAfford }}
    >
      <Well contentStyle={s.prWell} style={!canAfford ? s.dim : undefined}>
        <ValueSm size={13} ink={canAfford ? "money" : "muted"}>
          {fmt(preset)}
        </ValueSm>
        <Label localize size={9} ink="primary"><GameLocalizedMessage2 message={"+{{v1}} Trust"} values={{v1: (gain)}} /></Label>
      </Well>
    </Pressable>
  );
});

const PRDonationGrid = memo(function PRDonationGrid({
  onDonate,
}: {
  onDonate: (preset: number) => void;
}) {
  const PR_PRESETS = [50_000, 500_000, 5_000_000, 50_000_000];

  return (
    <Panel padding={12}>
      <Body localize ink="soft">
        Voluntary public donations boost Government Trust immediately. No tax
        benefit — pure goodwill.
      </Body>
      <View style={s.prGrid}>
        {PR_PRESETS.map((preset) => (
          <PRDonationCell key={preset} preset={preset} onDonate={onDonate} />
        ))}
      </View>
    </Panel>
  );
});

/**
 * Compliance tier reference table.
 *
 * ⚠️ `emoji: '🟢' / '🟡' / '🔴'` was a literal CHARACTER, sized, weighted and
 * coloured by whatever font the device shipped — precisely what `Icon3D`
 * exists to stop, and the same defect the Onboarding hero marks and the
 * Season ladder's old `B·S·G·P·D` letters both document. `glyph` replaces it:
 * a small badge in the row's own material, which is also what makes the
 * CURRENT row (below) legible as "this one" rather than "a green dot among
 * three green dots."
 */
const TIER_ROWS: {
  range: string;
  minTrust: number;
  label: string;
  material: MaterialName;
  glyph: GlyphName;
  effects: string[];
}[] = [
  {
    range: "60–100",
    minTrust: 60,
    label: "Compliant",
    material: "green",
    glyph: "shield",
    effects: [
      "Vault interest 1.8%/day",
      "Heat decays faster",
      "Credit rating AA+",
      "Reduced audit pressure",
    ],
  },
  {
    range: "30–59",
    minTrust: 30,
    label: "Monitored",
    material: "gold",
    glyph: "warning",
    effects: [
      "Vault interest 1.0%/day",
      "Standard loan rates",
      "Credit rating BBB",
      "Low audit risk",
    ],
  },
  {
    range: "0–29",
    minTrust: 0,
    label: "Flagged",
    material: "red",
    glyph: "locked",
    effects: [
      "Vault earns 0%",
      "Heat never decays",
      "Loans blocked",
      "Audit imminent",
    ],
  },
];

const OverviewTab = memo(function OverviewTab() {
  const { guided } = useGuidedView();
  const toast = useToast();
  const govTrust = useGameStore((st) => st.govTrust);
  const taxBillAmount = useGameStore((st) => st.taxBillAmount);
  const taxStreak = useGameStore((st) => st.taxStreak);
  const auditActive = useGameStore((st) => st.auditActive);
  const auditEndsAt = useGameStore((st) => st.auditEndsAt);
  const suspicion = useGameStore((st) => st.suspicionPoints);
  const incomePerSecond = useGameStore((st) => st.incomePerSecond);
  const makePRDonation = useGameStore((st) => st.makePRDonation);
  const bribeInspector = useGameStore((st) => st.bribeInspector);
  const payAuditFine = useGameStore((st) => st.payAuditFine);
  const activeWaivers = useGameStore((st) => (st as any).activeWaivers || []);

  const bribeCost = Math.floor(
    toNumberSafe(incomePerSecond()) * 3600 * 0.5 + 10_000
  );
  const auditFineCost = Math.max(
    50_000,
    Math.floor(toNumberSafe(incomePerSecond()) * 3600 * 2)
  );

  const status = getTrustStatus(govTrust, auditActive);
  const statusMaterial = STATUS_MATERIAL[status.label] ?? "red";
  const taxRate = useGameStore(st => taxPolicy(st, Date.now()).rate);
  const creditRating = getCreditRating(govTrust);
  const vaultInterest = getVaultInterestRate(govTrust);


  const handlePRDonation = useCallback(
    (preset: number) => {
      const ok = makePRDonation(preset);
      const gain = Math.min(10, Math.floor(Math.log10(Math.max(1, preset))));
      if (ok)
        toast.show({
          variant: "success",
          title: `Donated ${fmt(preset)}`,
          subtitle: `Trust +${gain}`,
        });
      else toast.show({ variant: "error", title: "Insufficient funds" });
    },
    [makePRDonation, toast]
  );

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Audit banner ── */}
      <RiskBrief />
      {auditActive && (
        <AuditBanner
          auditEndsAt={auditEndsAt}
          auditFineCost={auditFineCost}
          payAuditFine={payAuditFine}
        />
      )}

      {guided && <><FeatureGuide message="Keep enough cash for taxes. Automatic filing pays at the deadline; unpaid amounts become debt." /><TaxOffice /></>}
      <AdvancedOptions key={guided ? 'guided-trust' : 'full-trust'} title="Trust and financial details" initiallyOpen={!guided} forceOpen={auditActive || suspicion >= 60}>
      <OperationsBrief section="stories" />

      {/* ── Trust hero ── */}
      <View style={{paddingHorizontal:6,paddingVertical:10}}>
        <View style={s.heroRow}>
          <View style={s.shrink}>
            <View style={s.eyebrowRow}>
              <WellIcon name="shield" size={12} />
              <Label localize size={9} ink="primary">
                Government Trust
              </Label>
            </View>
            <Caption localize size={12} style={s.mt4}>
              {govTrust >= 60
                ? "You are a model taxpayer. Keep it that way."
                : govTrust >= 30
                ? "You are being monitored. Stay compliant."
                : "You are flagged. An audit is imminent."}
            </Caption>
            <View style={s.pillsRow}>
              <Chip
                label={`Tax ${(taxRate * 100).toFixed(1)}%`}
                material={taxRate <= getTaxRate(60) ? "green" : "red"}
              />
              <Chip label={`Credit ${creditRating}`} material="blue" />
              <Chip
                label={
                  vaultInterest > 0
                    ? `Vault +${(vaultInterest * 100).toFixed(1)}%/day`
                    : "Vault frozen"
                }
                material={vaultInterest > 0 ? "green" : "red"}
              />
            </View>
          </View>
          <TrustRing trust={govTrust} auditActive={auditActive} />
        </View>

        <Bar3D
          value={govTrust / 100}
          material={statusMaterial}
          height={16}
          style={s.mt10}
        />
        <View style={s.rowBetween}>
          <Label localize size={8} ink="primary">
            Risk
          </Label>
          <Label localize size={8} ink="primary">
            Neutral
          </Label>
          <Label localize size={8} ink="primary">
            Compliant
          </Label>
        </View>
      </View>

      {/* ── Quick stats ── */}
      <StatStrip>
        <Cell value={fmt(taxBillAmount)} label="Accrued Tax" ink="money" />
        <Cell
          value={`${Math.round(suspicion)}%`}
          label="Suspicion"
          ink={suspicion >= 60 ? "bad" : suspicion >= 30 ? "warn" : "muted"}
        />
        <Cell value={taxStreak.toString()} label="Tax Streak" ink="money" />
      </StatStrip>

      {/* 🛡️ Suspicion & Protections 🛡️ */}
      <T3D localize variant="heading" size={15} style={s.sectionHead}>
        Audits & Investigations
      </T3D>

      {activeWaivers.length > 0 && (
        <Panel padding={12} headerTone="purple">
          <View style={s.rowBetween}>
            <View style={s.rowIcon}>
              {/* ⚠️ was `material="indigo"` — not a name this kit publishes,
                  so it silently fell through to whatever the resolver
                  defaults to. Same miss, same fix as `data/industry.ts`'s
                  `'indigo'` route material: `'purple'`. */}
              <Icon3D name="shield" size={16} material="purple" />
              <Label localize size={11} ink="primary">
                Active Political Protections
              </Label>
            </View>
            <Chip3D value={activeWaivers.length.toString()} tone="purple" />
          </View>
          <View style={[s.pillsRow, s.mt10]}>
            {activeWaivers.includes("sec_shield") && (
              <Chip label="SEC Shield" material="blue" />
            )}
            {activeWaivers.includes("audit_exemption") && (
              <Chip label="Audit Exemption" material="purple" />
            )}
            {activeWaivers.includes("green_subsidy") && (
              <Chip label="Green Subsidy" material="green" />
            )}
            {activeWaivers.includes("labor_waiver") && (
              <Chip label="Labor Waiver" material="gold" />
            )}
          </View>
          <Caption localize size={11} style={s.mt8}>
            Political favors are currently modifying your legal and financial
            liabilities.
          </Caption>
        </Panel>
      )}

      {suspicion > 0 && (
        <Panel
          padding={12}
          headerTone={
            suspicion >= 85 ? "red" : suspicion >= 60 ? "gold" : "slate"
          }
          style={s.mt10}
        >
          <View style={s.rowBetween}>
            <View style={s.rowIcon}>
              <Icon3D
                name="warning"
                size={16}
                material={
                  suspicion >= 85 ? "red" : suspicion >= 60 ? "gold" : "slate"
                }
              />
              <Label localize ink="primary">Government Suspicion</Label>
            </View>
            <ValueSm
              size={13}
              ink={
                suspicion >= 85 ? "bad" : suspicion >= 60 ? "warn" : "primary"
              }
            >
              {Math.round(suspicion)}/100
            </ValueSm>
          </View>

          <Bar3D
            value={suspicion / 100}
            material={
              suspicion >= 85 ? "red" : suspicion >= 60 ? "gold" : "slate"
            }
            height={16}
            style={s.mt8}
          />

          <Well style={s.mt10} contentStyle={s.assessWell}>
            <Caption localize
              size={11}
              ink={
                suspicion >= 85 ? "bad" : suspicion >= 60 ? "warn" : "primary"
              }
            >
              {suspicion >= 85
                ? activeWaivers.includes("audit_exemption")
                  ? "Critical suspicion, but your Audit Exemption waiver is protecting you!"
                  : "Audit imminent — bribe the Inspector or buy more fronts fast."
                : suspicion >= 60
                ? "Elevated. Your lifestyle is raising red flags."
                : "Manageable. Keep paying taxes to let this decay."}
            </Caption>
          </Well>

          <BribeInspectorButton
            bribeCost={bribeCost}
            bribeInspector={bribeInspector}
          />
        </Panel>
      )}

      </AdvancedOptions>
      {/* ── Tax compliance ── */}
      {!guided && <>
      <T3D localize variant="heading" size={15} style={s.sectionHead}>
        Tax Compliance
      </T3D>

      <TaxOffice />
      </>}

      {/* ── PR donations ── */}
      <AdvancedOptions key={guided ? 'guided-options' : 'full-options'} title="Optional donations and trust bonuses" initiallyOpen={!guided}>
      <View style={s.sectionRow}>
        <T3D localize variant="heading" size={15} containerStyle={s.shrink}>
          Public Relations
        </T3D>
        <Caption localize size={11}>optional</Caption>
      </View>

      <PRDonationGrid onDonate={handlePRDonation} />

      {/* ── Trust effects reference ── */}
      <T3D localize variant="heading" size={15} style={s.sectionHead}>
        Trust Effects
      </T3D>
      {TIER_ROWS.map((row) => {
        const isCurrent =
          (row.label === "Compliant" && govTrust >= 60) ||
          (row.label === "Monitored" && govTrust >= 30 && govTrust < 60) ||
          (row.label === "Flagged" && govTrust < 30);
        return (
          <Panel
            key={row.range}
            padding={12}
            headerTone={isCurrent ? row.material : undefined}
          >
            <View style={s.rowBetween}>
              <View style={s.titleRow}>
                <Slot3D
                  size={26}
                  material={row.material}
                  icon={
                    <Icon3D
                      name={row.glyph}
                      size={13}
                      material={glyphOn(row.material)}
                      flat
                    />
                  }
                />
                <ValueSm localize size={14} ink={isCurrent ? "money" : "primary"}>
                  {row.label}
                </ValueSm>
                {isCurrent && <Chip label="Current" material={row.material} />}
              </View>
              <Caption localize size={11}><GameLocalizedMessage2 message={"Trust {{v1}}"} values={{v1: (row.range)}} /></Caption>
            </View>
            <View style={s.effectsRow}>
              <Chip label={<GameLocalizedMessage message="Base filing rate {{v1}}%" values={{v1: (getTaxRate(row.minTrust) * 100).toFixed(0)}} />} />
              {row.effects.map((e) => (
                <Chip key={e} label={e} material="slate" />
              ))}
            </View>
          </Panel>
        );
      })}
      </AdvancedOptions>

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ─── Fronts Tab ───────────────────────────────────────────────────────────────
const FrontBuyButton = memo(function FrontBuyButton({
  baseCost,
  frontId,
  frontName,
  trustOnBuy,
  buyFront,
}: {
  baseCost: number;
  frontId: string;
  frontName: string;
  trustOnBuy: number;
  buyFront: (id: string) => boolean;
}) {
  const toast = useToast();
  const canBuy = useGameStore((st) => {
    const m = st.money;
    return typeof m === "number"
      ? m >= baseCost
      : (m as any).gte?.(baseCost) ?? false;
  });

  return (
    <Btn3D
      label={canBuy ? "Buy" : "Insufficient Funds"}
      sublabel={fmt(baseCost)}
      material="gold"
      size="md"
      fullWidth
      muted={!canBuy}
      haptic="success"
      style={s.mt10}
      onPress={() => {
        const ok = buyFront(frontId);
        if (ok)
          toast.show({
            variant: "success",
            title: `${frontName} acquired`,
            subtitle: `Trust +${trustOnBuy}`,
          });
        else
          toast.show({
            variant: "error",
            title: "Cannot purchase",
            subtitle: "Insufficient funds or trust",
          });
      }}
    />
  );
});

const FrontUpgradeButton = memo(function FrontUpgradeButton({
  upgradeCost,
  frontId,
  frontName,
  nextLevel,
  upgradeFront,
}: {
  upgradeCost: number;
  frontId: string;
  frontName: string;
  nextLevel: number;
  upgradeFront: (id: string) => boolean;
}) {
  const toast = useToast();
  const canUpgrade = useGameStore((st) => {
    const m = st.money;
    return typeof m === "number"
      ? m >= upgradeCost
      : (m as any).gte?.(upgradeCost) ?? false;
  });

  return (
    <Btn3D
      label={canUpgrade ? `Upgrade to Lv${nextLevel}` : "Insufficient Funds"}
      sublabel={fmt(upgradeCost)}
      material="green"
      size="md"
      fullWidth
      muted={!canUpgrade}
      haptic="success"
      style={s.mt10}
      onPress={() => {
        const ok = upgradeFront(frontId);
        if (ok)
          toast.show({
            variant: "success",
            title: `${frontName} upgraded`,
            subtitle: `Level ${nextLevel}`,
          });
        else
          toast.show({
            variant: "error",
            title: "Cannot upgrade",
            subtitle: "Insufficient funds",
          });
      }}
    />
  );
});

const FrontCard = memo(function FrontCard({
  def,
  owned,
  locked,
  buyFront,
  upgradeFront,
}: {
  def: (typeof FRONT_CATALOG)[number];
  owned?: { level: number; launderUsedToday: number; lastDayReset: number };
  locked: boolean;
  buyFront: (id: string) => boolean;
  upgradeFront: (id: string) => boolean;
}) {
  const upgradeCost = owned
    ? Math.floor(def.baseCost * Math.pow(def.upgradeCostMult, owned.level))
    : 0;
  const launderCap = owned
    ? def.launderCapPerDay * owned.level
    : def.launderCapPerDay;
  const launderUsed = owned?.launderUsedToday ?? 0;
  /*
    ⚠️ WAS `owned ? 'green' : locked ? 'dim' : 'gold'`, AND THE WHOLE PANEL
    WAS FLATTENED TO 50% OPACITY WHEN LOCKED.
    `skin.ts` reserves `dim` for "locked / unaffordable" as a BUTTON state —
    applying it to a container, plus opacity-dimming the entire card, is the
    exact double failure the Transportation region-locked fleet cards and the
    Daily Bonus calendar both document: a front you are actively working
    toward (raise Trust, come back) reads as broken rather than "not yet."
    The card stays fully legible now; `slate` carries "not yet, not broken,"
    and the reason moves into a proper notice row below instead of a
    stand-alone caption with no ground of its own.
  */
  const material: MaterialName = owned ? "green" : locked ? "slate" : "gold";

  return (
    <Panel padding={12}>
      <View style={s.row}>
        <Slot3D
          size={46}
          material={material}
          locked={locked}
          icon={
            <EmojiIcon
              emoji={def.emoji}
              size={22}
              color="#FFFFFF"
              fallback="briefcase"
            />
          }
        />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value localize size={15} numberOfLines={1} containerStyle={s.shrink}>
              {def.name}
            </Value>
            {owned && (
              <Chip
                label={`Lv ${owned.level}/${def.maxLevel}`}
                material="green"
              />
            )}
            {locked && (
              <Chip label={`Trust ${def.requiresTrust}+`} material="slate" />
            )}
          </View>
          <Caption localize size={11} numberOfLines={2}>
            {def.description}
          </Caption>
        </View>
      </View>

      <StatStrip>
        <Cell
          value={fmt(def.taxShieldPerHour * (owned?.level ?? 1))}
          label="Shield/hr"
          ink="good"
        />
        <Cell
          value={fmt(def.earnedIncomePerDay * (owned?.level ?? 1))}
          label="Earned/day"
          ink="money"
        />
        <Cell value={fmt(launderCap)} label="Launder Cap" />
      </StatStrip>

      {owned && (
        <Bar3D
          value={launderCap > 0 ? launderUsed / launderCap : 0}
          material={launderUsed >= launderCap ? "red" : "blue"}
          height={12}
          label={`${fmt(launderUsed)} / ${fmt(launderCap)} used`}
          style={s.mt8}
        />
      )}

      {!owned && !locked && (
        <FrontBuyButton
          baseCost={def.baseCost}
          frontId={def.id}
          frontName={def.name}
          trustOnBuy={def.trustOnBuy}
          buyFront={buyFront}
        />
      )}
      {owned && owned.level < def.maxLevel && (
        <FrontUpgradeButton
          upgradeCost={upgradeCost}
          frontId={def.id}
          frontName={def.name}
          nextLevel={owned.level + 1}
          upgradeFront={upgradeFront}
        />
      )}
      {owned && owned.level >= def.maxLevel && (
        <View style={s.center}>
          <Chip label="Fully Upgraded" material="gold" />
        </View>
      )}
      {locked && (
        <Well style={s.mt10} contentStyle={s.lockRow}>
          <WellIcon name="locked" size={13} />
          <Caption localize size={11} containerStyle={s.shrink} numberOfLines={2}><GameLocalizedMessage2 message={"Requires Government Trust ≥ {{v1}} to approach"} values={{v1: (def.requiresTrust)}} /></Caption>
        </Well>
      )}
    </Panel>
  );
});

const FrontsTab = memo(function FrontsTab() {
  const toast = useToast();
  const govTrust = useGameStore((st) => st.govTrust);
  const dirtyMoney = useGameStore((st) => st.dirtyMoney);
  const ownedFronts = useGameStore((st) => st.ownedFronts);
  const buyFront = useGameStore((st) => st.buyFront);
  const upgradeFront = useGameStore((st) => st.upgradeFront);
  const launderViaFronts = useGameStore((st) => st.launderViaFronts);
  const [launderAmt, setLaunderAmt] = useState("");

  const ownedCount = Object.keys(ownedFronts).length;
  const now = Date.now();

  type FrontEntry = {
    level: number;
    launderUsedToday: number;
    lastDayReset: number;
  };
  const totalLaunderCap = (
    Object.entries(ownedFronts) as [string, FrontEntry][]
  ).reduce((sum, [id, f]) => {
    const def = FRONT_CATALOG.find((fd) => fd.id === id);
    return def ? sum + def.launderCapPerDay * f.level : sum;
  }, 0);
  const totalLaunderUsed = (
    Object.entries(ownedFronts) as [string, FrontEntry][]
  ).reduce((sum, [, f]) => {
    const reset = now - f.lastDayReset >= 24 * 60 * 60 * 1000;
    return sum + (reset ? 0 : f.launderUsedToday);
  }, 0);
  const launderRemaining = Math.max(0, totalLaunderCap - totalLaunderUsed);
  const parsedLaunder = parseInt(launderAmt.replace(/,/g, ""), 10) || 0;
  const canLaunder =
    parsedLaunder > 0 &&
    parsedLaunder <= dirtyMoney &&
    parsedLaunder <= launderRemaining;

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      <Panel padding={12}>
        <Body localize ink="soft">
          Front businesses are your legal shield. Each one shelters a portion of
          your hourly empire income from government tax, earns real money, and
          provides daily laundering capacity. Upgrade to increase all three.
        </Body>
        <StatStrip>
          <Cell value={String(ownedCount)} label="Owned" ink="good" />
          <Cell
            value={String(FRONT_CATALOG.length - ownedCount)}
            label="Available"
            ink="money"
          />
        </StatStrip>
      </Panel>

      {/* ── Laundering ── */}
      {ownedCount > 0 && (
        <Panel
          padding={12}
          title="Money Laundering"
          titleIcon={<Icon3D name="sparkle" size={18} material="paper" flat />}
          titleRight={<Chip label="20% fee" material="blue" />}
        >
          <Caption localize size={12}>
            Convert dirty money through your front network.
          </Caption>

          <StatStrip>
            <Cell value={fmt(dirtyMoney)} label="Dirty Money" ink="bad" />
            <Cell value={fmt(launderRemaining)} label="Capacity Left" />
            <Cell value={fmt(totalLaunderCap)} label="Daily Cap" ink="good" />
          </StatStrip>

          <Bar3D
            value={totalLaunderUsed / Math.max(1, totalLaunderCap)}
            material={totalLaunderUsed >= totalLaunderCap ? "red" : "blue"}
            height={14}
            label={`${fmt(totalLaunderUsed)} / ${fmt(totalLaunderCap)}`}
            style={s.mt10}
          />

          {dirtyMoney > 0 && launderRemaining > 0 ? (
            <>
              <Label localize style={s.mt10} ink="primary">
                Amount to Launder
              </Label>
              <Well style={s.mt4} contentStyle={s.inputWell}>
                <T3D variant="value" size={15} ink="good">
                  $
                </T3D>
                <Input3D
                  style={s.input}
                  keyboardType="numeric"
                  placeholder="Amount"
                  value={launderAmt}
                  onChangeText={setLaunderAmt}
                />
                <PctRow
                  options={[
                    { label: "25%", pct: 0.25 },
                    { label: "50%", pct: 0.5 },
                    { label: "MAX", pct: 1 },
                  ]}
                  onPick={(pct) =>
                    setLaunderAmt(
                      String(
                        Math.floor(Math.min(dirtyMoney, launderRemaining) * pct)
                      )
                    )
                  }
                />
              </Well>
              <Btn3D
                label={
                  canLaunder
                    ? `Launder → ${fmt(Math.floor(parsedLaunder * 0.8))} clean`
                    : parsedLaunder > launderRemaining
                    ? "Exceeds daily cap"
                    : "Enter amount"
                }
                material="blue"
                size="md"
                fullWidth
                muted={!canLaunder}
                haptic="success"
                style={s.mt10}
                onPress={() => {
                  const ok = launderViaFronts(parsedLaunder);
                  if (ok) {
                    setLaunderAmt("");
                    toast.show({
                      variant: "success",
                      title: "Money Laundered",
                      subtitle: `${fmt(
                        Math.floor(parsedLaunder * 0.8)
                      )} added to your balance.`,
                    });
                  } else {
                    toast.show({
                      variant: "error",
                      title: "Laundering failed",
                      subtitle: "Check capacity or dirty money balance.",
                    });
                  }
                }}
              />
            </>
          ) : dirtyMoney === 0 ? (
            <Caption localize size={12} align="center" style={s.mt10}>
              No dirty money to launder right now.
            </Caption>
          ) : (
            <Caption localize size={12} align="center" ink="bad" style={s.mt10}>
              Daily launder capacity exhausted. Upgrade fronts or wait 24h.
            </Caption>
          )}
        </Panel>
      )}

      {/* ── Front catalog ── */}
      {FRONT_CATALOG.map((def) => {
        const owned = ownedFronts[def.id] as
          | { level: number; launderUsedToday: number; lastDayReset: number }
          | undefined;
        const locked = govTrust < def.requiresTrust;

        return (
          <FrontCard
            key={def.id}
            def={def}
            owned={owned}
            locked={locked}
            buyFront={buyFront}
            upgradeFront={upgradeFront}
          />
        );
      })}

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ─── Vault Tab ────────────────────────────────────────────────────────────────
const VaultFrozenNotice = memo(function VaultFrozenNotice({
  auditActive,
  auditEndsAt,
}: {
  auditActive: boolean;
  auditEndsAt: number;
}) {
  const now = useScreenNow();
  return (
    <Panel
      padding={12}
      headerTone="red"
      title={
        auditActive
          ? "Vault Frozen — Audit In Progress"
          : "Vault Access Restricted"
      }
      titleIcon={
        <Icon3D name="locked" size={18} material={glyphOn("red")} flat />
      }
    >
      <Caption localize size={12}>
        {auditActive
          ? <GameLocalizedMessage message={"Resolves in {{v1}}"} values={{v1: (fmtTime(Math.max(0, auditEndsAt - now)))}} />
          : <GameLocalizedMessage message={"Government Trust too low to access your legal vault. Raise trust to {{v1}} to unlock."} values={{v1: (VAULT_ACCESS_MIN_TRUST)}} />}
      </Caption>
    </Panel>
  );
});

const CashOnHandCell = memo(function CashOnHandCell() {
  const money = useGameStore((st) => st.money);
  return (
    <Cell value={fmt(toNumberSafe(money))} label="Cash on Hand" ink="money" />
  );
});

const VaultDepositButton = memo(function VaultDepositButton({
  parsedDeposit,
  vaultFrozen,
  onSuccess,
}: {
  parsedDeposit: number;
  vaultFrozen: boolean;
  onSuccess: () => void;
}) {
  const toast = useToast();
  const depositToVault = useGameStore((st) => st.depositToVault);
  const canDeposit = useGameStore((st) => {
    if (parsedDeposit <= 0 || vaultFrozen) return false;
    const m = st.money;
    return typeof m === "number"
      ? m >= parsedDeposit
      : (m as any).gte?.(parsedDeposit) ?? false;
  });

  return (
    <Btn3D
      label={canDeposit ? `Deposit ${fmt(parsedDeposit)}` : "Enter amount"}
      material="green"
      size="md"
      fullWidth
      muted={!canDeposit}
      haptic="success"
      style={s.mt10}
      onPress={() => {
        const ok = depositToVault(parsedDeposit);
        if (ok) {
          onSuccess();
          toast.show({
            variant: "success",
            title: `${fmt(parsedDeposit)} deposited`,
          });
        } else toast.show({ variant: "error", title: "Deposit failed" });
      }}
    />
  );
});

const VaultTab = memo(function VaultTab() {
  const toast = useToast();
  const govTrust = useGameStore((st) => st.govTrust);
  const legalVaultBalance = useGameStore((st) => st.legalVaultBalance);
  const auditActive = useGameStore((st) => st.auditActive);
  const auditEndsAt = useGameStore((st) => st.auditEndsAt);
  const withdrawFromVault = useGameStore((st) => st.withdrawFromVault);

  const [mode, setMode] = useState<"deposit" | "withdraw">("deposit");
  const [depositAmt, setDepositAmt] = useState("");
  const [withdrawAmt, setWithdrawAmt] = useState("");

  const vaultFrozen = auditActive || govTrust < VAULT_ACCESS_MIN_TRUST;
  const interestRate = getVaultInterestRate(govTrust);
  const creditRating = getCreditRating(govTrust);

  const parsedDeposit = parseInt(depositAmt.replace(/,/g, ""), 10) || 0;
  const parsedWithdraw = parseInt(withdrawAmt.replace(/,/g, ""), 10) || 0;
  const canWithdraw =
    parsedWithdraw > 0 && legalVaultBalance >= parsedWithdraw && !vaultFrozen;

  const INTEREST_ROWS = TRUST_STATUS.map((band, i) => {
    const upper = i === 0 ? 100 : TRUST_STATUS[i - 1].min - 1;
    const rate = getVaultInterestRate(band.min);
    return {
      trust: `Trust ${band.min}–${upper}`,
      rate: rate > 0 ? `${(rate * 100).toFixed(1)}%/day` : "Earns nothing",
      ink: (rate >= 0.018 ? "good" : rate > 0 ? "warn" : "bad") as InkRole,
    };
  });

  const handleDepositSuccess = useCallback(() => {
    setDepositAmt("");
  }, []);

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      {vaultFrozen && (
        <VaultFrozenNotice
          auditActive={auditActive}
          auditEndsAt={auditEndsAt}
        />
      )}

      {/* ── Vault hero ── */}
      <Panel padding={14} headerTone="green" elevation="lg">
        <View style={s.rowBetween}>
          <View style={s.shrink}>
            <View style={s.eyebrowRow}>
              <WellIcon name="coins" size={12} />
              <Label localize size={9} ink="primary">
                Legal Vault Balance
              </Label>
            </View>
            <T3D variant="hero" size={26} ink="good">
              {fmt(legalVaultBalance)}
            </T3D>
          </View>
          <Slot3D
            size={62}
            material="green"
            image={require("../../assets/images/facilities/facility_vault.jpeg")}
            icon={
              <Icon3D
                name="locked"
                size={28}
                material={glyphOn("green")}
                flat
              />
            }
          />
        </View>

        <StatStrip>
          <Cell
            value={
              interestRate > 0 ? `+${(interestRate * 100).toFixed(1)}%` : "0%"
            }
            label="Daily Interest"
            ink="good"
          />
          <Cell value={creditRating} label="Credit Rating" ink="primary" />
          <CashOnHandCell />
        </StatStrip>
      </Panel>

      {/* ── Deposit / withdraw ── */}
      <Panel padding={12}>
        <Tabs3D
          tabs={[
            { key: "deposit", label: "↓ Deposit" },
            { key: "withdraw", label: "↑ Withdraw" },
          ]}
          active={mode}
          onChange={(k) => setMode(k as "deposit" | "withdraw")}
          material={mode === "deposit" ? "green" : "gold"}
        />

        {mode === "deposit" ? (
          <>
            <Label localize style={s.mt10} ink="primary">
              Deposit to Vault
            </Label>
            <Well style={s.mt4} contentStyle={s.inputWell}>
              <T3D variant="value" size={15} ink="good">
                $
              </T3D>
              <Input3D
                style={s.input}
                keyboardType="numeric"
                placeholder="Amount"
                value={depositAmt}
                onChangeText={setDepositAmt}
              />
              <PctRow
                options={[
                  { label: "25%", pct: 0.25 },
                  { label: "50%", pct: 0.5 },
                  { label: "ALL", pct: 1 },
                ]}
                onPick={(pct) =>
                  setDepositAmt(
                    String(
                      Math.floor(toNumberSafe(useGameStore.getState().money) * pct)
                    )
                  )
                }
              />
            </Well>
            <VaultDepositButton
              parsedDeposit={parsedDeposit}
              vaultFrozen={vaultFrozen}
              onSuccess={handleDepositSuccess}
            />
          </>
        ) : (
          <>
            <Label localize style={s.mt10} ink="primary">
              Withdraw from Vault
            </Label>
            <Well style={s.mt4} contentStyle={s.inputWell}>
              <T3D variant="value" size={15} ink="money">
                $
              </T3D>
              <Input3D
                style={s.input}
                keyboardType="numeric"
                placeholder="Amount"
                value={withdrawAmt}
                onChangeText={setWithdrawAmt}
              />
              <PctRow
                options={[
                  { label: "25%", pct: 0.25 },
                  { label: "50%", pct: 0.5 },
                  { label: "ALL", pct: 1 },
                ]}
                onPick={(pct) =>
                  setWithdrawAmt(String(Math.floor(legalVaultBalance * pct)))
                }
              />
            </Well>
            <Btn3D
              label={
                canWithdraw
                  ? `Withdraw ${fmt(parsedWithdraw)}`
                  : legalVaultBalance === 0
                  ? "Vault is empty"
                  : "Enter amount"
              }
              material="gold"
              size="md"
              fullWidth
              muted={!canWithdraw}
              haptic="success"
              style={s.mt10}
              onPress={() => {
                const ok = withdrawFromVault(parsedWithdraw);
                if (ok) {
                  setWithdrawAmt("");
                  toast.show({
                    variant: "success",
                    title: `${fmt(parsedWithdraw)} withdrawn`,
                  });
                } else {
                  toast.show({
                    variant: "error",
                    title: "Withdraw failed",
                    subtitle: auditActive
                      ? "Vault is frozen"
                      : "Insufficient balance",
                  });
                }
              }}
            />
            {govTrust < VAULT_ACCESS_MIN_TRUST && !auditActive && (
              <Caption localize size={12} align="center" ink="bad" style={s.mt8}><GameLocalizedMessage2 message={"Raise Trust to {{v1}} to unlock withdrawals"} values={{v1: (VAULT_ACCESS_MIN_TRUST)}} /></Caption>
            )}
          </>
        )}
      </Panel>

      {/* ── Interest info ── */}
      <Panel
        flush
        title="How Vault Interest Works"
        titleIcon={<Icon3D name="coins" size={18} material="paper" flat />}
      >
        {INTEREST_ROWS.map((row, i) => (
          <Panel.Row key={row.trust} first={i === 0}>
            <View style={s.rowBetween}>
              <Caption localize size={12}>{row.trust}</Caption>
              <ValueSm size={13} ink={row.ink}>
                {row.rate}
              </ValueSm>
            </View>
          </Panel.Row>
        ))}
      </Panel>

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ─── Alerts Tab ───────────────────────────────────────────────────────────────
/**
 * Severity → material AND glyph, in one place.
 *
 * The row used to be `<Slot3D material={material} icon={<View style={s.notifDot} />} />`
 * — a plain white dot in a coloured circle, so every severity looked
 * identical apart from background tint and the glyph slot bought nothing.
 * Four distinct marks now, same discipline `SEV_GLYPH` already applies to the
 * bell panel this tab is the archived-history view of.
 */
const SEVERITY_MATERIAL: Record<string, MaterialName> = {
  success: "green",
  info: "blue",
  warning: "gold",
  danger: "red",
};
const SEVERITY_GLYPH: Record<string, GlyphName> = {
  success: "shield",
  info: "legal",
  warning: "warning",
  danger: "locked",
};

const AlertCard = memo(function AlertCard({
  n,
  onDismiss,
}: {
  n: any;
  onDismiss: (id: string) => void;
}) {
  const material = SEVERITY_MATERIAL[n.severity] ?? "slate";
  const glyph = SEVERITY_GLYPH[n.severity] ?? "legal";
  return (
    <Panel padding={12}>
      <View style={s.row}>
        <Slot3D
          size={38}
          material={material}
          icon={
            <Icon3D
              name={glyph}
              size={17}
              material={glyphOn(material)}
              flat
            />
          }
        />
        <View style={s.shrink}>
          <ValueSm
            localize
            size={14}
            ink={
              material === "red"
                ? "bad"
                : material === "gold"
                ? "warn"
                : material === "green"
                ? "good"
                : "primary"
            }
          >
            {n.title}
          </ValueSm>
          <Caption localize size={12}>{n.body}</Caption>
          <Caption size={10} style={s.mt4}>
            {new Date(n.t).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Caption>
        </View>
        <Pressable
          onPress={() => onDismiss(n.id)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notice"
        >
          <WellIcon name="close" size={17} />
        </Pressable>
      </View>
    </Panel>
  );
});

const AlertsTab = memo(function AlertsTab() {
  const legalNotifications = useGameStore((st) => st.legalNotifications);
  const dismissLegal = useGameStore((st) => st.dismissLegalNotification);

  const handleDismiss = useCallback(
    (id: string) => {
      dismissLegal(id);
    },
    [dismissLegal]
  );

  if (legalNotifications.length === 0) {
    return (
      <View style={s.emptyRoot}>
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <Slot3D
              size={64}
              material="slate"
              icon={
                <Icon3D
                  name="clock"
                  size={30}
                  material={glyphOn("slate")}
                  flat
                />
              }
            />
            <T3D localize variant="title" size={18} align="center">
              No Alerts
            </T3D>
            <Caption localize size={13} align="center">
              All legal activity will be logged here in real time.
            </Caption>
          </View>
        </Panel>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      {legalNotifications.map((n) => (
        <AlertCard key={n.id} n={n} onDismiss={handleDismiss} />
      ))}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function LegalScreen() {
  const [districtOpen,setDistrictOpen]=useState(false);
  useFacilityRoute(districtOpen);
  const exitSection=useDirectEntryBack();
  useFacilityBack(!districtOpen,exitSection);
  const { guided } = useGuidedView();
  const [tab, setTab] = useState<LegalTab>("overview");
  const [visitedTabs, setVisitedTabs] = useState<Set<LegalTab>>(
    () => new Set<LegalTab>(["overview"])
  );

  const handleTabChange = useCallback((nextTab: LegalTab) => {
    setTab(nextTab);
    setVisitedTabs((prev) =>
      prev.has(nextTab) ? prev : new Set(prev).add(nextTab)
    );
  }, []);

  // The garnishment warning lands on Overview, an unread alert on Alerts, the
  // audit on Vault — the three things that notification could have meant.
  useFocusSection("Legal", (f) => {
    if (LEGAL_FOCUS.has(f)) {handleTabChange(f as LegalTab);setDistrictOpen(false);}
  }, () => setDistrictOpen(false));
  const openCase = useGameStore((st) => st.activeLegalCase);
  const legalDebt = useGameStore((st) => st.legalDebt);
  const govTrust = useGameStore((st) => st.govTrust);
  const auditActive = useGameStore((st) => st.auditActive);
  const alertCount = useGameStore(
    (st) => st.legalNotifications.filter((n) => !n.read).length
  );
  const status = getTrustStatus(govTrust, auditActive);

  const tabs = [
    { key: "overview", label: "Overview", glyph: "legal" as const },
    { key: "casework", label: "Casework", glyph: "contract" as const, badge: openCase || legalDebt > 0 ? 1 : undefined },
    { key: "politics", label: "Politics", glyph: "shield" as const },
    { key: "offshore", label: "Offshore", glyph: "globe" as const },
    { key: "fronts", label: "Fronts", glyph: "store" as const },
    { key: "vault", label: "Vault", glyph: "locked" as const },
    {
      key: "alerts",
      label: "Alerts",
      glyph: "warning" as const,
      badge: alertCount,
    },
  ];

  if(districtOpen)return <LegalDistrict onEnter={id=>{handleTabChange(id as LegalTab);setDistrictOpen(false);}} onList={()=>{handleTabChange('overview');setDistrictOpen(false);}}/>;
  return (
    <DistrictScreen district="Legal"
        eyebrow={`Trust ${govTrust}/100 · ${status.label}`}
        title={tab==='overview'?'Legal Affairs':tabs.find(row=>row.key===tab)?.label??'Legal Affairs'}
        onBack={exitSection}
        actions={<UnderworldSwitch current="Legal" accent="#9ED8B0"/>}
      >

      {tab === 'overview' && (!guided || openCase || legalDebt > 0 || auditActive || alertCount > 0) && <View style={s.cueWrap}>
        <ActionCue
          eyebrow="LEGAL DESK"
          title={openCase || legalDebt > 0 ? 'Casework needs your attention' : auditActive ? 'Active audit'
            : alertCount > 0 ? `${alertCount} unread legal alert${alertCount === 1 ? '' : 's'}`
            : govTrust < 40 ? 'Public trust is low' : 'Protect your position'}
          detail={openCase || legalDebt > 0 ? 'Prepare evidence, file a response, or settle an outstanding judgment.' : auditActive ? 'Review the audit and safeguard your reserves.'
            : alertCount > 0 ? 'Read the latest legal developments.'
            : govTrust < 40 ? 'Political relationships can restore room to operate.'
            : 'Review offshore reserves and asset protection.'}
          action={openCase || legalDebt > 0 ? 'Open Casework' : auditActive ? 'Open Vault'
            : alertCount > 0 ? 'Open Alerts' : govTrust < 40 ? 'Open Politics' : 'Open Offshore'}
          glyph={openCase || legalDebt > 0 ? 'legal' : auditActive ? 'warning' : alertCount > 0 ? 'ledger'
            : govTrust < 40 ? 'shield' : 'globe'}
          material={openCase || legalDebt > 0 ? 'orange' : auditActive ? 'red' : alertCount > 0 ? 'orange' : 'green'}
          onPress={() => handleTabChange(openCase || legalDebt > 0 ? 'casework' : auditActive ? 'vault'
            : alertCount > 0 ? 'alerts' : govTrust < 40 ? 'politics' : 'offshore')}
        />
      </View>}

      <View style={s.tabsWrap}>
        <ProgressiveTabs primary={['overview', 'casework', 'alerts']}
          tabs={tabs}
          active={tab}
          onChange={(k) => handleTabChange(k as LegalTab)}
          material={LEGAL_ACCENT}
        />
      </View>

      <View style={[s.tabPane, tab !== "overview" && s.hidden]}>
        <ClockActivityProvider active={tab === 'overview'}>
          {visitedTabs.has("overview") && <OverviewTab />}
        </ClockActivityProvider>
      </View>
      {tab === 'casework' && <CaseworkBoard />}
      <View style={[s.tabPane, tab !== "politics" && s.hidden]}>
        <ClockActivityProvider active={tab === 'politics'}>{visitedTabs.has("politics") && <PoliticsTab />}</ClockActivityProvider>
      </View>
      <View style={[s.tabPane, tab !== "offshore" && s.hidden]}>
        <ClockActivityProvider active={tab === 'offshore'}>{visitedTabs.has("offshore") && <OffshoreTab />}</ClockActivityProvider>
      </View>
      <View style={[s.tabPane, tab !== "fronts" && s.hidden]}>
        <ClockActivityProvider active={tab === 'fronts'}>{visitedTabs.has("fronts") && <FrontsTab />}</ClockActivityProvider>
      </View>
      <View style={[s.tabPane, tab !== "vault" && s.hidden]}>
        <ClockActivityProvider active={tab === 'vault'}>{visitedTabs.has("vault") && <VaultTab />}</ClockActivityProvider>
      </View>
      <View style={[s.tabPane, tab !== "alerts" && s.hidden]}>
        <ClockActivityProvider active={tab === 'alerts'}>{visitedTabs.has("alerts") && <AlertsTab />}</ClockActivityProvider>
      </View>
    </DistrictScreen>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },
  tabPane: { flex: 1 },
  hidden: { display: "none" },
  cueWrap: { paddingHorizontal: 12, paddingBottom: 8 },

  flex1: { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  alignEnd: { alignItems: "flex-end", gap: 1 },
  center: { alignItems: "center" },

  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4, paddingTop: 4 },

  cell: {
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 2,
  },
  tileRow: { flexDirection: "row", gap: 8, marginTop: 10 },

  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 5 },

  heroRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  trustRingWrap: { alignItems: "center", gap: 6 },
  trustRingContent: { alignItems: "center" },

  pillsRow: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 8 },
  chip: { paddingHorizontal: 7, paddingVertical: 2 },

  sectionHead: { marginTop: 6, marginLeft: 4 },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 6,
    marginLeft: 4,
  },

  assessWell: { paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  rowIcon: { flexDirection: "row", alignItems: "center", gap: 6 },
  // Replaces the old `assessDivider` border literal — see the `HRule`
  // component above for why a fixed colour can't do this job.
  hrule: { height: 1.5, borderRadius: 1, marginTop: 6, marginBottom: 4 },

  lockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },

  prGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  prCell: { flexGrow: 1, flexBasis: "47%" },
  prWell: { alignItems: "center", paddingVertical: 10, gap: 2 },

  effectsRow: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 8 },

  inputWell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  input: {
    flex: 1,
    color: "#FFFFFF",
    fontFamily: "Fredoka_600SemiBold",
    fontSize: 15,
    padding: 0,
  },
  pctRow: { flexDirection: "row", gap: 10 },

  dim: { opacity: 0.5 },

  emptyRoot: { flex: 1, padding: 12, justifyContent: "center" },
  emptyBox: { alignItems: "center", gap: 10, paddingVertical: 8 },

  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },

  bottomPad: { height: 24 },
});
