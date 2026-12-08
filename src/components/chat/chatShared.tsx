/**
 * Small pieces every chat surface shares: the heraldic shield a player wears in
 * chat (colour from a hash of their code, so the same player always wears the
 * same shield), the alliance/role pill, and the time stamp.
 */
import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Text as SvgText } from 'react-native-svg';
import { Caption } from '../ui3d';

const SHIELD_COLORS = [
  ['#2F6E7A', '#4FA3B0'], ['#5E4592', '#8E72C7'], ['#9C5A2C', '#D08A4E'], ['#3E7446', '#69AE73'],
  ['#8E3747', '#C9637A'], ['#3D5788', '#6C8CC8'], ['#7A6A2A', '#C2A84E'],
] as const;

export function shieldColors(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return SHIELD_COLORS[h % SHIELD_COLORS.length];
}

export const ChatShield = memo(function ChatShield({ name, seed, size = 34 }: { name: string; seed: string; size?: number }) {
  const [dark, light] = shieldColors(seed || name);
  const letter = (name || '?').trim().slice(0, 1).toUpperCase() || '?';
  return <Svg width={size} height={size * 1.12} viewBox="0 0 32 36">
    <Path d="M16 1.5 29 6v10.5c0 8.4-5.6 14.6-13 18-7.4-3.4-13-9.6-13-18V6Z" fill="#1A1410" />
    <Path d="M16 3.4 27.2 7.3v9.2c0 7.3-4.8 12.8-11.2 15.9C9.6 29.3 4.8 23.8 4.8 16.5V7.3Z" fill={dark} />
    <Path d="M16 3.4 27.2 7.3v9.2c0 1.2-.1 2.3-.4 3.4H5.2a14 14 0 0 1-.4-3.4V7.3Z" fill={light} opacity={0.55} />
    <Path d="M16 3.4 27.2 7.3" stroke="#F4E3B5" strokeWidth={0.9} opacity={0.7} />
    <SvgText x={16} y={22.5} fill="#FFF7E2" fontSize={14} fontWeight="900" fontFamily="Nunito_900Black" textAnchor="middle">{letter}</SvgText>
  </Svg>;
});

export const TagPill = memo(function TagPill({ label, tone = 'ally' }: { label: string; tone?: 'ally' | 'role' }) {
  return <View style={[st.pill, tone === 'role' ? st.role : st.ally]}>
    <Caption size={9} color="#FFFFFF" numberOfLines={1} style={st.pillText}>{label}</Caption>
  </View>;
});

export const chatTime = (iso: string) => {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

const st = StyleSheet.create({
  pill: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, maxWidth: 90 },
  ally: { backgroundColor: '#2E7D6B' },
  role: { backgroundColor: '#8A5A1E' },
  pillText: { fontWeight: '800', letterSpacing: 0.4 },
});
