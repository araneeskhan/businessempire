/**
 * LegalDocumentScreen — in-app renderer for the Privacy Policy and Terms of
 * Service.
 *
 * These used to be `Linking.openURL()` calls to `https://example.com/privacy`
 * and `.../terms` — a placeholder domain that was never replaced, so tapping
 * either row in Settings sent the player to IANA's reserved example page.
 * Rendering the real text in-app means there is no external host to go stale,
 * no network request that can fail, and it works offline — which a legal
 * document a player might need to read before deciding whether to sign up
 * really should.
 *
 * Presented the same way SettingsScreen itself is (a full-screen native
 * `Modal`, slide-in, with its own `onBack`) — see DashboardScreen.tsx and
 * SettingsScreen.tsx for the pattern this matches.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Header3D, Panel, Well } from '../components/ui3d';
import { T3D, Heading, Body, Caption, Label } from '../components/ui3d';
import {
  PRIVACY_POLICY, TERMS_OF_SERVICE, LEGAL_LAST_UPDATED,
  type LegalDoc,
} from '../data/legalDocs';

export type LegalDocKind = 'privacy' | 'terms';

interface Props {
  doc: LegalDocKind;
  onBack: () => void;
}

const DOC_BY_KIND: Record<LegalDocKind, LegalDoc> = {
  privacy: PRIVACY_POLICY,
  terms: TERMS_OF_SERVICE,
};

export default function LegalDocumentScreen({ doc, onBack }: Props) {
  const content = DOC_BY_KIND[doc];

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header3D eyebrow="Legal" title={content.title} onBack={onBack} />

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Well contentStyle={s.updatedWell}>
          <Label localize size={10}>Last updated</Label>
          <Body size={13}>{LEGAL_LAST_UPDATED}</Body>
        </Well>

        <Panel padding={14}>
          {content.intro.map((p, i) => (
            <Body localize key={i} size={13} style={i > 0 ? s.mt10 : undefined}>{p}</Body>
          ))}
        </Panel>

        {content.sections.map((section, i) => (
          <Panel key={section.heading} padding={14} style={s.section}>
            <Heading localize size={15}>{section.heading}</Heading>

            {section.body.map((p, pi) => (
              <Body localize key={pi} size={13} style={s.mt8}>{p}</Body>
            ))}

            {section.bullets && (
              <View style={s.mt8}>
                {section.bullets.map((b, bi) => (
                  <View key={bi} style={s.bulletRow}>
                    <T3D variant="body" size={13} ink="soft" style={s.bulletDot}>{'•'}</T3D>
                    <Body localize size={13} containerStyle={s.bulletText}>{b}</Body>
                  </View>
                ))}
              </View>
            )}
          </Panel>
        ))}

        <Caption localize size={11} align="center" style={s.footNote}>
          This document is provided for transparency about how Business Empire works
          and is not a substitute for independent legal advice.
        </Caption>

        <View style={s.bottomPad} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 14, paddingTop: 12, gap: 12 },

  updatedWell: { paddingVertical: 8, paddingHorizontal: 12, gap: 1 },

  section: { gap: 0 },
  mt8:  { marginTop: 8 },
  mt10: { marginTop: 10 },

  bulletRow: { flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'flex-start' },
  bulletDot: { lineHeight: 19 },
  bulletText: { flex: 1 },

  footNote: { marginTop: 4, marginHorizontal: 8 },
  bottomPad: { height: 24 },
});
