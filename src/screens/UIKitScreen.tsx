/**
 * UIKitScreen — living gallery for the ui3d skin.
 *
 * Dev-only. Mounted as a tab behind `__DEV__` in TabNavigator. Two jobs:
 *   1. Show every primitive in every state, so regressions are obvious.
 *   2. Rebuild the reference screenshots out of nothing but the primitives —
 *      if the recreations hold up, the base is right and screens can migrate.
 */

import React, { useState } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import {
  Screen3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Chip3D, Slot3D, Badge3D, Modal3D,
  T3D, Display, Title, Heading, Value, Body, Caption, Label,
  materials, type MaterialName,
} from '../components/ui3d';
import { useSkinThemeName, setSkinTheme } from '../theme/skinTheme';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


const ALL_MATERIALS: MaterialName[] = [
  'blue', 'steel', 'gold', 'green', 'red', 'purple', 'teal', 'pink', 'slate', 'dim', 'paper', 'well',
];

const Emoji = ({ children, size = 20 }: { children: string; size?: number }) => (
  <T3D variant="body" size={size} stroke={0} shadow={false}>{children}</T3D>
);

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.section}>
      <Label style={s.sectionLabel}>{title}</Label>
      {children}
    </View>
  );
}

export default function UIKitScreen() {
  const [modal, setModal] = useState<null | 'offline' | 'confirm'>(null);
  const [selected, setSelected] = useState(1);
  const themeName = useSkinThemeName();

  return (
    <Screen3D>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        <Display localize align="center">UI KIT</Display>
        <Caption localize align="center" style={s.subtitle}>
          skin v1 · every primitive, every state
        </Caption>

        {/* Theme A/B switch — compare dark vs light on the same components. */}
        <View style={s.themeSwitch}>
          <Btn3D
            label="DARK"
            size="sm"
            material={themeName === 'dark' ? 'blue' : 'slate'}
            style={s.flex1}
            onPress={() => setSkinTheme('dark')}
          />
          <Btn3D
            label="LIGHT"
            size="sm"
            material={themeName === 'light' ? 'blue' : 'slate'}
            style={s.flex1}
            onPress={() => setSkinTheme('light')}
          />
        </View>

        {/* ── RECREATION 1: player HUD ─────────────────────────────────── */}
        <Section title="Recreation — Player HUD">
          <Panel tone="steel" padding={12}>
            <View style={s.hudRow}>
              <View style={s.avatarWrap}>
                <Slot3D
                  size={62}
                  material="blue"
                  icon={<Emoji size={30}>🤵</Emoji>}
                  qty={9}
                />
              </View>

              <View style={s.hudBody}>
                <View style={s.hudTop}>
                  <Well style={s.nameWell} contentStyle={s.nameWellInner}>
                    <Value localize size={15} numberOfLines={1}>[NFG] Sparkl3r</Value>
                  </Well>
                  <IconBtn3D
                    size={26}
                    depth={3}
                    material="blue"
                    icon={<Emoji size={12}>✏️</Emoji>}
                    accessibilityLabel="Edit name"
                  />
                </View>

                <View style={s.hudChips}>
                  <Chip3D icon={<Emoji size={13}>💵</Emoji>} iconTone="green" value="549,639" height={26} />
                  <Chip3D icon={<Emoji size={13}>⭐</Emoji>} iconTone="gold" value="Lv. 9" height={26} />
                </View>

                <Bar3D
                  value={0.62}
                  material="gold"
                  height={18}
                  label="3,120 / 5,000 XP"
                  style={s.hudBar}
                />
              </View>
            </View>

            <View style={s.hudActions}>
              {(['Records', 'Squad', 'Rankings', 'Settings'] as const).map((l, i) => (
                <Btn3D
                  key={l}
                  label={l}
                  size="sm"
                  material={(['slate', 'blue', 'gold', 'steel'] as const)[i]}
                  icon={<Emoji size={14}>{['📋', '👥', '🏆', '⚙️'][i]}</Emoji>}
                  style={s.flex1}
                  contentStyle={s.stackBtn}
                />
              ))}
            </View>
          </Panel>
        </Section>

        {/* ── RECREATION 2: contribution panel ─────────────────────────── */}
        <Section title="Recreation — Objective panel">
          <Panel
            tone="steel"
            title="Joint Operation I"
            titleIcon={<Emoji size={20}>🤝</Emoji>}
            titleRight={<Badge3D value={5} />}
            headerTone="blue"
          >
            <View style={s.objRow}>
              <Slot3D size={54} material="teal" icon={<Emoji size={26}>📈</Emoji>} qty="0/5" />
              <View style={s.flex1}>
                <Value localize size={15}>Increase Alliance Assist limit</Value>
                <View style={s.kv}>
                  <Caption localize>Level</Caption>
                  <Value size={13} ink="good">0 → 1</Value>
                </View>
                <View style={s.kv}>
                  <Caption localize>Alliance Assists</Caption>
                  <Value size={13} ink="good">0 → 1</Value>
                </View>
              </View>
            </View>

            <Bar3D
              value={12600 / 61000}
              material="green"
              height={24}
              label="12,600 / 61,000"
              leading={<Emoji size={14}>🧪</Emoji>}
              style={s.mt12}
            />

            <Label localize style={s.mt12}>Contribution Rewards</Label>
            <View style={s.rewardRow}>
              <Slot3D size={52} rarity="rare" icon={<Emoji size={24}>🧪</Emoji>} qty={100} />
              <Slot3D size={52} rarity="epic" icon={<Emoji size={24}>📘</Emoji>} qty={100} />
              <Slot3D size={52} rarity="legendary" icon={<Emoji size={24}>⏱️</Emoji>} qty={100} />
              <Slot3D size={52} rarity="common" icon={<Emoji size={24}>🔩</Emoji>} locked />
            </View>

            <View style={s.dualBtn}>
              <Btn3D
                label="Contribute"
                sublabel="💎 10"
                material="gold"
                size="md"
                style={s.flex1}
                glow
              />
              <Btn3D
                label="Contribute"
                sublabel="🔩 1,000"
                material="slate"
                size="md"
                style={s.flex1}
              />
            </View>
            <Caption localize align="center" style={s.mt8}>
              1 contribution regenerates in 00:09:50
            </Caption>
          </Panel>
        </Section>

        {/* ── BUTTONS ──────────────────────────────────────────────────── */}
        <Section title="Buttons — materials">
          <View style={s.wrapRow}>
            {(['blue', 'gold', 'green', 'red', 'purple', 'teal', 'pink', 'slate'] as const).map(m => (
              <Btn3D key={m} label={m.toUpperCase()} material={m} size="sm" />
            ))}
          </View>
        </Section>

        <Section title="Buttons — sizes">
          <View style={s.col}>
            {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map(size => (
              <Btn3D key={size} label={`SIZE ${size.toUpperCase()}`} size={size} material="blue" />
            ))}
          </View>
        </Section>

        <Section title="Buttons — states">
          <View style={s.col}>
            <Btn3D label="Claim Reward" material="green" size="lg" fullWidth glow icon={<Emoji>🎁</Emoji>} />
            <Btn3D label="Buy Property" sublabel="$1.24M" material="gold" size="lg" fullWidth />
            <Btn3D label="Need $420K more" material="gold" size="lg" fullWidth muted />
            <Btn3D label="Locked — Lv 35" material="blue" size="lg" fullWidth disabled icon={<Emoji>🔒</Emoji>} />
          </View>
        </Section>

        <Section title="Icon buttons & badges">
          <View style={s.wrapRow}>
            <IconBtn3D icon={<Emoji size={16}>✕</Emoji>} material="blue" size={36} />
            <IconBtn3D icon={<Emoji size={16}>＋</Emoji>} material="green" size={36} />
            <IconBtn3D icon={<Emoji size={16}>🔍</Emoji>} material="slate" size={36} />
            <IconBtn3D icon={<Emoji size={16}>⚙️</Emoji>} material="steel" size={36} shape="squircle" />
            <IconBtn3D icon={<Emoji size={16}>✉️</Emoji>} material="gold" size={36} badge={12} />
            <IconBtn3D icon={<Emoji size={16}>🔔</Emoji>} material="red" size={36} dot />
            <IconBtn3D icon={<Emoji size={16}>🔒</Emoji>} material="blue" size={36} disabled />
          </View>
          <View style={[s.wrapRow, s.mt12]}>
            <Badge3D value={1} /><Badge3D value={12} /><Badge3D value={140} />
            <Badge3D value={3} material="green" /><Badge3D value={7} material="gold" /><Badge3D dot />
          </View>
        </Section>

        {/* ── PANELS ───────────────────────────────────────────────────── */}
        <Section title="Panels">
          <Panel tone="steel" title="Steel + blue header" titleIcon={<Emoji>🏢</Emoji>}>
            <Body localize>
              Default panel on the dark canvas. Header band carries the gloss so the
              body reads as recessed beneath it.
            </Body>
          </Panel>

          <Panel tone="steel" title="Gold header" titleIcon={<Emoji>👑</Emoji>} headerTone="gold" style={s.mt12}>
            <Well contentStyle={s.wellPad}>
              <Body localize>
                A Well carves a recess into the panel — use it for lists, stats and
                anything that should sit *behind* the surface.
              </Body>
            </Well>
          </Panel>

          <Panel tone="paper" title="Paper — modal body" titleIcon={<Emoji>📄</Emoji>} style={s.mt12}>
            <Body localize>Light panel for dialogs and reward screens.</Body>
            <Well material="paperWell" contentStyle={s.wellPad} style={s.mt8}>
              <Body localize>Paper wells hold the detail rows inside a dialog.</Body>
            </Well>
          </Panel>

          <Panel tone="steel" flush style={s.mt12} title="Flush + rows" titleIcon={<Emoji>📊</Emoji>}>
            {['Properties', 'Fleet', 'Stocks'].map((label, i) => (
              <Panel.Row key={label} first={i === 0}>
                <View style={s.rowInner}>
                  <Body >{label}</Body>
                  <Value localize size={14} ink="money"><GameLocalizedMessage message={"${{v1}}K/s"} values={{v1: ((i + 1) * 214)}} /></Value>
                </View>
              </Panel.Row>
            ))}
          </Panel>
        </Section>

        {/* ── BARS ─────────────────────────────────────────────────────── */}
        <Section title="Progress bars">
          <View style={s.col}>
            <Bar3D value={0.54} material="green" label="54%" />
            <Bar3D value={0.28} material="gold" height={26} label="295,960 / 600,000" leading={<Emoji size={14}>⭐</Emoji>} />
            <Bar3D value={0.86} material="red" height={16} label="HEAT 86" />
            <Bar3D value={0.42} material="teal" height={20} label="Research" ticks={[0.25, 0.5, 0.75]} />
          </View>
        </Section>

        {/* ── CHIPS ────────────────────────────────────────────────────── */}
        <Section title="Resource chips">
          <View style={s.wrapRow}>
            <Chip3D icon={<Emoji size={14}>💰</Emoji>} iconTone="gold" value="1.24" suffix="B" />
            <Chip3D icon={<Emoji size={14}>💎</Emoji>} iconTone="blue" value="2,500" />
            <Chip3D icon={<Emoji size={14}>⚡</Emoji>} iconTone="teal" value="200" suffix="/200"
              action={<IconBtn3D icon={<Emoji size={12}>＋</Emoji>} material="green" size={24} depth={3} />} />
            <Chip3D icon={<Emoji size={14}>🔥</Emoji>} iconTone="red" value="86" valueColor="#FFC9C2" />
          </View>
        </Section>

        {/* ── SLOTS ────────────────────────────────────────────────────── */}
        <Section title="Item slots — rarity, selection, lock">
          <View style={s.wrapRow}>
            {(['common', 'rare', 'epic', 'legendary'] as const).map((r, i) => (
              <Slot3D
                key={r}
                rarity={r}
                size={66}
                icon={<Emoji size={30}>{['🔩', '💍', '🗿', '👑'][i]}</Emoji>}
                qty={[3, 12, 1, 1][i]}
                label={r}
                selected={selected === i}
                onPress={() => setSelected(i)}
              />
            ))}
            <Slot3D size={66} icon={<Emoji size={30}>❓</Emoji>} locked label="locked" />
          </View>
        </Section>

        {/* ── MATERIALS ────────────────────────────────────────────────── */}
        <Section title="Material swatches">
          <View style={s.wrapRow}>
            {ALL_MATERIALS.map(m => (
              <View key={m} style={s.swatch}>
                <Slot3D size={46} material={m} />
                <Caption size={10} align="center">{m}</Caption>
              </View>
            ))}
          </View>
        </Section>

        {/* ── MODALS ───────────────────────────────────────────────────── */}
        <Section title="Modals">
          <View style={s.col}>
            <Btn3D label="Offline earnings" material="blue" fullWidth onPress={() => setModal('offline')} />
            <Btn3D label="Confirm dialog" material="red" fullWidth onPress={() => setModal('confirm')} />
          </View>
        </Section>

        <View style={s.bottomPad} />
      </ScrollView>

      {/* ── RECREATION 3: Welcome Back ─────────────────────────────────── */}
      <Modal3D
        visible={modal === 'offline'}
        onClose={() => setModal(null)}
        title="Welcome Back"
        titleIcon={<Emoji>👋</Emoji>}
        footer={
          <Btn3D label="Collect" material="blue" size="lg" fullWidth glow
            onPress={() => setModal(null)} haptic="success" />
        }
      >
        <Well material="paperWell" contentStyle={s.wellPad}>
          <Label localize>Offline Time</Label>
          <Bar3D value={0.42} material="green" height={22} label="05:01:27" style={s.mt8} />
          <Caption localize align="center" style={s.mt8}>
            Production continues for up to 12 hours while offline
          </Caption>
        </Well>

        <View style={s.goldStrip}>
          <Label localize ink="warn">Offline Earnings</Label>
        </View>

        <View style={s.rewardGrid}>
          <Slot3D size={62} rarity="common"    icon={<Emoji size={28}>🛢️</Emoji>} qty="34.7K" />
          <Slot3D size={62} rarity="rare"      icon={<Emoji size={28}>⚡</Emoji>}  qty="131.7K" />
          <Slot3D size={62} rarity="epic"      icon={<Emoji size={28}>🔫</Emoji>}  qty="1.0M" />
          <Slot3D size={62} rarity="legendary" icon={<Emoji size={28}>💵</Emoji>}  qty="811.9K" />
        </View>
      </Modal3D>

      <Modal3D
        visible={modal === 'confirm'}
        onClose={() => setModal(null)}
        title="Prestige?"
        titleIcon={<Emoji>⚠️</Emoji>}
        headerTone="red"
        footer={
          <View style={s.dualBtn}>
            <Btn3D label="Cancel" material="slate" size="lg" style={s.flex1} onPress={() => setModal(null)} />
            <Btn3D label="Reset" material="red" size="lg" style={s.flex1} haptic="heavy"
              onPress={() => setModal(null)} />
          </View>
        }
      >
        <Body localize>
          This resets every property, upgrade and stock holding. You keep your
          prestige tokens and your ×2 permanent multiplier.
        </Body>
        <Well material="paperWell" contentStyle={s.wellPad}>
          <View style={s.rowInner}>
            <Body localize>Multiplier after reset</Body>
            <Value size={15}>×64</Value>
          </View>
        </Well>
      </Modal3D>
    </Screen3D>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 4 },
  subtitle: { marginBottom: 8 },
  themeSwitch: { flexDirection: 'row', gap: 10, marginTop: 4 },
  section: { marginTop: 24 },
  sectionLabel: { marginBottom: 10, marginLeft: 2 },

  col: { gap: 10, alignItems: 'flex-start' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' },
  flex1: { flex: 1 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },

  // HUD
  hudRow: { flexDirection: 'row', gap: 12 },
  avatarWrap: { paddingTop: 2 },
  hudBody: { flex: 1, gap: 8 },
  hudTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameWell: { flex: 1 },
  nameWellInner: { paddingHorizontal: 10, paddingVertical: 5 },
  hudChips: { flexDirection: 'row', gap: 18, paddingLeft: 6 },
  hudBar: { marginTop: 2 },
  hudActions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  stackBtn: { paddingHorizontal: 4 },

  // Objective
  objRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  rewardRow: { flexDirection: 'row', gap: 14, marginTop: 10, marginBottom: 6 },
  dualBtn: { flexDirection: 'row', gap: 10, marginTop: 14 },

  rowInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wellPad: { padding: 12 },
  swatch: { alignItems: 'center', gap: 6, width: 52 },

  goldStrip: {
    alignSelf: 'stretch', alignItems: 'center', paddingVertical: 7,
    borderRadius: 10, backgroundColor: '#F7D98C', borderWidth: 2, borderColor: '#C98A22',
  },
  rewardGrid: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 6 },

  bottomPad: { height: 80 },
});
