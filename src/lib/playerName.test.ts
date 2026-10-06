import { accountName, empireNameError, normalizeIdentityName, normalizePlayerBio, playerNameError } from '../utils/playerName';

describe('player identity validation', () => {
  it('never turns a private email into a public account name', () => {
    expect(accountName({ email: 'private@example.com' })).toBe('Player');
    expect(accountName(null)).toBe('Guest');
    expect(accountName({ user_metadata: { username: 'Tycoon' } })).toBe('Tycoon');
  });
  it('normalizes whitespace and removes hidden directional controls', () => {
    expect(normalizeIdentityName('  North   Star\u202e ')).toBe('North Star');
    expect(playerNameError(' \u202e ')).not.toBeNull();
  });
  it('keeps signup, onboarding and profile limits consistent', () => {
    expect(playerNameError('A')).not.toBeNull();
    expect(playerNameError('A'.repeat(24))).toBeNull();
    expect(playerNameError('A'.repeat(25))).not.toBeNull();
    expect(empireNameError('A'.repeat(28))).toBeNull();
    expect(empireNameError('A'.repeat(29))).not.toBeNull();
  });
  it('accepts international names and truncates biographies by characters', () => {
    expect(playerNameError('東京商人')).toBeNull();
    expect(Array.from(normalizePlayerBio('🙂'.repeat(100)))).toHaveLength(80);
  });
});
