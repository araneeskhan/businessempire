import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Lightbulb } from 'lucide-react-native';
import { Caption, useInk } from './ui3d';
import { AdvancedOptions } from './AdvancedOptions';
import { useGuidedView } from '../hooks/useGuidedView';

export function FeatureGuide({ message }: { message: string }) {
  const { guided } = useGuidedView();
  const ink = useInk();
  return <View style={s.wrap}><AdvancedOptions key={guided ? 'guided' : 'full'} title="A quick start" compact initiallyOpen={guided}
    icon={<Lightbulb size={16} color={ink.soft} />}>
    <Caption localize size={12} ink="soft" style={s.message}>{message}</Caption>
  </AdvancedOptions></View>;
}
const s = StyleSheet.create({ wrap: { minWidth: 0 }, message: { lineHeight: 18 } });
