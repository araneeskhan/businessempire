import { Platform, type StyleProp, type ViewStyle } from 'react-native';

type Direction = 'ltr' | 'rtl';

/** Web uses the DOM locale context; native uses Yoga's layout direction. */
export function directionProps(direction: Direction, style?: StyleProp<ViewStyle>): { style: StyleProp<ViewStyle>; dir?: Direction } {
  return Platform.OS === 'web' ? { dir: direction, style } : { style: [style, { direction }] };
}
