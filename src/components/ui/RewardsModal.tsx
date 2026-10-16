import React from 'react';
import { View, Text, StyleSheet, Pressable, Image, ImageSourcePropType } from 'react-native';
import { GameModal as Modal } from "../GameModal";
import { LinearGradient } from 'expo-linear-gradient';
import { Typography } from '../../theme/Typography';
import { GameButton } from './GameButton';
import { ToastPortal } from './Toast';
import { bg, radius, space } from '../../theme/tokens';
import { LocalizedText as GameLocalizedText } from "../../i18n/LocalizedText";
import { LocalizedText as GameLocalizedText2, LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";



export interface RewardItem {
  id: string;
  icon: ImageSourcePropType | null;
  quantity: number | string;
}

export interface RewardsModalProps {
  visible: boolean;
  rewards: RewardItem[];
  onClaim: () => void;
}

export function RewardsModal({ visible, rewards, onClaim }: RewardsModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      {/* See the native-window rule in ./Toast.tsx. */}
      <ToastPortal />
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClaim} />
        
        <View style={styles.modalContent}>
          {/* Header Banner */}
          <LinearGradient
            colors={['#06B6D4', '#0284C7']} // Cyan/blue gradient
            style={styles.headerBanner}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            <GameLocalizedText localize style={Typography.gameTitle}>REWARDS</GameLocalizedText>
          </LinearGradient>

          {/* Grid of Rewards */}
          <View style={styles.grid}>
            {rewards.map((r, idx) => (
              <View key={r.id || idx} style={styles.rewardCard}>
                {r.icon ? (
                  <Image source={r.icon} style={styles.icon} />
                ) : (
                  <View style={styles.iconPlaceholder} />
                )}
                <GameLocalizedText2 localize style={styles.quantityText}><GameLocalizedMessage message={"x{{v1}}"} values={{v1: (r.quantity)}} /></GameLocalizedText2>
              </View>
            ))}
          </View>

          {/* Claim Button */}
          <GameButton
            label="CLAIM"
            color="green"
            onPress={onClaim}
            style={styles.claimButton}
          />
        </View>

        <GameLocalizedText localize style={styles.tapToExit}>Tap anywhere to exit</GameLocalizedText>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: space.lg,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: bg.base,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#3B82F6', // Blue accent border for the whole modal
  },
  headerBanner: {
    width: '100%',
    paddingVertical: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 4,
    borderBottomColor: '#0369A1',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.md,
    padding: space.lg,
  },
  rewardCard: {
    width: 100,
    height: 110,
    backgroundColor: '#1E293B',
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#334155',
    padding: space.sm,
  },
  icon: {
    width: 60,
    height: 60,
    resizeMode: 'contain',
    marginBottom: space.xs,
  },
  iconPlaceholder: {
    width: 60,
    height: 60,
    backgroundColor: '#334155',
    borderRadius: radius.sm,
    marginBottom: space.xs,
  },
  quantityText: {
    ...Typography.gameTitle,
    fontSize: 18,
    textShadowRadius: 2,
  },
  claimButton: {
    marginBottom: space.xl,
  },
  tapToExit: {
    ...Typography.cardLabel,
    color: '#FFFFFF',
    marginTop: space.lg,
    opacity: 0.7,
  },
});
