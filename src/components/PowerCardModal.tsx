import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useGameStore, RARITY_COLOR, CARD_DRAW_INTERVAL_SEC } from '../store/gameStore';
import { PowerCardDef } from '../data/powerCards';
import { EmojiIcon } from './ui';
import { Icons } from '../theme/icons';
import {
  Modal3D, Panel, Well, Btn3D, Slot3D,
  T3D, Value, ValueSm, Caption,
  materialForColor, type MaterialName,
} from './ui3d';

function effectDescription(card: PowerCardDef): string {
  const ef = card.effect;
  switch (ef.type) {
    case 'income_boost':    return `${ef.mult}× income active for ${ef.durationMin} minutes`;
    case 'cash_bonus':      return `+${ef.ipsMinutes} minutes of income added to your balance`;
    case 'rep_boost':       return `Reputation +${ef.amount} points`;
    case 'stock_pump':      return `All held stocks +${Math.round(ef.pct * 100)}%`;
    case 'prestige_token':  return `+${ef.count} Prestige Token${ef.count > 1 ? 's' : ''}`;
    case 'research_skip':   return 'Active research completed instantly';
    case 'clear_debt':      return 'All loans wiped clean';
    case 'venture_jackpot': return 'All active ventures succeed at maximum return';
    case 'dividend_flood':  return 'Dividends paid at 10× normal rate right now';
    case 'xp_boost':        return `+${ef.amount.toLocaleString()} XP instantly`;
    default:                return '';
  }
}

interface Props {
  card: PowerCardDef;
  onDismiss: () => void;
}

export function PowerCardModal({ card, onDismiss }: Props) {
  // Rarity colour is game data; route it through the material mapper so the
  // reveal picks up the full bevel treatment.
  const material: MaterialName = materialForColor(RARITY_COLOR[card.rarity], 'blue');

  return (
    <Modal3D
      visible
      onClose={onDismiss}
      title={card.rarity.toUpperCase()}
      titleIcon={<Icons.sparkles size={20} color="#FFFFFF" />}
      headerTone={material}
      tone="steel"
      dismissible={false}
      backdropDismiss={false}
      maxWidth={360}
      footer={
        <Btn3D label="Awesome!" material="green" size="lg" fullWidth glow
          haptic="success" onPress={onDismiss} />
      }
    >
      <View style={s.body}>
        <Slot3D
          size={104}
          material={material}
          icon={<EmojiIcon emoji={card.emoji} size={52} color="#FFFFFF" fallback="sparkles" />}
        />

        <T3D variant="title" size={22} align="center">{card.name}</T3D>
        <Caption align="center" size={13}>{card.description}</Caption>

        <Well contentStyle={s.effectWell}>
          <ValueSm size={14} align="center" ink="money">{effectDescription(card)}</ValueSm>
        </Well>
      </View>
    </Modal3D>
  );
}

export function PowerCardWidget() {
  const activeSec   = useGameStore(s => s.powerCardActiveSec);
  const drawnCard   = useGameStore(s => s.drawnCard);
  const claimCard   = useGameStore(s => s.claimPowerCard);
  const dismissCard = useGameStore(s => s.dismissPowerCard);

  const isReady   = activeSec >= CARD_DRAW_INTERVAL_SEC;
  const remaining = Math.max(0, CARD_DRAW_INTERVAL_SEC - activeSec);
  const hrs  = Math.floor(remaining / 3600);
  const mins = Math.floor((remaining % 3600) / 60);
  const secs = Math.floor(remaining % 60);
  const countdownStr = hrs > 0
    ? `${hrs}h ${String(mins).padStart(2, '0')}m`
    : `${mins}m ${String(secs).padStart(2, '0')}s`;

  if (drawnCard) {
    return <PowerCardModal card={drawnCard} onDismiss={dismissCard} />;
  }

  return (
    <Panel padding={12} style={!isReady ? s.dim : undefined}>
      <View style={s.widgetRow}>
        <Slot3D
          size={44}
          material={isReady ? 'gold' : 'dim'}
          icon={isReady
            ? <Icons.sparkles size={21} color="#FFFFFF" />
            : <Icons.hourglass size={21} color="#FFFFFF" />}
        />

        <View style={s.shrink}>
          <Value size={15} ink={isReady ? 'money' : 'primary'}>
            {isReady ? 'Power Card Ready' : 'Next Card In'}
          </Value>
          <Caption size={12}>
            {isReady ? 'Tap to draw — could be legendary!' : countdownStr}
          </Caption>
        </View>

        {isReady && (
          <Btn3D label="Draw" material="gold" size="sm" glow haptic="success" onPress={claimCard} />
        )}
      </View>
    </Panel>
  );
}

const s = StyleSheet.create({
  body:       { alignItems: 'center', gap: 10 },
  effectWell: { paddingVertical: 12, paddingHorizontal: 14, alignSelf: 'stretch' },

  widgetRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  shrink:    { flex: 1, minWidth: 0 },
  dim:       { opacity: 0.8 },
});
