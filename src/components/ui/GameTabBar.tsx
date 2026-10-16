import React from 'react';
import { ScrollView, View, Text, StyleSheet, Pressable } from 'react-native';
import { IconBadge } from './IconBadge';
import { Typography } from '../../theme/Typography';
import { bg, radius, space, text } from '../../theme/tokens';
import { LocalizedText as GameLocalizedText } from "../../i18n/LocalizedText";


export interface TabItem {
  id: string;
  label: string;
  badgeCount?: number;
}

export interface GameTabBarProps {
  tabs: TabItem[];
  activeTabId: string;
  onTabChange: (id: string) => void;
}

export function GameTabBar({ tabs, activeTabId, onTabChange }: GameTabBarProps) {
  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <Pressable
              key={tab.id}
              onPress={() => onTabChange(tab.id)}
              style={[styles.tab, isActive && styles.activeTab]}
            >
              <GameLocalizedText localize style={[styles.label, isActive && styles.activeLabel]}>
                {tab.label}
              </GameLocalizedText>
              <IconBadge count={tab.badgeCount} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#1E293B', // Dark navy blue container
    borderRadius: radius.pill,
    padding: 4,
    marginVertical: space.md,
  },
  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tab: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTab: {
    backgroundColor: '#FFFFFF',
  },
  label: {
    ...Typography.cardLabel,
    color: '#94A3B8', // muted white text
  },
  activeLabel: {
    color: text.primary, // bold dark text
    fontFamily: Typography.gameTitle.fontFamily, // make it extra bold when active
  },
});
