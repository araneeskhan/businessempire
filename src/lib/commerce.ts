import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { callWorld } from './world';
import { useAuthStore } from '../store/authStore';
import { CommerceQueue, CommerceRejectedError } from './commerceQueue';
import type { CommerceGood, CommerceSnapshot } from '../data/commerce';
export const readCommerce = (good: CommerceGood | null, offset: number) => callWorld<CommerceSnapshot>('world_commerce_snapshot', { goods_filter: good, page_offset: offset });
export const commerceQueue = new CommerceQueue(AsyncStorage, async request => {
  if (useAuthStore.getState().user?.id !== request.payload.owner_id) throw new Error('Sign in to the account with the pending operation to confirm it.');
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const { data, error } = await supabase.rpc('world_commerce_command', { action_name: request.action, payload: request.payload, request_id: request.id }).abortSignal(controller.signal);
    if (error) {
      if (/World (settlement|economy) busy|account changed/i.test(error.message)) throw new Error(`${error.message}. Confirm the pending operation again.`);
      if (error.code && !controller.signal.aborted) throw new CommerceRejectedError(error.code === 'PGRST202' ? 'Commerce is not installed on this server yet.' : error.message);
      throw new Error('Connection interrupted. Confirm the pending operation before trading again.');
    }
    if (data == null) throw new Error('Server confirmation missing. Confirm the pending operation again.');
  } finally { clearTimeout(timer); }
});
