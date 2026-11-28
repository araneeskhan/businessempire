/**
 * Tabs3D — the inner tab bar used inside a screen (Portfolio, HQ, Crime,
 * Legal, Finance all have one).
 *
 * A recessed track with the active segment raised out of it. That inversion is
 * the whole trick: inactive tabs sit *in* the groove, the active one sits *on
 * top*, so selection reads instantly without needing an underline or a colour
 * change to carry the whole message.
 *
 * Set `scrollable` when there are more than ~4 tabs; segments then size to
 * their content instead of splitting the width evenly.
 */

import React,{useCallback,useEffect,useRef,useState} from 'react';
import { View, Pressable, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Surface3D } from './Surface3D';
import { SurfaceProvider, useSurface } from './SurfaceContext';
import { Badge3D } from './Badge3D';
import { Icon3D, type GlyphName } from './Icon3D';
import { T3D } from './T3D';
import { resolveMaterial, type Material, type MaterialName } from '../../theme/skin';
import { useSkinTheme } from '../../theme/skinTheme';
import { haptics } from '../../theme/haptics';
import { translateLabel, useLanguage } from '../../i18n';
import {useReducedMotion} from '../../hooks/useReducedMotion';
import {directionProps} from '../../i18n/layoutDirection';

export interface Tab3DItem {
  key: string;
  label: string;
  /** Red count bubble on the tab. */
  badge?: number;
  /**
   * A small extruded glyph before the label.
   *
   * Reserved for SECTION bars — a row of destinations (Overview · Fleet ·
   * Routes …). Deliberately NOT for filter bars (All · Wins · Losses,
   * ×1 · ×5 · ×25): there the segments are a single set being narrowed, the
   * labels are already one word, and an icon per segment costs an `<Svg>` per
   * tab to say nothing the word did not.
   */
  glyph?: GlyphName;
  /** Escape hatch for a non-glyph node; prefer `glyph`. */
  icon?: React.ReactNode;
}

/** Icon size inside a segment — sits just above the 12px label. */
const GLYPH_SIZE = 15;

export interface Tabs3DProps {
  tabs: Tab3DItem[];
  active: string;
  onChange: (key: string) => void;
  /** Material for the raised active segment. */
  material?: MaterialName | Material;
  trackMaterial?: MaterialName | Material;
  scrollable?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

export function Tabs3D({
  tabs,
  active,
  onChange,
  material = 'blue',
  scrollable = false,
  height = 44,
  style,
  trackMaterial: trackOverride,
}: Tabs3DProps) {
  const theme = useSkinTheme();
  const language=useLanguage(),reduced=useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const canScroll = scrollable || (trackWidth > 0 && tabs.length >= 4 && trackWidth / tabs.length < 64);
  const scroll=useRef<ScrollView>(null),viewport=useRef(0),layouts=useRef<Record<string,{x:number;width:number}>>({});
  // A destination opened from a building or notification must remain visible in its tab strip.
  const reveal=useCallback(()=>{const box=layouts.current[active];if(canScroll&&box&&viewport.current>0)scroll.current?.scrollTo({x:Math.max(0,box.x-(viewport.current-box.width)/2),animated:!reduced});},[active,canScroll,reduced]);
  useEffect(()=>{reveal();},[reveal]);
  const ambient = useSurface();
  const track = resolveMaterial(trackOverride ?? (ambient.tone === 'light' ? 'paperWell' : theme.well));
  const trackHeight = Math.max(48, height);

  const segments = tabs.map(tab => (
    <Segment
      key={tab.key}
      tab={tab}
      active={tab.key === active}
      material={material}
      trackMaterial={track}
      height={trackHeight - 4}
      grow={!canScroll}
      onLayout={box=>{layouts.current[tab.key]=box;if(tab.key===active)reveal();}}
      onPress={() => {
        if (tab.key === active) return;
        haptics.tap();
        onChange(tab.key);
      }}
    />
  ));

  return (
    <View accessibilityRole="tablist" onLayout={event => setTrackWidth(Math.round(event.nativeEvent.layout.width))} style={[s.track, { minHeight: trackHeight, backgroundColor: track.face[0], borderColor: track.stroke },style]}>
      {canScroll ? (
        <ScrollView
          {...directionProps('ltr')}
          ref={scroll}
          horizontal
          onLayout={event=>{viewport.current=event.nativeEvent.layout.width;reveal();}}
          onContentSizeChange={reveal}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[s.scrollContent,language.rtl&&{flexDirection:'row-reverse'}]}
        >
          {segments}
        </ScrollView>
      ) : (
        segments
      )}
    </View>
  );
}

function Segment({
  tab, active, material, trackMaterial, height, grow, onPress,onLayout,
}: {
  tab: Tab3DItem;
  active: boolean;
  material: MaterialName | Material;
  trackMaterial: Material;
  height: number;
  grow: boolean;
  onPress: () => void;
  onLayout:(box:{x:number;width:number})=>void;
}) {
  const language=useLanguage();
  const content = (
    <View style={[s.segContent, (tab.glyph || tab.icon) ? s.segContentIcon : null, { minHeight: height - 4 },language.rtl&&{flexDirection:'row-reverse'}]}>
      {tab.icon}
      {tab.glyph && (
        // The same two materials the outer tab bar uses, for the same reason:
        // colour IS the selection. `slate` is the one neutral every idle
        // segment shares; `paper` is light, so the active glyph reads against
        // whatever saturated accent the raised segment is wearing — and both
        // carry a dark keyline, so neither vanishes in light mode either.
        <Icon3D
          name={tab.glyph}
          size={GLYPH_SIZE}
          material={active ? 'paper' : 'slate'}
          flat
        />
      )}
      <T3D
        localize
        variant="buttonSm"
        size={12}
        ink={active ? 'primary' : 'soft'}
        stroke={active ? undefined : 0}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={s.label}
      >
        {tab.label}
      </T3D>
      {!!tab.badge && tab.badge > 0 && <Badge3D value={tab.badge} max={9} size={16} />}
    </View>
  );

  return (
    <Pressable
      onPress={onPress}
      onLayout={event=>onLayout(event.nativeEvent.layout)}
      style={({ pressed }) => [grow ? s.segGrow : s.segAuto, { minHeight:height }, pressed && !active && s.pressed]}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={translateLabel(tab.label)}
    >
      {active ? (
        <Surface3D
          material={material}
          radius={11}
          depth={1}
          stroke={1}
          grow={false}
          contentStyle={s.segInner}
        >
          {content}
        </Surface3D>
      ) : (
        // Inactive segments stay flat in the groove and ink against the track.
        <SurfaceProvider material={trackMaterial}>{content}</SurfaceProvider>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    paddingVertical: 3,
    paddingHorizontal: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    gap: 4,
  },
  scrollContent: { flexDirection: 'row', alignItems: 'center', gap: 4,flexGrow:1 },
  segGrow: { flex: 1, minWidth: 0, justifyContent: 'center' },
  segAuto: { alignSelf: 'stretch', justifyContent: 'center', flexGrow: 1, minWidth: 60 },
  pressed: { opacity: 0.7 },
  label: { flexShrink: 1,textAlign:'center' },
  segInner: { alignItems: 'center', justifyContent: 'center' },
  segContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  // An icon adds ~20px to a segment. In a non-scrollable bar the width is
  // split evenly and the label has nowhere to go, so buy the space back out
  // of the padding rather than letting the label ellipsize.
  segContentIcon: { gap: 5, paddingHorizontal: 9 },
});

export default Tabs3D;
