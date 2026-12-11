import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useGameStore, useHydrationStore } from '../store/gameStore';
import { userMessage } from '../lib/userMessage';

export function LocalSaveFailure() {
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return <View style={styles.root}>
    <Text style={styles.title}>Your saved empire could not be opened</Text>
    <Text style={styles.body}>Your original save has been kept. No progress has been reset. Try again after freeing device storage, or contact support if this continues.</Text>
    <Pressable accessibilityRole="button" disabled={busy} style={styles.button} onPress={async () => {
      setBusy(true);
      try { await useGameStore.persist.rehydrate(); }
      catch (error) { useHydrationStore.setState({ error: userMessage(error, 'Saved progress could not be read.') }); }
      finally { if (mounted.current) setBusy(false); }
    }}><Text style={styles.buttonText}>{busy ? 'Reading save...' : 'Try again'}</Text></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: 28, gap: 20, backgroundColor: '#183B31' },
  title: { color: '#FFF0CC', fontSize: 24, fontWeight: '700' },
  body: { color: '#E0E9DA', fontSize: 16, lineHeight: 24 },
  button: { alignSelf: 'flex-start', backgroundColor: '#E7BD61', padding: 16, borderRadius: 8 },
  buttonText: { color: '#183B31', fontSize: 16, fontWeight: '700' },
});
