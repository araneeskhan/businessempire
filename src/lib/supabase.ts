import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SUPABASE_URL = 'https://jdufheeprissdcobwuuo.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable__aGL-8ZpkGsLD0Jsc9dqHg_G1so1uW7';

// Wrap AsyncStorage to swallow "Native module is null" errors that fire
// during Supabase's background token-refresh before RN native modules initialize.
const safeStorage = {
  getItem:    (key: string)                  => AsyncStorage.getItem(key).catch(() => null),
  setItem:    (key: string, value: string)   => AsyncStorage.setItem(key, value).catch(() => {}),
  removeItem: (key: string)                  => AsyncStorage.removeItem(key).catch(() => {}),
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: safeStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
    // Provide a direct in-process lock bypass to eliminate "Navigator LockManager lock immediately failed"
    // errors in web previews and avoid deadlocks across hot reloads / multi-tab React Native Web sessions.
    lock: async <R>(_name: string, _acquireTimeout: number, fn: () => Promise<R>): Promise<R> => {
      return await fn();
    },
  },
});
