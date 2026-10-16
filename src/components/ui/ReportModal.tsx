/**
 * ReportModal — scrollable event modal with itemised line-item list + total row.
 *
 * This is the SINGLE "Welcome back" component.
 * Both empire offline earnings and crew offline crime reports must eventually
 * render through this one modal — two sections, not two separate modals.
 *
 * ⚠️  MIGRATION NOTE: src/components/OfflineEarningsModal.tsx and the crime
 *     offline report modal in CrimeScreen.tsx currently show two separate modals
 *     when the player returns after being offline. Consolidate them here:
 *       sections={[
 *         { title: 'Empire Income',  items: [...properties...], total: empireTotal },
 *         { title: 'Crew Activity',  items: [...crimes...],     total: crimeTotal  },
 *       ]}
 *
 * Anatomy:
 *   icon · title · sections [ sectionTitle · label/value rows · section total ] · grand total · CTA
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Pressable, ScrollView } from 'react-native';
import { GameModal as Modal } from "../GameModal";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  bg, border, text, typography, radius, space, semantic, gold,
} from '../../theme/tokens';
import { duration, spring } from '../../theme/motion';
import { haptics } from '../../theme/haptics';
import { AmountText } from './AmountText';
import { GameButton } from './GameButton';
import { ToastPortal } from './Toast';
import { LocalizedText as GameLocalizedText } from "../../i18n/LocalizedText";
import { LocalizedText as GameLocalizedText2 } from "../../i18n/LocalizedText";



const BACKDROP_OPACITY = 0.72;

export interface ReportLineItem {
  label: string;
  value: number;
  suffix?: string;
  isDeduction?: boolean;
}

export interface ReportSection {
  title: string;
  icon?: string;
  items: ReportLineItem[];
  total?: number;
}

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: string;
  sections: ReportSection[];
  grandTotal?: number;
  action: { label: string; onPress: () => void };
}

export function ReportModal({
  visible, onClose, title, subtitle, icon, sections, grandTotal, action,
}: ReportModalProps) {
  const insets  = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(600)).current;
  const backdrop   = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      haptics.success();
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0, useNativeDriver: true,
          damping: spring.gentle.damping, stiffness: spring.gentle.stiffness,
        }),
        Animated.timing(backdrop, {
          toValue: BACKDROP_OPACITY, duration: duration.base, useNativeDriver: true,
        }),
      ]).start();
    } else {
      translateY.setValue(600);
      backdrop.setValue(0);
    }
  }, [visible]);

  function handleClose() {
    Animated.parallel([
      Animated.timing(translateY, { toValue: 600, duration: duration.base, useNativeDriver: true }),
      Animated.timing(backdrop,   { toValue: 0,   duration: duration.base, useNativeDriver: true }),
    ]).start(onClose);
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <Animated.View style={[StyleSheet.absoluteFillObject, s.backdrop, { opacity: backdrop }]} />

      <Animated.View
        style={[s.sheet, { transform: [{ translateY }], paddingBottom: Math.max(insets.bottom, space.base) }]}
      >
        {/* Handle */}
        <View style={s.handleArea}>
          <View style={s.handle} />
        </View>

        {/* Header */}
        <View style={s.header}>
          {!!icon && (
            <View style={s.iconWell}>
              <Text style={s.headerIcon}>{icon}</Text>
            </View>
          )}
          <GameLocalizedText localize style={s.headerTitle}>{title}</GameLocalizedText>
          {!!subtitle && <GameLocalizedText localize style={s.headerSub}>{subtitle}</GameLocalizedText>}
        </View>

        <View style={s.divider} />

        {/* Sections */}
        <ScrollView
          contentContainerStyle={s.body}
          showsVerticalScrollIndicator={false}
        >
          {sections.map((sec, si) => (
            <View key={si} style={s.section}>
              <View style={s.sectionHeader}>
                {!!sec.icon && <Text style={s.sectionIcon}>{sec.icon}</Text>}
                <GameLocalizedText localize style={s.sectionTitle}>{sec.title}</GameLocalizedText>
              </View>

              <View style={s.insetList}>
                {sec.items.map((item, ii) => (
                  <View key={ii} style={[s.row, ii > 0 && s.rowBorder]}>
                    <GameLocalizedText2 localize style={[
                      s.rowLabel,
                      item.isDeduction && { color: semantic.negative },
                    ]}>
                      {item.label}
                    </GameLocalizedText2>
                    <View style={s.rowRight}>
                      <AmountText
                        value={item.isDeduction ? -Math.abs(item.value) : item.value}
                        size="caption"
                        mode={item.isDeduction ? 'semantic' : 'gold'}
                      />
                      {!!item.suffix && (
                        <GameLocalizedText2 localize style={s.rowSuffix}>{item.suffix}</GameLocalizedText2>
                      )}
                    </View>
                  </View>
                ))}

                {sec.total !== undefined && (
                  <View style={[s.row, s.sectionTotalRow]}>
                    <GameLocalizedText localize style={s.sectionTotalLabel}>Subtotal</GameLocalizedText>
                    <AmountText value={sec.total} size="emphasized" mode="gold" />
                  </View>
                )}
              </View>
            </View>
          ))}

          {/* Grand total */}
          {grandTotal !== undefined && (
            <View style={s.grandTotalRow}>
              <GameLocalizedText localize style={s.grandTotalLabel}>TOTAL EARNED</GameLocalizedText>
              <AmountText value={grandTotal} size="title" mode="gold" />
            </View>
          )}
        </ScrollView>

        <View style={s.divider} />

        {/* CTA */}
        <View style={s.footer}>
          <GameButton
            label={action.label}
            color="blue"
            fullWidth
            onPress={() => { action.onPress(); handleClose(); }}
          />
        </View>
      </Animated.View>

      {/* Toasts render in THIS native window while the report is up. */}
      <ToastPortal />
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    backgroundColor: '#000',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFF5E4',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1.5,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: '#1E293B',
    maxHeight: '85%',
  },
  handleArea: {
    alignItems: 'center',
    paddingTop: space.sm,
    paddingBottom: space.xs,
  },
  handle: {
    width: 48,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D4C5B0',
    borderBottomWidth: 1,
    borderBottomColor: '#BCAFA0',
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: space.base,
    paddingVertical: space.sm,
    gap: space.xs,
  },
  iconWell: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#1E293B',
    borderBottomWidth: 4,
    borderBottomColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  headerIcon: {
    fontSize: 32,
  },
  headerTitle: {
    fontFamily: 'Nunito_900Black',
    fontSize: 22,
    color: '#1E293B',
    textAlign: 'center',
  },
  headerSub: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
  },
  divider: {
    height: 3,
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  body: {
    padding: space.base,
    gap: space.lg,
  },
  section: {
    gap: space.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
  },
  sectionIcon: {
    fontSize: 16,
  },
  sectionTitle: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: '#94A3B8',
  },
  insetList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#1E293B',
    borderBottomWidth: 4,
    borderBottomColor: '#1E293B',
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  rowLabel: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 14,
    color: '#475569',
    flex: 1,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  rowSuffix: {
    fontFamily: 'Nunito_500Medium',
    fontSize: 12,
    color: '#94A3B8',
  },
  sectionTotalRow: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  sectionTotalLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 14,
    color: '#1E293B',
    flex: 1,
  },
  grandTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: space.md,
    borderWidth: 1.5,
    borderColor: '#1E293B',
    borderBottomWidth: 4,
    borderBottomColor: '#1E293B',
    marginTop: space.sm,
  },
  grandTotalLabel: {
    fontFamily: 'Nunito_900Black',
    fontSize: 12,
    textTransform: 'uppercase',
    color: '#1E293B',
  },
  footer: {
    padding: space.base,
  },
});
