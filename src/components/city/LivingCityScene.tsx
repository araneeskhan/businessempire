import React, { memo, useEffect, useMemo, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useIsFocused } from '@react-navigation/native';
import { Building, paletteFor } from './buildings';
import { planLivingCity, DISTRICT_ANCHORS } from './livingCityLayout';
import { CITY_STYLES, cityDistrictName, type CityLife, type CityPlanId } from '../../data/cityLife';
import type { DistrictId } from '../../data/livingDistricts';
import { PROPERTY_CATALOG, type OwnedProperty } from '../../data/properties';
import { useSkinThemeName } from '../../theme/skinTheme';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const W = 380, H = 255;
const DISTRICT_SHORT: Record<DistrictId, string> = { civic_quarter: 'CIVIC', financial_hub: 'FINANCIAL', leisure_coast: 'COAST', innovation_belt: 'INNOVATION' };
function PlanLandmark({ plan, x, y }: { plan: CityPlanId; x: number; y: number }) {
  return <G transform={`translate(${x},${y})`}>
    {plan === 'community' ? <><Rect x={-8} y={-5} width={3} height={13} fill="#648168" /><Path d="M-16-3L-7-24L3-3ZM-2 7H15V10H-2Z" fill="#3C9368" /></>
      : plan === 'logistics' ? <><Path d="M-14-6L0-15L15-7V9H-14Z" fill="#499A91" /><Path d="M-14-6L0-19L15-7Z" fill="#79C6B6" /><Rect x={-8} y={0} width={5} height={7} fill="#E2CF8B" /><Rect x={1} y={-1} width={8} height={8} fill="#EDDDAA" /></>
      : plan === 'innovation' ? <><Rect x={-11} y={-11} width={22} height={20} fill="#86B9CF" /><Path d="M-14-11L0-21L14-11Z" fill="#3C7C9D" /><Line x1={0} y1={-21} x2={0} y2={-29} stroke="#B8DFE7" strokeWidth={2} /><Path d="M-6-18L0-25L6-18" fill="none" stroke="#CEE3EA" strokeWidth={2} /></>
      : plan === 'culture' ? <><Rect x={-13} y={0} width={26} height={9} fill="#C174A1" /><Path d="M-16-4L0-19L16-4Z" fill="#D499B8" /><Line x1={-11} y1={-4} x2={-11} y2={1} stroke="#985F85" /><Line x1={11} y1={-4} x2={11} y2={1} stroke="#985F85" /></>
      : <><Rect x={-13} y={-10} width={26} height={18} fill="#596475" /><Path d="M-16-10L0-20L16-10Z" fill="#984D63" /><Rect x={-7} y={-3} width={14} height={11} fill="#344653" /><Line x1={0} y1={-3} x2={0} y2={8} stroke="#D47A85" /></>}
  </G>;
}
function Traffic({ active }: { active: boolean }) {
  const progress = useSharedValue(0), focused = useIsFocused(), reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => { const listener = AppState.addEventListener('change', state => setForeground(state === 'active')); return () => listener.remove(); }, []);
  useEffect(() => {
    if (active && focused && foreground && !reduced) progress.value = withRepeat(withTiming(1, { duration: 8500, easing: Easing.linear }), -1, false);
    else { cancelAnimation(progress); progress.value = 0; }
    return () => cancelAnimation(progress);
  }, [active, focused, foreground, reduced, progress]);
  const style = useAnimatedStyle(() => ({ opacity: active ? 1 : 0,
    transform: [{ translateX: 6 + progress.value * Math.max(0, width - 24) }, { translateY: -progress.value * width * 0.075 }] }));
  return <View pointerEvents="none" onLayout={event => setWidth(event.nativeEvent.layout.width)} style={s.trafficTrack}><Animated.View style={[s.vehicle, style]}>
    <View style={s.cargo} /><View style={s.cab} /><View style={s.wheelLeft} /><View style={s.wheelRight} />
  </Animated.View></View>;
}
export const LivingCityScene = memo(function LivingCityScene({ owned, life, selected, onSelect, freightActive, rivalDistrict, compact = false }: {
  owned: Record<string, OwnedProperty>; life: CityLife; selected: DistrictId; onSelect?: (id: DistrictId) => void; freightActive: boolean; rivalDistrict?: DistrictId | null; compact?: boolean;
}) {
  const dark = useSkinThemeName() === 'dark', layout = useMemo(() => planLivingCity(owned), [owned]);
  return <View style={[s.scene, { backgroundColor: dark ? '#263F43' : '#C9E9E9', aspectRatio: W / H }, compact && s.compact]}>
    <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} {...(Platform.OS === 'web' ? { 'aria-label': 'Living city districts' } : { accessibilityLabel: 'Living city districts' })}>
      <Path d="M0 234Q90 211 154 238T380 219V255H0Z" fill={dark ? '#235E70' : '#61B5CA'} />
      <Path d="M4 244Q83 226 150 249M258 244L363 234" stroke={dark ? '#57A6B5' : '#B1EBEF'} strokeWidth={2} fill="none" />
      <Path d="M15 134L359 107M190 36L187 225" stroke={dark ? '#46535A' : '#85979D'} strokeWidth={17} />
      <Path d="M15 134L359 107M190 36L187 225" stroke="#E2DCB7" strokeWidth={1.2} strokeDasharray="5 7" />
      {layout.map(zone => {
        const anchor = DISTRICT_ANCHORS[zone.district], identity = life.districts[zone.district], style = CITY_STYLES.find(v => v.id === identity?.style) ?? CITY_STYLES[0];
        const highlighted = zone.district === selected;
        return <G key={zone.district}>
          <Polygon points={`${anchor.x - 83},${anchor.y - 59} ${anchor.x + 73},${anchor.y - 68} ${anchor.x + 79},${anchor.y + 8} ${anchor.x - 80},${anchor.y + 21}`}
            fill={dark ? '#455B50' : '#B8D6AA'} stroke={highlighted ? '#F3C751' : dark ? '#64756B' : '#E9F0DA'} strokeWidth={highlighted ? 3 : 1} />
          <Path d={`M${anchor.x - 77} ${anchor.y + 12}L${anchor.x + 67} ${anchor.y + 2}`} stroke={style.color} strokeWidth={5} />
          {zone.lots.map(lot => <Building key={lot.key} lot={lot} pal={paletteFor(identity ? style.color : PROPERTY_CATALOG.find(p => p.id === lot.propId)?.color ?? style.color, dark ? 0.6 : 0.08)} night={dark ? 0.65 : 0.08} />)}
          {!zone.lots.length && <G><Rect x={anchor.x - 29} y={anchor.y - 38} width={54} height={22} rx={2} fill={dark ? '#5B6C62' : '#DCF0D1'} stroke={style.color} strokeDasharray="4 3" /><Line x1={anchor.x - 20} y1={anchor.y - 27} x2={anchor.x + 17} y2={anchor.y - 27} stroke={style.color} /></G>}
          {identity?.plan && <PlanLandmark plan={identity.plan} x={anchor.x + 61} y={anchor.y - 20} />}
          {(identity?.planning || identity?.recovery) && <G><Path d={`M${anchor.x + 53} ${anchor.y - 5}V${anchor.y - 63}H${anchor.x + 29}`} stroke="#EABD5C" strokeWidth={3} /><Line x1={anchor.x + 31} y1={anchor.y - 61} x2={anchor.x + 31} y2={anchor.y - 43} stroke="#4D6470" /></G>}
          {rivalDistrict === zone.district && <G><Line x1={anchor.x - 72} y1={anchor.y - 27} x2={anchor.x - 72} y2={anchor.y - 53} stroke="#7A4650" strokeWidth={2} /><Path d={`M${anchor.x - 72} ${anchor.y - 53}H${anchor.x - 55}L${anchor.x - 60} ${anchor.y - 44}H${anchor.x - 72}Z`} fill="#D56B75" /></G>}
          {life.legacy.some(l => l.district === zone.district) && <G><Rect x={anchor.x + 48} y={anchor.y - 20} width={12} height={18} fill="#E8D8A4" /><Polygon points={`${anchor.x + 45},${anchor.y - 20} ${anchor.x + 54},${anchor.y - 29} ${anchor.x + 63},${anchor.y - 20}`} fill="#C88388" /></G>}
          <Rect x={anchor.x - 67} y={anchor.y + 3} width={79} height={13} rx={2} fill={dark ? '#324D40' : '#EAF5E3'} />
          <SvgText x={anchor.x - 62} y={anchor.y + 12} fontSize={8} fill={dark ? '#F4F6DF' : '#304B3D'} fontWeight="700">{DISTRICT_SHORT[zone.district]}</SvgText>
          <Circle cx={anchor.x + 61} cy={anchor.y - 57} r={8} fill={zone.count ? identity?.plan ? CITY_STYLES.find(st => st.id === identity.style)?.color : '#429A6A' : '#85949B'} />
          <SvgText x={anchor.x + 61} y={anchor.y - 54} textAnchor="middle" fontSize={8} fontWeight="700" fill="#FFFFFF">{identity?.level || (zone.count ? 1 : 0)}</SvgText>
        </G>;
      })}
      <Rect x={19} y={17} width={83} height={15} rx={2} fill={dark ? '#365B56' : '#EFF8ED'} />
      <SvgText x={25} y={27} fontSize={8} fill={dark ? '#D2EBDF' : '#406854'} fontWeight="700">{freightActive ? 'FREIGHT CONNECTED' : 'LOCAL NETWORK'}</SvgText>
      <SvgText x={274} y={26} fontSize={8} fill={dark ? '#D2EBDF' : '#406854'} fontWeight="700">{Object.values(life.districts).filter(d => d?.plan).length} MASTERPLANS</SvgText>
    </Svg>
    {onSelect && layout.map(zone => { const anchor = DISTRICT_ANCHORS[zone.district];
      return <Pressable key={zone.district} accessibilityRole="button" accessibilityLabel={`Select ${cityDistrictName(life, zone.district)}`}
        accessibilityState={{ selected: selected === zone.district }} onPress={() => onSelect(zone.district)}
        style={{ position: 'absolute', left: `${(anchor.x - 83) / W * 100}%`, top: `${(anchor.y - 68) / H * 100}%`, width: `${162 / W * 100}%`, height: `${89 / H * 100}%` }} />;
    })}
    <Traffic active={freightActive} />
  </View>;
});
export function CityContactArt({ id, color }: { id: string; color: string }) {
  return <Svg width={68} height={72} viewBox="0 0 68 72"
    {...(Platform.OS === 'web' ? { 'aria-hidden': true } : { accessible: false })}>
    <Path d="M6 72V55Q7 44 26 42H44Q61 45 62 57V72Z" fill={color} />
    <Path d="M28 35V46L34 51L41 45V35Z" fill="#CC9A7B" />
    <Path d="M17 18Q17 5 35 5Q52 6 52 22V29Q51 42 35 44Q18 41 17 28Z" fill="#E4B18F" />
    <Path d={id === 'ivo' ? 'M15 19V15Q18 3 34 3Q52 4 55 18Z' : id === 'mara' ? 'M15 31V18Q16 2 34 2Q55 1 55 23L48 15Q36 20 22 13L22 33Z' : 'M16 22L15 12L23 10L27 3L36 6L46 3L54 13L51 26L45 15L28 16L21 25Z'} fill={id === 'ivo' ? '#EDD074' : '#425058'} />
    {id === 'ivo' && <Rect x={13} y={17} width={44} height={5} rx={2} fill="#E9B856" />}
    <Circle cx={27} cy={27} r={1.8} fill="#39454B" /><Circle cx={43} cy={27} r={1.8} fill="#39454B" />
    {id === 'jules' && <G><Rect x={22} y={23} width={10} height={8} rx={2} fill="none" stroke="#425058" /><Rect x={38} y={23} width={10} height={8} rx={2} fill="none" stroke="#425058" /><Line x1={32} y1={26} x2={38} y2={26} stroke="#425058" /></G>}
    <Path d="M29 36Q35 40 41 35" stroke="#9C6A5E" strokeWidth={1.4} fill="none" />
    <Path d="M22 48L33 57L46 47M34 57V72" fill="none" stroke="#EAF2E9" strokeWidth={2} />
  </Svg>;
}
const s = StyleSheet.create({ scene: { width: '100%', maxWidth: 560, alignSelf: 'center', overflow: 'hidden', borderRadius: 6 }, compact: { maxHeight: 230 },
  trafficTrack: { position: 'absolute', left: '4%', top: '49%', width: '88%', height: 16 },
  vehicle: { position: 'absolute', width: 17, height: 10 }, cargo: { position: 'absolute', width: 11, height: 7, backgroundColor: '#F6DB8A', borderWidth: 1, borderColor: '#746949', borderRadius: 1 },
  cab: { position: 'absolute', left: 11, top: 2, width: 5, height: 5, backgroundColor: '#F7F5E9', borderWidth: 1, borderColor: '#657680' },
  wheelLeft: { position: 'absolute', left: 2, top: 6, width: 3, height: 3, borderRadius: 2, backgroundColor: '#33444B' },
  wheelRight: { position: 'absolute', left: 12, top: 6, width: 3, height: 3, borderRadius: 2, backgroundColor: '#33444B' } });
