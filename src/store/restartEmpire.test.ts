/** Restarting the empire wipes progress and never the phone's own settings. */
jest.mock('../lib/analytics', () => ({ track: jest.fn(), initAnalytics: jest.fn(), trackAppOpen: jest.fn() }));
import { useGameStore, restartEmpire, DEVICE_SETTING_KEYS } from './gameStore';
import { D } from '../lib/num';

const settings = {
  musicEnabled: false, sfxEnabled: false, hapticsEnabled: false, reducedMotion: true,
  graphicsQuality: 'low', analyticsConsent: false, notificationsEnabled: false,
  chatMutedCodes: ['ABC123'],
} as const;

it('keeps every device setting and wipes the empire', () => {
  useGameStore.setState({ ...settings, money: D(5_000_000), hqLevel: 6, avatarId: 'phantom' } as never);
  restartEmpire();
  const s = useGameStore.getState();
  for (const key of DEVICE_SETTING_KEYS) expect(s[key]).toEqual(settings[key]);
  expect(s.hqLevel).toBe(1);
  expect(s.money.toNumber()).toBeLessThan(5_000_000);
});

it('lists every setting this test sets, so a new one cannot be forgotten in either', () => {
  expect([...DEVICE_SETTING_KEYS].sort()).toEqual(Object.keys(settings).sort());
});

it('keeps only the profile fields a caller names, plus extras', () => {
  useGameStore.setState({ avatarId: 'phantom', empireNamee: 'Vale Holdings', playerBio: 'hi' } as never);
  restartEmpire(['avatarId', 'empireNamee'], { saveOwnerId: 'u1' });
  const s = useGameStore.getState();
  expect(s.avatarId).toBe('phantom');
  expect(s.empireNamee).toBe('Vale Holdings');
  expect(s.playerBio).not.toBe('hi');
  expect(s.saveOwnerId).toBe('u1');
});
