import { supabase } from './supabase';

export interface SocialPlayer { player_code: string; username: string; }
export type SocialRelationship = 'none' | 'incoming' | 'outgoing' | 'accepted';
export interface SocialDirectoryPlayer extends SocialPlayer {
  empire_name: string;
  avatar_id: string;
  joined_at: string;
  relationship: SocialRelationship;
}
export interface SocialThread extends SocialPlayer {
  thread_id: string;
  last_body: string;
  last_kind: 'text' | 'challenge';
  last_at: string;
  unread_count: number;
  blocked: boolean;
}
export interface SocialMessage {
  message_id: string;
  mine: boolean;
  kind: 'text' | 'challenge';
  body: string;
  sent_at: string;
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const mySocialCode = () => rpc<string>('my_social_code');
export const listSocialPlayers = (searchText = '', offset = 0, size = 30) =>
  rpc<SocialDirectoryPlayer[]>('list_social_players', {
    search_text: searchText.trim(), page_offset: offset, page_size: size,
  });
export const listSocialFriends = () => rpc<SocialDirectoryPlayer[]>('list_social_friends');
export const requestSocialFriend = (code: string) =>
  rpc<void>('request_social_friend', { player_code: code });
export const respondSocialFriend = (code: string, accept: boolean) =>
  rpc<void>('respond_social_friend', { player_code: code, accept });
export const removeSocialFriend = (code: string) =>
  rpc<void>('remove_social_friend', { player_code: code });
export const findSocialPlayer = async (query: string) =>
  (await rpc<SocialPlayer[]>('find_social_player', { lookup_text: query.trim() }))[0] ?? null;
export const listSocialThreads = () => rpc<SocialThread[]>('list_social_threads');
export const readSocialMessages = (targetThread: string) =>
  rpc<SocialMessage[]>('read_social_messages', { target_thread: targetThread });
export const markSocialRead = (targetThread: string) =>
  rpc<void>('mark_social_read', { target_thread: targetThread });
export const sendSocialMessage = (recipientCode: string, kind: 'text' | 'challenge', body: string) =>
  rpc<string>('send_social_message', {
    recipient_code: recipientCode,
    message_kind: kind,
    message_body: body.trim(),
  });
export const blockSocialPlayer = (code: string) =>
  rpc<void>('block_social_player', { player_code: code });
export const unblockSocialPlayer = (code: string) =>
  rpc<void>('unblock_social_player', { player_code: code });
export const reportSocialMessage = (messageId: string, reason: 'spam' | 'abuse') =>
  rpc<void>('report_social_message', { target_message: messageId, report_reason: reason });
