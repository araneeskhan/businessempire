import React from 'react';
import { View, Text, StyleSheet, Image, ImageSourcePropType } from 'react-native';
import { Shadow } from 'react-native-shadow-2';
import { bg, radius, space, text } from '../../theme/tokens';
import { Typography } from '../../theme/Typography';

export interface ReportCardProps {
  avatarSource?: ImageSourcePropType;
  title: string;
  subtitle: string;
  timestamp: string;
}

export function ReportCard({ avatarSource, title, subtitle, timestamp }: ReportCardProps) {
  return (
    <Shadow distance={3} startColor={'rgba(0,0,0,0.1)'} offset={[0, 2]} style={styles.shadowWrapper}>
      <View style={styles.card}>
        <View style={styles.avatarContainer}>
          {avatarSource ? (
            <Image source={avatarSource} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder} />
          )}
        </View>
        <View style={styles.content}>
          <Text style={Typography.sectionHeader} numberOfLines={1}>{title}</Text>
          <Text style={Typography.cardLabel} numberOfLines={2}>{subtitle}</Text>
          <Text style={styles.timestamp}>{timestamp}</Text>
        </View>
      </View>
    </Shadow>
  );
}

const styles = StyleSheet.create({
  shadowWrapper: {
    alignSelf: 'stretch',
    marginBottom: space.md,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: bg.cardCream,
    borderRadius: radius.md,
    padding: space.md,
    alignItems: 'center',
  },
  avatarContainer: {
    marginRight: space.md,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: radius.sm,
    backgroundColor: '#E2E8F0', // fallback bg
  },
  avatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: radius.sm,
    backgroundColor: '#CBD5E1',
  },
  content: {
    flex: 1,
    gap: 2,
  },
  timestamp: {
    ...Typography.cardLabel,
    fontSize: 10,
    color: text.tertiary,
    marginTop: 4,
  },
});
