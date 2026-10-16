import { Platform, StyleSheet } from 'react-native';
import { directionProps } from '../i18n/layoutDirection';
const os = Platform.OS;
afterEach(() => { Platform.OS = os; });
it.each(['ltr', 'rtl'] as const)('uses the browser locale attribute for %s without invalid native-only CSS', direction => {
  Platform.OS = 'web';
  const props = directionProps(direction, { padding: 12 });
  expect(props.dir).toBe(direction);
  expect(StyleSheet.flatten(props.style)).toEqual({ padding: 12 });
});
it.each(['ltr', 'rtl'] as const)('preserves native Yoga layout and caller styles for %s', direction => {
  Platform.OS = 'android';
  const props = directionProps(direction, { padding: 12 });
  expect(props.dir).toBeUndefined();
  expect(StyleSheet.flatten(props.style)).toEqual({ padding: 12, direction });
});
