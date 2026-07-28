import { useEffect, useRef, useState } from 'react';
import { Text, TextStyle } from 'react-native';
import { fmt } from '../theme/tokens';

interface Props {
  value: number;
  style?: TextStyle | TextStyle[];
}

// Only animate if the value jumps by more than 5% — avoids constant RAF from game loop ticks
const ANIMATE_THRESHOLD = 0.05;

export function MoneyCounter({ value, style }: Props) {
  const [displayed, setDisplayed] = useState(value);
  const currentRef = useRef(value);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const from = currentRef.current;
    const to = value;
    const pct = from === 0 ? 1 : Math.abs(to - from) / Math.abs(from);

    if (pct < ANIMATE_THRESHOLD) {
      currentRef.current = to;
      setDisplayed(to);
      return;
    }

    cancelAnimationFrame(rafRef.current);
    const startTime = Date.now();
    const duration = 280;

    const animate = () => {
      const t = Math.min((Date.now() - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (to - from) * eased;
      currentRef.current = current;
      setDisplayed(current);
      if (t < 1) rafRef.current = requestAnimationFrame(animate);
      else currentRef.current = to;
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value]);

  return <Text style={[{ fontVariant: ['tabular-nums'] }, style as any]}>{fmt(displayed)}</Text>;
}
