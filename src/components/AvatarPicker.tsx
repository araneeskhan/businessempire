/**
 * The character-identity chooser — ONE implementation, two surfaces.
 *
 * It lives here rather than inside ProfileModal because onboarding now asks the
 * same question the profile does, and a second copy is how the two drift: the
 * catalogue grows a seventh archetype, one grid gets it, the other doesn't.
 * ProfileModal imports it; nothing else may re-implement it.
 *
 * ⚠️ THE UNPICKED SLOTS MUST NOT BE `dim`.
 *
 * `skin.ts` defines `dim` as "locked / unaffordable", so painting five of six
 * free identities with it reads as five things you have not earned — the same
 * misuse the action-button rule and the hero roster both document. Unpicked is
 * `slate`: plainly pressable, plainly not current. Selection is carried by
 * saturation (the emblem takes its own material) plus the ACTIVE pill, never by
 * making the alternatives look disabled.
 *
 * `title` and `flavor` were authored with the catalogue and rendered nowhere for
 * a long time; the dossier below the grid is where they pay off, and it costs no
 * cell width to show them for the current pick only.
 */
import React from 'react';
import { View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';

import { AVATAR_DEFS, getAvatar } from '../data/avatars';
import { haptics } from '../theme/haptics';
import { useSkinTheme } from '../theme/skinTheme';
import { t, translateLabel, useLanguage } from '../i18n';
import {
  Surface3D, SurfaceProvider, Icon3D, AvatarEmblem, T3D, ValueSm, Caption, Label, resolveMaterial,
} from './ui3d';

/**
 * Flavour only — these grant NOTHING.
 *
 * ⚠️ Keep it that way. An identity chosen once, for free, at the start of a run
 * is the worst possible place to hang a mechanical bonus: it is an irreversible
 * decision made with no information, which turns a character choice into a
 * min-max lookup before the player has seen a single screen of the game.
 */
const IDENTITY_PERKS: Record<string, string> = {
  don:       'Respect & Syndicate Authority',
  wolf:      'Street Agility & Rapid Execution',
  mogul:     'Dealmaker Instinct & Capital Leverage',
  phantom:   'Ghost Protocol & Shadow Infiltration',
  fixer:     'Underworld Contacts & Clean Operations',
  commander: 'Tactical Command & Iron Discipline',
};

export interface AvatarPickerProps {
  selected: string;
  onSelect: (id: string) => void;
  /** Hidden on surfaces that already carry a heading of their own. */
  showHeader?: boolean;
}

export default function AvatarPicker({ selected, onSelect, showHeader = true }: AvatarPickerProps) {
  useLanguage();
  const theme = useSkinTheme();
  const narrow=useWindowDimensions().width<380;
  const neutral = resolveMaterial(theme.panel);
  const current     = getAvatar(selected);
  const currentPerk = IDENTITY_PERKS[current.id] ?? 'High Society Influence';

  return (
    <View style={s.pickerWrap}>
      {showHeader && (
        <View style={s.pickerHeaderRow}>
          <View style={s.pickerHeaderLeft}>
            <Icon3D name="user" size={13} material="gold" flat />
            <Label localize size={11}>Choose Character Identity</Label>
          </View>
          <View style={s.pickerCountPill}>
            <Caption size={10} ink="primary">{t('{{count}} Archetypes', { count: AVATAR_DEFS.length })}</Caption>
          </View>
        </View>
      )}

      {/* 3x2 Symmetrical Grid */}
      <View style={s.pickerGrid}>
        {AVATAR_DEFS.map(av => {
          const active = selected === av.id;
          const avMat  = resolveMaterial(av.material);
          return (
            <Pressable
              key={av.id}
              onPress={() => {
                haptics.tap();
                onSelect(av.id);
              }}
              style={[
                s.pickerCard,
                narrow&&{width:'48%'},
                active
                  ? [s.pickerCardActive, { borderColor: avMat.rim, backgroundColor: avMat.face[1], borderBottomColor: avMat.stroke }]
                  : [s.pickerCardInactive, { borderColor: neutral.stroke, backgroundColor: neutral.face[1], borderBottomColor: neutral.stroke }]
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${translateLabel(av.label)} — ${translateLabel(av.title)}`}
              accessibilityState={{ selected: active }}
            >
              <SurfaceProvider material={active ? avMat : neutral}>
              {/* Active Badge indicator */}
              {active && (
                <View style={[s.pickerActivePill, { backgroundColor: avMat.face[0], borderColor: avMat.stroke }]}>
                  <T3D localize variant="label" size={7} stroke={0}>ACTIVE</T3D>
                </View>
              )}

              {/* Medallion Portrait */}
              <View style={s.pickerSlot}>
                <AvatarEmblem avatar={av.id} size={50} material={active ? av.material : 'slate'} />
              </View>

              {/* Archetype Label & Role */}
              <View style={s.pickerTextCol}>
                <ValueSm localize size={12} align="center" ink={active ? 'primary' : 'muted'} numberOfLines={2}>
                  {av.label}
                </ValueSm>
                <Caption localize size={9} align="center" ink={active ? 'soft' : 'muted'} numberOfLines={2}>
                  {av.title}
                </Caption>
              </View>
              </SurfaceProvider>
            </Pressable>
          );
        })}
      </View>

      {/* High-Tech Syndicate Dossier Card */}
      <Surface3D material={current.material} radius={8} depth={3} stroke={2} contentStyle={s.dossierBody}>
        <View style={s.dossierRow}>
          <AvatarEmblem avatar={current.id} size={48} material={current.material} />
          <View style={s.shrink}>
            <View style={s.dossierTitleRow}>
              <T3D localize variant="title" size={15} stroke={0}>{current.title}</T3D>
              <View style={s.dossierTag}>
                <T3D localize variant="label" size={8} stroke={0}>{current.label.toUpperCase()}</T3D>
              </View>
            </View>
            <Caption size={11} ink="primary" numberOfLines={2} style={s.dossierFlavor}>
              {translateLabel(current.flavor)}
            </Caption>
            <View style={s.dossierPerkRow}>
              <Icon3D name="sparkle" size={11} material={current.material} flat />
              <Caption localize size={10} ink="primary" style={s.dossierPerkText} numberOfLines={2}>
                {currentPerk}
              </Caption>
            </View>
          </View>
        </View>
      </Surface3D>
    </View>
  );
}

const s = StyleSheet.create({
  shrink: { flex: 1, minWidth: 0 },

  pickerWrap: { gap: 8, marginTop: 6 },
  pickerHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  pickerHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pickerCountPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  pickerCard: {
    width: '31.5%',
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 10,
    paddingHorizontal: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    position: 'relative',
  },
  pickerCardInactive: {
    borderBottomWidth: 3,
  },
  pickerCardActive: {
    borderBottomWidth: 3.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  pickerActivePill: {
    position: 'absolute',
    top: 4,
    right: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 1,
    zIndex: 10,
  },
  pickerSlot: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  pickerTextCol: {
    minHeight: 40,
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 1,
  },
  dossierBody: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dossierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dossierTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 2,
  },
  dossierTag: {
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  dossierFlavor: {
    fontStyle: 'italic',
    lineHeight: 15,
    marginBottom: 6,
  },
  dossierPerkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  dossierPerkText: {
    fontFamily: 'Nunito_700Bold',
    fontSize: 10,
  },
});
