import { supabase } from './supabase';
import {
  listSocialPlayers, listSocialFriends, requestSocialFriend,
  respondSocialFriend, removeSocialFriend, sendSocialMessage,
} from './comms';

jest.mock('./supabase', () => ({ supabase: { rpc: jest.fn() } }));
const rpc = supabase.rpc as jest.Mock;

beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ data: [], error: null }); });

describe('Community API', () => {
  it('loads a bounded page and normalizes player search', async () => {
    await listSocialPlayers('  Ace  ', 30);
    expect(rpc).toHaveBeenCalledWith('list_social_players', {
      search_text: 'Ace', page_offset: 30, page_size: 30,
    });
  });

  it('keeps friend actions on authenticated RPCs', async () => {
    await listSocialFriends();
    await requestSocialFriend('ABC123');
    await respondSocialFriend('ABC123', true);
    await removeSocialFriend('ABC123');
    expect(rpc.mock.calls.map(([name]) => name)).toEqual([
      'list_social_friends', 'request_social_friend', 'respond_social_friend', 'remove_social_friend',
    ]);
  });

  it('trims message content and returns the conversation id', async () => {
    rpc.mockResolvedValueOnce({ data: 'thread-1', error: null });
    await expect(sendSocialMessage('ABC123', 'text', '  hello  ')).resolves.toBe('thread-1');
    expect(rpc).toHaveBeenCalledWith('send_social_message', {
      recipient_code: 'ABC123', message_kind: 'text', message_body: 'hello',
    });
  });

  it('propagates backend rejection instead of claiming success', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'Wait before sending another request' } });
    await expect(requestSocialFriend('ABC123')).rejects.toThrow('Wait before sending another request');
  });
});
