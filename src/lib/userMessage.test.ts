import { OFFLINE_MESSAGE, userMessage } from './userMessage';

it('turns network failures into one plain sentence', () => {
  expect(userMessage(new TypeError('Failed to fetch'), 'x')).toBe(OFFLINE_MESSAGE);
  expect(userMessage(new Error('Network request failed'), 'x')).toBe(OFFLINE_MESSAGE);
  const abort = new Error('signal'); abort.name = 'AbortError';
  expect(userMessage(abort, 'x')).toBe(OFFLINE_MESSAGE);
});
it('keeps server messages and falls back for non-errors', () => {
  expect(userMessage(new Error('Not enough war credits'), 'x')).toBe('Not enough war credits');
  expect(userMessage('boom', 'Try again')).toBe('Try again');
  expect(userMessage(new Error(''), 'Try again')).toBe('Try again');
});
