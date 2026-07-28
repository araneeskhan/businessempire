/**
 * EmptyState / LoadingState / ErrorState — consistent placeholder screens.
 *
 * Usage:
 *   <EmptyState icon="📋" title="No contracts" sub="Accept one below" />
 *   <EmptyState type="loading" title="Loading..." />
 *   <EmptyState type="error" title="Could not load" sub="Check connection" onRetry={refetch} />
 */
import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet, ViewStyle } from 'react-native';
import { text, type, space, brand, semantic } from '../../theme/tokens';
import { Icons, IconName } from '../../theme/icons';
import { Btn } from './Btn';

type EmptyType = 'empty' | 'loading' | 'error';

interface EmptyStateProps {
  type?: EmptyType;
  icon?: IconName;
  title: string;
  sub?: string;
  onRetry?: () => void;
  style?: ViewStyle;
}

export function EmptyState({ type: kind = 'empty', icon, title, sub, onRetry, style }: EmptyStateProps) {
  const iconKey: IconName = icon ?? (kind === 'error' ? 'warning' : 'target');
  const IconComp = Icons[iconKey];
  return (
    <View style={[styles.container, style]}>
      {kind === 'loading' ? (
        <ActivityIndicator size="large" color={brand[500]} />
      ) : (
        <IconComp size={36} color={kind === 'error' ? semantic.danger : text.muted} />
      )}
      <Text style={styles.title}>{title}</Text>
      {sub && <Text style={styles.sub}>{sub}</Text>}
      {onRetry && (
        <Btn variant="secondary" label="Try Again" onPress={onRetry} style={{ marginTop: space[3] }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space[12],
    gap: space[2],
  },
  icon: { fontSize: 36, marginBottom: space[1] },
  title: { fontSize: type.body, fontWeight: type.w600, color: text.secondary, textAlign: 'center' },
  sub: { fontSize: type.caption, fontWeight: type.w500, color: text.tertiary, textAlign: 'center', maxWidth: 240 },
});
