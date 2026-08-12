import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useScreenNow } from '../context/ClockContext';
import { useGameStore } from '../store/gameStore';
import {
  FRONT_CATALOG,
  getTaxRate,
  getVaultInterestRate,
  getCreditRating,
  getTrustStatus,
  TRUST_STATUS,
  VAULT_ACCESS_MIN_TRUST,
} from '../data/frontBusinesses';
import { fmt, fmtTime } from '../theme/tokens';
import { haptics } from '../theme/haptics';
import { Icons } from '../theme/icons';
import { useToast, EmojiIcon } from '../components/ui';
import {
  Header3D, Tabs3D, Panel, Well, Btn3D, Bar3D, Slot3D, Surface3D, Input3D,
  T3D, Value, ValueSm, Body, Caption, Label,
  materialForColor, inkOnDark, type MaterialName, type InkRole,
} from '../components/ui3d';

const LEGAL_ACCENT: MaterialName = 'green';

// ─── Helpers ──────────────────────────────────────────────────────────────────
// `getTrustStatus` (frontBusinesses.ts) is the ONLY place trust breakpoints are
// decided — a second, locally-duplicated threshold function used to live here
// with DIFFERENT numbers (70/30 vs the real 60/30 used by tax rate and vault
// interest), so the same trust score could render as "MONITORED" in one panel
// and "FLAGGED" in another, in two different colours, on the same screen.
const STATUS_MATERIAL: Record<string, MaterialName> = {
  COMPLIANT: 'green',
  MONITORED: 'gold',
  FLAGGED: 'red',
  'UNDER AUDIT': 'red',
};

// ─── Shared presentation ──────────────────────────────────────────────────────

/** A recessed KPI cell. */
function Cell({ value, label, ink = 'primary' }: { value: string; label: string; ink?: InkRole }) {
  return (
    <Well style={s.flex1} contentStyle={s.cell}>
      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
}

/** Small material-tinted status chip. */
function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

/** Percentage/MAX quick-fill row for an amount input. */
function PctRow({ options, onPick }: { options: { label: string; pct: number }[]; onPick: (pct: number) => void }) {
  return (
    <View style={s.pctRow}>
      {options.map(o => (
        <Pressable key={o.label} onPress={() => onPick(o.pct)} hitSlop={6} accessibilityRole="button" accessibilityLabel={o.label}>
          <ValueSm size={12} ink="money">{o.label}</ValueSm>
        </Pressable>
      ))}
    </View>
  );
}

/** Trust score ring — the hero's centrepiece. */
function TrustRing({ trust, auditActive }: { trust: number; auditActive: boolean }) {
  const status = getTrustStatus(trust, auditActive);
  const material = materialForColor(status.color, 'green');
  return (
    <View style={s.trustRingWrap}>
      <Slot3D size={78} material={material} icon={
        <View style={s.trustRingContent}>
          <T3D variant="hero" size={26} stroke={1.5}>{trust}</T3D>
          <T3D variant="caption" size={9} stroke={0}>/ 100</T3D>
        </View>
      } />
      <Chip label={status.label} material={material} />
    </View>
  );
}

// ─── Sub-tabs ─────────────────────────────────────────────────────────────────
type LegalTab = 'overview' | 'fronts' | 'vault' | 'alerts';

// ─── Overview Tab ─────────────────────────────────────────────────────────────
function OverviewTab() {
  const now = useScreenNow();
  const toast = useToast();
  const govTrust = useGameStore(st => st.govTrust);
  const taxDueAt = useGameStore(st => st.taxDueAt);
  const taxBillAmount = useGameStore(st => st.taxBillAmount);
  const taxStreak = useGameStore(st => st.taxStreak);
  const auditActive = useGameStore(st => st.auditActive);
  const auditEndsAt = useGameStore(st => st.auditEndsAt);
  const suspicion = useGameStore(st => st.suspicionPoints);
  const money = useGameStore(st => st.money);
  const ownedFronts = useGameStore(st => st.ownedFronts);
  const incomePerSecond = useGameStore(st => st.incomePerSecond);
  const payTax = useGameStore(st => st.payTax);
  const makePRDonation = useGameStore(st => st.makePRDonation);
  const bribeInspector = useGameStore(st => st.bribeInspector);
  const payAuditFine = useGameStore(st => st.payAuditFine);

  const bribeCost = Math.floor(incomePerSecond().toNumber() * 3600 * 0.5 + 10_000);
  const auditFineCost = Math.max(50_000, Math.floor(incomePerSecond().toNumber() * 3600 * 2));

  const status = getTrustStatus(govTrust, auditActive);
  const statusMaterial = STATUS_MATERIAL[status.label] ?? 'red';
  const taxRate = getTaxRate(govTrust);
  const creditRating = getCreditRating(govTrust);
  const vaultInterest = getVaultInterestRate(govTrust);
  const msUntilTax = Math.max(0, taxDueAt - now);
  const taxOverdue = taxBillAmount > 0 && now > taxDueAt;
  const canPay = money.gte(taxBillAmount) && taxBillAmount > 0;

  const hourlyIncome = Math.floor(incomePerSecond().toNumber() * 3600);
  const totalShield = Object.entries(ownedFronts).reduce((sum, [id, f]) => {
    const def = FRONT_CATALOG.find(fd => fd.id === id);
    return sum + (def ? def.taxShieldPerHour * (f as any).level : 0);
  }, 0);
  const taxableIncome = Math.max(0, hourlyIncome - totalShield);
  const shieldPctOfBill = hourlyIncome > 0
    ? Math.min(100, Math.round((totalShield / Math.max(1, hourlyIncome)) * 100))
    : 0;

  const PR_PRESETS = [50_000, 500_000, 5_000_000, 50_000_000].filter(p => p <= money.toNumber() * 2);

  // Ranges match getTaxRate/getVaultInterestRate/getTrustStatus exactly (all
  // three read off the same 60/30 breakpoints now) — this table used to say
  // "70–100 / 30–69" while the real tax rate already switched at 60, so a
  // player at trust 65 was quietly paying the "Compliant" rate while this
  // reference table told them they were still "Monitored" until 70.
  const TIER_ROWS = [
    { range: '60–100', label: 'Compliant', material: 'green' as MaterialName, emoji: '🟢',
      effects: ['Hourly tax 14%', 'Vault interest 1.8%/day', 'Heat decays faster', 'Credit rating AA+', 'No audit risk'] },
    { range: '30–59', label: 'Monitored', material: 'gold' as MaterialName, emoji: '🟡',
      effects: ['Hourly tax 20%', 'Vault interest 1.0%/day', 'Standard loan rates', 'Credit rating BBB', 'Low audit risk'] },
    // "Vault inaccessible" was wrong across this whole band — the vault stays
    // usable down to trust 15 (VAULT_ACCESS_MIN_TRUST), it just stops paying.
    { range: '0–29', label: 'Flagged', material: 'red' as MaterialName, emoji: '🔴',
      effects: ['Hourly tax 28%', 'Vault earns 0%', 'Heat never decays', 'Loans blocked', 'Audit imminent'] },
  ];

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* ── Audit banner ── */}
      {auditActive && (
        <Panel title="Accounts Under Audit" titleIcon={<Icons.inspector size={18} color="#FFFFFF" />}
          headerTone="red" padding={12}>
          <Caption size={12}>
            Vault frozen. Resolves in {fmtTime(Math.max(0, auditEndsAt - now))}.
          </Caption>
          <Btn3D
            label={money.gte(auditFineCost) ? 'Pay Fine' : `Need ${fmt(auditFineCost - money.toNumber())}`}
            sublabel={money.gte(auditFineCost) ? fmt(auditFineCost) : undefined}
            material="red"
            size="md"
            fullWidth
            muted={money.lt(auditFineCost)}
            haptic="success"
            style={s.mt10}
            onPress={() => {
              const ok = payAuditFine();
              if (ok) toast.show({ variant: 'success', title: 'Audit Settled', subtitle: 'Vault unfrozen.' });
              else toast.show({ variant: 'error', title: 'Insufficient funds' });
            }}
          />
          <Caption size={11} align="center" style={s.mt8}>Or wait for the audit to expire naturally.</Caption>
        </Panel>
      )}

      {/* ── Trust hero ── */}
      <Panel padding={14} headerTone={statusMaterial} elevation="lg">
        <View style={s.heroRow}>
          <View style={s.shrink}>
            <View style={s.eyebrowRow}>
              <Icons.resilience size={12} color={inkOnDark.muted} />
              <Label size={9}>Government Trust</Label>
            </View>
            <Caption size={12} style={s.mt4}>
              {govTrust >= 60
                ? 'You are a model taxpayer. Keep it that way.'
                : govTrust >= 30
                  ? 'You are being monitored. Stay compliant.'
                  : 'You are flagged. An audit is imminent.'}
            </Caption>
            <View style={s.pillsRow}>
              <Chip label={`Tax ${Math.round(taxRate * 100)}%`} material={taxRate <= 0.14 ? 'green' : 'red'} />
              <Chip label={`Credit ${creditRating}`} material="blue" />
              <Chip label={vaultInterest > 0 ? `Vault +${(vaultInterest * 100).toFixed(1)}%/day` : 'Vault frozen'}
                material={vaultInterest > 0 ? 'green' : 'red'} />
            </View>
          </View>
          <TrustRing trust={govTrust} auditActive={auditActive} />
        </View>

        <Bar3D value={govTrust / 100} material={statusMaterial} height={16} style={s.mt10} />
        <View style={s.rowBetween}>
          <Label size={8}>Risk</Label>
          <Label size={8}>Neutral</Label>
          <Label size={8}>Compliant</Label>
        </View>
      </Panel>

      {/* ── Quick stats ── */}
      <View style={s.tileRow}>
        {/* "Assessed" means the taxable amount AFTER front shields — this used
            to show gross hourlyIncome, which made a heavily-shielded empire's
            tax exposure look far worse than the bill it was actually about to
            receive (the bill itself is computed off taxableIncome, not gross). */}
        <Cell value={fmt(taxableIncome)} label="Assessed/hr" ink="money" />
        <Cell value={`${Math.round(suspicion)}%`} label="Suspicion" ink={suspicion >= 60 ? 'bad' : suspicion >= 30 ? 'warn' : 'muted'} />
        <Cell value={taxStreak.toString()} label="Tax Streak" ink="money" />
      </View>

      {/* ── Suspicion ── */}
      {suspicion > 0 && (
        <Panel padding={12}>
          <View style={s.rowBetween}>
            <Label>Government Suspicion</Label>
            <ValueSm size={13} ink={suspicion >= 70 ? 'bad' : 'warn'}>{Math.round(suspicion)}/100</ValueSm>
          </View>
          <Bar3D value={suspicion / 100} material={suspicion >= 70 ? 'red' : 'gold'} height={16} style={s.mt8} />
          <Caption size={12} style={s.mt8}>
            {suspicion >= 85
              ? 'Audit imminent — bribe the Inspector or buy more fronts fast.'
              : suspicion >= 60
                ? 'Elevated. Your lifestyle is raising red flags.'
                : 'Manageable. Keep paying taxes to let this decay.'}
          </Caption>
          <Btn3D
            label={money.gte(bribeCost) ? 'Bribe Inspector' : `Need ${fmt(bribeCost - money.toNumber())} more`}
            sublabel={money.gte(bribeCost) ? fmt(bribeCost) : undefined}
            icon={<Icons.bribe size={18} color="#FFFFFF" />}
            material={money.gte(bribeCost) ? 'gold' : 'dim'}
            size="md"
            fullWidth
            muted={money.lt(bribeCost)}
            glow={money.gte(bribeCost)}
            haptic="success"
            style={s.mt10}
            onPress={() => {
              const ok = bribeInspector();
              if (ok) toast.show({ variant: 'success', title: 'Inspector Bribed', subtitle: "Suspicion −25. He won't talk." });
              else toast.show({ variant: 'error', title: 'Cannot bribe', subtitle: 'Insufficient funds' });
            }}
          />
        </Panel>
      )}

      {/* ── Tax compliance ── */}
      <T3D variant="heading" size={15} style={s.sectionHead}>Tax Compliance</T3D>

      <Panel padding={12} headerTone={taxOverdue ? 'red' : 'green'}
        title={taxOverdue ? 'Tax Overdue' : 'Hourly Tax Bill'}
        titleIcon={<Icons.tax size={17} color="#FFFFFF" />}>
        <View style={s.rowBetween}>
          <Caption size={12} containerStyle={s.shrink} style={s.shrink}>
            {taxBillAmount === 0 && hourlyIncome === 0
              ? 'No empire income detected — buy properties to get started.'
              : taxOverdue
                ? 'Deadline passed. Auto-collection with 35% penalty is pending.'
                : `Next assessment in ${fmtTime(msUntilTax)}`}
          </Caption>
          <View style={s.alignEnd}>
            <T3D variant="hero" size={22} ink={taxOverdue ? 'bad' : 'good'}>{fmt(taxBillAmount)}</T3D>
            <Caption size={11}>{Math.round(taxRate * 100)}% of {fmt(taxableIncome)}</Caption>
          </View>
        </View>

        {hourlyIncome > 0 && (
          <Well style={s.mt10} contentStyle={s.assessWell}>
            <View style={s.rowBetween}>
              <Label size={9}>Empire Income/hr</Label>
              <ValueSm size={12}>{fmt(hourlyIncome)}</ValueSm>
            </View>
            {totalShield > 0 && (
              <View style={s.rowBetween}>
                <Label size={9}>Front Shields/hr</Label>
                <ValueSm size={12} ink="good">−{fmt(totalShield)}</ValueSm>
              </View>
            )}
            <View style={[s.rowBetween, s.assessDivider]}>
              <Label size={9}>Taxable/hr</Label>
              <ValueSm size={12} ink={taxOverdue ? 'bad' : 'primary'}>{fmt(taxableIncome)}</ValueSm>
            </View>
            {totalShield > 0 && (
              <Bar3D value={shieldPctOfBill / 100} material="green" height={12} style={s.mt8}
                label={`${shieldPctOfBill}% sheltered`} />
            )}
          </Well>
        )}

        {taxBillAmount > 0 && (
          <>
            <Btn3D
              label={canPay ? 'Pay Tax Bill' : `Need ${fmt(taxBillAmount - money.toNumber())} more`}
              sublabel={canPay ? fmt(taxBillAmount) : undefined}
              material="blue"
              size="md"
              fullWidth
              muted={!canPay || auditActive}
              disabled={auditActive}
              haptic="success"
              style={s.mt10}
              onPress={() => {
                const ok = payTax(taxBillAmount);
                if (ok) toast.show({ variant: 'success', title: 'Tax paid on time', subtitle: `Trust increased. Streak: ${taxStreak + 1}` });
                else toast.show({ variant: 'error', title: 'Cannot pay', subtitle: 'Insufficient funds' });
              }}
            />
            {taxStreak >= 3 && (
              <ValueSm size={12} ink="money" align="center" style={s.mt8}>
                🔥 {taxStreak}-payment streak — bonus Trust on each payment
              </ValueSm>
            )}
          </>
        )}
      </Panel>

      {/* ── PR donations ── */}
      <View style={s.sectionRow}>
        <T3D variant="heading" size={15} containerStyle={s.shrink}>Public Relations</T3D>
        <Caption size={11}>optional</Caption>
      </View>

      <Panel padding={12}>
        <Body ink="soft">
          Voluntary public donations boost Government Trust immediately. No tax benefit — pure goodwill.
        </Body>
        <View style={s.prGrid}>
          {PR_PRESETS.map(preset => {
            const gain = Math.min(10, Math.floor(Math.log10(Math.max(1, preset))));
            const canAfford = money.gte(preset);
            return (
              <Pressable
                key={preset}
                onPress={() => {
                  const ok = makePRDonation(preset);
                  if (ok) toast.show({ variant: 'success', title: `Donated ${fmt(preset)}`, subtitle: `Trust +${gain}` });
                  else toast.show({ variant: 'error', title: 'Insufficient funds' });
                }}
                style={s.prCell}
                accessibilityRole="button"
                accessibilityLabel={`Donate ${fmt(preset)}`}
                accessibilityState={{ disabled: !canAfford }}
              >
                <Well contentStyle={s.prWell} style={!canAfford ? s.dim : undefined}>
                  <ValueSm size={13} ink={canAfford ? 'money' : 'muted'}>{fmt(preset)}</ValueSm>
                  <Label size={9}>+{gain} Trust</Label>
                </Well>
              </Pressable>
            );
          })}
        </View>
      </Panel>

      {/* ── Trust effects reference ── */}
      <T3D variant="heading" size={15} style={s.sectionHead}>Trust Effects</T3D>
      {TIER_ROWS.map(row => {
        // Must match TIER_ROWS' own ranges (60/30) above — these used to say
        // 70/30, so a player at trust 60-69 saw the correct "Compliant" row
        // text (14% tax, vault +1.8%/day) rendered right below a "Current"
        // badge sitting on the WRONG row (Monitored), while the hero panel
        // and tax bill elsewhere on this same screen already agreed on 60.
        const isCurrent = (row.label === 'Compliant' && govTrust >= 60)
          || (row.label === 'Monitored' && govTrust >= 30 && govTrust < 60)
          || (row.label === 'Flagged' && govTrust < 30);
        return (
          <Panel key={row.range} padding={12} style={isCurrent ? s.currentTier : undefined}>
            <View style={s.rowBetween}>
              <View style={s.titleRow}>
                <T3D variant="body" size={15} stroke={0}>{row.emoji}</T3D>
                <ValueSm size={14} ink={isCurrent ? 'money' : 'primary'}>{row.label}</ValueSm>
                {isCurrent && <Chip label="Current" material={row.material} />}
              </View>
              <Caption size={11}>Trust {row.range}</Caption>
            </View>
            <View style={s.effectsRow}>
              {row.effects.map(e => <Chip key={e} label={e} material="slate" />)}
            </View>
          </Panel>
        );
      })}

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ─── Fronts Tab ───────────────────────────────────────────────────────────────
function FrontsTab() {
  const toast = useToast();
  const govTrust = useGameStore(st => st.govTrust);
  const money = useGameStore(st => st.money);
  const dirtyMoney = useGameStore(st => st.dirtyMoney);
  const ownedFronts = useGameStore(st => st.ownedFronts);
  const buyFront = useGameStore(st => st.buyFront);
  const upgradeFront = useGameStore(st => st.upgradeFront);
  const launderViaFronts = useGameStore(st => st.launderViaFronts);
  const [launderAmt, setLaunderAmt] = useState('');

  const ownedCount = Object.keys(ownedFronts).length;
  const now = Date.now();

  type FrontEntry = { level: number; launderUsedToday: number; lastDayReset: number };
  const totalLaunderCap = (Object.entries(ownedFronts) as [string, FrontEntry][]).reduce((sum, [id, f]) => {
    const def = FRONT_CATALOG.find(fd => fd.id === id);
    return def ? sum + def.launderCapPerDay * f.level : sum;
  }, 0);
  const totalLaunderUsed = (Object.entries(ownedFronts) as [string, FrontEntry][]).reduce((sum, [, f]) => {
    const reset = now - f.lastDayReset >= 24 * 60 * 60 * 1000;
    return sum + (reset ? 0 : f.launderUsedToday);
  }, 0);
  const launderRemaining = Math.max(0, totalLaunderCap - totalLaunderUsed);
  const parsedLaunder = parseInt(launderAmt.replace(/,/g, ''), 10) || 0;
  const canLaunder = parsedLaunder > 0 && parsedLaunder <= dirtyMoney && parsedLaunder <= launderRemaining;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <Panel padding={12}>
        <Body ink="soft">
          Front businesses are your legal shield. Each one shelters a portion of your hourly empire
          income from government tax, earns real money, and provides daily laundering capacity.
          Upgrade to increase all three.
        </Body>
        <View style={s.tileRow}>
          <Cell value={String(ownedCount)} label="Owned" ink="good" />
          <Cell value={String(FRONT_CATALOG.length - ownedCount)} label="Available" ink="money" />
        </View>
      </Panel>

      {/* ── Laundering ── */}
      {ownedCount > 0 && (
        <Panel padding={12} title="Money Laundering" titleIcon={<Icons.laundering size={18} color="#FFFFFF" />}
          titleRight={<Chip label="20% fee" material="blue" />}>
          <Caption size={12}>Convert dirty money through your front network.</Caption>

          <View style={s.tileRow}>
            <Cell value={fmt(dirtyMoney)} label="Dirty Money" ink="bad" />
            <Cell value={fmt(launderRemaining)} label="Capacity Left" />
            <Cell value={fmt(totalLaunderCap)} label="Daily Cap" ink="good" />
          </View>

          <Bar3D
            value={totalLaunderUsed / Math.max(1, totalLaunderCap)}
            material={totalLaunderUsed >= totalLaunderCap ? 'red' : 'blue'}
            height={14}
            label={`${fmt(totalLaunderUsed)} / ${fmt(totalLaunderCap)}`}
            style={s.mt10}
          />

          {dirtyMoney > 0 && launderRemaining > 0 ? (
            <>
              <Label style={s.mt10}>Amount to Launder</Label>
              <Well style={s.mt4} contentStyle={s.inputWell}>
                <T3D variant="value" size={15} ink="good">$</T3D>
                <Input3D
                  style={s.input}
                  keyboardType="numeric"
                  placeholder="Amount"
                  value={launderAmt}
                  onChangeText={setLaunderAmt}
                />
                <PctRow
                  options={[
                    { label: '25%', pct: 0.25 },
                    { label: '50%', pct: 0.5 },
                    { label: 'MAX', pct: 1 },
                  ]}
                  onPick={pct => setLaunderAmt(String(Math.floor(Math.min(dirtyMoney, launderRemaining) * pct)))}
                />
              </Well>
              <Btn3D
                label={canLaunder ? `Launder → ${fmt(Math.floor(parsedLaunder * 0.8))} clean` : parsedLaunder > launderRemaining ? 'Exceeds daily cap' : 'Enter amount'}
                material="blue"
                size="md"
                fullWidth
                muted={!canLaunder}
                haptic="success"
                style={s.mt10}
                onPress={() => {
                  const ok = launderViaFronts(parsedLaunder);
                  if (ok) {
                    setLaunderAmt('');
                    toast.show({ variant: 'success', title: 'Money Laundered', subtitle: `${fmt(Math.floor(parsedLaunder * 0.8))} added to your balance.` });
                  } else {
                    toast.show({ variant: 'error', title: 'Laundering failed', subtitle: 'Check capacity or dirty money balance.' });
                  }
                }}
              />
            </>
          ) : dirtyMoney === 0 ? (
            <Caption size={12} align="center" style={s.mt10}>No dirty money to launder right now.</Caption>
          ) : (
            <Caption size={12} align="center" ink="bad" style={s.mt10}>
              Daily launder capacity exhausted. Upgrade fronts or wait 24h.
            </Caption>
          )}
        </Panel>
      )}

      {/* ── Front catalog ── */}
      {FRONT_CATALOG.map(def => {
        const owned = ownedFronts[def.id] as
          | { level: number; launderUsedToday: number; lastDayReset: number }
          | undefined;
        const locked = govTrust < def.requiresTrust;
        const canBuy = !owned && money.gte(def.baseCost) && !locked;
        const upgradeCost = owned ? Math.floor(def.baseCost * Math.pow(def.upgradeCostMult, owned.level)) : 0;
        const canUpgrade = !!owned && owned.level < def.maxLevel && money.gte(upgradeCost);
        const launderCap = owned ? def.launderCapPerDay * owned.level : def.launderCapPerDay;
        const launderUsed = owned?.launderUsedToday ?? 0;
        const material: MaterialName = owned ? 'green' : locked ? 'dim' : 'gold';

        return (
          <Panel key={def.id} padding={12} style={locked ? s.dim : undefined}>
            <View style={s.row}>
              <Slot3D size={46} material={material} locked={locked}
                icon={<EmojiIcon emoji={def.emoji} size={22} color="#FFFFFF" fallback="briefcase" />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <Value size={15} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                  {owned && <Chip label={`Lv ${owned.level}/${def.maxLevel}`} material="green" />}
                  {locked && <Chip label={`Trust ${def.requiresTrust}+`} material="dim" />}
                </View>
                <Caption size={11} numberOfLines={2}>{def.description}</Caption>
              </View>
            </View>

            <View style={s.tileRow}>
              <Cell value={fmt(def.taxShieldPerHour * (owned?.level ?? 1))} label="Shield/hr" ink="good" />
              <Cell value={fmt(def.earnedIncomePerDay * (owned?.level ?? 1))} label="Earned/day" ink="money" />
              <Cell value={fmt(launderCap)} label="Launder Cap" />
            </View>

            {owned && (
              <Bar3D
                value={launderCap > 0 ? launderUsed / launderCap : 0}
                material={launderUsed >= launderCap ? 'red' : 'blue'}
                height={12}
                label={`${fmt(launderUsed)} / ${fmt(launderCap)} used`}
                style={s.mt8}
              />
            )}

            {!owned && !locked && (
              <Btn3D
                label={canBuy ? 'Buy' : `Need ${fmt(def.baseCost - money.toNumber())} more`}
                // Price shows in BOTH states. It used to appear only once you
                // could already afford it — so the player who actually needed
                // to plan for it was the one person never shown the number.
                sublabel={fmt(def.baseCost)}
                material="gold"
                size="md"
                fullWidth
                muted={!canBuy}
                haptic="success"
                style={s.mt10}
                onPress={() => {
                  const ok = buyFront(def.id);
                  if (ok) toast.show({ variant: 'success', title: `${def.name} acquired`, subtitle: `Trust +${def.trustOnBuy}` });
                  else toast.show({ variant: 'error', title: 'Cannot purchase', subtitle: 'Insufficient funds or trust' });
                }}
              />
            )}
            {owned && owned.level < def.maxLevel && (
              <Btn3D
                label={canUpgrade ? `Upgrade to Lv${owned.level + 1}` : `Need ${fmt(upgradeCost - money.toNumber())} more`}
                sublabel={fmt(upgradeCost)}
                material="green"
                size="md"
                fullWidth
                muted={!canUpgrade}
                haptic="success"
                style={s.mt10}
                onPress={() => {
                  const ok = upgradeFront(def.id);
                  if (ok) toast.show({ variant: 'success', title: `${def.name} upgraded`, subtitle: `Level ${owned.level + 1}` });
                  else toast.show({ variant: 'error', title: 'Cannot upgrade', subtitle: 'Insufficient funds' });
                }}
              />
            )}
            {owned && owned.level >= def.maxLevel && (
              <View style={s.center}>
                <Chip label="Fully Upgraded" material="gold" />
              </View>
            )}
            {locked && (
              <Caption size={11} align="center" style={s.mt8}>
                Requires Government Trust ≥ {def.requiresTrust} to approach
              </Caption>
            )}
          </Panel>
        );
      })}

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ─── Vault Tab ────────────────────────────────────────────────────────────────
function VaultTab() {
  const toast = useToast();
  const govTrust = useGameStore(st => st.govTrust);
  const money = useGameStore(st => st.money);
  const legalVaultBalance = useGameStore(st => st.legalVaultBalance);
  const auditActive = useGameStore(st => st.auditActive);
  const auditEndsAt = useGameStore(st => st.auditEndsAt);
  const depositToVault = useGameStore(st => st.depositToVault);
  const withdrawFromVault = useGameStore(st => st.withdrawFromVault);
  const now = useScreenNow();

  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [depositAmt, setDepositAmt] = useState('');
  const [withdrawAmt, setWithdrawAmt] = useState('');

  const vaultFrozen = auditActive || govTrust < VAULT_ACCESS_MIN_TRUST;
  const interestRate = getVaultInterestRate(govTrust);
  const creditRating = getCreditRating(govTrust);

  const parsedDeposit = parseInt(depositAmt.replace(/,/g, ''), 10) || 0;
  const parsedWithdraw = parseInt(withdrawAmt.replace(/,/g, ''), 10) || 0;
  const canDeposit = parsedDeposit > 0 && money.gte(parsedDeposit) && !vaultFrozen;
  const canWithdraw = parsedWithdraw > 0 && legalVaultBalance >= parsedWithdraw && !vaultFrozen;

  /**
   * Derived from TRUST_STATUS + getVaultInterestRate rather than typed out, so
   * this reference table can never contradict the rate actually being paid.
   * It previously claimed "Trust 70+ → 1.8%/day, 30–69 → 1.0%/day" while the
   * real breakpoint had already moved to 60 — so a player at trust 65 watched
   * the tile above pay them 1.8%/day while this table told them 1.0%.
   *
   * "0% (frozen)" was wrong too: 0–29 earns nothing but the vault stays usable
   * down to VAULT_ACCESS_MIN_TRUST (15), so the old copy told players their
   * money was locked when they could still withdraw it.
   */
  const INTEREST_ROWS = TRUST_STATUS.map((band, i) => {
    const upper = i === 0 ? 100 : TRUST_STATUS[i - 1].min - 1;
    const rate  = getVaultInterestRate(band.min);
    return {
      trust: `Trust ${band.min}–${upper}`,
      rate:  rate > 0 ? `${(rate * 100).toFixed(1)}%/day` : 'Earns nothing',
      ink:   (rate >= 0.018 ? 'good' : rate > 0 ? 'warn' : 'bad') as InkRole,
    };
  });

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {vaultFrozen && (
        <Panel padding={12} headerTone="red"
          title={auditActive ? 'Vault Frozen — Audit In Progress' : 'Vault Access Restricted'}
          titleIcon={<Icons.locked size={18} color="#FFFFFF" />}>
          <Caption size={12}>
            {auditActive
              ? `Resolves in ${fmtTime(Math.max(0, auditEndsAt - now))}`
              : `Government Trust too low to access your legal vault. Raise trust to ${VAULT_ACCESS_MIN_TRUST} to unlock.`}
          </Caption>
        </Panel>
      )}

      {/* ── Vault hero ── */}
      <Panel padding={14} headerTone="green" elevation="lg">
        <View style={s.rowBetween}>
          <View style={s.shrink}>
            <View style={s.eyebrowRow}>
              <Icons.savings size={12} color={inkOnDark.muted} />
              <Label size={9}>Legal Vault Balance</Label>
            </View>
            <T3D variant="hero" size={26} ink="good">{fmt(legalVaultBalance)}</T3D>
          </View>
          <Slot3D size={62} material="green" icon={<Icons.vault size={28} color="#FFFFFF" />} />
        </View>

        <View style={s.tileRow}>
          <Cell value={interestRate > 0 ? `+${(interestRate * 100).toFixed(1)}%` : '0%'} label="Daily Interest" ink="good" />
          <Cell value={creditRating} label="Credit Rating" ink="primary" />
          <Cell value={fmt(money.toNumber())} label="Cash on Hand" ink="money" />
        </View>
      </Panel>

      {/* ── Deposit / withdraw ── */}
      <Panel padding={12}>
        <Tabs3D
          tabs={[
            { key: 'deposit', label: '↓ Deposit' },
            { key: 'withdraw', label: '↑ Withdraw' },
          ]}
          active={mode}
          onChange={k => setMode(k as 'deposit' | 'withdraw')}
          material={mode === 'deposit' ? 'green' : 'gold'}
        />

        {mode === 'deposit' ? (
          <>
            <Label style={s.mt10}>Deposit to Vault</Label>
            <Well style={s.mt4} contentStyle={s.inputWell}>
              <T3D variant="value" size={15} ink="good">$</T3D>
              <Input3D
                style={s.input}
                keyboardType="numeric"
                placeholder="Amount"
                value={depositAmt}
                onChangeText={setDepositAmt}
              />
              <PctRow
                options={[{ label: '25%', pct: 0.25 }, { label: '50%', pct: 0.5 }, { label: 'ALL', pct: 1 }]}
                onPick={pct => setDepositAmt(String(Math.floor(money.toNumber() * pct)))}
              />
            </Well>
            <Btn3D
              label={canDeposit ? `Deposit ${fmt(parsedDeposit)}` : 'Enter amount'}
              material="green"
              size="md"
              fullWidth
              muted={!canDeposit}
              haptic="success"
              style={s.mt10}
              onPress={() => {
                const ok = depositToVault(parsedDeposit);
                if (ok) {
                  setDepositAmt('');
                  toast.show({ variant: 'success', title: `${fmt(parsedDeposit)} deposited` });
                } else toast.show({ variant: 'error', title: 'Deposit failed' });
              }}
            />
          </>
        ) : (
          <>
            <Label style={s.mt10}>Withdraw from Vault</Label>
            <Well style={s.mt4} contentStyle={s.inputWell}>
              <T3D variant="value" size={15} ink="money">$</T3D>
              <Input3D
                style={s.input}
                keyboardType="numeric"
                placeholder="Amount"
                value={withdrawAmt}
                onChangeText={setWithdrawAmt}
              />
              <PctRow
                options={[{ label: '25%', pct: 0.25 }, { label: '50%', pct: 0.5 }, { label: 'ALL', pct: 1 }]}
                onPick={pct => setWithdrawAmt(String(Math.floor(legalVaultBalance * pct)))}
              />
            </Well>
            <Btn3D
              label={canWithdraw ? `Withdraw ${fmt(parsedWithdraw)}` : legalVaultBalance === 0 ? 'Vault is empty' : 'Enter amount'}
              material="gold"
              size="md"
              fullWidth
              muted={!canWithdraw}
              haptic="success"
              style={s.mt10}
              onPress={() => {
                const ok = withdrawFromVault(parsedWithdraw);
                if (ok) {
                  setWithdrawAmt('');
                  toast.show({ variant: 'success', title: `${fmt(parsedWithdraw)} withdrawn` });
                } else {
                  toast.show({ variant: 'error', title: 'Withdraw failed', subtitle: auditActive ? 'Vault is frozen' : 'Insufficient balance' });
                }
              }}
            />
            {govTrust < VAULT_ACCESS_MIN_TRUST && !auditActive && (
              <Caption size={12} align="center" ink="bad" style={s.mt8}>
                Raise Trust to {VAULT_ACCESS_MIN_TRUST} to unlock withdrawals
              </Caption>
            )}
          </>
        )}
      </Panel>

      {/* ── Interest info ── */}
      <Panel flush title="How Vault Interest Works" titleIcon={<Icons.savings size={18} color="#FFFFFF" />}>
        {INTEREST_ROWS.map((row, i) => (
          <Panel.Row key={row.trust} first={i === 0}>
            <View style={s.rowBetween}>
              <Caption size={12}>{row.trust}</Caption>
              <ValueSm size={13} ink={row.ink}>{row.rate}</ValueSm>
            </View>
          </Panel.Row>
        ))}
      </Panel>

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ─── Alerts Tab ───────────────────────────────────────────────────────────────
function AlertsTab() {
  const legalNotifications = useGameStore(st => st.legalNotifications);
  const dismissLegal = useGameStore(st => st.dismissLegalNotification);

  const SEVERITY_MATERIAL: Record<string, MaterialName> = {
    success: 'green',
    info: 'blue',
    warning: 'gold',
    danger: 'red',
  };

  if (legalNotifications.length === 0) {
    return (
      <View style={s.emptyRoot}>
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <Slot3D size={64} material="slate" icon={<Icons.clock size={30} color="#FFFFFF" />} />
            <T3D variant="title" size={18} align="center">No Alerts</T3D>
            <Caption size={13} align="center">All legal activity will be logged here in real time.</Caption>
          </View>
        </Panel>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {legalNotifications.map(n => {
        const material = SEVERITY_MATERIAL[n.severity] ?? 'slate';
        return (
          <Panel key={n.id} padding={12}>
            <View style={s.row}>
              <Slot3D size={38} material={material} icon={<View style={s.notifDot} />} />
              <View style={s.shrink}>
                <ValueSm size={14} ink={material === 'red' ? 'bad' : material === 'gold' ? 'warn' : material === 'green' ? 'good' : 'primary'}>
                  {n.title}
                </ValueSm>
                <Caption size={12}>{n.body}</Caption>
                <Caption size={10} style={s.mt4}>
                  {new Date(n.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Caption>
              </View>
              <Pressable onPress={() => dismissLegal(n.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dismiss notice">
                <Icons.error size={17} color={inkOnDark.muted} />
              </Pressable>
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function LegalScreen() {
  const [tab, setTab] = useState<LegalTab>('overview');
  const govTrust = useGameStore(st => st.govTrust);
  const auditActive = useGameStore(st => st.auditActive);
  const alertCount = useGameStore(st => st.legalNotifications.filter(n => !n.read).length);
  const status = getTrustStatus(govTrust, auditActive);

  const tabs = [
    { key: 'overview', label: 'Overview', glyph: 'legal'   as const },
    { key: 'fronts',   label: 'Fronts',   glyph: 'store'   as const },
    { key: 'vault',    label: 'Vault',    glyph: 'locked'  as const },
    { key: 'alerts',   label: 'Alerts',   glyph: 'warning' as const, badge: alertCount },
  ];

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header3D eyebrow={`Trust ${govTrust}/100 · ${status.label}`} title="Legal Affairs" />

      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={tabs}
          active={tab}
          onChange={k => setTab(k as LegalTab)}
          material={LEGAL_ACCENT}
          scrollable
        />
      </View>

      {tab === 'overview' && <OverviewTab />}
      {tab === 'fronts' && <FrontsTab />}
      {tab === 'vault' && <VaultTab />}
      {tab === 'alerts' && <AlertsTab />}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:    { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },

  flex1:    { flex: 1 },
  shrink:   { flex: 1, minWidth: 0 },
  alignEnd: { alignItems: 'flex-end', gap: 1 },
  center:   { alignItems: 'center' },

  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4, paddingTop: 4 },

  cell:    { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 2 },
  tileRow: { flexDirection: 'row', gap: 8, marginTop: 10 },

  row:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleRow:   { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },

  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  trustRingWrap:    { alignItems: 'center', gap: 6 },
  trustRingContent: { alignItems: 'center' },

  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },
  chip:     { paddingHorizontal: 7, paddingVertical: 2 },

  sectionHead: { marginTop: 6, marginLeft: 4 },
  sectionRow:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginLeft: 4 },

  assessWell:    { paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  assessDivider: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: 'rgba(255,255,255,0.12)', paddingTop: 6, marginTop: 2 },

  prGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  prCell:  { flexGrow: 1, flexBasis: '47%' },
  prWell:  { alignItems: 'center', paddingVertical: 10, gap: 2 },

  currentTier: { opacity: 1 },
  effectsRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },

  inputWell: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: 'Fredoka_600SemiBold',
    fontSize: 15,
    padding: 0,
  },
  pctRow: { flexDirection: 'row', gap: 10 },

  dim: { opacity: 0.5 },

  notifDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFFFFF' },

  emptyRoot: { flex: 1, padding: 12, justifyContent: 'center' },
  emptyBox:  { alignItems: 'center', gap: 10, paddingVertical: 8 },

  mt4:  { marginTop: 4 },
  mt8:  { marginTop: 8 },
  mt10: { marginTop: 10 },

  bottomPad: { height: 24 },
});
