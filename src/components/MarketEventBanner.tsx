/**
 * MarketEventBanner — the timed empire-wide income modifier on the Dashboard.
 *
 * ── What the rebuild fixed ────────────────────────────────────────────────
 *
 * This was the last card on the Dashboard still built from the pre-skin kit:
 * raw hex (`#FFF5E4`, `#16A34A`, `#1E293B`), raw `<Text>` on hard-coded
 * `Nunito_900Black`, a hand-rolled progress bar and an `EmojiIcon` — so it
 * ignored the theme entirely and sat as a cream rectangle among lit panels.
 *
 * **It owned a private `setInterval`.** CLAUDE.md's clock rule exists for
 * exactly this: one global clock, subscribed to by the SMALLEST component that
 * shows a changing value. Its timer also kept running while the Dashboard was
 * off-screen. `EventTimer` now takes `useScreenNow(1000)`, so the per-second
 * re-render is one label plus one bar and stops dead when the tab is not
 * focused.
 *
 * **The multiplier — the only number that decides what you DO — was prose.**
 * It lived inside `description` ("Apartments earn 2x") in a 11px grey caption,
 * while the largest element on the card was a decorative emoji. A boom is a
 * cue to spend down and collect; a recession is a cue to wait. That verdict is
 * now the hero figure, and the polarity is carried by the material (green /
 * red) so it reads before any word does.
 *
 * **The emoji is a glyph now.** `EmojiIcon` renders whatever the device's
 * emoji font shipped, at whatever weight and colour it chose — the one thing
 * the kit exists to stop. `TIER_GLYPH` keys off `targetTier`, so a new event
 * in an existing tier inherits the right mark for free and a new PROPERTY tier
 * is a compile error rather than a silent fallback (same rule `SECTOR_GLYPH`
 * and `CONTRABAND_GLYPH` follow).
 *
 * The slide-in stays: it is a `translateY` transform on the wrapper, never an
 * animated layout property.
 */
import { memo, useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import type { PropertyTier } from '../data/properties';
import { TIER_GLYPH } from './glyphs';
import {
  Panel, Bar3D, Slot3D, Icon3D,
  Value, ValueSm, BodyBold, Caption, Label,
  resolveMaterial,
  type MaterialName, type GlyphName,
} from './ui3d';

/**
 * The CATEGORY the event hits, never the event itself. Exhaustive over
 * `PropertyTier`, so adding a tier fails the build instead of silently
 * falling back to a generic mark.
 */
// `TIER_GLYPH` moved to `components/glyphs.ts` once the property list and the
// detail sheet needed the same marks — see the note there.

/**
 * What the event actually touches. This replaced `def.description` on the
 * card: those strings ("All income −70%", "Apartments earn 2x") restate the
 * multiplier, which is already the hero figure two inches to the right — so
 * the subtitle was printing the same fact twice and the SCOPE was nowhere.
 */
const TIER_LABEL: Record<PropertyTier | 'all', string> = {
  apartment:      'Affects apartments',
  office:         'Affects offices',
  mall:           'Affects malls',
  skyscraper:     'Affects skyscrapers',
  hotel:          'Affects hotels',
  casino:         'Affects casinos',
  airport:        'Affects airports',
  space_station:  'Affects space stations',
  megayacht:      'Affects megayachts',
  private_island: 'Affects private islands',
  oil_empire:     'Affects oil empires',
  tech_megacorp:  'Affects tech megacorps',
  all:            'Affects every property you own',
};

/** "×2.5" or "−70%" — the verdict, in the shape the player thinks in. */
function effectLabel(multiplier: number): string {
  if (multiplier >= 1) return `×${multiplier % 1 === 0 ? multiplier.toFixed(0) : multiplier.toFixed(1)}`;
  return `−${Math.round((1 - multiplier) * 100)}%`;
}

function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/**
 * The only part of the card that changes every second, so it is the only part
 * subscribed to the clock — and `useScreenNow` unsubscribes it entirely while
 * the Dashboard is off-screen.
 */
function EventTimer({ expiresAt, durationMs, material }: {
  expiresAt: number; durationMs: number; material: MaterialName;
}) {
  const now = useScreenNow(1000);
  const left = Math.max(0, expiresAt - now);
  return (
    <>
      <View style={s.timerRow}>
        <Label localize size={8}>TIME LEFT</Label>
        <ValueSm size={13} ink={left < 10_000 ? 'bad' : 'warn'}>{clock(left)}</ValueSm>
      </View>
      <Bar3D
        value={durationMs > 0 ? left / durationMs : 0}
        material={material}
        height={14}
        style={s.mt4}
      />
    </>
  );
}

function MarketEventBannerImpl() {
  const marketEvent = useGameStore(s => s.marketEvent);
  const slideAnim = useRef(new Animated.Value(-100)).current;
  const prevEventId = useRef<string | null>(null);

  useEffect(() => {
    if (marketEvent && marketEvent.def.id !== prevEventId.current) {
      prevEventId.current = marketEvent.def.id;
      slideAnim.setValue(-100);
      Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 80, friction: 12 }).start();
    }
    if (!marketEvent && prevEventId.current) {
      prevEventId.current = null;
      Animated.timing(slideAnim, { toValue: -100, duration: 250, useNativeDriver: true }).start();
    }
  }, [marketEvent, slideAnim]);

  if (!marketEvent) return null;

  const { def } = marketEvent;
  // Polarity is the whole read: green means spend down and collect, red means
  // wait it out. It carries the header band, the medallion and the timer bar.
  const accent: MaterialName = def.isPositive ? 'green' : 'red';
  const glyphInk: MaterialName =
    resolveMaterial(accent).tone === 'light' ? 'steel' : 'paper';

  return (
    <Animated.View style={{ transform: [{ translateY: slideAnim }] }}>
      <Panel
        title="Market Event"
        headerTone={accent}
        titleIcon={<Icon3D name={def.isPositive ? 'trending' : 'warning'} size={18} material={glyphInk} flat />}
        padding={12}
      >
        <View style={s.row}>
          <Slot3D
            size={46}
            material={accent}
            icon={<Icon3D name={TIER_GLYPH[def.targetTier]} size={24} material={glyphInk} />}
          />
          <View style={s.info}>
            <BodyBold localize size={15} numberOfLines={1}>{def.name}</BodyBold>
            <Caption localize size={11} numberOfLines={2}>{TIER_LABEL[def.targetTier]}</Caption>
          </View>
          <View style={s.effect}>
            <Value localize size={22} ink={def.isPositive ? 'good' : 'bad'} numberOfLines={1}>
              {effectLabel(def.multiplier)}
            </Value>
            <Label localize size={8} align="center">INCOME</Label>
          </View>
        </View>

        <EventTimer expiresAt={marketEvent.expiresAt} durationMs={def.durationMs} material={accent} />
      </Panel>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  info: { flex: 1, minWidth: 0, gap: 2 },
  effect: { alignItems: 'center', maxWidth: 88 },
  timerRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  mt4: { marginTop: 4 },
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
export const MarketEventBanner = memo(MarketEventBannerImpl);
