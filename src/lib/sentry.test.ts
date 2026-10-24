jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: jest.fn(component => component), withScope: jest.fn(), addBreadcrumb: jest.fn() }));
jest.mock('../store/gameStore', () => ({ useGameStore: { getState: () => ({ analyticsConsent: true }) } }));
import * as Sentry from '@sentry/react-native';
import { initSentry, SentryWrap, captureException, addBreadcrumb } from './sentry';

it('does not call the native root wrapper when reporting is deliberately disabled in development', () => {
  initSentry(); const Component = () => null;
  expect(SentryWrap(Component)).toBe(Component);
  captureException(new Error('dev-only')); addBreadcrumb('development');
  expect(Sentry.init).not.toHaveBeenCalled();
  expect(Sentry.wrap).not.toHaveBeenCalled();
  expect(Sentry.withScope).not.toHaveBeenCalled();
  expect(Sentry.addBreadcrumb).not.toHaveBeenCalled();
});
