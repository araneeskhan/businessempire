import { Pressable, StyleSheet } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { Input3D, Well } from '../ui3d';
import { t } from '../../i18n';
import { fontFamily } from '../../theme/tokens';
import { useCommandPalette } from './CommandUI';

export function WorldQuantity({ value, max, onChange, label = 'Troop quantity', disabled = false, showOverLimit = false }: {
  value: number; max: number; onChange: (n: number) => void; label?: string; disabled?: boolean; showOverLimit?: boolean;
}) {
  const palette = useCommandPalette();
  const limit = Number.isFinite(max) ? Math.max(0, Math.min(9999, Math.floor(max))) : 0;
  const count = Number.isFinite(value) ? Math.max(0, Math.min(showOverLimit ? 9999 : limit, Math.floor(value))) : 0;
  const digits = String(Math.max(limit, count)).length;
  const decreaseDisabled = disabled || count <= 0;
  const increaseDisabled = disabled || count >= limit;
  return <Well contentStyle={styles.quantity}>
    <Pressable style={styles.step} disabled={decreaseDisabled} accessibilityState={{ disabled: decreaseDisabled }}
      onPress={() => onChange(Math.min(limit, count - 1))} accessibilityLabel={t('Decrease') + ' ' + label} accessibilityRole="button">
      <Minus size={15} color={decreaseDisabled ? palette.muted : palette.primary} />
    </Pressable>
    <Input3D value={String(count)} onChangeText={text => onChange(Math.min(limit, Number(text.replace(/[^0-9]/g, '').slice(0, digits)) || 0))}
      selectTextOnFocus editable={!disabled && (limit > 0 || count > 0)} keyboardType="number-pad" accessibilityLabel={label}
      style={styles.input} maxLength={digits} />
    <Pressable style={styles.step} disabled={increaseDisabled} accessibilityState={{ disabled: increaseDisabled }}
      onPress={() => onChange(count + 1)} accessibilityLabel={t('Increase') + ' ' + label} accessibilityRole="button">
      <Plus size={15} color={increaseDisabled ? palette.muted : palette.primary} />
    </Pressable>
  </Well>;
}

const styles = StyleSheet.create({
  quantity: { flexDirection: 'row', width: 132, height: 44 },
  input: { width: 44, height: 44, textAlign: 'center', fontFamily: fontFamily.bold, fontSize: 14, padding: 0, letterSpacing: 0 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
