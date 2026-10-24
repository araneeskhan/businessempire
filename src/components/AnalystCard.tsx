/**
 * AnalystCard — "where should this money go?", answered on the Dashboard.
 *
 * The renderer for `data/analyst.ts`. Every rule lives in that module; every
 * number comes through `store/analystSelector.ts`. This file only draws.
 *
 * ── ⚠️ IT IS AN ADVISOR, NOT A FAUCET ──────────────────────────────────────
 * Pressing a row runs the SAME store action the destination screen runs, at the
 * same price, with no discount and no shortcut. The card grants nothing, and
 * nothing here is an input to any balance calculation — the identical rule
 * `EmpireCity` carries, and for the identical reason: the moment a convenience
 * surface can pay out, it becomes a system somebody has to balance.
 *
 * ── ⚠️ THE PERF SPLIT IS LOAD-BEARING ──────────────────────────────────────
 * Building the candidate list runs one full income evaluation PER CANDIDATE —
 * around fifty on a developed save. Ranking them is arithmetic. So the two are
 * driven by different things:
 *
 *   candidates  → useMemo on the OWNERSHIP maps. Their object identity only
 *                 changes when something is actually bought, so this recomputes
 *                 on a purchase and not otherwise.
 *   ranking     → useScreenNow(REFRESH_MS). Cash and income move every second
 *                 and change what is affordable; what a purchase is WORTH does
 *                 not.
 *
 * `useScreenNow` also unsubscribes while the Dashboard is unfocused, so the
 * card costs nothing from another tab — the rule `LedgerTab` and the Market
 * Event banner already follow.
 *
 * ── ⚠️ Same primitive-selector rule as NemesisCard / SeasonCard / LedgerTab ──
 * `analystBoardFrom()` builds a fresh object per call and zustand compares
 * snapshots by reference, so `useGameStore(selectAnalystBoard)` is "The result
 * of getSnapshot should be cached" followed by an infinite render loop that
 * takes the whole Dashboard down. Everything here is read imperatively via
 * `getState()`, or through a selector returning a PRIMITIVE.
 */
import React, { memo, useCallback, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';

import { useGameStore } from '../store/gameStore';
import { analystCandidates, analystBoardFrom } from '../store/analystSelector';
import {
  explain, shortDuration, CATEGORY_LABEL,
  type Move, type MoveCategory,
} from '../data/analyst';
import { selectPlayBoard } from '../store/playsSelector';
import { type Play, type PlayKind, type PlaySide } from '../data/analystPlays';
import { useScreenNow } from '../context/ClockContext';
import { useToast } from './ui/Toast';
import { ANALYST_UNLOCK_COST, unlockProgress, sinkById } from '../data/goldCoins';
import { GoldCoinsModal } from './GoldCoinsModal';
import { CoinUnlockAction } from './CoinUnlockAction';
import { Icons } from '../theme/icons';
import { haptics } from '../theme/haptics';
import { fmt } from '../theme/tokens';
import {
  Panel, Well, Btn3D, Slot3D, Icon3D, IconBtn3D, Bar3D,
  Value, ValueSm, BodyBold, Caption, Label,
  glyphOn,
  type MaterialName, type GlyphName,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



/** How often the ranking is refreshed. Advice does not change per second. */
const REFRESH_MS = 5_000;

/** How many rows the card draws. */
const SHOWN = 4;

/**
 * How many rows the SECOND board draws.
 *
 * Deliberately fewer than `SHOWN`. The purchase board is the card's job and the
 * plays board is a supplement; four of each would make a nine-row card in which
 * neither half reads as the answer, which is the state this surface exists to
 * fix.
 */
const PLAYS_SHOWN = 3;

/**
 * The card stays hidden until the player has bought their FIRST property.
 *
 * Before that, income is zero, so every unaffordable move has an infinite wait
 * and gets dropped by the engine — the board would show only what cash can
 * already buy, which is the tutorial's job and not this card's. One property in
 * is also the exact moment the question this card answers first has an answer:
 * they have just spent, and the next spend is a real choice between kinds.
 */
const MIN_PROPERTIES = 1;

/**
 * ⚠️ One material and one glyph per category, and NO TWO MAY SHARE A
 * SILHOUETTE — the four rows are read down a column and compared, which is the
 * same case the tab bar, the hero roster and the troop classes all document.
 *
 * Both upgrade categories would naturally take the `upgrade` chevron; the fleet
 * one takes `wheel` instead so a property upgrade and a fleet upgrade sitting
 * two rows apart do not read as the same suggestion twice.
 *
 * Keyed exhaustively on `MoveCategory`, so a new category is a compile error
 * rather than a blank square — the rule `SECTOR_GLYPH` and `TIER_GLYPH` follow.
 */
const CAT_MATERIAL: Record<MoveCategory, MaterialName> = {
  property:      'blue',
  upgrade:       'purple',
  manager:       'teal',
  globalUpgrade: 'gold',
  advisor:       'indigo',
  fleet:         'green',
  fleetUpgrade:  'orange',
};

const CAT_GLYPH: Record<MoveCategory, GlyphName> = {
  property:      'property',
  upgrade:       'upgrade',
  manager:       'user',
  globalUpgrade: 'crown',
  advisor:       'briefcase',
  fleet:         'truck',
  fleetUpgrade:  'wheel',
};

/**
 * The store action a row executes.
 *
 * ⚠️ Every one of these is the reducer the destination screen calls, so the
 * price the card quoted and the price the player pays are the same number by
 * construction. Returning false (can't afford, gated) is handled by the caller
 * — the reducers already refuse, and the card must not pretend otherwise.
 */
function execute(m: Move): boolean {
  const s = useGameStore.getState();
  const [, id] = m.id.split(':');
  switch (m.category) {
    case 'property':      return s.buyProperty(id);
    case 'upgrade':       return s.upgradeProperty(id);
    case 'manager':       return s.hireManager(id);
    case 'globalUpgrade': return s.buyGlobalUpgrade(id);
    case 'advisor':       return s.hireAdvisor(id);
    case 'fleet':         return s.buyFleet(id);
    case 'fleetUpgrade':  return s.upgradeFleet(id);
    default:              return false;
  }
}

// ─── The second board: trades and protection ─────────────────────────────────

/**
 * ⚠️ One material and one glyph per kind, and NO TWO MAY SHARE A SILHOUETTE
 * with each other OR with `CAT_GLYPH` above — the plays sit directly under the
 * purchase rows in the same column, so all ten marks are read down one list.
 * `trending`, `crime` and `shield` are absent from `CAT_GLYPH` for that reason.
 *
 * Exhaustive on `PlayKind`, so a new kind is a compile error rather than a blank
 * square.
 */
const PLAY_MATERIAL: Record<PlayKind, MaterialName> = {
  stock:      'teal',
  contraband: 'purple',
  defensive:  'red',
};

const PLAY_GLYPH: Record<PlayKind, GlyphName> = {
  stock:      'trending',
  contraband: 'crime',
  defensive:  'shield',
};

/** The verb on the button. A sale and a purchase must never read the same. */
const SIDE_VERB: Record<PlaySide, string> = { buy: 'Buy', sell: 'Sell', protect: 'Protect' };

/**
 * The store action a play executes.
 *
 * ⚠️ Same rule as `execute()` above: every one of these is the reducer the
 * destination screen calls, with the quantity printed on the row, so the quote
 * and the trade cannot diverge. A reducer that refuses (locked, unaffordable,
 * mid-audit) returns false and the card says so rather than pretending.
 */
function executePlay(p: Play): boolean {
  const s = useGameStore.getState();
  const [, , id] = p.id.split(':');
  switch (p.kind) {
    case 'stock':
      return p.side === 'buy' ? s.buyStock(id, p.qty) : s.sellStock(id, p.qty);
    case 'contraband':
      return p.side === 'buy' ? s.buyContraband(id, p.qty) : s.sellContraband(id, p.qty);
    case 'defensive':
      if (p.id.endsWith('bank-before-raid')) return s.depositToVault(p.qty);
      if (p.id.endsWith('clear-arrears'))    return s.payTaxArrears(p.qty) > 0;
      return false;
    default:
      return false;
  }
}

function PlayRow({ play, onAct }: { play: Play; onAct: (p: Play) => void }) {
  const mat = PLAY_MATERIAL[play.kind];
  return (
    <Well style={{ marginBottom: 8 }} contentStyle={s.play}>
      <View style={s.playHead}>
        <Slot3D
          size={40}
          material={mat}
          icon={<Icon3D name={PLAY_GLYPH[play.kind]} size={20} material={glyphOn(mat)} />}
        />
        <View style={s.rowText}>
          <BodyBold localize numberOfLines={1}>{play.label}</BodyBold>
          {/* ⚠️ The figure is labelled EXPECTED every single time it is printed.
              It is the mean of a distribution whose spread is several times its
              own size, and a bare "+$4.2M" beside a Buy button reads as a
              promise. A defensive row says "Saves", because that one IS certain. */}
          <Caption localize numberOfLines={1} ink="muted">
            {play.kind === 'defensive'
              ? <GameLocalizedMessage message={"Saves {{v1}}"} values={{v1: (fmt(play.edge))}} />
              : <GameLocalizedMessage message={"Expected +{{v1}} over ~{{v2}}"} values={{v1: (fmt(play.edge)), v2: (shortDuration(play.horizonSec))}} />}
          </Caption>
        </View>
        {/* The action-button rule again: an affordable play wears its kind's
            accent, one the player is short for is `dim` with a label saying so. */}
        <Btn3D
          label={play.affordable ? SIDE_VERB[play.side] : 'Short'}
          sublabel={play.cost > 0 ? fmt(play.cost) : 'free'}
          accessibilityLabel={`${play.label}, ${play.cost > 0 ? fmt(play.cost) : 'no cost'}`}
          material={play.affordable ? mat : 'dim'}
          muted={!play.affordable}
          size="sm"
          onPress={() => onAct(play)}
        />
      </View>

      <Caption size={11} ink="muted">{play.reason}</Caption>
      {/* ⚠️ The risk sits ON the row, never behind a tap — a player who reads
          only the edge will conclude these are safe. A defensive play carries no
          risk sentence and correctly gets no empty line here. */}
      {!!play.risk && <Caption size={11} ink="warn">{play.risk}</Caption>}
    </Well>
  );
}

/**
 * ⚠️ Ranked on EXPECTED CASH and never merged into the purchase rows above it —
 * see the header of `data/analystPlays.ts` for why a one-off stochastic edge
 * cannot share an axis with a per-second income gain. The heading names the
 * different question so the two are not read as one list of seven things.
 *
 * Costs a walk over ten stocks and a handful of contraband lines, with no state
 * cloning and no income evaluation, so it rides the purchase board's existing
 * refresh tick rather than adding one.
 */
function PlaysSection() {
  const board = selectPlayBoard(useGameStore.getState(), Date.now(), PLAYS_SHOWN);
  const toast = useToast();

  const act = useCallback((p: Play) => {
    const ok = executePlay(p);
    haptics[ok ? 'success' : 'warning']();
    toast.show(ok
      ? { variant: 'success', title: p.label, subtitle: p.where }
      : { variant: 'warning', title: 'Could not do that', subtitle: `Try it from ${p.where}` });
  }, [toast]);

  if (board.featured.length === 0) return null;

  return (
    <>
      <Label localize ink="muted" style={s.alsoLabel}>WORTH DOING RIGHT NOW</Label>
      {board.featured.map(p => <PlayRow key={p.id} play={p} onAct={act} />)}
    </>
  );
}

// ─── Rows ─────────────────────────────────────────────────────────────────────

function MoveRow({ move, onAct }: { move: Move; onAct: (m: Move) => void }) {
  const mat = CAT_MATERIAL[move.category];
  return (
    <View style={s.row}>
      <Slot3D
        size={40}
        material={mat}
        icon={<Icon3D name={CAT_GLYPH[move.category]} size={20} material={glyphOn(mat)} />}
      />
      <View style={s.rowText}>
        <BodyBold localize numberOfLines={1}>{move.label}</BodyBold>
        <Caption localize numberOfLines={1} ink="muted">
          {<GameLocalizedMessage message={"+{{v1}}/s · {{v2}} payback"} values={{v1: (fmt(move.gain)), v2: (shortDuration(move.paybackSec))}} />}
        </Caption>
      </View>
      {/* The action-button rule: an affordable move wears its own accent, an
          unaffordable one is `dim` with a label that says WHY — here, how long
          the saving takes. Never a grey button on a move you could make. */}
      <Btn3D
        label={move.affordable ? 'Buy' : shortDuration(move.waitSec)}
        sublabel={move.affordable ? fmt(move.cost) : 'to save'}
        accessibilityLabel={`${move.label}, ${fmt(move.cost)}`}
        material={move.affordable ? mat : 'dim'}
        muted={!move.affordable}
        size="sm"
        onPress={() => onAct(move)}
      />
    </View>
  );
}

/**
 * The lead recommendation, drawn large.
 *
 * It gets its own `Well` because the whole point of the card is that ONE of
 * these is the answer — four equally-weighted rows would put the decision back
 * on the player, which is the state this surface was built to fix.
 */
function TopMove({ move, onAct }: { move: Move; onAct: (m: Move) => void }) {
  const mat = CAT_MATERIAL[move.category];
  return (
    <Well contentStyle={s.top}>
      <View style={s.topHead}>
        <Slot3D
          size={48}
          material={mat}
          icon={<Icon3D name={CAT_GLYPH[move.category]} size={24} material={glyphOn(mat)} />}
        />
        <View style={s.topText}>
          <Label ink="muted">{CATEGORY_LABEL[move.category]}</Label>
          <BodyBold localize numberOfLines={2}>{move.label}</BodyBold>
        </View>
      </View>

      <View style={s.figures}>
        <View style={s.figure}>
          <Label localize ink="muted">EARNS</Label>
          <Value localize ink="good" numberOfLines={1}>{<GameLocalizedMessage2 message={"+{{v1}}/s"} values={{v1: (fmt(move.gain))}} />}</Value>
        </View>
        <View style={s.figure}>
          <Label localize ink="muted">COSTS</Label>
          <ValueSm numberOfLines={1}>{fmt(move.cost)}</ValueSm>
        </View>
        <View style={s.figure}>
          <Label localize ink="muted">PAYBACK</Label>
          <ValueSm numberOfLines={1}>{shortDuration(move.paybackSec)}</ValueSm>
        </View>
      </View>

      <Caption ink="muted">{explain(move)}</Caption>

      <Btn3D
        label={move.affordable ? `Buy · ${fmt(move.cost)}` : `Save ${shortDuration(move.waitSec)} first`}
        sublabel={move.affordable ? move.where : `Needs ${fmt(move.cost)}`}
        material={move.affordable ? mat : 'dim'}
        muted={!move.affordable}
        fullWidth
        onPress={() => onAct(move)}
      />
    </Well>
  );
}

// ─── Locked ───────────────────────────────────────────────────────────────────

/**
 * What the player sees before they have paid for the Analyst.
 *
 * ⚠️ IT SHOWS THE SIZE OF THE ANSWER, NEVER THE ANSWER.
 *
 * The teaser prints how many purchases were ranked and how fast the best one
 * pays back — both true, both computed from this player's own save — and names
 * neither of them. A lock that shows nothing is asking for coins on faith; a
 * lock that shows the top move has already given the product away. The honest
 * middle is to prove the thing works on YOUR empire and withhold only which
 * row it is.
 *
 * ⚠️ It does NOT subscribe to the clock.
 *
 * The unlocked board refreshes every 5s because affordability moves with cash.
 * Nothing here moves with cash: the ranked COUNT and the best payback change
 * only on a purchase, which is what the candidate memo already keys on. A tick
 * would pay the full ranking cost every five seconds to redraw two identical
 * numbers, on a card whose whole job is to be pressed once.
 */
function AnalystLockedCard() {
  const [walletOpen, setWalletOpen] = useState(false);

  const coins = useGameStore(st => st.goldCoins);
  const sink  = sinkById('analyst');
  const prog  = unlockProgress(coins, ANALYST_UNLOCK_COST);

  const ownedProperties   = useGameStore(st => st.ownedProperties);
  const ownedFleets       = useGameStore(st => st.ownedFleets);
  const purchasedUpgrades = useGameStore(st => st.purchasedUpgrades);
  const hiredAdvisors     = useGameStore(st => st.hiredAdvisors);

  const teaser = useMemo(() => {
    const st = useGameStore.getState();
    const b = analystBoardFrom(st, analystCandidates(st), 1);
    return { count: b.all.length, best: b.featured[0]?.paybackSec ?? Infinity };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownedProperties, ownedFleets, purchasedUpgrades, hiredAdvisors]);

  return (
    <>
      <Panel
        title={sink.name}
        headerTone="indigo"
        titleIcon={<Icon3D name="brain" size={18} material={glyphOn('indigo')} />}
        titleRight={
          <View style={s.priceChip}>
            <Icon3D name="coins" size={14} material={glyphOn('indigo')} />
            <Label ink="primary">{String(sink.cost)}</Label>
          </View>
        }
        style={s.card}
      >
        <Caption ink="muted" style={s.lede}>{sink.pitch}</Caption>

        {/* The proof, drawn from this player's own empire. */}
        <Well contentStyle={s.teaser}>
          <View style={s.figures}>
            <View style={s.figure}>
              <Label localize ink="muted">RANKED</Label>
              <Value ink="primary" numberOfLines={1}>{String(teaser.count)}</Value>
              <Caption localize ink="muted" numberOfLines={1}>purchases</Caption>
            </View>
            <View style={s.figure}>
              <Label localize ink="muted">BEST PAYBACK</Label>
              <Value ink="good" numberOfLines={1}>{shortDuration(teaser.best)}</Value>
              <Caption localize ink="muted" numberOfLines={1}>on your empire</Caption>
            </View>
          </View>
        </Well>

        {/*
          ⚠️ BOTH PATHS ARE PRINTED, and the free one is never omitted — the
          rule `unlockProgress` exists to serve. "8 videos, or 20 days" is an
          offer a player can evaluate; "8 videos" alone is an ad wall.
        */}
        <Caption localize ink="muted" style={s.paths}>
          {prog.affordable
            ? <GameLocalizedMessage message={"You have {{v1}} coins — enough to unlock it now."} values={{v1: (prog.have)}} />
            : <GameLocalizedMessage message={"{{v1}} of {{v2}} coins · {{v3}} {{v4}}, or {{v5}} days of free claims."} values={{v1: (prog.have), v2: (prog.cost), v3: (prog.adsToGo), v4: (prog.adsToGo === 1 ? 'video' : 'videos'), v5: (prog.freeDaysToGo)}} />}
        </Caption>

        <Bar3D value={Math.min(1, coins / sink.cost)} material="gold" height={8} animate={false} />
        <Caption localize size={11} style={s.paths}>On-device advice. No chat service or subscription.</Caption>
        <CoinUnlockAction id="analyst" onNeedCoins={() => setWalletOpen(true)} />

      </Panel>

      <GoldCoinsModal visible={walletOpen} onClose={() => setWalletOpen(false)} />
    </>
  );
}

// ─── The card ─────────────────────────────────────────────────────────────────

function AnalystCardImpl() {
  const propertyKinds = useGameStore(st => Object.keys(st.ownedProperties ?? {}).length);
  const unlocked = useGameStore(st => st.unlockedSinks.includes('analyst'));

  if (propertyKinds < MIN_PROPERTIES && !unlocked) return null;
  return unlocked ? <AnalystBoard /> : <AnalystLockedCard />;
}

/**
 * The unlocked board. Split out from `AnalystCard` so the 5s clock
 * subscription and the ~41 income evaluations behind the candidate list belong
 * to a component that only mounts once the feature has been paid for — a
 * locked player must not pay the running cost of a board they cannot see.
 */
function AnalystBoard() {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <Panel title="Personal AI Agent" headerTone="indigo"
      titleIcon={<Icon3D name="brain" size={18} material={glyphOn('indigo')} />}
      titleRight={<IconBtn3D
        icon={collapsed ? <Icons.chevronDown size={18} color="#FFFFFF" /> : <Icons.chevronUp size={18} color="#FFFFFF" />}
        accessibilityLabel={collapsed ? 'Expand recommendations' : 'Collapse recommendations'}
        material="slate" size={30} onPress={() => setCollapsed(value => !value)} />}
      style={s.card}>
      {collapsed ? <Caption localize>Recommendations paused</Caption> : <AnalystRecommendations />}
    </Panel>
  );
}

function AnalystRecommendations() {
  const now = useScreenNow(REFRESH_MS);
  const toast = useToast();
  const [pendingMove, setPendingMove] = useState<Move | null>(null);
  const ownedProperties = useGameStore(st => st.ownedProperties);
  const ownedFleets = useGameStore(st => st.ownedFleets);
  const fleetWork = useGameStore(st => st.fleetUpgradeJobs);
  const seizedFleets = useGameStore(st => st.seizedFleets);
  const purchasedUpgrades = useGameStore(st => st.purchasedUpgrades);
  const hiredAdvisors = useGameStore(st => st.hiredAdvisors);
  const marketEvent = useGameStore(st => st.marketEvent);
  const purchases = useGameStore(st => st.pendingPropertyPurchases);
  const improvements = useGameStore(st => st.propertyUpgrades);
  const repairs = useGameStore(st => st.propertyRefurbishments);
  const research = useGameStore(st => st.completedResearch);
  const activeBoosts = useGameStore(st => st.activeBoosts);
  const prestigeUpgrades = useGameStore(st => st.purchasedPrestigeUpgrades);
  const regions = useGameStore(st => st.unlockedRegions);
  const enterprises = useGameStore(st => st.enterprises);
  const phase = useGameStore(st => st.economicPhase);
  const discountExpiry = useGameStore(st => st.propertyDiscountExpiry);
  const discount = useGameStore(st => st.propertyDiscountPct);
  const liveRules = Object.entries(activeBoosts).filter(([, expiry]) => expiry > now).map(([id]) => id).join('|');
  const discountActive = discountExpiry > now;
  // Rebuild expensive candidate gains on ownership/rule changes, not cash ticks.
  const candidates = useMemo(() => analystCandidates(useGameStore.getState()),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- The stable store method reads getState(); these state references deliberately invalidate its cached result.
    [ownedProperties, ownedFleets, purchasedUpgrades, hiredAdvisors, marketEvent,
      purchases, improvements, repairs, research, activeBoosts, prestigeUpgrades, regions,
      enterprises, phase, discountExpiry, discount, liveRules, discountActive, fleetWork, seizedFleets]);
  const board = analystBoardFrom(useGameStore.getState(), candidates, SHOWN);
  const act = (move: Move) => {
    if (!move.affordable) {
      toast.show({ variant: 'info', title: 'More cash needed', subtitle: `Needs ${fmt(move.cost)}` });
      return;
    }
    setPendingMove(move);
  };
  const confirm = () => {
    if (!pendingMove) return;
    const state = useGameStore.getState();
    const fresh = analystCandidates(state).find(candidate => candidate.id === pendingMove.id);
    const shown = board.featured.map(move => move.category);
    if (!fresh || fresh.cost !== pendingMove.cost) {
      setPendingMove(null);
      toast.show({ variant: 'warning', title: 'Quote changed', subtitle: 'Review the updated recommendation.' });
      return;
    }
    const ok = execute(pendingMove);
    state.recordAnalystOutcome(ok ? pendingMove.category : null, shown);
    haptics[ok ? 'success' : 'warning']();
    toast.show(ok
      ? { variant: 'success', title: (pendingMove.activationDelaySec ?? 0) > 0
        ? pendingMove.category === 'fleetUpgrade' ? 'Fleet refit booked' : 'Property work started' : 'Purchase completed',
        subtitle: pendingMove.label }
      : { variant: 'warning', title: 'Purchase unavailable', subtitle: 'Your balance or current work has changed.' });
    setPendingMove(null);
  };

  const [top, ...rest] = board.featured;
  const workCount = Object.keys(purchases).length + Object.keys(improvements).length + Object.keys(repairs).length + Object.keys(fleetWork).length;
  return (
    <>
      <Caption localize style={s.lede}>Estimated returns at current income rates</Caption>
      {pendingMove && <Well contentStyle={s.top}>
        <Label localize>REVIEW PURCHASE</Label>
        <BodyBold localize>{pendingMove.label}</BodyBold>
        <ValueSm ink="money">{fmt(pendingMove.cost)}</ValueSm>
        <Caption localize>{(pendingMove.activationDelaySec ?? 0) > 0
          ? <GameLocalizedMessage message={"Extra income starts after {{v1}} of {{v2}}."} values={{v1: (shortDuration(pendingMove.activationDelaySec!)), v2: (pendingMove.category === 'fleetUpgrade' ? 'fleet refitting' : 'property work')}} />
          : 'Uses the normal game price and purchase rules.'}</Caption>
        <View style={s.figures}>
          <Btn3D label="Cancel" material="slate" style={s.figure} onPress={() => setPendingMove(null)} />
          <Btn3D label="Confirm purchase" material="green" style={s.figure} onPress={confirm} />
        </View>
      </Well>}
      {top ? <>
        <TopMove move={top} onAct={act} />
        {rest.length > 0 && <><Label localize style={s.alsoLabel}>ALSO WORTH IT</Label>
          {rest.map(move => <MoveRow key={move.id} move={move} onAct={act} />)}</>}
      </> : <Well contentStyle={s.top}>
        <Icon3D name="brain" size={28} material="indigo" />
        <BodyBold localize>No worthwhile income purchases right now</BodyBold>
        <Caption localize>{workCount > 0 ? <GameLocalizedMessage message={"{{v1}} asset jobs are underway."} values={{v1: (workCount)}} /> : 'Recommendations refresh as your empire changes.'}</Caption>
      </Well>}
      {workCount > 0 && top && <Caption localize size={11} style={s.alsoLabel}><GameLocalizedMessage2 message={"{{v1}} active asset jobs excluded from recommendations"} values={{v1: (workCount)}} /></Caption>}
      <PlaysSection />
    </>
  );
}

const s = StyleSheet.create({
  card:      { marginTop: 12 },
  lede:      { marginBottom: 10 },
  top:       { gap: 10, padding: 12 },
  topHead:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // ⚠️ flex:1 + minWidth:0 — without the minWidth a long property name refuses
  // to shrink below its intrinsic width and pushes the row past the card edge
  // at 360dp instead of ellipsising.
  topText:   { flex: 1, minWidth: 0, gap: 2 },
  figures:   { flexDirection: 'row', gap: 8 },
  figure:    { flex: 1, minWidth: 0, gap: 2 },
  alsoLabel: { marginTop: 12, marginBottom: 4 },
  priceChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  teaser:    { padding: 12 },
  paths:     { marginTop: 10, marginBottom: 10 },
  row:       { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  rowText:   { flex: 1, minWidth: 0, gap: 1 },
  // A play carries two extra lines a purchase row does not — the mechanism and
  // the risk — so it gets a Well of its own rather than sitting flush in the
  // list. Without the container those sentences read as belonging to whichever
  // row happens to be above them.
  play:      { gap: 6, padding: 10 },
  playHead:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
});


/**
 * ⚠️ MEMOISED BECAUSE THE DASHBOARD RE-RENDERS EVERY SECOND, ALWAYS.
 *
 * `metaSlice.tick()` runs on a 1s interval and writes
 * `money: s.money.add(earned)` unconditionally — `.add()` returns a NEW Decimal
 * even when `earned` is 0 — and DashboardScreen selects `s.money` at its top
 * level. So the whole screen re-renders once a second for every player, from a
 * brand-new account with no income to a maxed empire.
 *
 * This component takes NO PROPS and reads everything it needs from the store
 * itself, so `memo` here can only ever skip a re-render caused by the parent;
 * its own subscriptions, clock ticks and state are untouched. Without it, the
 * careful scoping inside this file is defeated from the outside — the inner
 * timer split exists precisely so the per-second cost is one label, and the
 * parent was re-rendering the entire card around it anyway.
 */
export const AnalystCard = memo(AnalystCardImpl);

export default AnalystCard;
